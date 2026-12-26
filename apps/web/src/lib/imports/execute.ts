import {
  recordToContent,
  type ImportMessage,
  type ImportRecordResult,
  type ImportStimulusResult,
} from '@hsc/content-format';
import { highestRole, writeAudit } from '@hsc/db';
import type { Tx } from '@/lib/academic/nodes';
import type { AuthUser } from '@/lib/auth/authorize';
import { addAppearance } from '@/lib/questions/appearances';
import { createExamSource } from '@/lib/questions/exam-sources';
import { recordDuplicatePair } from '@/lib/questions/duplicates';
import { addFamilyMember, createFamily } from '@/lib/questions/families';
import { addMapping, replaceMappings } from '@/lib/questions/mappings';
import {
  createQuestion,
  createStimulusGroup,
  createVersion,
  publishVersion,
  type QuestionActor,
  type VersionMeta,
} from '@/lib/questions/service';
import type { AssetIndex } from './plan';
import { txAsPrisma } from './shim';
import type { RecordPlan } from './types';

// Writes ONE planned record inside the caller's transaction (PRD D.10: "Import one record"). It calls the same
// services the editor uses, so versioning, immutability, search refresh and audit have one implementation.
// Any refusal throws RecordFailure: the caller rolls the whole record back and reports it on the row.

export class RecordFailure extends Error {
  constructor(public readonly messages: ImportMessage[]) {
    super(messages[0]?.code ?? 'RECORD_FAILED');
  }
}

export interface ExecContext {
  user: AuthUser;
  batchId: string;
  assets: AssetIndex;
  /** The document's passages by key (already validated and prepared). */
  stimuli: ReadonlyMap<string, ImportStimulusResult>;
}

export interface ExecResult {
  questionId: string;
  questionCode: string;
  versionId: string | null;
  messages: ImportMessage[];
}

type Svc = {
  ok: boolean;
  error?: string;
  issues?: Array<{ path: string; code: string; message: string }>;
};

function check(r: Svc, field: string): void {
  if (r.ok) return;
  const issues = r.issues?.length
    ? r.issues.map((i): ImportMessage => ({
        level: 'ERROR',
        code: i.code,
        field: i.path || field,
        text: i.message,
      }))
    : [
        {
          level: 'ERROR' as const,
          code: (r.error ?? 'FAILED').toUpperCase(),
          field,
          text: `could not be saved (${r.error ?? 'unknown'})`,
        },
      ];
  throw new RecordFailure(issues);
}

const TRIAGE_MAP = { GREEN: 'GREEN', YELLOW: 'YELLOW', RED: 'RED', NOT_RUN: 'NOT_RUN' } as const;

/** E.13: GREEN with a human check → HUMAN_CHECKED; GREEN/YELLOW without → AI_TRIAGED; none → UNVERIFIED. */
export function verificationFor(
  rec: NonNullable<ImportRecordResult['record']>,
): 'UNVERIFIED' | 'AI_TRIAGED' | 'HUMAN_CHECKED' {
  const t = rec.triage;
  if (!t || t.status === 'NOT_RUN') return 'UNVERIFIED';
  if (t.status === 'GREEN' && t.humanCheckedBy) return 'HUMAN_CHECKED';
  if (t.status === 'GREEN' || t.status === 'YELLOW') return 'AI_TRIAGED';
  return 'UNVERIFIED';
}

function metaFor(rec: NonNullable<ImportRecordResult['record']>, batchId: string): VersionMeta {
  const t = rec.triage;
  return {
    aiTriage: t ? TRIAGE_MAP[t.status] : 'NOT_RUN',
    aiTriageCodes: t?.codes ?? [],
    humanCheckedBy: t?.humanCheckedBy ?? null,
    humanCheckedAt: t?.humanCheckedAt ? new Date(t.humanCheckedAt) : null,
    importBatchId: batchId,
  };
}

