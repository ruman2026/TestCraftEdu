import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createPrismaClient,
  generatePublicCode,
  generateReferenceCode,
  uuidv7,
  wipeQuestionsForTests,
} from './index';

const prisma = createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 6);
const H = 'a'.repeat(64);
let authorId = '';

async function cleanAll() {
  await wipeQuestionsForTests(prisma);
  await prisma.user.deleteMany({ where: { email: 'q-core@example.com' } });
}

beforeEach(async () => {
  await cleanAll();
  authorId = uuidv7();
  await prisma.user.create({
    data: {
      id: authorId,
      displayName: 'Q',
      email: 'q-core@example.com',
      referenceCode: generateReferenceCode(),
    },
  });
});
afterAll(async () => {
  await cleanAll();
  await prisma.$disconnect();
});

type Kind = 'MCQ' | 'CQ';
const versionData = (questionId: string, versionNo = 1, over: Record<string, unknown> = {}) => ({
  id: uuidv7(),
  questionId,
  versionNo,
  language: 'BN' as const,
  stemSource: 'প্রশ্ন',
  stemHtml: '<p>প্রশ্ন</p>',
  searchText: 'প্রশ্ন',
  duplicateHash: H,
  versionHash: H,
  mcqFormat: 'STANDARD' as const,
  defaultMarks: '1.00',
  changeKind: versionNo === 1 ? ('INITIAL' as const) : ('OTHER' as const),
  changeNote: versionNo === 1 ? null : 'পরিবর্তন',
  createdById: authorId,
  ...over,
});

async function newQuestion(type: Kind = 'MCQ', over: Record<string, unknown> = {}) {
  return prisma.question.create({
    data: {
      id: uuidv7(),
      publicCode: generatePublicCode(),
      type,
      importKey: `k-${uuidv7()}`.slice(0, 40),
      createdById: authorId,
      ...over,
    },
  });
}

/** A complete MCQ version (4 options + key) written in one transaction. */
async function mcqVersion(questionId: string, versionNo = 1) {
  return prisma.$transaction(async (tx) => {
    const v = await tx.questionVersion.create({ data: versionData(questionId, versionNo) });
    const ids = [1, 2, 3, 4].map(() => uuidv7());
    await tx.mcqOption.createMany({
      data: ids.map((id, i) => ({
        id,
        questionVersionId: v.id,
        position: i + 1,
        bodySource: `o${i}`,
        bodyHtml: `o${i}`,
        searchText: `o${i}`,
      })),
    });
    await tx.mcqAnswerKey.create({
      data: { questionVersionId: v.id, correctOptionId: ids[1] as string },
    });
    return { version: v, optionIds: ids };
  });
}

async function cqVersion(
  questionId: string,
  marks: number[],
  defaultMarks = marks.reduce((a, b) => a + b, 0),
) {
  const labels = ['KA', 'KHA', 'GA', 'GHA', 'KA'] as const;
  return prisma.$transaction(async (tx) => {
    const v = await tx.questionVersion.create({
      data: versionData(questionId, 1, { mcqFormat: null, defaultMarks: defaultMarks.toFixed(2) }),
    });
    for (const [i, m] of marks.entries()) {
      await tx.cqSubQuestion.create({
        data: {
          id: uuidv7(),
          questionVersionId: v.id,
          label: labels[i] as 'KA',
          position: i + 1,
          promptSource: 'প্রম্পট',
          promptHtml: 'p',
          marks: m.toFixed(2),
        },
      });
    }
    return v;
  });
}

