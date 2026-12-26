import type { AssetRef, ImportMessage, ImportRecordResult } from '@hsc/content-format';
import type { Tx } from '@/lib/academic/nodes';
import { authorize, type AuthUser } from '@/lib/auth/authorize';
import { defaultAssetUrl } from '@/lib/questions/assets';
import { libraryKey, ORIGINALS_PREFIX, type StagedAsset } from './asset-store';
import {
  hasError,
  type Decision,
  type RecordPlan,
  type ResolvedAppearance,
  type ResolvedFamily,
  type ResolvedMapping,
} from './types';

// Row planning (PRD E.4-E.8): decides CREATE / NEW_VERSION / SKIP_IDENTICAL / METADATA_ONLY / ERROR /
// HELD_DUPLICATE for one validated record against the database as it is NOW. The dry run calls it to predict
// and the commit job calls it again inside the record's transaction, so the database state at commit time is
// what decides. It writes nothing.

const err = (code: string, field: string, text: string): ImportMessage => ({
  level: 'ERROR',
  code,
  field,
  text,
});
const warn = (code: string, field: string, text: string): ImportMessage => ({
  level: 'WARNING',
  code,
  field,
  text,
});
const BOARD = new Set(['HSC_BOARD', 'SSC_BOARD']);
const SHA_REF = /asset:sha256:([0-9a-f]{64})/g;
const UUID_REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const NEAR_DUPLICATE_THRESHOLD = 0.85;

// ───────── asset index (media library by sha256) ─────────

export interface AssetIndex {
  /** Resolver for content-format: accepts `sha256:<hex>` as written in the file, or a media id after rewriting. */
  resolve(ref: string): AssetRef | null;
  /** Rewrites `asset:sha256:<hex>` to `asset:<mediaId>` for assets that exist, so hashes are stable. */
  rewriteText(text: string): string;
}

/** Look up every `asset:sha256:` reference of the document once. Missing ones stay unresolved (ASSET_MISSING). */
/** A deterministic UUID-shaped id for an asset that is in the package but not yet a MediaAsset (dry run only). */
const provisionalId = (sha: string) =>
  `${sha.slice(0, 8)}-${sha.slice(8, 12)}-7${sha.slice(13, 16)}-8${sha.slice(17, 20)}-${sha.slice(20, 32)}`;

export async function buildAssetIndex(
  db: Tx,
  documentText: string,
  staged: readonly StagedAsset[] = [],
): Promise<AssetIndex> {
  const shas = [...new Set([...documentText.matchAll(SHA_REF)].map((m) => m[1] as string))];
  const rows = shas.length
    ? await db.mediaAsset.findMany({
        where: { sha256: { in: shas } },
        select: {
          id: true,
          sha256: true,
          r2Key: true,
          widthPx: true,
          heightPx: true,
          altTextBn: true,
        },
      })
    : [];
  const bySha = new Map<string, AssetRef>();
  const byId = new Map<string, AssetRef>();
  // Archived originals are never served: such a file cannot be shown, even if a package brings it again.
  const archived = new Set<string>();
  for (const r of rows) {
    if (r.r2Key.startsWith(ORIGINALS_PREFIX)) {
      archived.add(r.sha256);
      continue;
    }
    const ref: AssetRef = {
      id: r.id,
      sha256: r.sha256,
      url: defaultAssetUrl(r.r2Key),
      widthPx: r.widthPx,
      heightPx: r.heightPx,
      altText: r.altTextBn,
    };
    bySha.set(r.sha256, ref);
    byId.set(r.id, ref);
  }
  // Files that came in the ZIP count as present during the dry run; the commit creates their MediaAsset rows first.
  for (const s of staged) {
    if (bySha.has(s.sha256) || archived.has(s.sha256) || s.original) continue;
    const ref: AssetRef = {
      id: provisionalId(s.sha256),
      sha256: s.sha256,
      url: defaultAssetUrl(libraryKey(s)),
      widthPx: s.widthPx,
      heightPx: s.heightPx,
      altText: null,
    };
    bySha.set(s.sha256, ref);
    byId.set(ref.id, ref);
  }
  return {
    resolve(ref) {
      if (ref.startsWith('sha256:')) return bySha.get(ref.slice(7)) ?? null;
      return UUID_REF.test(ref) ? (byId.get(ref) ?? null) : null;
    },
    rewriteText: (t) =>
      t.replace(SHA_REF, (whole, sha: string) => {
        const a = bySha.get(sha);
        return a ? `asset:${a.id}` : whole;
      }),
  };
}

