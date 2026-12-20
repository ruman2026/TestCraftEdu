import {
  normalizeText,
  prepareQuestionVersion,
  renderRich,
  stimulusContentHash,
  type CqContent,
  type FieldIssue,
  type McqContent,
  type PreparedVersion,
  type QuestionContent,
} from '@hsc/content-format';
import {
  generatePublicCode,
  highestRole,
  uuidv7,
  writeAudit,
  type ChangeKind,
  type PrismaClient,
} from '@hsc/db';
import type { Tx } from '@/lib/academic/nodes';
import { authorize, type Action, type AuthUser } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import {
  collectAssetIds,
  defaultAssetUrl,
  loadAssetResolver,
  richFieldsOf,
  type AssetUrl,
} from './assets';
import { refreshQuestionSearch } from './search';
import { assertQuestionScope } from './scope';

// Question core write paths (PRD D.3, D.10, E.1, E.2). Every function authorizes first, runs in ONE
// transaction, writes its audit row in that transaction and refreshes the search row in it (CLAUDE.md).

export interface QuestionActor {
  user: AuthUser;
  /** HMAC of the client IP (never the raw IP). */
  ipHash: string | null;
}

export type QuestionError =
  | 'invalid'
  | 'not_found'
  | 'import_key_taken'
  | 'invalid_transition'
  | 'not_publishable'
  | 'stimulus_invalid'
  | 'version_incomplete'
  | 'version_not_found';

export type QResult<T> =
  ({ ok: true } & T) | { ok: false; error: QuestionError; issues?: FieldIssue[] };

const fail = (
  error: QuestionError,
  issues?: FieldIssue[],
): { ok: false; error: QuestionError; issues?: FieldIssue[] } =>
  issues ? { ok: false, error, issues } : { ok: false, error };

export interface ServiceOptions {
  assetUrl?: AssetUrl;
}

/** Provenance and triage carried from the CLI/import onto the version (PRD E.13). */
export interface VersionMeta {
  aiTriage?: 'GREEN' | 'YELLOW' | 'RED' | 'NOT_RUN';
  aiTriageCodes?: string[];
  humanCheckedBy?: string | null;
  humanCheckedAt?: Date | null;
  importBatchId?: string | null;
}

function assertCan(actor: QuestionActor, action: Action): void {
  if (!authorize(actor.user, action).ok) throw new DomainError('FORBIDDEN');
}

function auditBase(actor: QuestionActor) {
  return {
    actorId: actor.user.id,
    actorRole: highestRole(actor.user.roles),
    ipHash: actor.ipHash,
  };
}

const IMPORT_KEY = /^[a-z0-9][a-z0-9-]{4,78}[a-z0-9]$/;
const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 } as const;

/** Map the database's own refusals to a result; anything unknown is rethrown. */
function mapDbError(e: unknown): ReturnType<typeof fail> | null {
  const msg = e instanceof Error ? e.message : '';
  const code = (e as { code?: string } | null)?.code;
  if (msg.includes('VERSION_INCOMPLETE')) return fail('version_incomplete');
  if (
    code === 'P2002' &&
    /importKey/.test(JSON.stringify((e as { meta?: unknown }).meta ?? '') + msg)
  )
    return fail('import_key_taken');
  if (/Question_importKey_format/.test(msg))
    return fail('invalid', [{ path: 'importKey', code: 'FORMAT', message: 'invalid import key' }]);
  return null;
}

// ───────── helpers inside a transaction ─────────

/** A free `Q######` code. Collisions are rare (32^6 codes); the unique index is the final guard. */
async function allocatePublicCode(tx: Tx): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generatePublicCode();
    if (!(await tx.question.findUnique({ where: { publicCode: code }, select: { id: true } })))
      return code;
  }
  throw new Error('could not allocate a public code');
}

async function lockQuestion(tx: Tx, id: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Question" WHERE id = ${id}::uuid FOR UPDATE`;
}

