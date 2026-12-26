import { Prisma, type PrismaClient } from '@hsc/db';
import {
  PUBLIC_QUESTION_WHERE,
  publicQuestionSelect,
  toPublicQuestionDTO,
} from '@/dto/public/questions';
import {
  PRACTICE_SESSION_MAX,
  practiceSessionSchema,
  type PracticeHeading,
  type PracticeSessionDTO,
  type PracticeSource,
} from '@/dto/student/practice-session';
import { authorize, type AuthUser } from '../auth/authorize';
import {
  appearancesFor,
  loadVariations,
  resolveBoardSource,
  resolveHscScope,
  sectionFromSlug,
} from '../public-browse';
import { PUBLIC_Q_SQL, resolveSubject } from '../personal/rows';
import { claimMistakeSession, planLimitOutcome, type PlanLimitOutcome } from '../plans/limits';
import { bypassesGating, chapterPreviewCutoff, readDefaultPreviewPercent } from '../gating/preview';
import { guestCounterToday } from '../reveal/guest-limits';
import { newSeed, pickSession, type PoolRow } from './order';
import { loadPracticeSettings } from './settings';

// Practice session builder (PRD C.4, K.3, STU-02). Rebuilt from the URL source on every load: the pool is the
// publicly visible questions of the chapter, topic or board paper section (PUBLIC_QUESTION_WHERE, so examOnly,
// drafts and samples never enter a session). The signed-in student's own state only orders the pool; nothing
// answer-bearing is selected here.

type Db = PrismaClient | Prisma.TransactionClient;

/** Enough rows to fill a session of ≤ 50 with whole passage blocks, without reading a whole chapter. */
const POOL_ROWS = 300;

export type PracticeSessionOutcome =
  | { status: 200; body: PracticeSessionDTO }
  | { status: 401; code: 'LOGIN_REQUIRED' }
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' }
  | { status: 429; code: 'GUEST_LIMIT_REACHED' }
  | PlanLimitOutcome;

export interface SessionCaller {
  user: AuthUser | null;
  /** The guest's device id from a valid signed cookie; null = none yet (nothing used today). */
  guestDeviceId: string | null;
  ipScopeKey: string;
}

type Scope =
  | {
      chapterId: string;
      topicId: string | null;
      /** The chapter's own free-preview percent; null = the platform default (P2-S10a). */
      freePreviewPercent: number | null;
      /** Guest / Free student: the last question of the chapter's free preview. null = no limit. */
      cutoffId: string | null;
    }
  | { sourceId: string }
  | { personal: 'mistakes' | 'bookmarks'; subjectId: string | null };

interface RankedRow {
  id: string;
  uk: string;
  so: number | null;
}

/**
 * Rank 0 = never answered, 1 = last answer wrong, 2 = the rest (C.4). A unit (passage block) takes its members'
 * best rank. Seeded md5 order within a rank keeps a session reproducible from its URL (and in tests).
 */
async function rankedPool(
  db: Db,
  scope: Scope,
  userId: string | null,
  seed: string,
): Promise<{ rows: PoolRow[]; truncated: boolean }> {
  let rows: RankedRow[];
  if ('personal' in scope) {
    rows = await personalPool(db, scope, userId, seed);
  } else if ('sourceId' in scope) {
    rows = await db.$queryRaw<RankedRow[]>`
      WITH pool AS (
        SELECT q.id, q."stimulusGroupId" AS gid, q."stimulusOrder" AS so,
          CASE WHEN s."userId" IS NULL OR s."attempts" = 0 THEN 0
               WHEN s."lastWasCorrect" = false THEN 1 ELSE 2 END AS r
        FROM "QuestionAppearance" a
        JOIN "Question" q ON q.id = a."questionId"
        LEFT JOIN "UserQuestionState" s ON s."questionId" = q.id AND s."userId" = ${userId}::uuid
        WHERE a."examSourceId" = ${scope.sourceId}::uuid
          AND q.status = 'PUBLISHED' AND q."isSample" = false AND q."examOnly" = false
          AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
      )
      SELECT id::text AS id, coalesce(gid, id)::text AS uk, so,
        min(r) OVER (PARTITION BY coalesce(gid, id)) AS ur
      FROM pool
      ORDER BY ur, md5(${seed} || coalesce(gid, id)::text), uk, so NULLS FIRST, id
      LIMIT ${POOL_ROWS + 1}`;
  } else {
    rows = await db.$queryRaw<RankedRow[]>`
      WITH pool AS (
        SELECT DISTINCT q.id, q."stimulusGroupId" AS gid, q."stimulusOrder" AS so,
          CASE WHEN s."userId" IS NULL OR s."attempts" = 0 THEN 0
               WHEN s."lastWasCorrect" = false THEN 1 ELSE 2 END AS r
        FROM "QuestionAcademicMapping" m
        JOIN "Question" q ON q.id = m."questionId"
        LEFT JOIN "UserQuestionState" s ON s."questionId" = q.id AND s."userId" = ${userId}::uuid
        WHERE m."chapterId" = ${scope.chapterId}::uuid
          AND (${scope.topicId}::uuid IS NULL OR m."topicId" = ${scope.topicId}::uuid)
          AND (${scope.cutoffId}::uuid IS NULL OR q.id <= ${scope.cutoffId}::uuid)
          AND q.status = 'PUBLISHED' AND q."isSample" = false AND q."examOnly" = false
          AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL
      )
      SELECT id::text AS id, coalesce(gid, id)::text AS uk, so,
        min(r) OVER (PARTITION BY coalesce(gid, id)) AS ur
      FROM pool
      ORDER BY ur, md5(${seed} || coalesce(gid, id)::text), uk, so NULLS FIRST, id
      LIMIT ${POOL_ROWS + 1}`;
  }
  const truncated = rows.length > POOL_ROWS;
  return {
    rows: rows.slice(0, POOL_ROWS).map((r) => ({ id: r.id, unitKey: r.uk, stimulusOrder: r.so })),
    truncated,
  };
}

