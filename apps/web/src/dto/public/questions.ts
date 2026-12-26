import type { Prisma } from '@hsc/db';
import { z } from 'zod';

// Public question DTOs (PRD K.7, L.1, L.2). Everything here is reachable by guests and rendered into
// SSR/ISR HTML, so NOTHING answer-bearing may be selected: no answer key, explanation, option note or CQ
// answer, and no `isCorrect`-style flag. The selects below name every column explicitly; an answer-bearing
// relation cannot slip in through an `include`. The response schemas are `.strict()`, so a field that does
// leak through a select fails validation instead of reaching the page. The reveal DTO (dto/student/reveal.ts)
// is the only place answers are read.

export const PUBLIC_CODE_PATTERN = /^Q[0-9A-HJKMNP-TV-Z]{6}$/;
export const publicCodeInput = z
  .object({ publicCode: z.string().regex(PUBLIC_CODE_PATTERN) })
  .strict();

/**
 * PRD D.3.1 "publicly visible". Every public query spreads this into its `where`. `currentVersionId` must
 * be set so a question never shows without content.
 */
export const PUBLIC_QUESTION_WHERE = {
  status: 'PUBLISHED',
  isSample: false,
  examOnly: false,
  ownerTeacherId: null,
  currentVersionId: { not: null },
} as const satisfies Prisma.QuestionWhereInput;

const language = z.enum(['BN', 'EN']);

export const stimulusSchema = z
  .object({ id: z.uuid(), titleBn: z.string().nullable(), bodyHtml: z.string() })
  .strict();

export const publicOptionSchema = z
  .object({ position: z.number().int().positive(), bodyHtml: z.string() })
  .strict();

export const publicSubQuestionSchema = z
  .object({
    label: z.enum(['KA', 'KHA', 'GA', 'GHA']),
    position: z.number().int().positive(),
    promptHtml: z.string(),
    marks: z.number().nonnegative(),
  })
  .strict();

export const publicQuestionSchema = z
  .object({
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN),
    type: z.enum(['MCQ', 'CQ']),
    language,
    versionNo: z.number().int().positive(),
    stemHtml: z.string(),
    mcqFormat: z.enum(['STANDARD', 'MULTIPLE_COMPLETION']).nullable(),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).nullable(),
    marks: z.number().nonnegative(),
    stimulus: stimulusSchema.nullable(),
    stimulusOrder: z.number().int().nullable(),
    options: z.array(publicOptionSchema).max(8),
    subQuestions: z.array(publicSubQuestionSchema).max(4),
  })
  .strict();
export type PublicQuestionDTO = z.infer<typeof publicQuestionSchema>;

/** The question columns a public view needs. Relations carry only content the student sees before answering. */
export const publicQuestionSelect = {
  publicCode: true,
  type: true,
  stimulusOrder: true,
  currentVersion: {
    select: {
      versionNo: true,
      language: true,
      stemHtml: true,
      mcqFormat: true,
      difficulty: true,
      defaultMarks: true,
      // The immutable snapshot this version renders with (PRD D.3.2), not Question.stimulusGroupId.
      stimulusGroup: { select: { id: true, titleBn: true, bodyHtml: true } },
      options: {
        select: { position: true, bodyHtml: true },
        orderBy: { position: 'asc' },
      },
      subQuestions: {
        select: { label: true, position: true, promptHtml: true, marks: true },
        orderBy: { position: 'asc' },
      },
    },
  },
} as const satisfies Prisma.QuestionSelect;

export type PublicQuestionRow = Prisma.QuestionGetPayload<{ select: typeof publicQuestionSelect }>;

/** Null when the row has no current version (never publicly visible). */
export function toPublicQuestionDTO(row: PublicQuestionRow): PublicQuestionDTO | null {
  const v = row.currentVersion;
  if (!v) return null;
  return publicQuestionSchema.parse({
    publicCode: row.publicCode,
    type: row.type,
    language: v.language,
    versionNo: v.versionNo,
    stemHtml: v.stemHtml,
    mcqFormat: v.mcqFormat,
    difficulty: v.difficulty,
    marks: Number(v.defaultMarks),
    stimulus: v.stimulusGroup,
    stimulusOrder: row.stimulusOrder,
    options: v.options.map((o) => ({ position: o.position, bodyHtml: o.bodyHtml })),
    subQuestions: v.subQuestions.map((s) => ({
      label: s.label,
      position: s.position,
      promptHtml: s.promptHtml,
      marks: Number(s.marks),
    })),
  });
}

// ───────── "Appeared in" ─────────

