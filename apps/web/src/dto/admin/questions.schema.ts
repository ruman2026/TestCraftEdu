import { z } from 'zod';

// Strict response schemas for the question screens (CLAUDE.md: Zod `.strict()` on every response). An extra
// field, such as a Prisma relation that slipped through a select, fails here instead of reaching the page.
const triage = z.enum(['GREEN', 'YELLOW', 'RED', 'NOT_RUN']);
const status = z.enum(['DRAFT', 'PUBLISHED', 'HIDDEN_PENDING_REVIEW', 'ARCHIVED']);

export const questionListItemSchema = z
  .object({
    publicCode: z.string().regex(/^Q[0-9A-HJKMNP-TV-Z]{6}$/),
    type: z.enum(['MCQ', 'CQ']),
    status,
    isSample: z.boolean(),
    examOnly: z.boolean(),
    stemExcerpt: z.string().max(200),
    language: z.enum(['BN', 'EN']),
    triage,
    versionNo: z.number().int().positive(),
    mappingCount: z.number().int().nonnegative(),
    chapterLabel: z.string().nullable(),
  })
  .strict();

export const questionListSchema = z
  .object({ items: z.array(questionListItemSchema).max(100), nextCursor: z.uuid().nullable() })
  .strict();

const origin = z.enum(['HUMAN', 'AI_DRAFTED', 'AI_DRAFTED_HUMAN_EDITED']);

export const questionPreviewSchema = z
  .object({
    publicCode: z.string(),
    type: z.enum(['MCQ', 'CQ']),
    status,
    language: z.enum(['BN', 'EN']),
    isSample: z.boolean(),
    examOnly: z.boolean(),
    verification: z.enum(['UNVERIFIED', 'AI_TRIAGED', 'HUMAN_CHECKED', 'VERIFIED']),
    versionNo: z.number().int().positive(),
    currentVersionNo: z.number().int().positive(),
    printedVersionNos: z.array(z.number().int().positive()),
    triage,
    triageCodes: z.array(z.string()),
    mcqFormat: z.enum(['STANDARD', 'MULTIPLE_COMPLETION']).nullable(),
    defaultMarks: z.number(),
    stemHtml: z.string(),
    options: z.array(
      z
        .object({
          position: z.number().int(),
          html: z.string(),
          isCorrect: z.boolean(),
          noteHtml: z.string().nullable(),
        })
        .strict(),
    ),
    explanation: z
      .object({
        conceptHtml: z.string().nullable(),
        reasoningHtml: z.string().nullable(),
        misconceptionHtml: z.string().nullable(),
        origin,
      })
      .strict()
      .nullable(),
    subQuestions: z.array(
      z
        .object({
          label: z.enum(['KA', 'KHA', 'GA', 'GHA']),
          promptHtml: z.string(),
          marks: z.number(),
          cognitiveLevel: z
            .enum(['KNOWLEDGE', 'COMPREHENSION', 'APPLICATION', 'HIGHER_ABILITY'])
            .nullable(),
          answerHtml: z.string().nullable(),
        })
        .strict(),
    ),
    stimulus: z
      .object({
        titleBn: z.string().nullable(),
        bodyHtml: z.string(),
        order: z.number().int(),
        members: z.array(z.object({ publicCode: z.string(), order: z.number().int() }).strict()),
      })
      .strict()
      .nullable(),
    versions: z.array(
      z
        .object({
          versionNo: z.number().int(),
          changeKind: z.string(),
          changeNote: z.string().nullable(),
          createdAt: z.string(),
          triage,
          isCurrent: z.boolean(),
        })
        .strict(),
    ),
    mappings: z.array(
      z
        .object({
          subjectNameBn: z.string(),
          paperNameBn: z.string(),
          chapterNameBn: z.string(),
          topicNameBn: z.string().nullable(),
          isPrimary: z.boolean(),
          source: z.enum(['IMPORT', 'EDITOR', 'AI_SUGGESTED_ACCEPTED']),
        })
        .strict(),
    ),
    appearances: z.array(
      z
        .object({
          bodyNameBn: z.string(),
          examKind: z.string(),
          year: z.number().int(),
          section: z.enum(['MCQ', 'CQ', 'COMBINED']),
          questionNumberLabel: z.string(),
          printedVersionNo: z.number().int(),
          isAllBoards: z.boolean(),
          syllabusVariantNameBn: z.string().nullable(),
          citation: z.string().nullable(),
        })
        .strict(),
    ),
    family: z
      .object({
        familyKey: z.string(),
        variantType: z.string(),
        members: z.array(z.object({ publicCode: z.string(), isThis: z.boolean() }).strict()),
      })
      .strict()
      .nullable(),
    rights: z
      .object({
        status: z.string(),
        sourceType: z.string().nullable(),
        sourceNote: z.string().nullable(),
      })
      .strict(),
  })
  .strict();

/** URL query of ADM-07. `needs=1` is the "অধ্যায় নেই" filter. Unknown values fall back to "no filter". */
export const questionListQuerySchema = z.object({
  cursor: z.uuid().optional().catch(undefined),
  subject: z
    .string()
    .regex(/^[A-Z0-9_]{2,12}$/)
    .optional()
    .catch(undefined),
  paper: z.uuid().optional().catch(undefined),
  chapter: z.uuid().optional().catch(undefined),
  needs: z.enum(['1']).optional().catch(undefined),
  topic: z.uuid().optional().catch(undefined),
  triage: triage.optional().catch(undefined),
  type: z.enum(['MCQ', 'CQ']).optional().catch(undefined),
  status: status.optional().catch(undefined),
  /** `examonly=1` shows only exam-only questions, `examonly=0` hides them. */
  examonly: z.enum(['0', '1']).optional().catch(undefined),
  rights: z
    .enum([
      'UNKNOWN',
      'ORIGINAL',
      'OFFICIAL_EXAM_PAPER',
      'LICENSED',
      'TEACHER_OWNED',
      'THIRD_PARTY_UNLICENSED',
    ])
    .optional()
    .catch(undefined),
});

/** ADM-08 `?v=N`: view an older version. Anything that is not a positive integer means the current one. */
export const versionParam = z.coerce
  .number()
  .int()
  .positive()
  .max(100_000)
  .optional()
  .catch(undefined);

/**
 * ADM-08 route segment: `Q` + 6 Crockford Base32 characters. Anything else, including the reserved `new`
 * (ADM-10, P2-S9), is a 404 here and can never be generated as a public code (UI_PAGE_INVENTORY §D.2).
 */
export const publicCodeParam = z.string().regex(/^Q[0-9A-HJKMNP-TV-Z]{6}$/);
export const RESERVED_QUESTION_SEGMENTS = ['new'] as const;
