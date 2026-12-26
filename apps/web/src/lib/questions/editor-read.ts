import type { PrismaClient } from '@hsc/db';
import type { McqContent, QuestionContent } from '@hsc/content-format';
import {
  editorSchema,
  type EditorDTO,
  type SourceOptionDTO,
  type VersionDiffDTO,
  type VersionDiffFieldDTO,
} from '@/dto/admin/editor';
import type { Tx } from '@/lib/academic/nodes';
import { authorize, can, type AuthUser } from '@/lib/auth/authorize';
import { diffWords } from '@/lib/diff/words';
import type { QuestionPreviewDTO } from '@/dto/admin/questions';
import { loadQuestionPreview } from './admin-read';
import { answerKeyChanged, loadVersionContent } from './service';
import { mappedSubjectIds } from './scope';

// Read side of ADM-09 / OV-23 / OV-24..26 (P2-S9a). The caller authorizes with `question.edit` BEFORE calling, and
// `loadEditor` re-checks the Content Editor subject scope itself: an editor assigned to Chemistry never receives a
// Physics question's content, even by typing its code into the URL.

export type EditorLoad =
  { kind: 'ok'; dto: EditorDTO } | { kind: 'not_found' } | { kind: 'forbidden' };

/** The question is in the viewer's scope: unmapped, or one mapped subject is assigned (same rule as the write path). */
export async function inEditorScope(
  prisma: PrismaClient,
  user: AuthUser,
  questionId: string,
): Promise<boolean> {
  const subjects = await mappedSubjectIds(prisma as unknown as Tx, questionId);
  return subjects.length === 0
    ? authorize(user, 'question.edit').ok
    : subjects.some((subjectId) => authorize(user, 'question.edit', { subjectId }).ok);
}

export type PreviewLoad =
  { kind: 'ok'; dto: QuestionPreviewDTO } | { kind: 'not_found' } | { kind: 'forbidden' };

/**
 * ADM-08 for a viewer: the same subject scope as the editor (an editor outside a question's subjects must not read its
 * answers through the preview either), then the admin preview DTO. Authorization of the route itself stays with the
 * page (`question.edit`).
 */
export async function loadPreviewForViewer(
  prisma: PrismaClient,
  user: AuthUser,
  publicCode: string,
  opts: { versionNo?: number | undefined } = {},
): Promise<PreviewLoad> {
  const q = await prisma.question.findFirst({
    where: { publicCode, ownerTeacherId: null },
    select: { id: true },
  });
  if (!q) return { kind: 'not_found' };
  if (!(await inEditorScope(prisma, user, q.id))) return { kind: 'forbidden' };
  const dto = await loadQuestionPreview(prisma, publicCode, opts);
  return dto ? { kind: 'ok', dto } : { kind: 'not_found' };
}

const AUDIT_LIMIT = 40;
const REPORT_LIMIT = 50;