describe('Question identity and formats', () => {
  it('publicCode and importKey are unique and format-checked', async () => {
    const a = await newQuestion('MCQ', { importKey: 'hsc-phy1-dha2025-mcq-07' });
    await expect(newQuestion('MCQ', { importKey: 'hsc-phy1-dha2025-mcq-07' })).rejects.toThrow();
    await expect(newQuestion('MCQ', { publicCode: a.publicCode })).rejects.toThrow();
    await expect(newQuestion('MCQ', { publicCode: 'q7k2m9p' })).rejects.toThrow(
      /Question_publicCode_format/,
    );
    await expect(newQuestion('MCQ', { publicCode: 'QILOU00' })).rejects.toThrow(
      /Question_publicCode_format/,
    ); // I, L, O, U never appear
    await expect(newQuestion('MCQ', { importKey: 'Bad_Key' })).rejects.toThrow(
      /Question_importKey_format/,
    );
    await expect(newQuestion('MCQ', { importKey: 'abc' })).rejects.toThrow(
      /Question_importKey_format/,
    );
  });

  it('generatePublicCode matches the database format', () => {
    for (let i = 0; i < 200; i++) expect(generatePublicCode()).toMatch(/^Q[0-9A-HJKMNP-TV-Z]{6}$/);
  });

  it('type, publicCode, createdById never change; an importKey belongs to its question forever', async () => {
    const q = await newQuestion('MCQ');
    await expect(
      prisma.question.update({ where: { id: q.id }, data: { type: 'CQ' } }),
    ).rejects.toThrow(/QUESTION_TYPE_IMMUTABLE/);
    await expect(
      prisma.question.update({ where: { id: q.id }, data: { publicCode: generatePublicCode() } }),
    ).rejects.toThrow(/QUESTION_KEY_IMMUTABLE/);
    await expect(
      prisma.question.update({ where: { id: q.id }, data: { importKey: 'another-key-1' } }),
    ).rejects.toThrow(/QUESTION_KEY_IMMUTABLE/);
    const noKey = await newQuestion('MCQ', { importKey: null });
    await expect(
      prisma.question.update({ where: { id: noKey.id }, data: { importKey: 'now-set-key' } }),
    ).resolves.toBeTruthy();
    // mutable fields stay mutable
    await expect(
      prisma.question.update({ where: { id: q.id }, data: { sourceNote: 'p.12', isSample: true } }),
    ).resolves.toBeTruthy();
  });

  it('a visible question must have a current version; examOnly is never teacher-private', async () => {
    await expect(newQuestion('MCQ', { status: 'PUBLISHED' })).rejects.toThrow(
      /Question_visible_has_version/,
    );
    await expect(newQuestion('MCQ', { status: 'HIDDEN_PENDING_REVIEW' })).rejects.toThrow(
      /Question_visible_has_version/,
    );
    await expect(newQuestion('MCQ', { examOnly: true, ownerTeacherId: authorId })).rejects.toThrow(
      /Question_examOnly_not_private/,
    );
  });

  it('currentVersionId must be a version of the same question', async () => {
    const a = await newQuestion('MCQ');
    const b = await newQuestion('MCQ');
    const { version } = await mcqVersion(a.id);
    await expect(
      prisma.question.update({ where: { id: b.id }, data: { currentVersionId: version.id } }),
    ).rejects.toThrow(/does not belong/);
    await expect(
      prisma.question.update({ where: { id: a.id }, data: { currentVersionId: version.id } }),
    ).resolves.toBeTruthy();
  });
});

describe('Stimulus blocks', () => {
  async function group() {
    return prisma.stimulusGroup.create({
      data: {
        id: uuidv7(),
        bodySource: 'উদ্দীপক',
        bodyHtml: '<p>উদ্দীপক</p>',
        contentHash: H,
        createdById: authorId,
      },
    });
  }

  it('order is required with a group, unique inside it, and only MCQs may join', async () => {
    const g = await group();
    await newQuestion('MCQ', { stimulusGroupId: g.id, stimulusOrder: 1 });
    await expect(newQuestion('MCQ', { stimulusGroupId: g.id, stimulusOrder: 1 })).rejects.toThrow();
    await newQuestion('MCQ', { stimulusGroupId: g.id, stimulusOrder: 2 });
    await expect(newQuestion('MCQ', { stimulusGroupId: g.id })).rejects.toThrow(
      /stimulus_order_required/,
    );
    await expect(newQuestion('MCQ', { stimulusOrder: 3 })).rejects.toThrow(
      /stimulus_order_required/,
    );
    await expect(newQuestion('CQ', { stimulusGroupId: g.id, stimulusOrder: 3 })).rejects.toThrow(
      /Question_stimulus_mcq_only/,
    );
  });

  it('a StimulusGroup is immutable', async () => {
    const g = await group();
    await expect(
      prisma.stimulusGroup.update({ where: { id: g.id }, data: { bodySource: 'x' } }),
    ).rejects.toThrow(/immutable/);
    await expect(prisma.stimulusGroup.delete({ where: { id: g.id } })).rejects.toThrow(/immutable/);
  });
});