interface VersionInsert {
  questionId: string;
  versionNo: number;
  changeKind: ChangeKind;
  changeNote: string | null;
  stimulusGroupId: string | null;
  meta: VersionMeta;
}

/** Insert one immutable version and all its child rows (PRD D.10). Returns the new version id. */
async function insertVersion(
  tx: Tx,
  actor: QuestionActor,
  p: PreparedVersion,
  v: VersionInsert,
): Promise<string> {
  const versionId = uuidv7();
  await tx.questionVersion.create({
    data: {
      id: versionId,
      questionId: v.questionId,
      versionNo: v.versionNo,
      language: p.language,
      stemSource: p.stem.source,
      stemHtml: p.stem.html,
      searchText: p.searchText,
      duplicateHash: p.duplicateHash,
      versionHash: p.versionHash,
      mcqFormat: p.mcqFormat,
      stimulusGroupId: v.stimulusGroupId,
      difficulty: p.difficulty,
      defaultMarks: p.defaultMarks,
      aiTriage: v.meta.aiTriage ?? 'NOT_RUN',
      aiTriageCodes: v.meta.aiTriageCodes ?? [],
      humanCheckedBy: v.meta.humanCheckedBy ?? null,
      humanCheckedAt: v.meta.humanCheckedAt ?? null,
      changeNote: v.changeNote,
      changeKind: v.changeKind,
      createdById: actor.user.id,
      importBatchId: v.meta.importBatchId ?? null,
    },
  });

  if (p.type === 'MCQ') {
    const ids = p.options.map(() => uuidv7());
    await tx.mcqOption.createMany({
      data: p.options.map((o, i) => ({
        id: ids[i] as string,
        questionVersionId: versionId,
        position: o.position,
        bodySource: o.source,
        bodyHtml: o.html,
        searchText: o.searchText,
      })),
    });
    const correct = ids[(p.correctPosition ?? 0) - 1];
    if (!correct) throw new Error('correct option missing after validation');
    await tx.mcqAnswerKey.create({
      data: { questionVersionId: versionId, correctOptionId: correct },
    });
    if (p.explanation) {
      const e = p.explanation;
      await tx.questionExplanation.create({
        data: {
          questionVersionId: versionId,
          tier: e.tier,
          conceptSource: e.concept?.source ?? null,
          conceptHtml: e.concept?.html ?? null,
          reasoningSource: e.reasoning?.source ?? null,
          reasoningHtml: e.reasoning?.html ?? null,
          misconceptionSource: e.misconception?.source ?? null,
          misconceptionHtml: e.misconception?.html ?? null,
          sourceRef: e.sourceRef,
          origin: e.origin,
          generatorLabel: e.generatorLabel,
          styleGuideVersion: e.styleGuideVersion,
        },
      });
    }
    for (const n of p.optionNotes) {
      await tx.optionExplanation.create({
        data: {
          id: uuidv7(),
          questionVersionId: versionId,
          optionId: ids[n.position - 1] as string,
          noteSource: n.note.source,
          noteHtml: n.note.html,
        },
      });
    }
  } else {
    for (const s of p.subQuestions) {
      const subId = uuidv7();
      await tx.cqSubQuestion.create({
        data: {
          id: subId,
          questionVersionId: versionId,
          label: s.label,
          position: s.position,
          promptSource: s.prompt.source,
          promptHtml: s.prompt.html,
          marks: s.marks,
          cognitiveLevel: s.cognitiveLevel,
        },
      });
      if (s.answer) {
        await tx.cqSubQuestionAnswer.create({
          data: {
            subQuestionId: subId,
            answerSource: s.answer.answer.source,
            answerHtml: s.answer.answer.html,
            origin: s.answer.origin,
            sourceRef: s.answer.sourceRef,
          },
        });
      }
    }
  }
  if (p.assets.length > 0) {
    await tx.questionVersionAsset.createMany({
      data: p.assets.map((a) => ({ questionVersionId: versionId, assetId: a.id })),
    });
  }
  return versionId;
}