export async function executeRecord(
  tx: Tx,
  ctx: ExecContext,
  rv: ImportRecordResult,
  plan: RecordPlan,
): Promise<ExecResult> {
  const rec = rv.record;
  if (!rec || !rv.prepared)
    throw new RecordFailure([
      { level: 'ERROR', code: 'NOT_PREPARED', field: '', text: 'the row has errors' },
    ]);
  const prisma = txAsPrisma(tx);
  const actor: QuestionActor = { user: ctx.user, ipHash: null };
  const messages: ImportMessage[] = [];
  const rewrite = ctx.assets.rewriteText;
  let questionId = plan.questionId;
  let questionCode = plan.questionCode;
  let versionId: string | null = plan.latestVersionId;

  // passage block (MCQ): one immutable group, reused when the same body+title already exists
  let stimulusGroupId: string | null = null;
  if (rec.type === 'MCQ' && rec.stimulus) {
    const s = ctx.stimuli.get(rec.stimulus.stimulusKey);
    if (!s?.prepared)
      throw new RecordFailure([
        {
          level: 'ERROR',
          code: 'STIMULUS_INVALID',
          field: 'stimulus',
          text: 'the passage has errors',
        },
      ]);
    const g = await createStimulusGroup(prisma, actor, {
      titleBn: s.prepared.titleBn,
      body: s.prepared.body,
      importBatchId: ctx.batchId,
    });
    check(g, 'stimulus');
    stimulusGroupId = (g as { stimulusGroupId: string }).stimulusGroupId;
  }
  const content = recordToContent(rec, rewrite);

  if (plan.action === 'CREATE') {
    const r = await createQuestion(prisma, actor, {
      content,
      importKey: rec.importKey,
      isSample: rec.isSample ?? false,
      examOnly: rec.examOnly ?? false,
      rightsStatus: rec.rights?.rightsStatus as never,
      sourceType: (rec.rights?.sourceType ?? null) as never,
      sourceNote: rec.rights?.sourceNote ?? null,
      stimulus:
        rec.type === 'MCQ' && rec.stimulus && stimulusGroupId
          ? { groupId: stimulusGroupId, order: rec.stimulus.order }
          : null,
      publish: rec.publish === true,
      meta: metaFor(rec, ctx.batchId),
    });
    check(r, 'importKey');
    const ok = r as unknown as { questionId: string; publicCode: string; versionId: string };
    questionId = ok.questionId;
    questionCode = ok.publicCode;
    versionId = ok.versionId;
    await tx.question.update({
      where: { id: questionId },
      data: { verificationStatus: verificationFor(rec) },
    });
  } else if (plan.action === 'NEW_VERSION') {
    if (!questionId) throw new Error('NEW_VERSION without a question');
    let makeCurrent: boolean | undefined;
    if (rec.type === 'MCQ') {
      // A changed passage moves the whole block live at once (same rule as editPassage).
      const q = await tx.question.findUniqueOrThrow({
        where: { id: questionId },
        select: { stimulusGroupId: true, stimulusOrder: true },
      });
      const nextOrder = rec.stimulus?.order ?? null;
      if (q.stimulusGroupId !== stimulusGroupId || q.stimulusOrder !== nextOrder) {
        await tx.question.update({
          where: { id: questionId },
          data: { stimulusGroupId, stimulusOrder: stimulusGroupId ? nextOrder : null },
        });
        makeCurrent = true;
      }
    }
    const r = await createVersion(prisma, actor, {
      questionId,
      content,
      changeNote: rec.changeNote as string,
      changeKind: rec.changeKind as never,
      ...(makeCurrent !== undefined ? { makeCurrent } : {}),
      meta: metaFor(rec, ctx.batchId),
    });
    check(r, 'changeNote');
    versionId = (r as unknown as { versionId: string }).versionId;
    await tx.question.update({
      where: { id: questionId },
      data: { verificationStatus: verificationFor(rec) },
    });
    if (rec.publish === true)
      check(await publishVersion(prisma, actor, { questionId, versionId }), 'publish');
  } else if (!questionId) {
    throw new Error(`${plan.action} without a question`);
  }
  if (!questionId || !questionCode) throw new Error('question missing after write');

  // ── metadata: additive links (E.4, E.5, E.3) ──
  if (rec.replaceMappings && plan.mappings.length > 0) {
    check(
      await replaceMappings(prisma, actor, {
        questionId,
        source: 'IMPORT',
        mappings: plan.mappings.map((m) => ({
          chapterId: m.chapterId,
          topicId: m.topicId,
          isPrimary: m.isPrimary,
        })),
      }),
      'mappings',
    );
  } else {
    for (const m of plan.mappings) {
      if (m.exists) continue;
      const r = await addMapping(prisma, actor, {
        questionId,
        chapterId: m.chapterId,
        topicId: m.topicId,
        isPrimary: m.isPrimary,
        source: 'IMPORT',
      });
      if (!r.ok && r.error === 'mapping_exists') continue;
      check(r, 'mappings');
    }
  }

  for (const [i, a] of plan.appearances.entries()) {
    if (a.alreadyThere) continue;
    let sourceId = a.examSourceId;
    if (!sourceId) {
      // The source may have been created by an earlier record of this same batch.
      const found = await tx.examSource.findFirst({
        where: {
          examBodyId: a.source.examBodyId,
          examKind: a.source.examKind as never,
          examYear: a.source.examYear,
          paperId: a.source.paperId,
          section: a.source.section,
          setCode: a.source.setCode,
          unitCode: a.source.unitCode,
        },
        select: { id: true },
      });
      sourceId = found?.id ?? null;
    }
    if (!sourceId) {
      const created = await createExamSource(prisma, actor, {
        examBodyId: a.source.examBodyId,
        examKind: a.source.examKind,
        examYear: a.source.examYear,
        subjectId: a.source.subjectId,
        paperId: a.source.paperId,
        section: a.source.section,
        setCode: a.source.setCode,
        unitCode: a.source.unitCode,
        syllabusVariantId: a.source.syllabusVariantId,
      });
      check(created, `appearances[${i}]`);
      sourceId = (created as unknown as { examSourceId: string }).examSourceId;
    }
    const r = await addAppearance(prisma, actor, {
      questionId,
      examSourceId: sourceId,
      importBatchId: ctx.batchId,
      questionNumberLabel: a.questionNumberLabel,
      sortKey: a.sortKey,
      marks: a.marks,
      citation: a.citation,
    });
    if (!r.ok && r.error === 'appearance_exists') continue; // identical, not an error (E.4)
    if (!r.ok && (r.error === 'sort_key_taken' || r.error === 'invalid')) {
      throw new RecordFailure([
        {
          level: 'ERROR',
          code: 'APPEARANCE_SLOT_TAKEN',
          field: `appearances[${i}]`,
          text: 'this printed number or position is already taken in that paper',
        },
      ]);
    }
    check(r, `appearances[${i}]`);
  }

  if (plan.family && !plan.family.alreadyMember) {
    let familyId = plan.family.familyId;
    if (!familyId) {
      const existing = await tx.questionFamily.findUnique({
        where: { familyKey: plan.family.familyKey },
        select: { id: true },
      });
      familyId = existing?.id ?? null;
    }
    if (!familyId) {
      const f = await createFamily(prisma, actor, {
        familyKey: plan.family.familyKey,
        ...(plan.family.titleBn ? { titleBn: plan.family.titleBn } : {}),
      });
      check(f, 'family');
      familyId = (f as unknown as { familyId: string }).familyId;
    }
    check(
      await addFamilyMember(prisma, actor, {
        familyId,
        questionId,
        variantType: plan.family.variantType,
      }),
      'family',
    );
    await tx.familyMember.update({ where: { questionId }, data: { importBatchId: ctx.batchId } });
  }

  // PRD J.7: a near-duplicate warning also files the pair for the ADM-12 review queue, in this record's transaction.
  if (plan.nearDuplicate && questionId !== plan.nearDuplicate.questionId)
    await recordDuplicatePair(
      tx,
      questionId,
      plan.nearDuplicate.questionId,
      plan.nearDuplicate.similarity,
      'IMPORT',
    );

  await writeAudit(tx, {
    actorId: ctx.user.id,
    actorRole: highestRole(ctx.user.roles),
    ipHash: null,
    action: `import.row.${plan.action.toLowerCase()}`,
    entityType: 'Question',
    entityId: questionId,
    after: { batchId: ctx.batchId, importKey: rec.importKey, versionId },
  });
  return { questionId, questionCode, versionId, messages };
}
