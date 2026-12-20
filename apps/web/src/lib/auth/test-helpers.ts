import {
  createPrismaClient,
  generateReferenceCode,
  uuidv7,
  wipeQuestionsForTests,
  type PrismaClient,
  type Role,
} from '@hsc/db';
import type { AuthUser } from './authorize';

export function testPrisma(): PrismaClient {
  return createPrismaClient(process.env['TEST_DATABASE_URL'] ?? '', 4);
}

/** Remove every user and dependent row. AuditLog is append-only and is left alone (no FK to User). */
export async function wipeUsers(prisma: PrismaClient): Promise<void> {
  await wipeQuestionsForTests(prisma); // questions reference their authors (ON DELETE RESTRICT)
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.editorSubjectAssignment.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.user.deleteMany();
}

export async function makeUser(
  prisma: PrismaClient,
  opts: {
    roles?: Role[];
    email?: string;
    password?: boolean;
    google?: boolean;
    sessions?: number;
  } = {},
): Promise<AuthUser & { email: string }> {
  const id = uuidv7();
  const email = opts.email ?? `${id}@example.com`;
  const roles = opts.roles ?? ['STUDENT'];
  await prisma.user.create({
    data: {
      id,
      displayName: 'Test',
      email,
      referenceCode: generateReferenceCode(),
      roles: { create: roles.map((role) => ({ role })) },
      accounts: {
        create: [
          ...(opts.password
            ? [{ providerId: 'credential', accountId: id, password: 'x'.repeat(40) }]
            : []),
          ...(opts.google ? [{ providerId: 'google', accountId: `g-${id}` }] : []),
        ],
      },
      sessions: {
        create: Array.from({ length: opts.sessions ?? 0 }, (_, i) => ({
          token: `${id}-${i}`,
          expiresAt: new Date(Date.now() + 3600_000),
        })),
      },
    },
  });
  return { id, email, status: 'ACTIVE', roles, emailVerified: true, editorSubjectIds: [] };
}