/** Prepare content against the live asset table inside the caller's transaction. */
async function prepare(
  tx: Tx,
  content: QuestionContent,
  stimulusHash: string | null,
  opts: ServiceOptions,
) {
  const resolveAsset = await loadAssetResolver(
    tx,
    richFieldsOf(content),
    opts.assetUrl ?? defaultAssetUrl,
  );
  const withStimulus: QuestionContent =
    content.type === 'MCQ' ? { ...content, stimulusContentHash: stimulusHash } : content;
  return prepareQuestionVersion(withStimulus, { resolveAsset });
}

/** Publishability (PRD D.3.6). Structure is also guaranteed by the deferred trigger; this names the reason. */
async function isPublishable(tx: Tx, versionId: string): Promise<boolean> {
  const v = await tx.questionVersion.findUnique({
    where: { id: versionId },
    select: {
      question: { select: { type: true } },
      _count: { select: { options: true, subQuestions: true } },
      answerKey: { select: { questionVersionId: true } },
    },
  });
  if (!v) return false;
  return v.question.type === 'MCQ'
    ? v._count.options >= 2 && v._count.options <= 6 && v.answerKey !== null
    : v._count.subQuestions >= 1 && v._count.subQuestions <= 4;
}

// ───────── public API ─────────

export interface CreateQuestionInput {
  content: QuestionContent;
  /** Stable import key (E.6). Omitted for editor-created questions: the editor assigns `ed-<publicCode>`. */
  importKey?: string | null;
  isSample?: boolean;
  sourceType?:
    | 'BOARD_PAPER'
    | 'UNIVERSITY_PAPER'
    | 'TEXTBOOK'
    | 'GUIDE_BOOK'
    | 'TEST_PAPER'
    | 'TEAM_ORIGINAL'
    | 'OTHER'
    | null;
  sourceNote?: string | null;
  rightsStatus?:
    | 'UNKNOWN'
    | 'ORIGINAL'
    | 'OFFICIAL_EXAM_PAPER'
    | 'LICENSED'
    | 'TEACHER_OWNED'
    | 'THIRD_PARTY_UNLICENSED';
  examOnly?: boolean;
  /** MCQ only: join an existing immutable stimulus block at this position. */
  stimulus?: { groupId: string; order: number } | null;
  /** Publish immediately (needs `question.publish`). New questions are DRAFT otherwise (E.1). */
  publish?: boolean;
  meta?: VersionMeta;
}

