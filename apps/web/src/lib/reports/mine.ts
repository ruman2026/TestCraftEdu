import type { PrismaClient } from '@hsc/db';
import { PUBLIC_QUESTION_WHERE } from '@/dto/public/questions';
import { MY_REPORTS_PAGE_SIZE, myReportsSchema, type MyReportsDTO } from '@/dto/student/reports';
import { authorize, type AuthUser } from '../auth/authorize';
import { stemExcerpt } from '../questions/excerpt';

// STU-13 "My reports" (PRD C.8): the signed-in student's own reports, newest first, keyset on (createdAt, id). Only the
// owner's rows are read (the where clause is the ownership check). A question that is no longer public (hidden for
// review, archived) shows neither excerpt nor link: its content must not leak through a student's history.

export type MyReportsOutcome =
  { status: 200; body: MyReportsDTO } | { status: 401 | 403; code: 'LOGIN_REQUIRED' | 'FORBIDDEN' };

export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString('base64url');
}

export function decodeCursor(raw: string | undefined): { createdAt: Date; id: string } | null {
  if (!raw) return null;
  const [iso, id] = Buffer.from(raw, 'base64url').toString().split('|');
  const at = iso ? new Date(iso) : null;
  if (!at || Number.isNaN(at.getTime()) || !id || !/^[0-9a-f-]{36}$/.test(id)) return null;
  return { createdAt: at, id };
}

export async function listMyReports(
  prisma: PrismaClient,
  user: AuthUser | null,
  opts: { cursor?: string; take?: number } = {},
): Promise<MyReportsOutcome> {
  const d = authorize(user, 'practice.use');
  if (!d.ok)
    return d.reason === 'unauthenticated'
      ? { status: 401, code: 'LOGIN_REQUIRED' }
      : { status: 403, code: 'FORBIDDEN' };
  if (!user) return { status: 401, code: 'LOGIN_REQUIRED' };
  const take = Math.min(opts.take ?? MY_REPORTS_PAGE_SIZE, 50);
  const at = decodeCursor(opts.cursor);
  const rows = await prisma.mistakeReport.findMany({
    where: {
      userId: user.id,
      ...(at
        ? {
            OR: [
              { createdAt: { lt: at.createdAt } },
              { createdAt: at.createdAt, id: { lt: at.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    select: {
      id: true,
      category: true,
      status: true,
      resolutionNote: true,
      createdAt: true,
      resolvedAt: true,
      question: {
        select: {
          publicCode: true,
          status: true,
          isSample: true,
          examOnly: true,
          ownerTeacherId: true,
          currentVersion: { select: { stemSource: true } },
        },
      },
    },
  });
  const page = rows.slice(0, take);
  const last = page[page.length - 1];
  const body = myReportsSchema.parse({
    items: page.map((r) => {
      const q = r.question;
      const isPublic =
        q.status === PUBLIC_QUESTION_WHERE.status &&
        !q.isSample &&
        !q.examOnly &&
        q.ownerTeacherId === null &&
        q.currentVersion !== null;
      return {
        id: r.id,
        publicCode: isPublic ? q.publicCode : null,
        excerpt:
          isPublic && q.currentVersion ? stemExcerpt(q.currentVersion.stemSource, 140) : null,
        category: r.category,
        status: r.status,
        resolutionNote: r.resolutionNote,
        createdAt: r.createdAt.toISOString(),
        resolvedAt: r.resolvedAt?.toISOString() ?? null,
      };
    }),
    nextCursor: rows.length > take && last ? encodeCursor(last.createdAt, last.id) : null,
  });
  return { status: 200, body };
}