// ───────── reference lookups (cached per job run, bounded by the codes in the file) ─────────

interface SubjectRef {
  id: string;
  curriculumVersionId: string;
  levelId: string;
  code: string;
  nameEn: string;
  effectiveFrom: number;
  effectiveTo: number | null;
}
interface PaperRef {
  id: string;
  paperNo: number;
}

export class RefCache {
  private subjects = new Map<string, SubjectRef[]>();
  private papers = new Map<string, PaperRef | null>();
  private chapters = new Map<string, { id: string; status: string; nameEn: string } | null>();
  private topics = new Map<string, { id: string; status: string } | null>();
  private bodies = new Map<string, Array<{ id: string; type: string }>>();
  private variants = new Map<string, string | null>();

  constructor(private readonly db: Tx) {}

  /** Subject by code; with a year, the curriculum version in force that year, else the current one. */
  async subject(code: string, year?: number): Promise<SubjectRef | null> {
    let list = this.subjects.get(code);
    if (!list) {
      const rows = await this.db.subject.findMany({
        where: { code },
        select: {
          id: true,
          code: true,
          nameEn: true,
          curriculumVersionId: true,
          curriculumVersion: {
            select: { levelId: true, effectiveFromYear: true, effectiveToYear: true },
          },
        },
      });
      list = rows.map((r) => ({
        id: r.id,
        code: r.code,
        nameEn: r.nameEn,
        curriculumVersionId: r.curriculumVersionId,
        levelId: r.curriculumVersion.levelId,
        effectiveFrom: r.curriculumVersion.effectiveFromYear,
        effectiveTo: r.curriculumVersion.effectiveToYear,
      }));
      this.subjects.set(code, list);
    }
    if (year !== undefined) {
      const hit = list.find(
        (s) => s.effectiveFrom <= year && (s.effectiveTo === null || year <= s.effectiveTo),
      );
      if (hit) return hit;
    }
    return list.find((s) => s.effectiveTo === null) ?? list[0] ?? null;
  }

  async paper(subjectId: string, paperNo: number): Promise<PaperRef | null> {
    const k = `${subjectId}:${paperNo}`;
    if (!this.papers.has(k))
      this.papers.set(
        k,
        await this.db.paper.findUnique({
          where: { subjectId_paperNo: { subjectId, paperNo } },
          select: { id: true, paperNo: true },
        }),
      );
    return this.papers.get(k) ?? null;
  }

  async chapter(paperId: string, chapterNo: number) {
    const k = `${paperId}:${chapterNo}`;
    if (!this.chapters.has(k))
      this.chapters.set(
        k,
        await this.db.chapter.findUnique({
          where: { paperId_chapterNo: { paperId, chapterNo } },
          select: { id: true, status: true, nameEn: true },
        }),
      );
    return this.chapters.get(k) ?? null;
  }

  async topic(chapterId: string, slug: string) {
    const k = `${chapterId}:${slug}`;
    if (!this.topics.has(k))
      this.topics.set(
        k,
        await this.db.topic.findUnique({
          where: { chapterId_slug: { chapterId, slug } },
          select: { id: true, status: true },
        }),
      );
    return this.topics.get(k) ?? null;
  }

  async body(code: string): Promise<Array<{ id: string; type: string }>> {
    if (!this.bodies.has(code))
      this.bodies.set(
        code,
        await this.db.examBody.findMany({ where: { code }, select: { id: true, type: true } }),
      );
    return this.bodies.get(code) ?? [];
  }

