import type { Prisma, PrismaClient } from '@hsc/db';
import { questionListSchema, questionPreviewSchema } from '@/dto/admin/questions.schema';
import type {
  FilterOptionsDTO,
  QuestionListDTO,
  QuestionListFilters,
  QuestionListItemDTO,
  QuestionPreviewDTO,
} from '@/dto/admin/questions';
import { stemExcerpt } from './excerpt';

// Read side of ADM-07 / ADM-08 (P1-S8). Admin only: the caller authorizes with `question.edit` BEFORE calling
// (requirePageAccess). Every query lists its columns; teacher-private questions are never read here, and
// the answer-bearing tables are touched only by `loadQuestionPreview`, one question at a time.

export const LIST_PAGE_DEFAULT = 50;
/** PRD L.3: admin lists clamp at 100. */
export const LIST_PAGE_MAX = 100;
// Shared with the public page descriptions (lib/questions/excerpt.ts); re-exported for existing imports.
export { stemExcerpt };

const LIST_SELECT = {
  id: true,
  publicCode: true,
  type: true,
  status: true,
  isSample: true,
  examOnly: true,
  currentVersion: {
    select: { versionNo: true, language: true, stemSource: true, aiTriage: true },
  },
  mappings: {
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    take: 1,
    select: {
      chapter: {
        select: {
          nameBn: true,
          paper: { select: { nameBn: true, subject: { select: { nameBn: true } } } },
        },
      },
    },
  },
  _count: { select: { mappings: true } },
} satisfies Prisma.QuestionSelect;

type ListRow = Prisma.QuestionGetPayload<{ select: typeof LIST_SELECT }>;

function toListItem(q: ListRow): QuestionListItemDTO | null {
  const v = q.currentVersion;
  if (!v) return null;
  const m = q.mappings[0];
  return {
    publicCode: q.publicCode,
    type: q.type,
    status: q.status,
    isSample: q.isSample,
    examOnly: q.examOnly,
    stemExcerpt: stemExcerpt(v.stemSource),
    language: v.language,
    triage: v.aiTriage,
    versionNo: v.versionNo,
    mappingCount: q._count.mappings,
    chapterLabel: m
      ? `${m.chapter.paper.subject.nameBn} · ${m.chapter.paper.nameBn} · ${m.chapter.nameBn}`
      : null,
  };
}

function whereOf(f: QuestionListFilters): Prisma.QuestionWhereInput {
  const and: Prisma.QuestionWhereInput[] = [
    { ownerTeacherId: null, currentVersionId: { not: null } },
  ];
  if (f.type) and.push({ type: f.type });
  if (f.status) and.push({ status: f.status });
  if (f.examOnly !== undefined) and.push({ examOnly: f.examOnly });
  if (f.rights) and.push({ rightsStatus: f.rights });
  if (f.scopeSubjectIds && f.scopeSubjectIds.length > 0)
    and.push({
      OR: [
        { mappings: { none: {} } },
        { mappings: { some: { chapter: { paper: { subjectId: { in: f.scopeSubjectIds } } } } } },
      ],
    });
  if (f.triage) and.push({ currentVersion: { is: { aiTriage: f.triage } } });
  if (f.needsChapter) and.push({ mappings: { none: {} } });
  else if (f.topicId) and.push({ mappings: { some: { topicId: f.topicId } } });
  else if (f.chapterId) and.push({ mappings: { some: { chapterId: f.chapterId } } });
  else if (f.paperId) and.push({ mappings: { some: { chapter: { paperId: f.paperId } } } });
  else if (f.subject)
    and.push({ mappings: { some: { chapter: { paper: { subject: { code: f.subject } } } } } });
  return { AND: and };
}

/**
 * Keyset pagination on `id` (UUIDv7, so time-ordered = import order), oldest first so a reviewer walks the
 * file in order. No OFFSET (PRD L.3). The page size is clamped to 100.
 */
export async function loadQuestionList(
  prisma: PrismaClient,
  filters: QuestionListFilters,
  opts: { cursor?: string; limit?: number } = {},
): Promise<QuestionListDTO> {
  const limit = Math.min(Math.max(opts.limit ?? LIST_PAGE_DEFAULT, 1), LIST_PAGE_MAX);
  const rows = await prisma.question.findMany({
    where: { AND: [whereOf(filters), opts.cursor ? { id: { gt: opts.cursor } } : {}] },
    orderBy: { id: 'asc' },
    take: limit + 1,
    select: LIST_SELECT,
  });
  const page = rows.slice(0, limit);
  const items = page.map(toListItem).filter((i): i is QuestionListItemDTO => i !== null);
  const last = page[page.length - 1];
  return questionListSchema.parse({
    items,
    nextCursor: rows.length > limit && last ? last.id : null,
  });
}