/**
 * The student's active mistakes or bookmarks (publicly visible only), plus every public member of a passage block one
 * of them belongs to, so a stimulus block is never split (PRD D.3.8, H.4). Seeded order, reproducible from the URL.
 */
async function personalPool(
  db: Db,
  scope: { personal: 'mistakes' | 'bookmarks'; subjectId: string | null },
  userId: string | null,
  seed: string,
): Promise<RankedRow[]> {
  if (!userId) return [];
  const mine =
    scope.personal === 'mistakes'
      ? Prisma.sql`SELECT q.id, q."stimulusGroupId" AS gid FROM "MistakeEntry" x JOIN "Question" q ON q.id = x."questionId"
          WHERE x."userId" = ${userId}::uuid AND x."status" = 'ACTIVE'::"MistakeStatus"`
      : Prisma.sql`SELECT q.id, q."stimulusGroupId" AS gid FROM "Bookmark" x JOIN "Question" q ON q.id = x."questionId"
          WHERE x."userId" = ${userId}::uuid`;
  const inSubject = scope.subjectId
    ? Prisma.sql`AND EXISTS (SELECT 1 FROM "QuestionSearch" s WHERE s."questionId" = q.id
        AND s."subjectIds" @> ARRAY[${scope.subjectId}]::uuid[])`
    : Prisma.empty;
  return db.$queryRaw<RankedRow[]>`
    WITH mine AS (${mine} AND ${PUBLIC_Q_SQL} ${inSubject}),
    pool AS (
      SELECT q.id, q."stimulusGroupId" AS gid, q."stimulusOrder" AS so
      FROM "Question" q
      WHERE ${PUBLIC_Q_SQL}
        AND (q.id IN (SELECT id FROM mine)
          OR (q."stimulusGroupId" IS NOT NULL
            AND q."stimulusGroupId" IN (SELECT gid FROM mine WHERE gid IS NOT NULL)))
    )
    SELECT id::text AS id, coalesce(gid, id)::text AS uk, so
    FROM pool
    ORDER BY md5(${seed} || coalesce(gid, id)::text), uk, so NULLS FIRST, id
    LIMIT ${POOL_ROWS + 1}`;
}