  async variant(curriculumVersionId: string, code: string): Promise<string | null> {
    const k = `${curriculumVersionId}:${code}`;
    if (!this.variants.has(k)) {
      const v = await this.db.syllabusVariant.findUnique({
        where: { curriculumVersionId_code: { curriculumVersionId, code } },
        select: { id: true },
      });
      this.variants.set(k, v?.id ?? null);
    }
    return this.variants.get(k) ?? null;
  }
}

// ───────── in-file bookkeeping shared by one dry run / commit pass ─────────

export interface PlanState {
  /** duplicateHash → first row index in this file (a later row with the same hash is held against it). */
  seenDuplicate: Map<string, number>;
  /** `${source natural key}|n:<number>` or `|k:<sortKey>` → importKey that claimed the slot in this file. */
  slots: Map<string, string>;
}
export const newPlanState = (): PlanState => ({ seenDuplicate: new Map(), slots: new Map() });

export interface PlanContext {
  db: Tx;
  user: AuthUser;
  mode: 'CREATE_ONLY' | 'UPSERT';
  refs: RefCache;
  state: PlanState;
}

const sourceKeyText = (s: ResolvedAppearance['source']) =>
  [
    s.examBodyId,
    s.examKind,
    s.examYear,
    s.paperId ?? '',
    s.section,
    s.setCode ?? '',
    s.unitCode ?? '',
  ].join('|');

// ───────── resolving codes ─────────

async function resolveMappings(
  ctx: PlanContext,
  rv: ImportRecordResult,
  existingQuestionId: string | null,
  messages: ImportMessage[],
): Promise<ResolvedMapping[]> {
  const rec = rv.record;
  if (!rec?.mappings?.length) return [];
  const have = existingQuestionId
    ? await ctx.db.questionAcademicMapping.findMany({
        where: { questionId: existingQuestionId },
        select: { chapterId: true, topicId: true },
      })
    : [];
  const out: ResolvedMapping[] = [];
  for (const [i, m] of rec.mappings.entries()) {
    const f = (x: string) => `mappings[${i}].${x}`;
    const subject = await ctx.refs.subject(m.subject);
    if (!subject) {
      messages.push(err('UNKNOWN_SUBJECT', f('subject'), `no subject with code "${m.subject}"`));
      continue;
    }
    const paper = await ctx.refs.paper(subject.id, m.paper);
    if (!paper) {
      messages.push(err('UNKNOWN_PAPER', f('paper'), `${subject.nameEn} has no paper ${m.paper}`));
      continue;
    }
    const chapter = await ctx.refs.chapter(paper.id, m.chapter);
    if (!chapter) {
      messages.push(
        err(
          'UNKNOWN_CHAPTER',
          f('chapter'),
          `${subject.nameEn} paper ${m.paper} has no chapter ${m.chapter}`,
        ),
      );
      continue;
    }
    if (chapter.status === 'ARCHIVED') {
      messages.push(err('CHAPTER_ARCHIVED', f('chapter'), `chapter ${m.chapter} is archived`));
      continue;
    }
    let topicId: string | null = null;
    if (m.topic) {
      const t = await ctx.refs.topic(chapter.id, m.topic);
      if (!t) {
        messages.push(
          err('UNKNOWN_TOPIC', f('topic'), `chapter ${m.chapter} has no topic "${m.topic}"`),
        );
        continue;
      }
      if (t.status === 'ARCHIVED') {
        messages.push(err('TOPIC_ARCHIVED', f('topic'), `topic "${m.topic}" is archived`));
        continue;
      }
      topicId = t.id;
    }
    if (out.some((o) => o.chapterId === chapter.id && o.topicId === topicId)) {
      messages.push(
        err('MAPPING_DUPLICATE', `mappings[${i}]`, 'the same chapter and topic is listed twice'),
      );
      continue;
    }
    out.push({
      chapterId: chapter.id,
      topicId,
      isPrimary: m.primary === true,
      exists: have.some((h) => h.chapterId === chapter.id && h.topicId === topicId),
    });
  }
  if (out.filter((m) => m.isPrimary).length > 1)
    messages.push(err('MAPPING_PRIMARY', 'mappings', 'only one mapping can be primary'));
  return out;
}

