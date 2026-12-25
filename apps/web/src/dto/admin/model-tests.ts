import { z } from 'zod';

// ADM-23 / ADM-24 / OV-42 / OV-43 (P2-S6b). Admin-only DTOs for platform Model Tests. Every response and every action
// input passes one of these `.strict()` schemas. Nothing here carries an answer key or an explanation: the editor shows
// stems' excerpts only (the question preview, ADM-08, is where staff read answers).

export const MODEL_TEST_PAGE_DEFAULT = 25;
/** PRD L.3: admin lists clamp at 100. */
export const MODEL_TEST_PAGE_MAX = 100;
/** Technical guard on one test's size (exam creation caps student exams at 100; a model test is admin-built) [LD-PENDING]. */
export const MODEL_TEST_QUESTIONS_MAX = 200;
export const PICKER_PAGE_DEFAULT = 25;
export const PICKER_PAGE_MAX = 50;

const iso = z.iso.datetime({ offset: true });
const money = z
  .number()
  .min(0)
  .max(100)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'at most two decimals');

export const examStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED']);
export type ExamStatusDTO = z.infer<typeof examStatusSchema>;

/** The settings of ADM-24 as the form submits them (minutes, ISO instants with offset; nullable = not set). */
export const modelTestSettingsSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    durationMinutes: z.number().int().min(1).max(600),
    marksPerCorrect: money.refine((n) => n > 0, 'must be positive'),
    negativeMarksPerWrong: money,
    ranked: z.boolean(),
    shuffleQuestions: z.boolean(),
    shuffleOptions: z.boolean(),
    maxAttemptsPerUser: z.number().int().min(1).max(50),
    windowStartAt: iso.nullable(),
    windowEndAt: iso.nullable(),
    resultReleaseAt: iso.nullable(),
    /** Entitlement enforcement arrives with P2-S8; the flag only shows the Premium badge until then. */
    requiredFeature: z.literal('MODEL_TEST_ACCESS').nullable(),
  })
  .strict()
  .refine((v) => v.negativeMarksPerWrong <= v.marksPerCorrect, {
    message: 'negative marks above marks per correct',
    path: ['negativeMarksPerWrong'],
  })
  .refine(
    (v) =>
      v.windowStartAt === null ||
      v.windowEndAt === null ||
      Date.parse(v.windowStartAt) < Date.parse(v.windowEndAt),
    { message: 'window ends before it starts', path: ['windowEndAt'] },
  );
export type ModelTestSettingsDTO = z.infer<typeof modelTestSettingsSchema>;

export const createModelTestInput = z.object({ title: z.string().trim().min(1).max(160) }).strict();
export const updateModelTestInput = z
  .object({ examId: z.uuid(), settings: modelTestSettingsSchema })
  .strict();
export const examIdInput = z.object({ examId: z.uuid() }).strict();
export const addQuestionsInput = z
  .object({
    examId: z.uuid(),
    publicCodes: z
      .array(z.string().regex(/^[0-9A-Z]{7}$/))
      .min(1)
      .max(PICKER_PAGE_MAX),
  })
  .strict();
export const questionRefInput = z
  .object({ examId: z.uuid(), publicCode: z.string().regex(/^[0-9A-Z]{7}$/) })
  .strict();
export const moveQuestionInput = questionRefInput
  .extend({ direction: z.enum(['up', 'down']) })
  .strict();

export const pickerQueryInput = z
  .object({
    examId: z.uuid(),
    q: z.string().trim().max(120).optional(),
    subject: z.string().max(64).optional(),
    paperId: z.uuid().optional(),
    chapterId: z.uuid().optional(),
    topicId: z.uuid().optional(),
    /** `any` (default), `only` (just exam-only questions) or `exclude` (just public questions). */
    scope: z.enum(['any', 'only', 'exclude']).default('any'),
    cursor: z.uuid().optional(),
    limit: z.number().int().min(1).max(PICKER_PAGE_MAX).optional(),
  })
  .strict();