describe('Immutability of version content (PRD B.1 criterion 2)', () => {
  it('UPDATE and DELETE fail on every content table', async () => {
    const q = await newQuestion('MCQ');
    const { version, optionIds } = await mcqVersion(q.id);
    await prisma.questionExplanation.create({
      data: {
        questionVersionId: version.id,
        tier: 1,
        conceptSource: 'c',
        conceptHtml: 'c',
        origin: 'HUMAN',
      },
    });
    await prisma.optionExplanation.create({
      data: {
        id: uuidv7(),
        questionVersionId: version.id,
        optionId: optionIds[0] as string,
        noteSource: 'n',
        noteHtml: 'n',
      },
    });
    const cq = await newQuestion('CQ');
    const cv = await cqVersion(cq.id, [1, 2, 3, 4]);
    const sub = await prisma.cqSubQuestion.findFirstOrThrow({
      where: { questionVersionId: cv.id },
    });
    await prisma.cqSubQuestionAnswer.create({
      data: { subQuestionId: sub.id, answerSource: 'a', answerHtml: 'a', origin: 'HUMAN' },
    });

    const cases: Array<[string, () => Promise<unknown>]> = [
      [
        'QuestionVersion update',
        () =>
          prisma.questionVersion.update({ where: { id: version.id }, data: { stemSource: 'বদল' } }),
      ],
      [
        'QuestionVersion update (hash)',
        () =>
          prisma.questionVersion.update({
            where: { id: version.id },
            data: { versionHash: 'b'.repeat(64) },
          }),
      ],
      [
        'QuestionVersion delete',
        () => prisma.questionVersion.delete({ where: { id: version.id } }),
      ],
      [
        'McqOption update',
        () =>
          prisma.mcqOption.update({
            where: { id: optionIds[0] as string },
            data: { bodySource: 'x' },
          }),
      ],
      [
        'McqOption delete',
        () => prisma.mcqOption.delete({ where: { id: optionIds[0] as string } }),
      ],
      [
        'McqAnswerKey update',
        () =>
          prisma.mcqAnswerKey.update({
            where: { questionVersionId: version.id },
            data: { correctOptionId: optionIds[2] as string },
          }),
      ],
      [
        'McqAnswerKey delete',
        () => prisma.mcqAnswerKey.delete({ where: { questionVersionId: version.id } }),
      ],
      [
        'QuestionExplanation update',
        () =>
          prisma.questionExplanation.update({
            where: { questionVersionId: version.id },
            data: { tier: 2 },
          }),
      ],
      [
        'QuestionExplanation delete',
        () => prisma.questionExplanation.delete({ where: { questionVersionId: version.id } }),
      ],
      [
        'OptionExplanation update',
        () =>
          prisma.optionExplanation.updateMany({
            where: { questionVersionId: version.id },
            data: { noteSource: 'x' },
          }),
      ],
      [
        'OptionExplanation delete',
        () => prisma.optionExplanation.deleteMany({ where: { questionVersionId: version.id } }),
      ],
      [
        'CqSubQuestion update',
        () => prisma.cqSubQuestion.update({ where: { id: sub.id }, data: { promptSource: 'x' } }),
      ],
      ['CqSubQuestion delete', () => prisma.cqSubQuestion.delete({ where: { id: sub.id } })],
      [
        'CqSubQuestionAnswer update',
        () =>
          prisma.cqSubQuestionAnswer.update({
            where: { subQuestionId: sub.id },
            data: { answerSource: 'x' },
          }),
      ],
      [
        'CqSubQuestionAnswer delete',
        () => prisma.cqSubQuestionAnswer.delete({ where: { subQuestionId: sub.id } }),
      ],
    ];
    for (const [name, run] of cases) await expect(run(), name).rejects.toThrow(/immutable/);
  });

  it('QuestionVersionAsset links are immutable too', async () => {
    const q = await newQuestion('MCQ');
    const { version } = await mcqVersion(q.id);
    const asset = await prisma.mediaAsset.create({
      data: {
        id: uuidv7(),
        r2Key: `media/aa/${H}.webp`,
        sha256: H,
        mimeType: 'image/webp',
        bytes: 1000,
        createdById: authorId,
      },
    });
    await prisma.questionVersionAsset.create({
      data: { questionVersionId: version.id, assetId: asset.id },
    });
    await expect(
      prisma.questionVersionAsset.deleteMany({ where: { assetId: asset.id } }),
    ).rejects.toThrow(/immutable/);
  });

  it('the privileged rollback setting allows DELETE (children first) but never UPDATE', async () => {
    const q = await newQuestion('MCQ');
    const { version } = await mcqVersion(q.id);
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
        await tx.questionVersion.update({ where: { id: version.id }, data: { stemSource: 'x' } });
      }),
    ).rejects.toThrow(/immutable/);
    await wipeQuestionsForTests(prisma); // the same bypass, children before parents
    expect(await prisma.questionVersion.count()).toBe(0);
    expect(await prisma.mcqOption.count()).toBe(0);
  });

  it('the setting is transaction-local: it does not leak to the next statement', async () => {
    const q = await newQuestion('MCQ');
    const { version } = await mcqVersion(q.id);
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.allow_version_delete', 'on', true)`;
    });
    await expect(prisma.questionVersion.delete({ where: { id: version.id } })).rejects.toThrow(
      /immutable/,
    );
  });
});

