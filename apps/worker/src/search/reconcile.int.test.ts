import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Logger } from '@hsc/runtime';
import {
  appearance,
  file,
  importFile,
  mapping,
  mcq,
  prisma,
  resetWorld,
  wipe,
} from '@/lib/imports/test-support';
import { reconcileQuestionSearch } from '@/lib/questions/search-reconcile';
import { SEARCH_RECONCILE_KEY, runSearchReconcile } from './reconcile';

// PRD D.3.7, N.4.1 #10: the nightly reconciliation repairs deliberately corrupted QuestionSearch rows and is
// idempotent on a second run; drift on two nights in a row raises an alert.

const log = {
  info: () => {},
  warn: () => {},
  error: () => {},
  debug: () => {},
} as unknown as Logger;
const ids: string[] = [];

beforeAll(async () => {
  await resetWorld();
  const pub = (n: number, over: Record<string, unknown> = {}) =>
    mcq(n, { publish: true, mappings: [mapping], appearances: [appearance(n)], ...over });
  const r = await importFile(
    file([pub(1), pub(2), pub(3, { examOnly: true }), pub(4), pub(5, { publish: false })]),
  );
  expect(r.batch.status).toBe('COMMITTED');
  ids.push(
    ...(
      await prisma.question.findMany({ select: { id: true }, orderBy: { importKey: 'asc' } })
    ).map((q) => q.id),
  );
});
afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

const snapshot = () => prisma.questionSearch.findMany({ orderBy: { questionId: 'asc' } });

describe('reconcileQuestionSearch', () => {
  it('a clean database has no drift', async () => {
    expect(await reconcileQuestionSearch(prisma, { pageSize: 2 })).toEqual({
      checked: 5,
      drift: 0,
    });
  });

  it('repairs corrupted text, a wrongly public examOnly row, a deleted row and wrong arrays; second run is clean', async () => {
    const before = await snapshot();
    const [q1, q2, q3, q4] = ids as [string, string, string, string];
    await prisma.questionSearch.update({
      where: { questionId: q1 },
      data: { searchText: 'corrupted' },
    });
    await prisma.questionSearch.update({ where: { questionId: q3 }, data: { isPublic: true } });
    await prisma.questionSearch.delete({ where: { questionId: q2 } });
    await prisma.questionSearch.update({
      where: { questionId: q4 },
      data: { years: [1999], latestYear: 1999 },
    });

    expect(await reconcileQuestionSearch(prisma, { pageSize: 2 })).toEqual({
      checked: 5,
      drift: 4,
    });
    expect(await snapshot()).toEqual(before);
    expect(await reconcileQuestionSearch(prisma, { pageSize: 2 })).toEqual({
      checked: 5,
      drift: 0,
    });
    expect(await snapshot()).toEqual(before);
  });
});

describe('runSearchReconcile (worker job)', () => {
  it('stores the result and alerts only on drift two nights in a row', async () => {
    const sent: string[] = [];
    const notify = (t: string) => {
      sent.push(t);
      return Promise.resolve(true);
    };
    await prisma.systemHealth.deleteMany({ where: { key: SEARCH_RECONCILE_KEY } });
    const corrupt = () =>
      prisma.questionSearch.update({ where: { questionId: ids[0]! }, data: { searchText: 'x' } });

    await corrupt();
    expect(await runSearchReconcile({ prisma, log, notify })).toMatchObject({
      drift: 1,
      alerted: false,
    });
    await corrupt();
    expect(await runSearchReconcile({ prisma, log, notify })).toMatchObject({
      drift: 1,
      alerted: true,
    });
    expect(sent).toHaveLength(1);
    expect(await runSearchReconcile({ prisma, log, notify })).toMatchObject({
      drift: 0,
      alerted: false,
    });
    const row = await prisma.systemHealth.findUniqueOrThrow({
      where: { key: SEARCH_RECONCILE_KEY },
    });
    expect(row.detail).toMatchObject({ drift: 0, prevDrift: 1, checked: 5 });
  });
});
