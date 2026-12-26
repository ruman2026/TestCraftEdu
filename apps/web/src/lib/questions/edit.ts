import {
  normalizeText,
  prepareQuestionVersion,
  renderRich,
  type FieldIssue,
  type QuestionContent,
} from '@hsc/content-format';
import { writeAudit, type PrismaClient } from '@hsc/db';
import { z } from 'zod';
import { txAsPrisma } from '@/lib/imports/shim';
import { loadAssetResolver, defaultAssetUrl, richFieldsOf, type AssetUrl } from './assets';
import { addMapping } from './mappings';
import { refreshQuestionSearch } from './search';
import { assertQuestionScope } from './scope';
import {
  assertCan,
  auditBase,
  bijoyIssues,
  createQuestion,
  createStimulusGroup,
  createVersionInTx,
  loadVersionContent,
  lockQuestion,
  mapDbError,
  richFieldPaths,
  TX_OPTIONS,
  type CreateQuestionInput,
  type CreateVersionOk,
  type QResult,
  type QuestionActor,
  type ServiceOptions,
} from './service';

// P2-S9a editor services (ADM-09, ADM-10, OV-21..OV-23). Same contract as service.ts: authorize first, ONE transaction,
// audit and search refresh inside it. These sit on top of `createVersionInTx`, the single save path.

// ───────── live preview (server-rendered; see the P2-S9a deviations in the PR) ─────────

export interface PreviewResult {
  /** Sanitized HTML per field path (`stem`, `options[0].text`, ...), exactly what the student renderer receives. */
  html: Record<string, string>;
  issues: FieldIssue[];
}

/**
 * Render every rich field of the unsaved form with the SAME `renderRich` the save uses, so a formula error or a
 * Bijoy field shows inline while the editor types, and what the preview shows is what students will get. Read-only;
 * `question.edit`. Over-long input is cut by the renderer's own limit (MAX_RICH_LENGTH) and reported as an issue.
 */
export async function previewContent(
  prisma: PrismaClient,
  actor: QuestionActor,
  content: QuestionContent,
  opts: { assetUrl?: AssetUrl } = {},
): Promise<PreviewResult> {
  assertCan(actor, 'question.edit');
  const resolveAsset = await loadAssetResolver(
    prisma,
    richFieldsOf(content),
    opts.assetUrl ?? defaultAssetUrl,
  );
  const html: Record<string, string> = {};
  const issues: FieldIssue[] = [];
  const format = content.type === 'MCQ' ? content.mcqFormat : null;
  for (const [path, text] of richFieldPaths(content)) {
    const source = normalizeText(text);
    if (source.length === 0) continue;
    const r = renderRich(source, { mcqFormat: path === 'stem' ? format : null, resolveAsset });
    html[path] = r.html;
    for (const i of r.issues)
      issues.push({
        path,
        code: i.code,
        message: i.message,
        ...(i.snippet ? { snippet: i.snippet } : {}),
      });
  }
  // Structure (option count, correct option, marks, labels...) comes from the same function the save runs.
  const structural = prepareQuestionVersion(content, { resolveAsset }).issues.filter(
    (i) => !issues.some((x) => x.path === i.path && x.code === i.code),
  );
  const seen = new Set(issues.map((i) => `${i.path}|${i.code}`));
  for (const i of [...structural, ...bijoyIssues(content)])
    if (!seen.has(`${i.path}|${i.code}`)) {
      seen.add(`${i.path}|${i.code}`);
      issues.push(i);
    }
  return { html, issues };
}

// ───────── restore as new version (OV-23, PRD J.4) ─────────

const restoreSchema = z.strictObject({
  publicCode: z.string().regex(/^Q[0-9A-HJKMNP-TV-Z]{6}$/),
  versionNo: z.number().int().positive().max(100_000),
  changeKind: z.enum(['TYPO', 'ANSWER_KEY_CORRECTION', 'EXPLANATION', 'FORMATTING', 'OTHER']),
  changeNote: z.string().trim().min(1).max(400),
  expectedVersionNo: z.number().int().positive().max(100_000),
  confirmAnswerKeyChange: z.boolean().optional(),
});

/**
 * "Restore as new version": the old content is copied into a NEW version; history stays linear and immutable. The
 * answer-key guard applies, so restoring a version with a different key asks for the OV-22 confirmation like any edit.
 */