async function resolveAppearances(
  ctx: PlanContext,
  rv: ImportRecordResult,
  existingQuestionId: string | null,
  questionType: 'MCQ' | 'CQ',
  messages: ImportMessage[],
): Promise<ResolvedAppearance[]> {
  const rec = rv.record;
  if (!rec?.appearances?.length) return [];
  const out: ResolvedAppearance[] = [];
  for (const [i, a] of rec.appearances.entries()) {
    const f = (x: string) => `appearances[${i}].${x}`;
    const bodies = await ctx.refs.body(a.body);
    if (bodies.length === 0) {
      messages.push(err('UNKNOWN_BODY', f('body'), `no exam body with code "${a.body}"`));
      continue;
    }
    if (bodies.length > 1) {
      messages.push(
        err('AMBIGUOUS_BODY', f('body'), `the code "${a.body}" belongs to more than one exam body`),
      );
      continue;
    }
    const body = bodies[0] as { id: string };
    const subject = await ctx.refs.subject(a.subject, a.year);
    if (!subject) {
      messages.push(err('UNKNOWN_SUBJECT', f('subject'), `no subject with code "${a.subject}"`));
      continue;
    }
    let paperId: string | null = null;
    if (a.paper != null) {
      const p = await ctx.refs.paper(subject.id, a.paper);
      if (!p) {
        messages.push(
          err('UNKNOWN_PAPER', f('paper'), `${subject.nameEn} has no paper ${a.paper}`),
        );
        continue;
      }
      paperId = p.id;
    }
    let syllabusVariantId: string | null = null;
    if (a.syllabusVariant) {
      syllabusVariantId = await ctx.refs.variant(subject.curriculumVersionId, a.syllabusVariant);
      if (!syllabusVariantId) {
        messages.push(
          err(
            'UNKNOWN_SYLLABUS_VARIANT',
            f('syllabusVariant'),
            `no short syllabus "${a.syllabusVariant}"`,
          ),
        );
        continue;
      }
    }
    if (BOARD.has(a.examKind) && a.set != null) continue; // BOARD_SET_NOT_ALLOWED was reported by validation
    if (
      (questionType === 'MCQ' && a.section === 'CQ') ||
      (questionType === 'CQ' && a.section === 'MCQ')
    ) {
      messages.push(
        err(
          'SECTION_MISMATCH',
          f('section'),
          `a ${questionType} question cannot appear in a ${a.section} section`,
        ),
      );
      continue;
    }
    const source = {
      examBodyId: body.id,
      examKind: a.examKind,
      examYear: a.year,
      subjectId: subject.id,
      paperId,
      section: a.section,
      setCode: a.set ?? null,
      unitCode: a.unit ?? null,
      syllabusVariantId,
      citation: null,
    };
    const existing = await ctx.db.examSource.findFirst({
      where: {
        examBodyId: source.examBodyId,
        examKind: a.examKind as never,
        examYear: a.year,
        paperId,
        section: a.section,
        setCode: source.setCode,
        unitCode: source.unitCode,
      },
      select: { id: true, status: true, syllabusVariantId: true },
    });
    if (existing) {
      if (existing.status === 'ARCHIVED') {
        messages.push(
          err('EXAMSOURCE_ARCHIVED', `appearances[${i}]`, 'this exam paper is archived'),
        );
        continue;
      }
      if (existing.syllabusVariantId !== syllabusVariantId) {
        messages.push(
          err(
            'EXAMSOURCE_VARIANT_MISMATCH',
            f('syllabusVariant'),
            'this paper already exists with a different syllabus',
          ),
        );
        continue;
      }
    } else if (!authorize(ctx.user, 'academic.manage').ok) {
      messages.push(
        err(
          'EXAM_SOURCE_NOT_ALLOWED',
          `appearances[${i}]`,
          'this exam paper does not exist yet and you may not create it',
        ),
      );
      continue;
    }

    // slot checks: the printed number and the sort position must be free (E.4)
    let alreadyThere = false;
    if (existing) {
      const clash = await ctx.db.questionAppearance.findMany({
        where: {
          examSourceId: existing.id,
          OR: [{ questionNumberLabel: a.questionNumber }, { sortKey: a.sortKey }],
        },
        select: { questionId: true, question: { select: { publicCode: true } } },
      });
      const other = clash.find((c) => c.questionId !== existingQuestionId);
      if (other) {
        messages.push(
          err(
            'APPEARANCE_SLOT_TAKEN',
            `appearances[${i}]`,
            `question ${a.questionNumber} of this paper is already taken by ${other.question.publicCode}`,
          ),
        );
        continue;
      }
      alreadyThere = clash.some((c) => c.questionId === existingQuestionId);
    }
    const base = sourceKeyText(source);
    for (const slot of [`${base}|n:${a.questionNumber}`, `${base}|k:${a.sortKey}`]) {
      const taker = ctx.state.slots.get(slot);
      if (taker && taker !== rv.importKey) {
        messages.push(
          err(
            'APPEARANCE_SLOT_TAKEN',
            `appearances[${i}]`,
            `question ${a.questionNumber} of this paper is also claimed by "${taker}" in this file`,
          ),
        );
        break;
      }
      ctx.state.slots.set(slot, rv.importKey);
    }
    out.push({
      source: { ...source, citation: null },
      examSourceId: existing?.id ?? null,
      questionNumberLabel: a.questionNumber,
      sortKey: a.sortKey,
      marks: a.marks ?? null,
      citation: a.citation ?? null,
      alreadyThere,
    });
  }
  return out;
}