describe('Version rules', () => {
  it('versionNo is unique per question; v2+ needs a change note; kind INITIAL only for v1', async () => {
    const q = await newQuestion('MCQ');
    await mcqVersion(q.id, 1);
    await expect(mcqVersion(q.id, 1)).rejects.toThrow();
    await expect(
      prisma.questionVersion.create({ data: versionData(q.id, 2, { changeNote: null }) }),
    ).rejects.toThrow(/change_note_required/);
    await expect(
      prisma.questionVersion.create({ data: versionData(q.id, 2, { changeNote: '   ' }) }),
    ).rejects.toThrow(/change_note_required/);
    await expect(
      prisma.questionVersion.create({ data: versionData(q.id, 2, { changeKind: 'INITIAL' }) }),
    ).rejects.toThrow(/initial_kind/);
    await expect(
      prisma.questionVersion.create({
        data: versionData(q.id, 1, { versionNo: 1, changeKind: 'TYPO', changeNote: 'x' }),
      }),
    ).rejects.toThrow();
    await expect(mcqVersion(q.id, 2)).resolves.toBeTruthy();
  });

  it('hashes must be 64 lowercase hex characters', async () => {
    const q = await newQuestion('MCQ');
    await expect(
      prisma.questionVersion.create({ data: versionData(q.id, 1, { versionHash: 'XYZ' }) }),
    ).rejects.toThrow();
    await expect(
      prisma.questionVersion.create({
        data: versionData(q.id, 1, { duplicateHash: 'A'.repeat(64) }),
      }),
    ).rejects.toThrow(/hash_format/);
  });

  it('the answer key and option notes must point at an option of the same version', async () => {
    const a = await newQuestion('MCQ');
    const b = await newQuestion('MCQ');
    const va = await mcqVersion(a.id);
    const vb = await mcqVersion(b.id);
    await expect(
      prisma.$transaction(async (tx) => {
        const v = await tx.questionVersion.create({ data: versionData(a.id, 2) });
        await tx.mcqAnswerKey.create({
          data: { questionVersionId: v.id, correctOptionId: vb.optionIds[0] as string },
        });
      }),
    ).rejects.toThrow(/does not belong/);
    await expect(
      prisma.optionExplanation.create({
        data: {
          id: uuidv7(),
          questionVersionId: va.version.id,
          optionId: vb.optionIds[0] as string,
          noteSource: 'n',
          noteHtml: 'n',
        },
      }),
    ).rejects.toThrow(/does not belong/);
  });

  it('positions are range-checked (MCQ 1-6, CQ 1-4) and unique per version', async () => {
    const q = await newQuestion('MCQ');
    const { version } = await mcqVersion(q.id);
    const opt = (position: number) =>
      prisma.mcqOption.create({
        data: {
          id: uuidv7(),
          questionVersionId: version.id,
          position,
          bodySource: 'x',
          bodyHtml: 'x',
          searchText: 'x',
        },
      });
    await expect(opt(7)).rejects.toThrow(/mcq_position_range/);
    await expect(opt(0)).rejects.toThrow(/mcq_position_range/);
    await expect(opt(2)).rejects.toThrow(); // unique (version, position)
  });
});

