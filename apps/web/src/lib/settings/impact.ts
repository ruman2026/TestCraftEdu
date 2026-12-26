import type { Prisma, PrismaClient } from '@hsc/db';
import type { VerificationKey } from './registry';

// What each PRD J.11 verification switch would block, as one set of `Question` predicates. ADM-01 ("without explanation")
// and OV-29 ("N published questions would be held by this rule") both read THESE, so the two numbers can never disagree.
// Counting only: turning a switch on never unpublishes anything (J.11).

type Db = PrismaClient | Prisma.TransactionClient;

/** The "live catalogue": not a teacher's private question and not sample data (the dashboard's `live`). */
export const LIVE_QUESTION = {
  ownerTeacherId: null,
  isSample: false,
} as const satisfies Prisma.QuestionWhereInput;

/** A published MCQ whose live version has no explanation row at all (a missing tier-1 explanation). */
export const FAILS_EXPLANATION = {
  type: 'MCQ',
  status: 'PUBLISHED',
  currentVersion: { is: { explanation: { is: null } } },
} as const satisfies Prisma.QuestionWhereInput;

/** A published question with no chapter or topic mapping. */
export const FAILS_CHAPTER_MAPPING = {
  status: 'PUBLISHED',
  mappings: { none: {} },
} as const satisfies Prisma.QuestionWhereInput;

/** A published question nobody has checked: neither a human check nor full verification (PRD D.3.1 `verificationStatus`). */
export const FAILS_HUMAN_CHECK = {
  status: 'PUBLISHED',
  verificationStatus: { in: ['UNVERIFIED', 'AI_TRIAGED'] },
} as const satisfies Prisma.QuestionWhereInput;

const RULES: Record<
  Exclude<VerificationKey, 'requireReviewBeforePublish'>,
  Prisma.QuestionWhereInput
> = {
  requireExplanationToPublish: FAILS_EXPLANATION,
  requireChapterMappingToPublish: FAILS_CHAPTER_MAPPING,
  requireHumanCheckToPublish: FAILS_HUMAN_CHECK,
};

/**
 * How many currently published questions would fail the rule. `null` for `requireReviewBeforePublish`: Phase 4 has no
 * review state to count, so the switch is locked and has no impact figure.
 */
export async function verificationImpact(db: Db, key: VerificationKey): Promise<number | null> {
  if (key === 'requireReviewBeforePublish') return null;
  return db.question.count({ where: { ...LIVE_QUESTION, ...RULES[key] } });
}