export type PickerQueryInput = z.infer<typeof pickerQueryInput>;

export const modelTestRowSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    status: examStatusSchema,
    windowStartAt: iso.nullable(),
    windowEndAt: iso.nullable(),
    ranked: z.boolean(),
    premium: z.boolean(),
    questionCount: z.number().int().nonnegative(),
    attemptCount: z.number().int().nonnegative(),
  })
  .strict();
export type ModelTestRowDTO = z.infer<typeof modelTestRowSchema>;

export const modelTestListSchema = z
  .object({
    items: z.array(modelTestRowSchema).max(MODEL_TEST_PAGE_MAX),
    nextCursor: z.uuid().nullable(),
  })
  .strict();
export type ModelTestListDTO = z.infer<typeof modelTestListSchema>;

export const editorQuestionSchema = z
  .object({
    position: z.number().int().positive(),
    publicCode: z.string(),
    excerpt: z.string(),
    examOnly: z.boolean(),
    stimulusGroupId: z.uuid().nullable(),
    stimulusOrder: z.number().int().nullable(),
    chapterLabel: z.string().nullable(),
    /** The version number pinned now, and whether a newer one is current (G.1 warning; re-pinned on publish). */
    pinnedVersionNo: z.number().int().positive(),
    outdated: z.boolean(),
    /** False when the question stopped being exam-eligible (hidden, archived, ...): publishing would be refused. */
    eligible: z.boolean(),
  })
  .strict();
export type EditorQuestionDTO = z.infer<typeof editorQuestionSchema>;

export const modelTestEditorSchema = z
  .object({
    id: z.uuid(),
    status: examStatusSchema,
    settings: modelTestSettingsSchema,
    questions: z.array(editorQuestionSchema).max(MODEL_TEST_QUESTIONS_MAX),
    attemptCount: z.number().int().nonnegative(),
  })
  .strict();
export type ModelTestEditorDTO = z.infer<typeof modelTestEditorSchema>;

export const pickerItemSchema = z
  .object({
    publicCode: z.string(),
    excerpt: z.string(),
    examOnly: z.boolean(),
    chapterLabel: z.string().nullable(),
    /** Passage block: the whole block is added together; `blockSize` is how many questions it holds. */
    stimulusGroupId: z.uuid().nullable(),
    blockSize: z.number().int().positive(),
    alreadyAdded: z.boolean(),
  })
  .strict();
export type PickerItemDTO = z.infer<typeof pickerItemSchema>;

export const pickerPageSchema = z
  .object({
    items: z.array(pickerItemSchema).max(PICKER_PAGE_MAX),
    nextCursor: z.uuid().nullable(),
  })
  .strict();
export type PickerPageDTO = z.infer<typeof pickerPageSchema>;

export const pickerFiltersSchema = z
  .object({
    subjects: z.array(z.object({ code: z.string(), nameBn: z.string() }).strict()),
    papers: z.array(
      z.object({ id: z.uuid(), subjectCode: z.string(), nameBn: z.string() }).strict(),
    ),
    chapters: z.array(z.object({ id: z.uuid(), paperId: z.uuid(), nameBn: z.string() }).strict()),
    topics: z.array(z.object({ id: z.uuid(), chapterId: z.uuid(), nameBn: z.string() }).strict()),
  })
  .strict();
export type PickerFiltersDTO = z.infer<typeof pickerFiltersSchema>;

export type ModelTestError =
  | 'forbidden'
  | 'not_found'
  | 'invalid'
  | 'not_draft'
  | 'bad_transition'
  | 'no_questions'
  | 'bad_window'
  | 'ineligible'
  | 'block_incomplete'
  | 'too_many';

export type ModelTestResult<T = Record<never, never>> =
  | ({ ok: true } & T)
  | {
      ok: false;
      error: ModelTestError;
      /** Public codes behind `ineligible` / `block_incomplete`, so the form can name them. */
      codes?: string[];
    };