async function resolveFamily(
  ctx: PlanContext,
  rv: ImportRecordResult,
  existingQuestionId: string | null,
  messages: ImportMessage[],
): Promise<ResolvedFamily | null> {
  const fam = rv.record?.family;
  if (!fam) return null;
  const family = await ctx.db.questionFamily.findUnique({
    where: { familyKey: fam.familyKey },
    select: { id: true, status: true },
  });
  if (family?.status === 'ARCHIVED') {
    messages.push(err('FAMILY_ARCHIVED', 'family.familyKey', 'this family is archived'));
    return null;
  }
  let alreadyMember = false;
  if (existingQuestionId) {
    const m = await ctx.db.familyMember.findUnique({
      where: { questionId: existingQuestionId },
      select: { familyId: true },
    });
    if (m && family && m.familyId === family.id) alreadyMember = true;
    else if (m) {
      messages.push(
        err(
          'FAMILY_CONFLICT',
          'family.familyKey',
          'this question is already in another family; move it by hand',
        ),
      );
      return null;
    }
  }
  return {
    familyKey: fam.familyKey,
    variantType: fam.variantType,
    titleBn: fam.titleBn ?? null,
    familyId: family?.id ?? null,
    alreadyMember,
  };
}

// ───────── the planner ─────────

export async function planRecord(
  ctx: PlanContext,
  rv: ImportRecordResult,
  decision: { decision: Decision | null; reason: string | null } = { decision: null, reason: null },
): Promise<RecordPlan> {
  const blank = (action: RecordPlan['action'], messages: ImportMessage[]): RecordPlan => ({
    action,
    messages,
    questionId: null,
    questionCode: null,
    latestVersionId: null,
    latestVersionNo: null,
    questionStatus: null,
    mappings: [],
    appearances: [],
    family: null,
  });
  const messages: ImportMessage[] = [...rv.messages];
  const rec = rv.record;
  if (!rec || hasError(messages) || !rv.prepared) return blank('ERROR', messages);
  const p = rv.prepared;

  const q = await ctx.db.question.findUnique({
    where: { importKey: rec.importKey },
    select: {
      id: true,
      publicCode: true,
      type: true,
      status: true,
      versions: {
        orderBy: { versionNo: 'desc' },
        take: 1,
        select: { id: true, versionNo: true, versionHash: true },
      },
    },
  });

  let held: { id: string; publicCode: string } | null = null;
  let heldInFile: number | null = null;
  if (!q) {
    held = await ctx.db.question.findFirst({
      where: {
        importKey: { not: rec.importKey },
        currentVersion: { duplicateHash: p.duplicateHash },
      },
      select: { id: true, publicCode: true },
    });
    if (!held) {
      const first = ctx.state.seenDuplicate.get(p.duplicateHash);
      if (first !== undefined && first !== rv.index) heldInFile = first;
      else ctx.state.seenDuplicate.set(p.duplicateHash, rv.index);
    }
  }

  // ── held duplicates and the importer's decision (E.7, OV-04) ──
  if (held || heldInFile !== null) {
    const where = held
      ? `question ${held.publicCode}`
      : `row ${(heldInFile as number) + 1} of this file`;
    if (decision.decision === null) {
      messages.push(err('HELD_DUPLICATE', 'stem', `is the same as ${where}. Choose what to do`));
      return {
        ...blank('HELD_DUPLICATE', messages),
        questionId: held?.id ?? null,
        questionCode: held?.publicCode ?? null,
      };
    }
    if (decision.decision === 'SAME_ADD_APPEARANCE') {
      if (!held) {
        messages.push(
          err(
            'HELD_DUPLICATE',
            'stem',
            `is the same as ${where}; it can only be added once that row is imported`,
          ),
        );
        return blank('HELD_DUPLICATE', messages);
      }
      return planMetadata(ctx, rv, held.id, held.publicCode, 'METADATA_ONLY', messages);
    }
    if (decision.decision === 'VARIANT' && !rec.family) {
      messages.push(
        err(
          'VARIANT_NEEDS_FAMILY',
          'family',
          'a variant needs a "family" (familyKey and variantType) in the record',
        ),
      );
      return blank('ERROR', messages);
    }
    // VARIANT or DIFFERENT: create it as a new question
    messages.push(
      warn(
        'DUPLICATE_OVERRIDDEN',
        'stem',
        `created although it matches ${where} (${decision.decision === 'VARIANT' ? 'variant' : 'different'})`,
      ),
    );
  }

  if (q && q.type !== rec.type) {
    messages.push(
      err('TYPE_CHANGE_NOT_ALLOWED', 'type', `this key already belongs to a ${q.type} question`),
    );
    return blank('ERROR', messages);
  }

  const latest = q?.versions[0] ?? null;
  const identical = !!latest && latest.versionHash === p.versionHash;

  if (q && !identical) {
    if (ctx.mode === 'CREATE_ONLY') {
      messages.push(
        err(
          'KEY_EXISTS_CONTENT_DIFFERS',
          'importKey',
          'this key already exists with different content; use UPSERT mode to add a new version',
        ),
      );
      return { ...blank('ERROR', messages), questionId: q.id, questionCode: q.publicCode };
    }
    if (!rec.changeNote?.trim())
      messages.push(
        err(
          'CHANGE_NOTE_REQUIRED',
          'changeNote',
          'a change note is required when the content differs',
        ),
      );
    if (!rec.changeKind)
      messages.push(
        err(
          'CHANGE_KIND_REQUIRED',
          'changeKind',
          'a change kind is required when the content differs',
        ),
      );
  }

  const mappings = await resolveMappings(ctx, rv, q?.id ?? null, messages);
  const appearances = await resolveAppearances(ctx, rv, q?.id ?? null, rec.type, messages);
  const family = await resolveFamily(ctx, rv, q?.id ?? null, messages);
  const plan: RecordPlan = {
    action: 'CREATE',
    messages,
    questionId: q?.id ?? null,
    questionCode: q?.publicCode ?? null,
    latestVersionId: latest?.id ?? null,
    latestVersionNo: latest?.versionNo ?? null,
    questionStatus: q?.status ?? null,
    mappings,
    appearances,
    family,
  };
  if (hasError(messages)) return { ...plan, action: 'ERROR' };

  if (!q) {
    plan.action = 'CREATE';
    await nearDuplicate(ctx, rv, plan);
    return plan;
  }
  if (!identical) {
    plan.action = 'NEW_VERSION';
    if (q.status === 'PUBLISHED' && !rec.publish)
      messages.push(
        warn(
          'VERSION_NOT_CURRENT',
          'changeNote',
          'saved as a new version; publish it to make it live',
        ),
      );
    await nearDuplicate(ctx, rv, plan);
    return plan;
  }
  const adds =
    plan.mappings.some((m) => !m.exists) ||
    plan.appearances.some((a) => !a.alreadyThere) ||
    (plan.family !== null && !plan.family.alreadyMember);
  plan.action = adds ? 'METADATA_ONLY' : 'SKIP_IDENTICAL';
  return plan;
}

