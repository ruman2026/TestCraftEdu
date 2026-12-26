'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { QuestionContent } from '@hsc/content-format';
import type { VersionDiffDTO } from '@/dto/admin/editor';
import {
  guarded,
  INVALID,
  publicCode,
  revalidatePublicContent,
  staffActor,
} from '@/lib/admin/action-support';
import { getPrisma } from '@/lib/db';
import { addAppearance, removeAppearance, updateAppearance } from '@/lib/questions/appearances';
import { compareVersions } from '@/lib/questions/editor-read';
import {
  createQuestionFromEditor,
  previewContent,
  restoreVersion,
  updateQuestionMeta,
} from '@/lib/questions/edit';
import {
  addFamilyMember,
  createFamily,
  removeFamilyMember,
  setRepresentative,
} from '@/lib/questions/families';
import { addMapping, removeMapping, setPrimaryMapping } from '@/lib/questions/mappings';
import {
  createVersion,
  publishVersion,
  transitionQuestion,
  type QuestionActor,
} from '@/lib/questions/service';

// ADM-09 / ADM-10 server actions (PRD J.3, J.4). Authorize first, validate with Zod, then call the services the
// integration tests cover. Results are plain JSON for the client: `{ ok: true, ... }` or `{ ok: false, error, ... }`.

const PATH = '/admin/questions';
const content = z.custom<QuestionContent>(
  (v) =>
    typeof v === 'object' &&
    v !== null &&
    ((v as { type?: unknown }).type === 'MCQ' || (v as { type?: unknown }).type === 'CQ'),
);
const kinds = ['TYPO', 'ANSWER_KEY_CORRECTION', 'EXPLANATION', 'FORMATTING', 'OTHER'] as const;

type Issue = { path: string; code: string; message: string };
export type EditorResult =
  | {
      ok: true;
      versionNo?: number;
      publicCode?: string;
      notices?: number;
      reportsClosed?: number;
      status?: string;
    }
  | { ok: false; error: string; issues?: Issue[]; impact?: number };

async function idOf(
  code: string,
): Promise<{ id: string; status: string; currentVersionId: string | null } | null> {
  return getPrisma().question.findFirst({
    where: { publicCode: code, ownerTeacherId: null },
    select: { id: true, status: true, currentVersionId: true },
  });
}
const done = async (code: string, status: string): Promise<void> => {
  revalidatePath(PATH);
  revalidatePath(`${PATH}/${code}`);
  revalidatePath(`${PATH}/${code}/edit`);
  if (status === 'PUBLISHED') await revalidatePublicContent('question_edited');
};

// ───────── live preview ─────────

export async function previewAction(raw: unknown) {
  const actor = await staffActor('question.edit', PATH);
  const p = z.strictObject({ content }).safeParse(raw);
  if (!p.success) return INVALID;
  return guarded(async () => ({
    ok: true as const,
    ...(await previewContent(getPrisma(), actor, p.data.content)),
  }));
}

// ───────── OV-21 / OV-22: save as new version ─────────

const saveInput = z.strictObject({
  publicCode,
  content,
  changeKind: z.enum(kinds),
  changeNote: z.string().trim().min(1).max(500),
  expectedVersionNo: z.number().int().positive().max(100_000),
  confirmAnswerKeyChange: z.boolean().optional(),
  closeReports: z.boolean().optional(),
});

export async function saveVersionAction(raw: unknown): Promise<EditorResult> {
  const actor = await staffActor('question.edit', PATH);
  const p = saveInput.safeParse(raw);
  if (!p.success) return INVALID;
  const d = p.data;
  const q = await idOf(d.publicCode);
  if (!q) return { ok: false, error: 'not_found' };
  const r = await guarded(() =>
    createVersion(getPrisma(), actor, {
      questionId: q.id,
      content: d.content,
      changeKind: d.changeKind,
      changeNote: d.changeNote,
      expectedVersionNo: d.expectedVersionNo,
      guardAnswerKey: true,
      makeCurrent: true,
      ...(d.confirmAnswerKeyChange ? { confirmAnswerKeyChange: true } : {}),
      ...(d.closeReports ? { closeReports: true } : {}),
    }),
  );
  if (!r.ok) return r;
  await done(d.publicCode, q.status);
  return { ok: true, versionNo: r.versionNo, notices: r.notices, reportsClosed: r.reportsClosed };
}

export async function restoreVersionAction(raw: unknown): Promise<EditorResult> {
  const actor = await staffActor('question.edit', PATH);
  const r = await guarded(() => restoreVersion(getPrisma(), actor, raw));
  if (!r.ok) return r;
  const q = await idOf(r.publicCode);
  await done(r.publicCode, q?.status ?? 'DRAFT');
  return { ok: true, versionNo: r.versionNo, notices: r.notices };
}