describe('Completeness is checked at commit (deferred trigger)', () => {
  it('rejects an MCQ with too few options, no key, or CQ-style children', async () => {
    const q = await newQuestion('MCQ');
    await expect(prisma.questionVersion.create({ data: versionData(q.id) })).rejects.toThrow(
      /VERSION_INCOMPLETE.*2 to 6 options/,
    );
    await expect(
      prisma.$transaction(async (tx) => {
        const v = await tx.questionVersion.create({ data: versionData(q.id) });
        await tx.mcqOption.createMany({
          data: [1, 2].map((p) => ({
            id: uuidv7(),
            questionVersionId: v.id,
            position: p,
            bodySource: 'x',
            bodyHtml: 'x',
            searchText: 'x',
          })),
        });
      }),
    ).rejects.toThrow(/VERSION_INCOMPLETE.*answer key/);
    await expect(
      prisma.$transaction(async (tx) => {
        const v = await tx.questionVersion.create({
          data: versionData(q.id, 1, { mcqFormat: null }),
        });
        void v;
      }),
    ).rejects.toThrow(/VERSION_INCOMPLETE/);
    expect(await prisma.questionVersion.count()).toBe(0); // nothing half-written survives
  });

  it('rejects more than 6 options inside one transaction', async () => {
    const q = await newQuestion('MCQ');
    await expect(
      prisma.$transaction(async (tx) => {
        const v = await tx.questionVersion.create({ data: versionData(q.id) });
        const ids = [1, 2, 3, 4, 5, 6].map(() => uuidv7());
        await tx.mcqOption.createMany({
          data: ids.map((id, i) => ({
            id,
            questionVersionId: v.id,
            position: i + 1,
            bodySource: 'x',
            bodyHtml: 'x',
            searchText: 'x',
          })),
        });
        await tx.mcqAnswerKey.create({
          data: { questionVersionId: v.id, correctOptionId: ids[0] as string },
        });
        // a 7th option violates mcq_position_range at insert time already
        await tx.mcqOption.create({
          data: {
            id: uuidv7(),
            questionVersionId: v.id,
            position: 7,
            bodySource: 'x',
            bodyHtml: 'x',
            searchText: 'x',
          },
        });
      }),
    ).rejects.toThrow(/mcq_position_range/);
  });

  it('CQ: 1-4 sub-questions and defaultMarks equal to their sum', async () => {
    const q = await newQuestion('CQ');
    await expect(cqVersion(q.id, [])).rejects.toThrow(/1 to 4 sub-questions/);
    await expect(cqVersion(q.id, [1, 2, 3, 4], 9)).rejects.toThrow(/defaultMarks/);
    await expect(cqVersion(q.id, [1, 2, 3, 4, 5])).rejects.toThrow(); // 5th sub-question: duplicate label/position
    const v = await cqVersion(q.id, [1, 2, 3, 4]);
    expect(Number(v.defaultMarks)).toBe(10);
  });

  it('a CQ version cannot carry options or a stimulus; an MCQ cannot carry sub-questions', async () => {
    const q = await newQuestion('CQ');
    await expect(
      prisma.$transaction(async (tx) => {
        const v = await tx.questionVersion.create({
          data: versionData(q.id, 1, { mcqFormat: 'STANDARD', defaultMarks: '1.00' }),
        });
        await tx.cqSubQuestion.create({
          data: {
            id: uuidv7(),
            questionVersionId: v.id,
            label: 'KA',
            position: 1,
            promptSource: 'p',
            promptHtml: 'p',
            marks: '1.00',
          },
        });
      }),
    ).rejects.toThrow(/no mcqFormat or stimulus/);
    const m = await newQuestion('MCQ');
    await expect(
      prisma.$transaction(async (tx) => {
        const v = await tx.questionVersion.create({ data: versionData(m.id) });
        const id = uuidv7();
        await tx.mcqOption.createMany({
          data: [id, uuidv7()].map((x, i) => ({
            id: x,
            questionVersionId: v.id,
            position: i + 1,
            bodySource: 'x',
            bodyHtml: 'x',
            searchText: 'x',
          })),
        });
        await tx.mcqAnswerKey.create({ data: { questionVersionId: v.id, correctOptionId: id } });
        await tx.cqSubQuestion.create({
          data: {
            id: uuidv7(),
            questionVersionId: v.id,
            label: 'KA',
            position: 1,
            promptSource: 'p',
            promptHtml: 'p',
            marks: '1.00',
          },
        });
      }),
    ).rejects.toThrow(/cannot have sub-questions/);
  });
});