export const appearanceSchema = z
  .object({
    bodySlug: z.string(),
    bodyNameBn: z.string(),
    isAllBoards: z.boolean(),
    year: z.number().int(),
    subjectSlug: z.string(),
    subjectNameBn: z.string(),
    paperSlug: z.string(),
    paperNameBn: z.string().nullable(),
    section: z.enum(['MCQ', 'CQ', 'COMBINED']),
    questionNumberLabel: z.string(),
    marks: z.number().nonnegative().nullable(),
  })
  .strict();
export type AppearanceDTO = z.infer<typeof appearanceSchema>;

export const appearanceSelect = {
  questionNumberLabel: true,
  marks: true,
  examSource: {
    select: {
      examYear: true,
      section: true,
      examBody: { select: { slug: true, code: true, nameBn: true } },
      subject: { select: { slug: true, nameBn: true } },
      paper: { select: { slug: true, paperNo: true, nameBn: true } },
    },
  },
} as const satisfies Prisma.QuestionAppearanceSelect;

type AppearanceRow = Prisma.QuestionAppearanceGetPayload<{ select: typeof appearanceSelect }>;

/** A one-paper subject (paperNo 0, or no paper) uses the slug `single` in URLs (PRD K.7). */
export const SINGLE_PAPER_SLUG = 'single';

export function toAppearanceDTO(a: AppearanceRow): AppearanceDTO {
  const s = a.examSource;
  return appearanceSchema.parse({
    bodySlug: s.examBody.slug,
    bodyNameBn: s.examBody.nameBn,
    isAllBoards: s.examBody.code === 'ALL_BOARDS',
    year: s.examYear,
    subjectSlug: s.subject.slug,
    subjectNameBn: s.subject.nameBn,
    paperSlug: !s.paper || s.paper.paperNo === 0 ? SINGLE_PAPER_SLUG : s.paper.slug,
    paperNameBn: s.paper?.nameBn ?? null,
    section: s.section,
    questionNumberLabel: a.questionNumberLabel,
    marks: a.marks === null ? null : Number(a.marks),
  });
}

// ───────── Variations (PRD C.4, D.4.1) ─────────

/**
 * Another published member of the question's family: its code, type, how it differs, and a plain-text stem lead.
 * Shown only when the family has two or more published members; MCQ and CQ members are grouped apart by the UI.
 * Carries no answer (members with different correct answers are allowed; their keys stay behind the APIs).
 */
export const variationSchema = z
  .object({
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN),
    type: z.enum(['MCQ', 'CQ']),
    variantType: z.enum([
      'EXACT_REPEAT',
      'REWORDED',
      'OPTIONS_CHANGED',
      'NUMBERS_CHANGED',
      'CONCEPT_SAME',
    ]),
    excerpt: z.string().max(200),
  })
  .strict();
export type VariationDTO = z.infer<typeof variationSchema>;
export const VARIATIONS_MAX = 30;

// ───────── Single question page (/q/[publicCode]) ─────────

export const stimulusSiblingSchema = z
  .object({ publicCode: z.string().regex(PUBLIC_CODE_PATTERN), stimulusOrder: z.number().int() })
  .strict();

export const breadcrumbSchema = z
  .object({
    subjectSlug: z.string(),
    subjectNameBn: z.string(),
    paperSlug: z.string(),
    paperNameBn: z.string(),
    chapterSlug: z.string(),
    chapterNameBn: z.string(),
  })
  .strict();

export const questionPageSchema = z
  .object({
    question: publicQuestionSchema,
    appearances: z.array(appearanceSchema).max(100),
    /** Other publicly visible questions of the same passage, in `stimulusOrder`. */
    stimulusSiblings: z.array(stimulusSiblingSchema).max(20),
    chapter: breadcrumbSchema.nullable(),
    /** Other published family members (empty = no Variations tab). */
    variations: z.array(variationSchema).max(VARIATIONS_MAX),
  })
  .strict();
export type QuestionPageDTO = z.infer<typeof questionPageSchema>;

/** The question page's side column ("কোথায় এসেছে", the rest of the passage, variations): a strict subset. */
export const questionAsideSchema = z
  .object({
    publicCode: z.string().regex(PUBLIC_CODE_PATTERN),
    stimulusOrder: z.number().int().nullable(),
    appearances: z.array(appearanceSchema).max(100),
    stimulusSiblings: z.array(stimulusSiblingSchema).max(20),
    variations: z.array(variationSchema).max(VARIATIONS_MAX),
  })
  .strict();
export type QuestionAsideDTO = z.infer<typeof questionAsideSchema>;