export async function compareVersionsAction(
  raw: unknown,
): Promise<{ ok: true; diff: VersionDiffDTO } | { ok: false; error: string }> {
  const actor = await staffActor('question.edit', PATH);
  const p = z
    .strictObject({
      publicCode,
      from: z.number().int().positive(),
      to: z.number().int().positive(),
    })
    .safeParse(raw);
  if (!p.success) return INVALID;
  const diff = await compareVersions(
    getPrisma(),
    actor.user,
    p.data.publicCode,
    p.data.from,
    p.data.to,
  );
  return diff ? { ok: true, diff } : { ok: false, error: 'not_found' };
}

// ───────── metadata ─────────

export async function updateMetaAction(raw: unknown): Promise<EditorResult> {
  const actor = await staffActor('question.edit', PATH);
  const r = await guarded(() => updateQuestionMeta(getPrisma(), actor, raw));
  if (!r.ok) return r;
  const code = (raw as { publicCode?: string }).publicCode ?? '';
  revalidatePath(`${PATH}/${code}/edit`);
  if (r.publicChanged) await revalidatePublicContent('question_examonly');
  return { ok: true };
}

// ───────── lifecycle ─────────

const transitionInput = z.strictObject({
  publicCode,
  action: z.enum(['publish', 'unpublish', 'archive', 'restore']),
});

export async function transitionAction(raw: unknown): Promise<EditorResult> {
  const actor = await staffActor('question.publish', PATH);
  const p = transitionInput.safeParse(raw);
  if (!p.success) return INVALID;
  const q = await idOf(p.data.publicCode);
  if (!q) return { ok: false, error: 'not_found' };
  const r = await guarded(async () => {
    if (p.data.action === 'publish') {
      if (!q.currentVersionId) return { ok: false as const, error: 'not_publishable' as const };
      return publishVersion(getPrisma(), actor, {
        questionId: q.id,
        versionId: q.currentVersionId,
      });
    }
    return transitionQuestion(getPrisma(), actor, { questionId: q.id, action: p.data.action });
  });
  if (!r.ok) return r;
  await done(p.data.publicCode, 'PUBLISHED');
  return { ok: true, status: r.status };
}

// ───────── ADM-10: create ─────────

const createInput = z.strictObject({
  content,
  stimulus: z
    .discriminatedUnion('kind', [
      z.strictObject({
        kind: z.literal('new'),
        titleBn: z.string().trim().max(200).nullable().optional(),
        body: z.string().min(1).max(20_000),
      }),
      z.strictObject({ kind: z.literal('join'), publicCode }),
    ])
    .nullable()
    .optional(),
  mapping: z
    .strictObject({ chapterId: z.uuid(), topicId: z.uuid().nullable().optional() })
    .nullable()
    .optional(),
});

export async function createQuestionAction(raw: unknown): Promise<EditorResult> {
  const actor = await staffActor('question.edit', PATH);
  const p = createInput.safeParse(raw);
  if (!p.success) return INVALID;
  const r = await guarded(() =>
    createQuestionFromEditor(getPrisma(), actor, {
      create: { content: p.data.content },
      ...(p.data.stimulus ? { stimulus: p.data.stimulus } : {}),
      ...(p.data.mapping ? { mapping: p.data.mapping } : {}),
    }),
  );
  if (!r.ok) return r;
  revalidatePath(PATH);
  return { ok: true, publicCode: r.publicCode };
}

// ───────── OV-24 mappings, OV-25 appearances, OV-26 family ─────────

type LinkResult = { ok: true } | { ok: false; error: string; issues?: Issue[] };

const mappingInput = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('add'),
    publicCode,
    chapterId: z.uuid(),
    topicId: z.uuid().nullable().optional(),
  }),
  z.strictObject({ op: z.literal('remove'), publicCode, mappingId: z.uuid() }),
  z.strictObject({ op: z.literal('primary'), publicCode, mappingId: z.uuid() }),
]);