export async function loadEditor(
  prisma: PrismaClient,
  user: AuthUser,
  publicCode: string,
): Promise<EditorLoad> {
  const q = await prisma.question.findFirst({
    where: { publicCode, ownerTeacherId: null },
    select: {
      id: true,
      publicCode: true,
      type: true,
      status: true,
      examOnly: true,
      isSample: true,
      currentVersionId: true,
      rightsStatus: true,
      sourceType: true,
      sourceNote: true,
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
          createdBy: { select: { displayName: true } },
        },
      },
      mappings: {
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          chapterId: true,
          topicId: true,
          isPrimary: true,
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
          id: true,
          examSourceId: true,
          questionNumberLabel: true,
          sortKey: true,
          citation: true,
          printedVersion: { select: { versionNo: true } },
          examSource: {
            select: {
              examYear: true,
              examKind: true,
              section: true,
              examBody: { select: { nameBn: true } },
              paper: { select: { nameBn: true } },
            },
          },
        },
      },
      familyMember: {
        select: {
          variantType: true,
          family: {
            select: {
              id: true,
              familyKey: true,
              representativeQuestion: { select: { publicCode: true } },
              members: { select: { question: { select: { publicCode: true } } } },
            },
          },
        },
      },
    },
  });
  if (!q || !q.currentVersionId) return { kind: 'not_found' };
  if (!(await inEditorScope(prisma, user, q.id))) return { kind: 'forbidden' };

  const content = await loadVersionContent(prisma as unknown as Tx, q.currentVersionId);
  const current = q.versions.find((v) => v.id === q.currentVersionId);
  const latest = q.versions[0];
  if (!current || !latest) return { kind: 'not_found' };

  const seeReports = can(user, 'report.handle');
  const [reports, audit] = await Promise.all([
    seeReports
      ? prisma.mistakeReport.findMany({
          where: { questionId: q.id },
          orderBy: { createdAt: 'desc' },
          take: REPORT_LIMIT,
          select: {
            id: true,
            category: true,
            status: true,
            comment: true,
            createdAt: true,
            questionVersion: { select: { versionNo: true } },
          },
        })
      : Promise.resolve(null),
    prisma.auditLog.findMany({
      where: { entityType: 'Question', entityId: q.id },
      orderBy: { createdAt: 'desc' },
      take: AUDIT_LIMIT,
      select: { action: true, actorId: true, createdAt: true },
    }),
  ]);
  const actorIds = [...new Set(audit.flatMap((a) => (a.actorId ? [a.actorId] : [])))];
  const actors = await prisma.user.findMany({
    where: { id: { in: actorIds } },
    select: { id: true, displayName: true },
  });
  const actorName = new Map(actors.map((a) => [a.id, a.displayName]));

  const dto: EditorDTO = {
    publicCode: q.publicCode,
    type: q.type,
    status: q.status,
    examOnly: q.examOnly,
    isSample: q.isSample,
    currentVersionNo: current.versionNo,
    latestVersionNo: latest.versionNo,
    content,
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
    rights: { status: q.rightsStatus, sourceType: q.sourceType, sourceNote: q.sourceNote },
    versions: q.versions.map((v) => ({
      versionNo: v.versionNo,
      changeKind: v.changeKind,
      changeNote: v.changeNote,
      createdAt: v.createdAt.toISOString(),
      authorName: v.createdBy.displayName,
      isCurrent: v.id === q.currentVersionId,
    })),
    mappings: q.mappings.map((m) => ({
      id: m.id,
      chapterId: m.chapterId,
      topicId: m.topicId,
      label: [
        m.chapter.paper.subject.nameBn,
        m.chapter.paper.nameBn,
        m.chapter.nameBn,
        ...(m.topic ? [m.topic.nameBn] : []),
      ].join(' · '),
      isPrimary: m.isPrimary,
    })),
    appearances: q.appearances.map((a) => ({
      id: a.id,
      examSourceId: a.examSourceId,
      sourceLabel: sourceLabel(a.examSource),
      questionNumberLabel: a.questionNumberLabel,
      sortKey: a.sortKey,
      printedVersionNo: a.printedVersion.versionNo,
      citation: a.citation,
    })),
    family: q.familyMember
      ? {
          familyId: q.familyMember.family.id,
          familyKey: q.familyMember.family.familyKey,
          variantType: q.familyMember.variantType,
          representativeCode: q.familyMember.family.representativeQuestion?.publicCode ?? null,
          members: q.familyMember.family.members.map((m) => ({
            publicCode: m.question.publicCode,
            isThis: m.question.publicCode === q.publicCode,
          })),
        }
      : null,
    reports: reports
      ? reports.map((r) => ({
          id: r.id,
          category: r.category,
          status: r.status,
          comment: r.comment,
          createdAt: r.createdAt.toISOString(),
          versionNo: r.questionVersion.versionNo,
        }))
      : null,
    audit: audit.map((a) => ({
      action: a.action,
      actorName: (a.actorId && actorName.get(a.actorId)) || '—',
      createdAt: a.createdAt.toISOString(),
    })),
  };
  return { kind: 'ok', dto: editorSchema.parse(dto) };
}

function sourceLabel(s: {
  examYear: number;
  examKind: string;
  section: string;
  examBody: { nameBn: string };
  paper: { nameBn: string } | null;
}): string {
  return [s.examBody.nameBn, String(s.examYear), s.paper?.nameBn ?? s.examKind, s.section].join(
    ' · ',
  );
}

