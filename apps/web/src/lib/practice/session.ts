import type { Prisma, PrismaClient } from '@hsc/db';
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
  | { status: 403; code: 'FORBIDDEN' }
  | { status: 404; code: 'NOT_FOUND' }
  | { status: 429; code: 'GUEST_LIMIT_REACHED' };

export interface SessionCaller {
  user: AuthUser | null;
  /** The guest's device id from a valid signed cookie; null = none yet (nothing used today). */
  guestDeviceId: string | null;
  ipScopeKey: string;
}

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
  scope: { chapterId: string; topicId: string | null } | { sourceId: string },
  userId: string | null,
  seed: string,
): Promise<{ rows: PoolRow[]; truncated: boolean }> {
  let rows: RankedRow[];
  if ('sourceId' in scope) {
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

async function resolveSource(
  db: Db,
  source: PracticeSource,
): Promise<{
  heading: PracticeHeading;
  scope: { chapterId: string; topicId: string | null } | { sourceId: string };
} | null> {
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
    scope: { chapterId: r.chapterId, topicId: r.topicId },
  };
}

export async function buildPracticeSession(
  db: Db,
  source: PracticeSource,
  seedIn: string | null,
  caller: SessionCaller,
  now: Date = new Date(),
): Promise<PracticeSessionOutcome> {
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

  const seed = seedIn ?? newSeed();
  const pool = await rankedPool(db, resolved.scope, caller.user?.id ?? null, seed);
  const ids = pickSession(pool.rows, size, pool.truncated);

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