export async function mappingAction(raw: unknown): Promise<LinkResult> {
  const actor = await staffActor('question.edit', PATH);
  const p = mappingInput.safeParse(raw);
  if (!p.success) return INVALID;
  const d = p.data;
  const q = await idOf(d.publicCode);
  if (!q) return { ok: false, error: 'not_found' };
  const r = await guarded(() => {
    const prisma = getPrisma();
    if (d.op === 'add')
      return addMapping(prisma, actor, {
        questionId: q.id,
        chapterId: d.chapterId,
        topicId: d.topicId ?? null,
        source: 'EDITOR',
      });
    if (d.op === 'remove')
      return removeMapping(prisma, actor, { questionId: q.id, mappingId: d.mappingId });
    return setPrimaryMapping(prisma, actor, { questionId: q.id, mappingId: d.mappingId });
  });
  if (!r.ok) return r;
  await done(d.publicCode, q.status);
  return { ok: true };
}

const appearanceInput = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('add'),
    publicCode,
    examSourceId: z.uuid(),
    questionNumberLabel: z.string().trim().min(1).max(40),
    sortKey: z.number().int().min(1).max(10_000),
    citation: z.string().trim().max(500).nullable().optional(),
  }),
  z.strictObject({
    op: z.literal('update'),
    publicCode,
    appearanceId: z.uuid(),
    questionNumberLabel: z.string().trim().min(1).max(40).optional(),
    sortKey: z.number().int().min(1).max(10_000).optional(),
    citation: z.string().trim().max(500).nullable().optional(),
  }),
  z.strictObject({ op: z.literal('remove'), publicCode, appearanceId: z.uuid() }),
]);

export async function appearanceAction(raw: unknown): Promise<LinkResult> {
  const actor = await staffActor('question.edit', PATH);
  const p = appearanceInput.safeParse(raw);
  if (!p.success) return INVALID;
  const d = p.data;
  const q = await idOf(d.publicCode);
  if (!q) return { ok: false, error: 'not_found' };
  const r = await guarded(() => {
    const prisma = getPrisma();
    if (d.op === 'add')
      return addAppearance(prisma, actor, {
        questionId: q.id,
        examSourceId: d.examSourceId,
        questionNumberLabel: d.questionNumberLabel,
        sortKey: d.sortKey,
        ...(d.citation ? { citation: d.citation } : {}),
      });
    if (d.op === 'update') {
      const { op: _op, publicCode: _code, ...rest } = d;
      void _op;
      void _code;
      return updateAppearance(prisma, actor, rest);
    }
    return removeAppearance(prisma, actor, { appearanceId: d.appearanceId });
  });
  if (!r.ok) return r;
  await done(d.publicCode, q.status);
  return { ok: true };
}

const VARIANTS = [
  'EXACT_REPEAT',
  'REWORDED',
  'OPTIONS_CHANGED',
  'NUMBERS_CHANGED',
  'CONCEPT_SAME',
] as const;
const familyInput = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('create'), publicCode, variantType: z.enum(VARIANTS) }),
  z.strictObject({
    op: z.literal('join'),
    publicCode,
    familyKey: z.string().trim().min(1).max(80),
    variantType: z.enum(VARIANTS),
  }),
  z.strictObject({ op: z.literal('remove'), publicCode }),
  z.strictObject({ op: z.literal('representative'), publicCode }),
]);

export async function familyAction(raw: unknown): Promise<LinkResult> {
  const actor = await staffActor('question.edit', PATH);
  const p = familyInput.safeParse(raw);
  if (!p.success) return INVALID;
  const d = p.data;
  const q = await idOf(d.publicCode);
  if (!q) return { ok: false, error: 'not_found' };
  const r = await guarded(async (): Promise<LinkResult> => runFamily(actor, q.id, d));
  if (!r.ok) return r;
  await done(d.publicCode, q.status);
  return { ok: true };
}

async function runFamily(
  actor: QuestionActor,
  questionId: string,
  d: z.infer<typeof familyInput>,
): Promise<LinkResult> {
  const prisma = getPrisma();
  if (d.op === 'remove') return removeFamilyMember(prisma, actor, { questionId });
  if (d.op === 'representative') {
    const m = await prisma.familyMember.findUnique({
      where: { questionId },
      select: { familyId: true },
    });
    return m
      ? setRepresentative(prisma, actor, { familyId: m.familyId, questionId })
      : { ok: false, error: 'not_in_family' };
  }
  if (d.op === 'create') {
    const f = await createFamily(prisma, actor, {});
    if (!f.ok) return f;
    return addFamilyMember(prisma, actor, {
      familyId: f.familyId,
      questionId,
      variantType: d.variantType,
    });
  }
  const fam = await prisma.questionFamily.findUnique({
    where: { familyKey: d.familyKey },
    select: { id: true },
  });
  if (!fam) return { ok: false, error: 'family_not_found' };
  return addFamilyMember(prisma, actor, {
    familyId: fam.id,
    questionId,
    variantType: d.variantType,
  });
}