/** Existing question + identical content (or "same question" decision): only links are added. */
async function planMetadata(
  ctx: PlanContext,
  rv: ImportRecordResult,
  questionId: string,
  questionCode: string,
  action: 'METADATA_ONLY',
  messages: ImportMessage[],
): Promise<RecordPlan> {
  const rec = rv.record;
  const q = await ctx.db.question.findUniqueOrThrow({
    where: { id: questionId },
    select: {
      status: true,
      type: true,
      versions: { orderBy: { versionNo: 'desc' }, take: 1, select: { id: true, versionNo: true } },
    },
  });
  const mappings = await resolveMappings(ctx, rv, questionId, messages);
  const appearances = await resolveAppearances(ctx, rv, questionId, rec?.type ?? q.type, messages);
  const family = await resolveFamily(ctx, rv, questionId, messages);
  const plan: RecordPlan = {
    action,
    messages,
    questionId,
    questionCode,
    latestVersionId: q.versions[0]?.id ?? null,
    latestVersionNo: q.versions[0]?.versionNo ?? null,
    questionStatus: q.status,
    mappings,
    appearances,
    family,
  };
  return hasError(messages) ? { ...plan, action: 'ERROR' } : plan;
}

/** Warning only (E.7): trigram similarity >= 0.85 inside the same subject. Skipped when the record has no subject. */
async function nearDuplicate(
  ctx: PlanContext,
  rv: ImportRecordResult,
  plan: RecordPlan,
): Promise<void> {
  const rec = rv.record;
  if (!rec || !rv.prepared) return;
  const subjectIds = new Set<string>();
  for (const m of plan.mappings) {
    const ch = await ctx.db.chapter.findUnique({
      where: { id: m.chapterId },
      select: { paper: { select: { subjectId: true } } },
    });
    if (ch) subjectIds.add(ch.paper.subjectId);
  }
  for (const a of plan.appearances) subjectIds.add(a.source.subjectId);
  if (subjectIds.size === 0) return;
  const text = rv.prepared.searchText;
  if (text.length < 20) return;
  const ids = [...subjectIds];
  const rows = await ctx.db.$queryRaw<Array<{ id: string; publicCode: string; sim: number }>>`
    SELECT q.id AS id, q."publicCode" AS "publicCode", similarity(s."searchText", ${text}) AS sim
    FROM "QuestionSearch" s JOIN "Question" q ON q.id = s."questionId"
    WHERE s."subjectIds" && ${ids}::uuid[]
      AND s."searchText" % ${text}
      AND q."importKey" IS DISTINCT FROM ${rec.importKey}
    ORDER BY sim DESC LIMIT 1`;
  const top = rows[0];
  if (top && top.sim >= NEAR_DUPLICATE_THRESHOLD) {
    plan.messages.push(
      warn(
        'NEAR_DUPLICATE',
        'stem',
        `looks similar (${Math.round(top.sim * 100)}%) to ${top.publicCode}`,
      ),
    );
    plan.nearDuplicate = { questionId: top.id, similarity: Number(top.sim) };
  }
}