/**
 * Everything the question page hands to its client components (PRD K.7, N.7). One function, two strict schemas:
 * this is the boundary of what is serialized into the page, and the leak tests check exactly this.
 */
export function toQuestionIslandProps(page: QuestionPageDTO): {
  screen: QuestionPageDTO;
  aside: QuestionAsideDTO;
} {
  return {
    screen: questionPageSchema.parse(page),
    aside: questionAsideSchema.parse({
      publicCode: page.question.publicCode,
      stimulusOrder: page.question.stimulusOrder,
      appearances: page.appearances,
      stimulusSiblings: page.stimulusSiblings,
      variations: page.variations,
    }),
  };
}

// ───────── Browse lists ─────────

const countSchema = z.number().int().nonnegative();
const nodeBase = { slug: z.string(), nameBn: z.string(), nameEn: z.string() };

export const boardSchema = z.object({ ...nodeBase }).strict();
export const boardListSchema = z.object({ items: z.array(boardSchema).max(50) }).strict();

// Board Questions flow (PRD C.3, PUB-02…PUB-06). Names, slugs and counts only.

const sectionEnum = z.enum(['MCQ', 'CQ', 'COMBINED']);
export type BoardSection = z.infer<typeof sectionEnum>;

export const boardBodySchema = z.object({ ...nodeBase, isAllBoards: z.boolean() }).strict();
export type BoardBodyDTO = z.infer<typeof boardBodySchema>;

/** PUB-02: every active education board, with or without published papers (PUB-03 says so honestly). */
export const boardChooserSchema = z.object({ items: z.array(boardBodySchema).max(50) }).strict();
export type BoardChooserDTO = z.infer<typeof boardChooserSchema>;

/** PUB-03: years, newest first; a paper = one (subject, paper) with published questions, MCQ and CQ together. */
export const boardYearsSchema = z
  .object({
    body: boardBodySchema,
    items: z
      .array(z.object({ year: z.number().int(), paperCount: countSchema.min(1) }).strict())
      .max(60),
  })
  .strict();
export type BoardYearsDTO = z.infer<typeof boardYearsSchema>;

/** PUB-04: subjects with at least one published paper for the board and year. */
export const boardSubjectsSchema = z
  .object({
    body: boardBodySchema,
    year: z.number().int(),
    items: z.array(z.object({ ...nodeBase, paperCount: countSchema.min(1) }).strict()).max(100),
  })
  .strict();
export type BoardSubjectsDTO = z.infer<typeof boardSubjectsSchema>;

export const sectionCountSchema = z.object({ section: sectionEnum, count: countSchema }).strict();

/** PUB-05: every active paper of the subject; one with no published section is listed as not added yet. */
export const boardPapersSchema = z
  .object({
    body: boardBodySchema,
    year: z.number().int(),
    subject: z.object({ slug: z.string(), nameBn: z.string() }).strict(),
    items: z
      .array(
        z
          .object({
            slug: z.string(),
            nameBn: z.string(),
            /** A one-paper subject (slug `single`, PRD K.7): shown by the subject's name, never "একক পত্র". */
            isSingle: z.boolean(),
            sections: z.array(sectionCountSchema).max(3),
          })
          .strict(),
      )
      .max(20),
  })
  .strict();
export type BoardPapersDTO = z.infer<typeof boardPapersSchema>;

export const cursorOut = z.string().max(120).nullable();

export const paperQuestionItemSchema = z
  .object({
    questionNumberLabel: z.string(),
    sortKey: z.number().int(),
    marks: z.number().nonnegative().nullable(),
    question: publicQuestionSchema,
    /** "কোথায় এসেছে" for this question (PRD K.7: in the paper page HTML; carries no answer). */
    appearances: z.array(appearanceSchema).max(100),
  })
  .strict();
export type PaperQuestionItemDTO = z.infer<typeof paperQuestionItemSchema>;

export const boardPaperPageSchema = z
  .object({
    body: boardBodySchema,
    year: z.number().int(),
    subject: z.object({ slug: z.string(), nameBn: z.string() }).strict(),
    paper: z.object({ slug: z.string(), nameBn: z.string(), isSingle: z.boolean() }).strict(),
    section: sectionEnum,
    /** Every published section of this paper, for the MCQ/CQ tabs. */
    sections: z.array(sectionCountSchema).min(1).max(3),
    /** "23 of 25 questions available" (PRD C.3): examOnly and unpublished appearances are not counted. */
    availableCount: countSchema,
    expectedCount: countSchema.nullable(),
    items: z.array(paperQuestionItemSchema).max(60),
    nextCursor: cursorOut,
  })
  .strict();
