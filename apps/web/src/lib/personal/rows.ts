import { Prisma, type PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE, SINGLE_PAPER_SLUG } from '@/dto/public/questions';
import type { PersonalQuestionRow } from '@/dto/student/personal';
import { resolveSearchScope } from '../public-browse';
import { stemExcerpt } from '../questions/excerpt';

// Shared reads for the personal lists (STU-11 My Mistakes, STU-12 Bookmarks; PRD C.6, C.7). Both lists show only
// publicly visible questions (PUBLIC_QUESTION_WHERE): a question hidden, archived or turned exam-only after it was
// saved drops out of the list but its row is kept. Nothing answer-bearing is selected.

type Db = PrismaClient | Prisma.TransactionClient;

/** The SQL for "publicly visible" on a `Question q` alias; the same conditions as PUBLIC_QUESTION_WHERE. */
export const PUBLIC_Q_SQL = Prisma.sql`q.status = 'PUBLISHED' AND q."isSample" = false AND q."examOnly" = false
  AND q."ownerTeacherId" IS NULL AND q."currentVersionId" IS NOT NULL`;

export interface SubjectFilter {
  id: string;
  slug: string;
  nameBn: string;
}

/** The subject filter chip's subject, from its slug. `undefined` = no filter; `null` = unknown slug (empty list). */
export async function resolveSubject(
  db: Db,
  slug: string | undefined,
): Promise<SubjectFilter | null | undefined> {
  if (slug === undefined) return undefined;
  const scope = await resolveSearchScope(db as PrismaClient, { subject: slug });
  return scope?.subject ?? null;
}

/** Display rows for a page of question ids, in id order, through the public conditions again. */
export async function loadQuestionRows(
  db: Db,
  ids: string[],
): Promise<Map<string, PersonalQuestionRow>> {
  if (ids.length === 0) return new Map();
  const rows = await db.question.findMany({
    where: { id: { in: ids }, ...PUBLIC_QUESTION_WHERE },
    select: {
      id: true,
      publicCode: true,
      type: true,
      currentVersion: { select: { stemSource: true } },
      mappings: {
        where: {
          chapter: { status: 'ACTIVE', paper: { status: 'ACTIVE', subject: { status: 'ACTIVE' } } },
        },
        select: {
          chapter: {
            select: {
              slug: true,
              nameBn: true,
              paper: {
                select: {
                  slug: true,
                  paperNo: true,
                  nameBn: true,
                  subject: { select: { slug: true, nameBn: true } },
                },
              },
            },
          },
        },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        take: 1,
      },
    },
    take: ids.length,
  });
  const out = new Map<string, PersonalQuestionRow>();
  for (const r of rows) {
    const m = r.mappings[0];
    const paper = m?.chapter.paper;
    out.set(r.id, {
      publicCode: r.publicCode,
      type: r.type,
      excerpt: stemExcerpt(r.currentVersion?.stemSource ?? ''),
      subject: paper ? paper.subject : null,
      paper: paper
        ? {
            slug: paper.paperNo === 0 ? SINGLE_PAPER_SLUG : paper.slug,
            nameBn: paper.nameBn,
            isSingle: paper.paperNo === 0,
          }
        : null,
      chapter: m ? { slug: m.chapter.slug, nameBn: m.chapter.nameBn } : null,
    });
  }
  return out;
}

/** `?cursor=` for the personal lists: an ISO instant and a question id, opaque to the client. */
export function encodePersonalCursor(c: { t: string; id: string }): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}
export function decodePersonalCursor(raw: string): { t: string; id: string } | null {
  try {
    const v: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString());
    if (
      v &&
      typeof v === 'object' &&
      'id' in v &&
      't' in v &&
      typeof v.id === 'string' &&
      typeof v.t === 'string' &&
      /^[0-9a-f-]{36}$/.test(v.id) &&
      !Number.isNaN(Date.parse(v.t))
    )
      return { t: v.t, id: v.id };
  } catch {
    // fall through
  }
  return null;
}