// ───────── OV-23: version diff ─────────

type Block = { label: string; text: string };
function blocksOf(c: QuestionContent): Block[] {
  const out: Block[] = [{ label: 'stem', text: c.stem }];
  if (c.type === 'MCQ') {
    c.options.forEach((o, i) => out.push({ label: `option:${i + 1}`, text: o.text }));
    if (c.explanation) {
      if (c.explanation.concept)
        out.push({ label: 'explanation:concept', text: c.explanation.concept });
      if (c.explanation.reasoning)
        out.push({ label: 'explanation:reasoning', text: c.explanation.reasoning });
      if (c.explanation.misconception)
        out.push({ label: 'explanation:misconception', text: c.explanation.misconception });
    }
  } else {
    for (const s of c.subQuestions) {
      out.push({ label: `sub:${s.label}`, text: s.prompt });
      if (s.answer?.text) out.push({ label: `answer:${s.label}`, text: s.answer.text });
    }
  }
  return out;
}

/** Side-by-side word diff of two stored versions of one question, for the history tab (staff only). */
export async function compareVersions(
  prisma: PrismaClient,
  user: AuthUser,
  publicCode: string,
  fromNo: number,
  toNo: number,
): Promise<VersionDiffDTO | null> {
  const q = await prisma.question.findFirst({
    where: { publicCode, ownerTeacherId: null },
    select: { id: true },
  });
  if (!q || !(await inEditorScope(prisma, user, q.id))) return null;
  const rows = await prisma.questionVersion.findMany({
    where: { questionId: q.id, versionNo: { in: [fromNo, toNo] } },
    select: { id: true, versionNo: true },
  });
  const from = rows.find((r) => r.versionNo === fromNo);
  const to = rows.find((r) => r.versionNo === toNo);
  if (!from || !to) return null;
  const [a, b] = [
    await loadVersionContent(prisma as unknown as Tx, from.id),
    await loadVersionContent(prisma as unknown as Tx, to.id),
  ];
  const ba = blocksOf(a);
  const bb = blocksOf(b);
  const labels = [...new Set([...ba, ...bb].map((x) => x.label))];
  const fields: VersionDiffFieldDTO[] = labels.map((label) => {
    const x = ba.find((i) => i.label === label)?.text ?? '';
    const y = bb.find((i) => i.label === label)?.text ?? '';
    const d = diffWords(x, y);
    return { label, a: d.a, b: d.b, same: x === y };
  });
  return {
    fromVersionNo: fromNo,
    toVersionNo: toNo,
    fields,
    answerKeyChanged:
      a.type === 'MCQ' && b.type === 'MCQ'
        ? answerKeyChanged(a as McqContent, b as McqContent)
        : false,
  };
}

// ───────── pickers (OV-25) ─────────

const SOURCE_PICKER_LIMIT = 200;

/**
 * Active exam sources an appearance may be added to: same section kind as the question (MCQ question → MCQ or
 * COMBINED), same subject as its mappings when it has any. Editors pick from sources, they never create them (C.0).
 */
export async function loadSourceOptions(
  prisma: PrismaClient,
  questionId: string,
  type: 'MCQ' | 'CQ',
): Promise<SourceOptionDTO[]> {
  const subjects = await mappedSubjectIds(prisma as unknown as Tx, questionId);
  const rows = await prisma.examSource.findMany({
    where: {
      status: 'ACTIVE',
      section: { in: [type, 'COMBINED'] },
      ...(subjects.length > 0 ? { subjectId: { in: subjects } } : {}),
    },
    orderBy: [{ examYear: 'desc' }, { examBody: { sortOrder: 'asc' } }, { id: 'asc' }],
    take: SOURCE_PICKER_LIMIT,
    select: {
      id: true,
      examYear: true,
      examKind: true,
      section: true,
      examBody: { select: { nameBn: true } },
      paper: { select: { nameBn: true } },
    },
  });
  return rows.map((r) => ({ id: r.id, label: sourceLabel(r) }));
}