async function resolveSource(
  db: Db,
  source: PracticeSource,
): Promise<{
  heading: PracticeHeading;
  scope: Scope;
} | null> {
  if (source.source === 'mistakes' || source.source === 'bookmarks') {
    const subject = await resolveSubject(db, source.subject);
    if (subject === null) return null;
    return {
      heading: {
        kind: source.source,
        subject: subject ? { slug: subject.slug, nameBn: subject.nameBn } : null,
      },
      scope: { personal: source.source, subjectId: subject?.id ?? null },
    };
  }
  if (source.source === 'paper') {
    const section = sectionFromSlug(source.section);
    if (!section) return null;
    const r = await resolveBoardSource(db, {
      bodySlug: source.body,
      year: source.year,
      subjectSlug: source.subject,
      paperSlug: source.paper,
      section,
    });
    if (!r) return null;
    return {
      heading: {
        kind: 'paper',
        body: r.body,
        year: source.year,
        subject: r.subject,
        paper: r.paper,
        section,
      },
      scope: { sourceId: r.sourceId },
    };
  }
  const r = await resolveHscScope(db, {
    subjectSlug: source.subject,
    paperSlug: source.paper,
    chapterSlug: source.chapter,
    ...(source.source === 'topic' ? { topicSlug: source.topic } : {}),
  });
  if (!r) return null;
  return {
    heading: {
      kind: 'chapter',
      subject: r.subject,
      paper: r.paper,
      chapter: r.chapter,
      topic: r.topic,
    },
    scope: {
      chapterId: r.chapterId,
      topicId: r.topicId,
      freePreviewPercent: r.freePreviewPercent,
      cutoffId: null,
    },
  };
}

export async function buildPracticeSession(
  db: Db,
  source: PracticeSource,
  seedIn: string | null,
  caller: SessionCaller,
  now: Date = new Date(),
): Promise<PracticeSessionOutcome> {
  // My Mistakes and Bookmarks are the student's own: a guest is asked to sign in (OV-10), never shown a session.
  const personal = source.source === 'mistakes' || source.source === 'bookmarks';
  if (personal && !caller.user) return { status: 401, code: 'LOGIN_REQUIRED' };
  const decision = caller.user
    ? authorize(caller.user, 'practice.use')
    : authorize(null, 'content.browse');
  if (!decision.ok) return { status: 403, code: 'FORBIDDEN' };

  const settings = await loadPracticeSettings(db);
  let size = Math.min(settings.sessionSize, PRACTICE_SESSION_MAX);
  if (!caller.user) {
    // K.3: one session of up to 10 questions a day. Today's checks count against it; a used-up day is OV-09.
    const used = caller.guestDeviceId
      ? await guestCounterToday(db, 'PRACTICE_DEVICE', caller.guestDeviceId, now)
      : 0;
    const ip = await guestCounterToday(db, 'IP_RANGE', caller.ipScopeKey, now);
    const left = settings.guestQuestionsPerDay - used;
    if (left <= 0 || ip >= settings.guestPerIpRangePerDay)
      return { status: 429, code: 'GUEST_LIMIT_REACHED' };
    size = Math.min(size, left);
  }

  const resolved = await resolveSource(db, source);
  if (!resolved) return { status: 404, code: 'NOT_FOUND' };

  // Free preview (P2-S10a): a guest or Free student practises only the chapter's free questions; Premium and staff all.
  let scope = resolved.scope;
  if ('chapterId' in scope && !(await bypassesGating(db, caller.user))) {
    const cut = await chapterPreviewCutoff(
      db,
      { id: scope.chapterId, freePreviewPercent: scope.freePreviewPercent },
      await readDefaultPreviewPercent(db),
    );
    scope = { ...scope, cutoffId: cut.gated ? cut.cutoffId : null };
  }

  const seed = seedIn ?? newSeed();
  const pool = await rankedPool(db, scope, caller.user?.id ?? null, seed);
  const ids = pickSession(pool.rows, size, pool.truncated);

  // Free plan: a few "practise my mistakes" sessions a day (PRD I.2). The list in STU-11 stays visible; only starting a
  // session is limited, counted from the database under the user lock, and idempotent per seed so a reload is free.
  if (source.source === 'mistakes' && caller.user && ids.length > 0) {
    const claim = await claimMistakeSession(db, caller.user.id, seed, now);
    if (!claim.ok) return planLimitOutcome(claim.check);
  }

  const rows =
    ids.length === 0
      ? []
      : await db.question.findMany({
          where: { id: { in: ids }, ...PUBLIC_QUESTION_WHERE },
          select: { id: true, ...publicQuestionSelect },
          take: ids.length,
        });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const [appearances, variations] = await Promise.all([
    appearancesFor(db, ids),
    loadVariations(db, ids),
  ]);
  const items = ids.flatMap((id) => {
    const row = byId.get(id);
    const question = row ? toPublicQuestionDTO(row) : null;
    return question
      ? [
          {
            question,
            appearances: appearances.get(id) ?? [],
            variations: variations.get(id) ?? [],
          },
        ]
      : [];
  });
  return {
    status: 200,
    body: practiceSessionSchema.parse({ heading: resolved.heading, seed, items }),
  };
}