describe('MediaAsset', () => {
  it('the file never changes; alt text and rights note stay editable; sha256 is unique', async () => {
    const a = await prisma.mediaAsset.create({
      data: {
        id: uuidv7(),
        r2Key: `media/aa/${H}.webp`,
        sha256: H,
        mimeType: 'image/webp',
        bytes: 1000,
        createdById: authorId,
      },
    });
    await expect(
      prisma.mediaAsset.update({ where: { id: a.id }, data: { sha256: 'b'.repeat(64) } }),
    ).rejects.toThrow(/MEDIA_FILE_IMMUTABLE/);
    await expect(
      prisma.mediaAsset.update({ where: { id: a.id }, data: { r2Key: 'other' } }),
    ).rejects.toThrow(/MEDIA_FILE_IMMUTABLE/);
    await expect(
      prisma.mediaAsset.update({
        where: { id: a.id },
        data: { altTextBn: 'বিবরণ', rightsNote: 'নিজস্ব' },
      }),
    ).resolves.toBeTruthy();
    await expect(
      prisma.mediaAsset.create({
        data: {
          id: uuidv7(),
          r2Key: 'media/x',
          sha256: H,
          mimeType: 'image/webp',
          bytes: 10,
          createdById: authorId,
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.mediaAsset.create({
        data: {
          id: uuidv7(),
          r2Key: 'media/y',
          sha256: 'c'.repeat(64),
          mimeType: 'image/webp',
          bytes: 3_000_000,
          createdById: authorId,
        },
      }),
    ).rejects.toThrow(/bytes_range/);
  });
});

describe('QuestionSearch', () => {
  it('has the trigram and array indexes from DATABASE_SCHEMA §2', async () => {
    const rows = await prisma.$queryRaw<{ indexname: string; indexdef: string }[]>`
      SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'QuestionSearch'`;
    const names = rows.map((r) => r.indexname);
    for (const n of [
      'qsearch_trgm',
      'qsearch_subjects',
      'qsearch_chapters',
      'qsearch_bodies',
      'qsearch_years',
    ])
      expect(names).toContain(n);
    expect(rows.find((r) => r.indexname === 'qsearch_trgm')?.indexdef).toMatch(
      /gin_trgm_ops.*WHERE/s,
    );
  });
});