export async function createQuestion(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: CreateQuestionInput,
  opts: ServiceOptions = {},
): Promise<QResult<{ questionId: string; publicCode: string; versionId: string }>> {
  assertCan(actor, 'question.edit');
  if (input.publish) assertCan(actor, 'question.publish');
  if (input.importKey != null && !IMPORT_KEY.test(input.importKey))
    return fail('invalid', [
      {
        path: 'importKey',
        code: 'FORMAT',
        message: 'lowercase letters, digits and hyphens, 6 to 80 characters',
      },
    ]);
  if (input.stimulus && input.content.type !== 'MCQ')
    return fail('stimulus_invalid', [
      { path: 'stimulus', code: 'MCQ_ONLY', message: 'only MCQs can join a stimulus block' },
    ]);

  try {
    return await prisma.$transaction(async (tx) => {
      let stimulusHash: string | null = null;
      if (input.stimulus) {
        const g = await tx.stimulusGroup.findUnique({
          where: { id: input.stimulus.groupId },
          select: { contentHash: true },
        });
        if (!g || !Number.isInteger(input.stimulus.order) || input.stimulus.order < 1)
          return fail('stimulus_invalid');
        stimulusHash = g.contentHash;
      }
      const prepared = await prepare(tx, input.content, stimulusHash, opts);
      if (!prepared.version) return fail('invalid', prepared.issues);

      const questionId = uuidv7();
      const publicCode = await allocatePublicCode(tx);
      await tx.question.create({
        data: {
          id: questionId,
          publicCode,
          type: input.content.type,
          importKey: input.importKey ?? `ed-${publicCode.toLowerCase()}`,
          status: 'DRAFT',
          isSample: input.isSample ?? false,
          rightsStatus: input.rightsStatus ?? 'UNKNOWN',
          sourceType: input.sourceType ?? null,
          sourceNote: input.sourceNote ?? null,
          examOnly: input.examOnly ?? false,
          stimulusGroupId: input.stimulus?.groupId ?? null,
          stimulusOrder: input.stimulus?.order ?? null,
          createdById: actor.user.id,
        },
      });
      const versionId = await insertVersion(tx, actor, prepared.version, {
        questionId,
        versionNo: 1,
        changeKind: 'INITIAL',
        changeNote: null,
        stimulusGroupId: input.stimulus?.groupId ?? null,
        meta: input.meta ?? {},
      });
      const publishNow = input.publish === true;
      await tx.question.update({
        where: { id: questionId },
        data: {
          currentVersionId: versionId,
          ...(publishNow ? { status: 'PUBLISHED' as const, publishedAt: new Date() } : {}),
        },
      });
      await refreshQuestionSearch(questionId, tx);
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'question.create',
        entityType: 'Question',
        entityId: questionId,
        after: {
          publicCode,
          type: input.content.type,
          versionId,
          status: publishNow ? 'PUBLISHED' : 'DRAFT',
        },
      });
      return { ok: true as const, questionId, publicCode, versionId };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

export interface CreateVersionInput {
  questionId: string;
  content: QuestionContent;
  /** Required for every version after the first (PRD E.2). */
  changeNote: string;
  changeKind: Exclude<ChangeKind, 'INITIAL'>;
  /**
   * Make this the live version now. Default: yes for DRAFT/ARCHIVED questions (nothing public to protect),
   * no for PUBLISHED ones (a separate `publishVersion` moves `currentVersionId`, E.2).
   */
  makeCurrent?: boolean;
  meta?: VersionMeta;
}

/** "Save new version" (PRD E.2). The previous version stays readable and unchanged. */
export async function createVersion(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: CreateVersionInput,
  opts: ServiceOptions = {},
): Promise<QResult<{ versionId: string; versionNo: number; current: boolean }>> {
  assertCan(actor, 'question.edit');
  const note = normalizeText(input.changeNote);
  if (note.length === 0 || note.length > 500)
    return fail('invalid', [
      {
        path: 'changeNote',
        code: 'REQUIRED',
        message: 'a change note of 1 to 500 characters is required',
      },
    ]);

  try {
    return await prisma.$transaction(async (tx) => {
      await lockQuestion(tx, input.questionId);
      await assertQuestionScope(tx, actor, input.questionId, 'question.edit');
      const q = await tx.question.findUnique({
        where: { id: input.questionId },
        select: {
          id: true,
          type: true,
          status: true,
          stimulusGroupId: true,
          stimulusGroup: { select: { contentHash: true } },
        },
      });
      if (!q) return fail('not_found');
      if (q.type !== input.content.type)
        return fail('invalid', [
          {
            path: 'type',
            code: 'TYPE_CHANGE_NOT_ALLOWED',
            message: 'a question never changes type',
          },
        ]);

      const prepared = await prepare(tx, input.content, q.stimulusGroup?.contentHash ?? null, opts);
      if (!prepared.version) return fail('invalid', prepared.issues);

      const last = await tx.questionVersion.aggregate({
        where: { questionId: q.id },
        _max: { versionNo: true },
      });
      const versionNo = (last._max.versionNo ?? 0) + 1;
      const versionId = await insertVersion(tx, actor, prepared.version, {
        questionId: q.id,
        versionNo,
        changeKind: input.changeKind,
        changeNote: note,
        stimulusGroupId: q.stimulusGroupId,
        meta: input.meta ?? {},
      });
      const current = input.makeCurrent ?? q.status !== 'PUBLISHED';
      if (current) {
        await tx.question.update({ where: { id: q.id }, data: { currentVersionId: versionId } });
        await refreshQuestionSearch(q.id, tx);
      }
      await writeAudit(tx, {
        ...auditBase(actor),
        action: 'question.version.create',
        entityType: 'Question',
        entityId: q.id,
        after: { versionId, versionNo, changeKind: input.changeKind, current },
      });
      return { ok: true as const, versionId, versionNo, current };
    }, TX_OPTIONS);
  } catch (e) {
    const mapped = mapDbError(e);
    if (mapped) return mapped;
    throw e;
  }
}

/** Publish a version: move `currentVersionId` and make the question PUBLISHED (PRD E.1, E.2, D.3.6). */
export async function publishVersion(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: { questionId: string; versionId: string },
): Promise<QResult<{ status: 'PUBLISHED' }>> {
  assertCan(actor, 'question.publish');
  return prisma.$transaction(async (tx) => {
    await lockQuestion(tx, input.questionId);
    await assertQuestionScope(tx, actor, input.questionId, 'question.publish');
    const q = await tx.question.findUnique({
      where: { id: input.questionId },
      select: { id: true, status: true, currentVersionId: true, publishedAt: true },
    });
    if (!q) return fail('not_found');
    const v = await tx.questionVersion.findFirst({
      where: { id: input.versionId, questionId: q.id },
      select: { id: true },
    });
    if (!v) return fail('version_not_found');
    if (q.status === 'ARCHIVED') return fail('invalid_transition'); // restore first
    if (!(await isPublishable(tx, v.id))) return fail('not_publishable');
    await tx.question.update({
      where: { id: q.id },
      data: {
        currentVersionId: v.id,
        status: 'PUBLISHED',
        publishedAt: q.publishedAt ?? new Date(),
      },
    });
    await refreshQuestionSearch(q.id, tx);
    await writeAudit(tx, {
      ...auditBase(actor),
      action: 'question.publish',
      entityType: 'Question',
      entityId: q.id,
      before: { status: q.status, currentVersionId: q.currentVersionId },
      after: { status: 'PUBLISHED', currentVersionId: v.id },
    });
    return { ok: true as const, status: 'PUBLISHED' as const };
  }, TX_OPTIONS);
}

export type QuestionTransition = 'unpublish' | 'archive' | 'restore' | 'hide';

/** E.1: PUBLISHED→DRAFT (unpublish), PUBLISHED|HIDDEN→ARCHIVED, ARCHIVED→PUBLISHED (restore), PUBLISHED→HIDDEN_PENDING_REVIEW. */
const TRANSITIONS: Record<
  QuestionTransition,
  { from: readonly string[]; to: 'DRAFT' | 'ARCHIVED' | 'PUBLISHED' | 'HIDDEN_PENDING_REVIEW' }
> = {
  unpublish: { from: ['PUBLISHED'], to: 'DRAFT' },
  archive: { from: ['PUBLISHED', 'HIDDEN_PENDING_REVIEW'], to: 'ARCHIVED' },
  restore: { from: ['ARCHIVED'], to: 'PUBLISHED' },
  hide: { from: ['PUBLISHED'], to: 'HIDDEN_PENDING_REVIEW' },
};

export async function transitionQuestion(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: { questionId: string; action: QuestionTransition },
): Promise<QResult<{ status: string }>> {
  assertCan(actor, 'question.publish');
  const rule = TRANSITIONS[input.action];
  return prisma.$transaction(async (tx) => {
    await lockQuestion(tx, input.questionId);
    await assertQuestionScope(tx, actor, input.questionId, 'question.publish');
    const q = await tx.question.findUnique({
      where: { id: input.questionId },
      select: { id: true, status: true, currentVersionId: true },
    });
    if (!q) return fail('not_found');
    if (!rule.from.includes(q.status)) return fail('invalid_transition');
    if (
      rule.to === 'PUBLISHED' &&
      (!q.currentVersionId || !(await isPublishable(tx, q.currentVersionId)))
    )
      return fail('not_publishable');
    await tx.question.update({ where: { id: q.id }, data: { status: rule.to } });
    await refreshQuestionSearch(q.id, tx);
    await writeAudit(tx, {
      ...auditBase(actor),
      action: `question.${input.action}`,
      entityType: 'Question',
      entityId: q.id,
      before: { status: q.status },
      after: { status: rule.to },
    });
    return { ok: true as const, status: rule.to };
  }, TX_OPTIONS);
}

// ───────── stimulus blocks (PRD D.3.8) ─────────

/** Create (or reuse by content hash) an immutable stimulus. Rendering errors are reported, nothing is written. */
export async function createStimulusGroup(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: { titleBn?: string | null; body: string; importBatchId?: string | null },
  opts: ServiceOptions = {},
): Promise<QResult<{ stimulusGroupId: string; reused: boolean }>> {
  assertCan(actor, 'question.edit');
  return prisma.$transaction(async (tx) => {
    const r = await insertStimulus(tx, actor, input, opts);
    return r.ok ? { ok: true as const, stimulusGroupId: r.id, reused: r.reused } : r;
  }, TX_OPTIONS);
}

async function insertStimulus(
  tx: Tx,
  actor: QuestionActor,
  input: { titleBn?: string | null; body: string; importBatchId?: string | null },
  opts: ServiceOptions,
): Promise<
  { ok: true; id: string; contentHash: string; reused: boolean } | ReturnType<typeof fail>
> {
  const body = normalizeText(input.body);
  const resolve = await loadAssetResolver(tx, [body], opts.assetUrl ?? defaultAssetUrl);
  const r = renderRich(body, { resolveAsset: resolve });
  const issues: FieldIssue[] = r.issues.map((i) => ({
    path: 'body',
    code: i.code,
    message: i.message,
    ...(i.snippet ? { snippet: i.snippet } : {}),
  }));
  if (body.length === 0)
    issues.push({ path: 'body', code: 'EMPTY_FIELD', message: 'must not be empty' });
  if (issues.length > 0) return fail('invalid', issues);
  const contentHash = stimulusContentHash(
    body,
    r.assets.map((a) => a.sha256),
  );
  const title = input.titleBn ? normalizeText(input.titleBn) : null;
  const existing = await tx.stimulusGroup.findFirst({
    where: { contentHash, titleBn: title },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) return { ok: true, id: existing.id, contentHash, reused: true };
  const id = uuidv7();
  await tx.stimulusGroup.create({
    data: {
      id,
      titleBn: title,
      bodySource: body,
      bodyHtml: r.html,
      contentHash,
      createdById: actor.user.id,
      importBatchId: input.importBatchId ?? null,
    },
  });
  await writeAudit(tx, {
    ...auditBase(actor),
    action: 'question.stimulus.create',
    entityType: 'StimulusGroup',
    entityId: id,
    after: { contentHash },
  });
  return { ok: true, id, contentHash, reused: false };
}

/** Rebuild editable content from a stored version (admin context: reads answer tables on purpose). */
async function loadMcqContent(tx: Tx, versionId: string): Promise<McqContent> {
  const v = await tx.questionVersion.findUniqueOrThrow({
    where: { id: versionId },
    select: {
      language: true,
      stemSource: true,
      mcqFormat: true,
      difficulty: true,
      defaultMarks: true,
      options: {
        orderBy: { position: 'asc' },
        select: { id: true, position: true, bodySource: true },
      },
      answerKey: { select: { correctOptionId: true } },
      explanation: true,
      optionNotes: { select: { optionId: true, noteSource: true } },
    },
  });
  const positionOf = new Map(v.options.map((o) => [o.id, o.position]));
  const correct = positionOf.get(v.answerKey?.correctOptionId ?? '');
  if (!correct) throw new Error('version has no answer key');
  const e = v.explanation;
  return {
    type: 'MCQ',
    language: v.language,
    stem: v.stemSource,
    mcqFormat: v.mcqFormat ?? 'STANDARD',
    difficulty: v.difficulty,
    marks: Number(v.defaultMarks),
    options: v.options.map((o) => ({ text: o.bodySource })),
    correctOption: correct,
    explanation: e
      ? {
          tier: e.tier === 2 ? 2 : 1,
          concept: e.conceptSource,
          reasoning: e.reasoningSource,
          misconception: e.misconceptionSource,
          sourceRef: e.sourceRef,
          origin: e.origin,
          generatorLabel: e.generatorLabel,
          styleGuideVersion: e.styleGuideVersion,
        }
      : null,
    optionNotes: v.optionNotes.map((n) => ({
      position: positionOf.get(n.optionId) ?? 0,
      note: n.noteSource,
    })),
  };
}

/**
 * "Edit passage" (PRD D.3.8): a NEW StimulusGroup, plus a new version of EVERY member question pointing at
 * it, all in one transaction. Old versions keep the old group, so past attempts and papers show the passage
 * they were taken with. The new versions are live immediately: a block is never half old, half new.
 */
export async function editPassage(
  prisma: PrismaClient,
  actor: QuestionActor,
  input: {
    stimulusGroupId: string;
    body: string;
    titleBn?: string | null;
    changeNote: string;
    changeKind: Exclude<ChangeKind, 'INITIAL'>;
  },
  opts: ServiceOptions = {},
): Promise<QResult<{ newStimulusGroupId: string; versionIds: string[] }>> {
  assertCan(actor, 'question.edit');
  const note = normalizeText(input.changeNote);
  if (note.length === 0 || note.length > 500)
    return fail('invalid', [
      {
        path: 'changeNote',
        code: 'REQUIRED',
        message: 'a change note of 1 to 500 characters is required',
      },
    ]);
  return prisma.$transaction(async (tx) => {
    const members = await tx.question.findMany({
      where: { stimulusGroupId: input.stimulusGroupId },
      orderBy: { stimulusOrder: 'asc' },
      select: { id: true, currentVersionId: true },
    });
    if (members.length === 0) return fail('not_found');
    const g = await insertStimulus(tx, actor, input, opts);
    if (!g.ok) return g;
    if (g.id === input.stimulusGroupId)
      return fail('invalid', [
        { path: 'body', code: 'UNCHANGED', message: 'the passage is unchanged' },
      ]);

    const versionIds: string[] = [];
    for (const m of members) {
      await lockQuestion(tx, m.id);
      await assertQuestionScope(tx, actor, m.id, 'question.edit');
      if (!m.currentVersionId) return fail('not_found');
      const content = await loadMcqContent(tx, m.currentVersionId);
      const prepared = await prepare(tx, content, g.contentHash, opts);
      if (!prepared.version) return fail('invalid', prepared.issues);
      const last = await tx.questionVersion.aggregate({
        where: { questionId: m.id },
        _max: { versionNo: true },
      });
      const versionId = await insertVersion(tx, actor, prepared.version, {
        questionId: m.id,
        versionNo: (last._max.versionNo ?? 0) + 1,
        changeKind: input.changeKind,
        changeNote: note,
        stimulusGroupId: g.id,
        meta: {},
      });
      await tx.question.update({
        where: { id: m.id },
        data: { stimulusGroupId: g.id, currentVersionId: versionId },
      });
      await refreshQuestionSearch(m.id, tx);
      versionIds.push(versionId);
    }
    await writeAudit(tx, {
      ...auditBase(actor),
      action: 'question.stimulus.edit',
      entityType: 'StimulusGroup',
      entityId: g.id,
      before: { stimulusGroupId: input.stimulusGroupId },
      after: { stimulusGroupId: g.id, members: members.length, changeKind: input.changeKind },
    });
    return { ok: true as const, newStimulusGroupId: g.id, versionIds };
  }, TX_OPTIONS);
}

export { collectAssetIds };
export type { CqContent, McqContent, QuestionContent };