export async function loadFilterOptions(
  prisma: PrismaClient,
  opts: { topics?: boolean } = {},
): Promise<FilterOptionsDTO> {
  const subjects = await prisma.subject.findMany({
    where: { status: { not: 'ARCHIVED' } },
    orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    select: {
      code: true,
      nameBn: true,
      papers: {
        where: { status: { not: 'ARCHIVED' } },
        orderBy: [{ sortOrder: 'asc' }, { paperNo: 'asc' }],
        select: {
          id: true,
          nameBn: true,
          chapters: {
            where: { status: { not: 'ARCHIVED' } },
            orderBy: [{ sortOrder: 'asc' }, { chapterNo: 'asc' }],
            select: {
              id: true,
              nameBn: true,
              ...(opts.topics
                ? {
                    topics: {
                      where: { status: { not: 'ARCHIVED' } },
                      orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }],
                      select: { id: true, nameBn: true },
                    },
                  }
                : {}),
            },
          },
        },
      },
    },
  });
  return {
    subjects: subjects.map((s) => ({ code: s.code, nameBn: s.nameBn })),
    papers: subjects.flatMap((s) =>
      s.papers.map((p) => ({ id: p.id, subjectCode: s.code, nameBn: p.nameBn })),
    ),
    chapters: subjects.flatMap((s) =>
      s.papers.flatMap((p) =>
        p.chapters.map((c) => ({ id: c.id, paperId: p.id, nameBn: c.nameBn })),
      ),
    ),
    topics: subjects.flatMap((s) =>
      s.papers.flatMap((p) =>
        p.chapters.flatMap((c) =>
          'topics' in c && Array.isArray(c.topics)
            ? (c.topics as Array<{ id: string; nameBn: string }>).map((t) => ({
                id: t.id,
                chapterId: c.id,
                nameBn: t.nameBn,
              }))
            : [],
        ),
      ),
    ),
  };
}

const PREVIEW_SELECT = {
  publicCode: true,
  type: true,
  status: true,
  isSample: true,
  examOnly: true,
  verificationStatus: true,
  rightsStatus: true,
  sourceType: true,
  sourceNote: true,
  currentVersionId: true,
  stimulusOrder: true,
  stimulusGroup: {
    select: {
      titleBn: true,
      bodyHtml: true,
      questions: {
        orderBy: { stimulusOrder: 'asc' },
        select: { publicCode: true, stimulusOrder: true },
      },
    },
  },
  versions: {
    orderBy: { versionNo: 'desc' },
    select: {
      id: true,
      versionNo: true,
      changeKind: true,
      changeNote: true,
      createdAt: true,
      aiTriage: true,
      language: true,
      stemHtml: true,
      mcqFormat: true,
      defaultMarks: true,
      aiTriageCodes: true,
      options: {
        orderBy: { position: 'asc' },
        select: {
          id: true,
          position: true,
          bodyHtml: true,
          explanation: { select: { noteHtml: true } },
        },
      },
      answerKey: { select: { correctOptionId: true } },
      explanation: {
        select: {
          conceptHtml: true,
          reasoningHtml: true,
          misconceptionHtml: true,
          origin: true,
        },
      },
      subQuestions: {
        orderBy: { position: 'asc' },
        select: {
          label: true,
          promptHtml: true,
          marks: true,
          cognitiveLevel: true,
          answer: { select: { answerHtml: true } },
        },
      },
    },
  },
  mappings: {
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    select: {
      isPrimary: true,
      source: true,
      topic: { select: { nameBn: true } },
      chapter: {
        select: {
          nameBn: true,
          paper: { select: { nameBn: true, subject: { select: { nameBn: true } } } },
        },
      },
    },
  },
  appearances: {
    orderBy: [{ examSource: { examYear: 'desc' } }, { sortKey: 'asc' }],
    select: {
      questionNumberLabel: true,
      citation: true,
      printedVersion: { select: { versionNo: true } },
      examSource: {
        select: {
          examKind: true,
          examYear: true,
          section: true,
          examBody: { select: { code: true, nameBn: true } },
          syllabusVariant: { select: { nameBn: true } },
        },
      },
    },
  },
  familyMember: {
    select: {
      variantType: true,
      family: {
        select: {
          familyKey: true,
          members: { select: { question: { select: { publicCode: true } } } },
        },
      },
    },
  },
} satisfies Prisma.QuestionSelect;