export type BoardPaperPageDTO = z.infer<typeof boardPaperPageSchema>;

/** Everything the paper page hands to client components (PRD K.7, N.7): the strict page schema is the boundary. */
export function toBoardPaperIslandProps(page: BoardPaperPageDTO): BoardPaperPageDTO {
  return boardPaperPageSchema.parse(page);
}

/** "আরও দেখাও" (PRD L.3): the next page of the same paper, from GET /api/board/…; a strict subset of the page. */
export const boardPaperMoreSchema = z
  .object({ items: z.array(paperQuestionItemSchema).max(60), nextCursor: cursorOut })
  .strict();
export type BoardPaperMoreDTO = z.infer<typeof boardPaperMoreSchema>;

export const hscSubjectSchema = z.object({ ...nodeBase, questionCount: countSchema }).strict();
export const hscSubjectListSchema = z
  .object({ items: z.array(hscSubjectSchema).max(100) })
  .strict();

export const hscPaperSchema = z
  .object({ slug: z.string(), nameBn: z.string(), nameEn: z.string(), questionCount: countSchema })
  .strict();
export const hscPaperListSchema = z
  .object({
    subject: z.object({ slug: z.string(), nameBn: z.string() }).strict(),
    items: z.array(hscPaperSchema).max(10),
  })
  .strict();

export const hscChapterSchema = z
  .object({
    slug: z.string(),
    chapterNo: z.number().int(),
    nameBn: z.string(),
    nameEn: z.string(),
    questionCount: countSchema,
  })
  .strict();
export const hscChapterListSchema = z
  .object({
    subject: z.object({ slug: z.string(), nameBn: z.string() }).strict(),
    paper: z.object({ slug: z.string(), nameBn: z.string() }).strict(),
    items: z.array(hscChapterSchema).max(60),
  })
  .strict();

export const hscTopicSchema = z
  .object({ slug: z.string(), nameBn: z.string(), nameEn: z.string(), questionCount: countSchema })
  .strict();
export const hscTopicListSchema = z
  .object({
    subject: z.object({ slug: z.string(), nameBn: z.string() }).strict(),
    paper: z.object({ slug: z.string(), nameBn: z.string() }).strict(),
    chapter: z
      .object({ slug: z.string(), nameBn: z.string(), questionCount: countSchema })
      .strict(),
    items: z.array(hscTopicSchema).max(100),
  })
  .strict();

/**
 * The free-preview wall of a chapter or topic list (P2-S10a): how many questions of this list are Premium-only and the
 * cursor a Premium student resumes from. Counts and a question id only: nothing answer-bearing.
 */
export const lockedSchema = z
  .object({
    remaining: z.number().int().positive().max(100_000),
    resumeCursor: z.string().max(120),
  })
  .strict();
export type LockedDTO = z.infer<typeof lockedSchema>;

export const chapterQuestionPageSchema = z
  .object({
    items: z.array(publicQuestionSchema).max(60),
    nextCursor: cursorOut,
    locked: lockedSchema.nullable().optional(),
  })
  .strict();
export type ChapterQuestionPageDTO = z.infer<typeof chapterQuestionPageSchema>;

const hscNodeRef = z.object({ slug: z.string(), nameBn: z.string() }).strict();

/**
 * PUB-11 chapter page and PUB-12 topic page (PRD K.7: title, description, count, first 10 stems): the topic chips,
 * the selected topic (PUB-12) and the first page of public questions. Strict, so nothing answer-bearing can pass.
 */
export const hscChapterPageSchema = z
  .object({
    subject: hscNodeRef,
    paper: hscNodeRef,
    chapter: z
      .object({ slug: z.string(), nameBn: z.string(), questionCount: countSchema })
      .strict(),
    topics: z.array(hscTopicSchema).max(100),
    topic: hscTopicSchema.nullable(),
    items: z.array(publicQuestionSchema).max(60),
    nextCursor: cursorOut,
    locked: lockedSchema.nullable().optional(),
  })
  .strict();
export type HscChapterPageDTO = z.infer<typeof hscChapterPageSchema>;
export type HscSubjectListDTO = z.infer<typeof hscSubjectListSchema>;
export type HscPaperListDTO = z.infer<typeof hscPaperListSchema>;
export type HscChapterListDTO = z.infer<typeof hscChapterListSchema>;

/** Everything the chapter/topic page hands to client components (N.7): the strict page schema is the boundary. */
export function toHscChapterIslandProps(page: HscChapterPageDTO): HscChapterPageDTO {
  return hscChapterPageSchema.parse(page);
}
