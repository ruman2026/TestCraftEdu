import type { Prisma, PrismaClient } from '@hsc/db';
import { ENFORCED_KEYS, settingSchema, type EnforcedKey } from './registry';

// PRD J.11: with a verification switch ON, a question that fails it is not published. ONE check for every publish path
// (create-and-publish, publish a version, restore, bulk publish). It reads the switches inside the caller's transaction
// and looks at the version that is about to go live, so a switch turned on a moment ago is honoured. It never
// unpublishes anything: only a question that is going live is checked. `requireHumanCheckToPublish` and
// `requireReviewBeforePublish` are locked off (see the registry), so they have nothing to enforce.

type Db = PrismaClient | Prisma.TransactionClient;

/** Thrown inside a transaction that must roll back whole (create-and-publish writes several rows before it knows). */
export class PublishBlocked extends Error {
  constructor(public readonly key: EnforcedKey) {
    super(`publish blocked by ${key}`);
    this.name = 'PublishBlocked';
  }
}

/** The enforced switches that are ON right now. A missing or invalid stored value is OFF (the default). */
export async function readPublishGate(db: Db): Promise<ReadonlySet<EnforcedKey>> {
  const rows = await db.appSetting.findMany({
    where: { key: { in: [...ENFORCED_KEYS] } },
    select: { key: true, value: true },
  });
  const on = new Set<EnforcedKey>();
  for (const r of rows) {
    const key = ENFORCED_KEYS.find((k) => k === r.key);
    if (key && settingSchema(key).safeParse(r.value).data === true) on.add(key);
  }
  return on;
}

/** The first enabled switch that `versionId` of `questionId` fails, or null when it may go live. */
export async function publishBlockedBy(
  db: Db,
  gate: ReadonlySet<EnforcedKey>,
  questionId: string,
  versionId: string,
): Promise<EnforcedKey | null> {
  if (gate.size === 0) return null;
  if (gate.has('requireExplanationToPublish')) {
    // An MCQ's explanation belongs to the version being published (a CQ has no tier-1 explanation to require).
    const missing = await db.questionVersion.count({
      where: { id: versionId, question: { type: 'MCQ' }, explanation: { is: null } },
    });
    if (missing > 0) return 'requireExplanationToPublish';
  }
  if (gate.has('requireChapterMappingToPublish')) {
    const unmapped = await db.question.count({ where: { id: questionId, mappings: { none: {} } } });
    if (unmapped > 0) return 'requireChapterMappingToPublish';
  }
  return null;
}