/**
 * Everything ADM-08 shows for one question. `null` when the code does not exist (the page answers 404).
 * The result is checked against the strict schema, so a stray field fails loudly here.
 *
 * `versionNo` views one stored version instead of the current one (PRD C.3 "view as printed"); a number the
 * question does not have is `null` too.
 */
export async function loadQuestionPreview(
  prisma: PrismaClient,
  publicCode: string,
  opts: { versionNo?: number } = {},
): Promise<QuestionPreviewDTO | null> {
  const q = await prisma.question.findFirst({
    where: { publicCode, ownerTeacherId: null },
    select: PREVIEW_SELECT,
  });
  if (!q) return null;
  const current = q.versions.find((v) => v.id === q.currentVersionId) ?? q.versions[0];
  if (!current) return null;
  const cur = opts.versionNo ? q.versions.find((v) => v.versionNo === opts.versionNo) : current;
  if (!cur) return null;

  // PRD C.3: offer "view as printed" only when what was printed reads differently from the current version.
  const wording = (v: (typeof q.versions)[number]) =>
    JSON.stringify([
      v.stemHtml,
      v.options.map((o) => o.bodyHtml),
      v.subQuestions.map((s) => s.promptHtml),
    ]);
  const printedNos = new Set(q.appearances.map((a) => a.printedVersion.versionNo));
  const printedVersionNos = q.versions
    .filter((v) => printedNos.has(v.versionNo) && wording(v) !== wording(current))
    .map((v) => v.versionNo)
    .sort((a, b) => a - b);

  const dto: QuestionPreviewDTO = {
    publicCode: q.publicCode,
    type: q.type,
    status: q.status,
    language: cur.language,
    isSample: q.isSample,
    examOnly: q.examOnly,
    verification: q.verificationStatus,
    versionNo: cur.versionNo,
    currentVersionNo: current.versionNo,
    printedVersionNos,
    triage: cur.aiTriage,
    triageCodes: cur.aiTriageCodes,
    mcqFormat: cur.mcqFormat,
    defaultMarks: Number(cur.defaultMarks),
    stemHtml: cur.stemHtml,
    options: cur.options.map((o) => ({
      position: o.position,
      html: o.bodyHtml,
      isCorrect: o.id === cur.answerKey?.correctOptionId,
      noteHtml: o.explanation?.noteHtml ?? null,
    })),
    explanation: cur.explanation,
    subQuestions: cur.subQuestions.map((s) => ({
      label: s.label,
      promptHtml: s.promptHtml,
      marks: Number(s.marks),
      cognitiveLevel: s.cognitiveLevel,
      answerHtml: s.answer?.answerHtml ?? null,
    })),
    stimulus: q.stimulusGroup
      ? {
          titleBn: q.stimulusGroup.titleBn,
          bodyHtml: q.stimulusGroup.bodyHtml,
          order: q.stimulusOrder ?? 1,
          members: q.stimulusGroup.questions.map((m) => ({
            publicCode: m.publicCode,
            order: m.stimulusOrder ?? 0,
          })),
        }
      : null,
    versions: q.versions.map((v) => ({
      versionNo: v.versionNo,
      changeKind: v.changeKind,
      changeNote: v.changeNote,
      createdAt: v.createdAt.toISOString(),
      triage: v.aiTriage,
      isCurrent: v.id === current.id,
    })),
    mappings: q.mappings.map((m) => ({
      subjectNameBn: m.chapter.paper.subject.nameBn,
      paperNameBn: m.chapter.paper.nameBn,
      chapterNameBn: m.chapter.nameBn,
      topicNameBn: m.topic?.nameBn ?? null,
      isPrimary: m.isPrimary,
      source: m.source,
    })),
    appearances: q.appearances.map((a) => ({
      bodyNameBn: a.examSource.examBody.nameBn,
      examKind: a.examSource.examKind,
      year: a.examSource.examYear,
      section: a.examSource.section,
      questionNumberLabel: a.questionNumberLabel,
      printedVersionNo: a.printedVersion.versionNo,
      isAllBoards: a.examSource.examBody.code === 'ALL_BOARDS',
      syllabusVariantNameBn: a.examSource.syllabusVariant?.nameBn ?? null,
      citation: a.citation,
    })),
    family: q.familyMember
      ? {
          familyKey: q.familyMember.family.familyKey,
          variantType: q.familyMember.variantType,
          members: q.familyMember.family.members.map((m) => ({
            publicCode: m.question.publicCode,
            isThis: m.question.publicCode === q.publicCode,
          })),
        }
      : null,
    rights: { status: q.rightsStatus, sourceType: q.sourceType, sourceNote: q.sourceNote },
  };
  return questionPreviewSchema.parse(dto);
}