export async function restoreVersion(
  prisma: PrismaClient,
  actor: QuestionActor,
  raw: unknown,
  opts: ServiceOptions = {},
): Promise<QResult<CreateVersionOk & { publicCode: string }>> {
  assertCan(actor, 'question.edit');
  const p = restoreSchema.safeParse(raw);
  if (!p.success)
    return {
      ok: false,
      error: 'invalid',
      issues: p.error.issues.map((i) => ({
        path: i.path.join('.'),
        code: i.code.toUpperCase(),
        message: i.message,
      })),
    };
  const d = p.data;
  try {
    return await prisma.$transaction(async (tx) => {
      const q = await tx.question.findUnique({
        where: { publicCode: d.publicCode },
        select: { id: true },
      });
      if (!q) return { ok: false as const, error: 'not_found' as const };
      const v = await tx.questionVersion.findUnique({
        where: { questionId_versionNo: { questionId: q.id, versionNo: d.versionNo } },
        select: { id: true },
      });
      if (!v) return { ok: false as const, error: 'version_not_found' as const };
      const content = await loadVersionContent(tx, v.id);
      const r = await createVersionInTx(
        tx,
        actor,
        {
          questionId: q.id,
          content,
          changeKind: d.changeKind,
          changeNote: `v${d.versionNo} থেকে ফিরিয়ে আনা — ${d.changeNote}`.slice(0, 500),
          expectedVersionNo: d.expectedVersionNo,
          guardAnswerKey: true,
          ...(d.confirmAnswerKeyChange ? { confirmAnswerKeyChange: true } : {}),
          makeCurrent: true,
        },
        opts,
      );
      return r.ok ? { ...r, publicCode: d.publicCode } : r;
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

// ───────── metadata: rights, source, examOnly (not content, PRD E.2) ─────────

const RIGHTS = z.enum([
  'UNKNOWN',
  'ORIGINAL',
  'OFFICIAL_EXAM_PAPER',
  'LICENSED',
  'TEACHER_OWNED',
  'THIRD_PARTY_UNLICENSED',
]);
const SOURCE = z.enum([
  'BOARD_PAPER',
  'UNIVERSITY_PAPER',
  'TEXTBOOK',
  'GUIDE_BOOK',
  'TEST_PAPER',
  'TEAM_ORIGINAL',
  'OTHER',
]);
const metaSchema = z
  .strictObject({
    publicCode: z.string().regex(/^Q[0-9A-HJKMNP-TV-Z]{6}$/),
    rightsStatus: RIGHTS.optional(),
    sourceType: SOURCE.nullable().optional(),
    sourceNote: z.string().trim().max(500).nullable().optional(),
    /** Content Admin and Super Admin only (UI inventory ADM-09). */
    examOnly: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 1, { message: 'nothing to change' });

/**
 * Rights, source and `examOnly`. No new version: classification and rights are not content. Rights and source are
 * recorded, never a gate (founder policy "Unrestricted Question Sources"). `examOnly` changes what is public, so the
 * caller revalidates the public pages when `publicChanged` is true.
 */
export async function updateQuestionMeta(
  prisma: PrismaClient,
  actor: QuestionActor,
  raw: unknown,
): Promise<QResult<{ changed: string[]; publicChanged: boolean }>> {
  assertCan(actor, 'question.edit');
  const p = metaSchema.safeParse(raw);
  if (!p.success)
    return {
      ok: false,
      error: 'invalid',
      issues: p.error.issues.map((i) => ({
        path: i.path.join('.') || 'input',
        code: i.code.toUpperCase(),
        message: i.message,
      })),
    };
  const d = p.data;
  if (d.examOnly !== undefined) assertCan(actor, 'question.manage');
  return prisma.$transaction(async (tx) => {
    const found = await tx.question.findUnique({
      where: { publicCode: d.publicCode },
      select: { id: true },
    });
    if (!found) return { ok: false as const, error: 'not_found' as const };
    await lockQuestion(tx, found.id);
    await assertQuestionScope(tx, actor, found.id, 'question.edit');
    const q = await tx.question.findUniqueOrThrow({
      where: { id: found.id },
      select: { rightsStatus: true, sourceType: true, sourceNote: true, examOnly: true },
    });
    const data = {
      ...(d.rightsStatus !== undefined && d.rightsStatus !== q.rightsStatus
        ? { rightsStatus: d.rightsStatus }
        : {}),
      ...(d.sourceType !== undefined && d.sourceType !== q.sourceType
        ? { sourceType: d.sourceType }
        : {}),
      ...(d.sourceNote !== undefined && (d.sourceNote || null) !== q.sourceNote
        ? { sourceNote: d.sourceNote || null }
        : {}),
      ...(d.examOnly !== undefined && d.examOnly !== q.examOnly ? { examOnly: d.examOnly } : {}),
    };
    const changed = Object.keys(data);
    if (changed.length === 0) return { ok: true as const, changed, publicChanged: false };
    await tx.question.update({ where: { id: found.id }, data });
    await refreshQuestionSearch(found.id, tx);
    await writeAudit(tx, {
      ...auditBase(actor),
      action: 'question.meta.update',
      entityType: 'Question',
      entityId: found.id,
      before: Object.fromEntries(changed.map((k) => [k, q[k as keyof typeof q]])),
      after: data,
    });
    return { ok: true as const, changed, publicChanged: 'examOnly' in data };
  }, TX_OPTIONS);
}

// ───────── new question from the editor (ADM-10) ─────────

export type NewQuestionStimulus =
  { kind: 'new'; titleBn?: string | null; body: string } | { kind: 'join'; publicCode: string };

export interface NewQuestionInput {
  create: Omit<CreateQuestionInput, 'stimulus' | 'publish' | 'importKey' | 'isSample'>;
  stimulus?: NewQuestionStimulus | null;
  /** Optional first classification, so a question made by hand is not born "Needs chapter". */
  mapping?: { chapterId: string; topicId?: string | null } | null;
}

export type NewQuestionResult =
  | { ok: true; questionId: string; publicCode: string; versionId: string }
  | { ok: false; error: string; issues?: FieldIssue[] };

/** Thrown inside the transaction so a refused step rolls back the steps before it (the services return, not throw). */
class Rollback extends Error {
  constructor(readonly result: { ok: false; error: string; issues?: FieldIssue[] }) {
    super('rollback');
  }
}
const stop = (r: { ok: false; error: string; issues?: FieldIssue[] }): never => {
  throw new Rollback(
    r.issues ? { ok: false, error: r.error, issues: r.issues } : { ok: false, error: r.error },
  );
};

/**
 * ADM-10 "Save draft": the passage (new or shared with a sibling), the question, its first version and the optional
 * mapping in ONE transaction. New questions are always DRAFT (PRD E.1); publishing is a separate, authorized step.
 */
export async function createQuestionFromEditor(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: NewQuestionInput,
  opts: ServiceOptions = {},
): Promise<NewQuestionResult> {
  assertCan(actor, 'question.edit');
  const bijoy = bijoyIssues(input.create.content);
  if (bijoy.length > 0) return { ok: false, error: 'invalid', issues: bijoy };
  if (input.create.examOnly) assertCan(actor, 'question.manage');
  if (input.stimulus && input.create.content.type !== 'MCQ')
    return {
      ok: false,
      error: 'stimulus_invalid',
      issues: [{ path: 'stimulus', code: 'MCQ_ONLY', message: 'only MCQs can join a passage' }],
    };
  try {
    return await prisma.$transaction(async (tx): Promise<NewQuestionResult> => {
      const inner = txAsPrisma(tx);
      let stimulus: { groupId: string; order: number } | null = null;
      if (input.stimulus?.kind === 'new') {
        const g = await createStimulusGroup(
          inner,
          actor,
          {
            body: input.stimulus.body,
            ...(input.stimulus.titleBn ? { titleBn: input.stimulus.titleBn } : {}),
          },
          opts,
        );
        if (!g.ok) return stop(g);
        stimulus = { groupId: g.stimulusGroupId, order: 1 };
      } else if (input.stimulus?.kind === 'join') {
        const sibling = await tx.question.findUnique({
          where: { publicCode: input.stimulus.publicCode },
          select: { stimulusGroupId: true },
        });
        if (!sibling?.stimulusGroupId)
          return stop({
            ok: false,
            error: 'stimulus_invalid',
            issues: [
              {
                path: 'stimulus.publicCode',
                code: 'NO_PASSAGE',
                message: 'that question has no passage',
              },
            ],
          });
        const max = await tx.question.aggregate({
          where: { stimulusGroupId: sibling.stimulusGroupId },
          _max: { stimulusOrder: true },
        });
        stimulus = { groupId: sibling.stimulusGroupId, order: (max._max.stimulusOrder ?? 0) + 1 };
      }
      const r = await createQuestion(
        inner,
        actor,
        { ...input.create, ...(stimulus ? { stimulus } : {}) },
        opts,
      );
      if (!r.ok) return stop(r);
      if (input.mapping) {
        const m = await addMapping(inner, actor, {
          questionId: r.questionId,
          chapterId: input.mapping.chapterId,
          topicId: input.mapping.topicId ?? null,
          source: 'EDITOR',
        });
        if (!m.ok) return stop(m);
      }
      return {
        ok: true,
        questionId: r.questionId,
        publicCode: r.publicCode,
        versionId: r.versionId,
      };
    }, TX_OPTIONS);
  } catch (e) {
    if (e instanceof Rollback) return e.result;
    const mapped = mapDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}
