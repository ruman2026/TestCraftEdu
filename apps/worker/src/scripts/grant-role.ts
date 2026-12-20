import { z } from 'zod';
import { applyRoleGrant, createPrismaClient, Role, writeAudit, type PrismaClient } from '@hsc/db';
import { baseEnvSchema, parseEnv } from '@hsc/runtime';

/**
 * Bootstrap/ops script: `pnpm admin:grant-role --email <e> --role <ROLE>` (PRD C.1: roles are
 * assigned by a Super Admin; until the users admin UI exists in P2-S9 this is how the first Super
 * Admin and the content team get their roles).
 *
 * GRANT ONLY, by design. A separate process cannot call the web app's `invalidateUserCache`, so a
 * revocation made here could stay effective for up to 60 s. Revoke with the in-app `changeUserRole`.
 */
const argsSchema = z
  .object({ email: z.string().trim().toLowerCase().email(), role: z.nativeEnum(Role) })
  .strict();

export function parseArgs(argv: string[]): z.infer<typeof argsSchema> {
  if (argv.includes('--revoke'))
    throw new Error('This script only grants roles. Revoke in the app (changeUserRole).');
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    const v = argv[i + 1];
    if (!k?.startsWith('--') || v === undefined || v.startsWith('--'))
      throw new Error(`Bad arguments near "${k ?? ''}"`);
    out[k.slice(2)] = v;
  }
  const r = argsSchema.safeParse(out);
  if (!r.success) {
    throw new Error(`Usage: --email <address> --role <${Object.values(Role).join('|')}>`);
  }
  return r.data;
}

export interface GrantOutcome {
  status: 'granted' | 'already-had-role';
  mustChangePassword: boolean;
  sessionsRevoked: number;
}

export async function grantRole(
  prisma: PrismaClient,
  email: string,
  role: Role,
): Promise<GrantOutcome> {
  return prisma.$transaction(async (tx) => {
    const found = await tx.$queryRaw<{ id: string; status: string }[]>`
      SELECT "id", "status"::text AS "status" FROM "User" WHERE "email" = ${email}::citext FOR UPDATE`;
    const user = found[0];
    if (!user)
      throw new Error('No user with that email. They must sign in once (Google or sign-up) first.');
    if (user.status !== 'ACTIVE') throw new Error('That user is not ACTIVE.');

    const g = await applyRoleGrant(tx, { userId: user.id, role, grantedById: null });
    if (!g.changed)
      return { status: 'already-had-role', mustChangePassword: false, sessionsRevoked: 0 };

    await writeAudit(tx, {
      actorId: null, // bootstrap script: no signed-in actor
      actorRole: null,
      action: 'role.grant',
      entityType: 'User',
      entityId: user.id,
      before: { roles: g.rolesBefore },
      after: {
        roles: g.rolesAfter,
        role,
        via: 'admin:grant-role',
        mustChangePassword: g.mustChangePassword,
        sessionsRevoked: g.sessionsRevoked,
      },
    });
    return {
      status: 'granted',
      mustChangePassword: g.mustChangePassword,
      sessionsRevoked: g.sessionsRevoked,
    };
  });
}

async function main(): Promise<void> {
  const { email, role } = parseArgs(process.argv.slice(2));
  const env = parseEnv(baseEnvSchema, process.env);
  const prisma = createPrismaClient(env.DATABASE_URL, 1);
  try {
    const r = await grantRole(prisma, email, role);
    if (r.status === 'already-had-role') {
      console.log(`${role} was already granted. Nothing changed.`);
      return;
    }
    console.log(`Granted ${role}. Audit row written (actor: none, via admin:grant-role).`);
    if (r.mustChangePassword) {
      console.log(
        `This account has a password and no Google login: it must reset its password (12+ characters) before it can sign in with a password again. ${r.sessionsRevoked} session(s) were revoked.`,
      );
    }
    console.log(
      'A running web app caches roles for up to 60 seconds; the new role is effective within that time.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

// Run only as a script, not when imported by tests.
if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop() ?? '')
) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
