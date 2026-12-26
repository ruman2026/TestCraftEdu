import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import {
  generateReferenceCode,
  hashIp,
  highestRole,
  isStaff,
  uuidv7,
  writeAudit,
  type PrismaClient,
  type Role,
} from '@hsc/db';
import { BRAND_NAME, type EmailJob, type Logger, type WebEnv } from '@hsc/runtime';
import { clientIp } from '../client-ip';
import {
  MAX_PASSWORD,
  minPasswordLength,
  SESSION_UPDATE_AGE_SECONDS,
  sessionLifetimeSeconds,
  STAFF_MIN_PASSWORD,
  STUDENT_MIN_PASSWORD,
  STUDENT_SESSION_SECONDS,
} from './policy';
import { StaffLoginFailureCounter } from './staff-failures';

/** Error codes the UI maps to Bengali copy. Messages here are neutral English for logs only. */
export const AUTH_ERROR = {
  ACCOUNT_SUSPENDED: 'ACCOUNT_SUSPENDED',
  PASSWORD_RESET_REQUIRED: 'PASSWORD_RESET_REQUIRED',
  PASSWORD_TOO_SHORT_STAFF: 'PASSWORD_TOO_SHORT_STAFF',
} as const;

export interface AuthDeps {
  prisma: PrismaClient;
  env: Pick<
    WebEnv,
    | 'BETTER_AUTH_URL'
    | 'BETTER_AUTH_SECRET'
    | 'BETTER_AUTH_TRUSTED_ORIGINS'
    | 'GOOGLE_CLIENT_ID'
    | 'GOOGLE_CLIENT_SECRET'
    | 'AUDIT_IP_HASH_SECRET'
  >;
  enqueueEmail: (job: EmailJob) => Promise<void>;
  log: Logger;
  staffFailures?: StaffLoginFailureCounter;
  /** Extra Better Auth plugins (e.g. nextCookies in the app; none in unit tests). */
  plugins?: Parameters<typeof betterAuth>[0]['plugins'];
  /** Test seam: replaces the Google provider options (mock OIDC; real credentials arrive later). */
  googleOverride?: Record<string, unknown>;
}

async function rolesOf(prisma: PrismaClient, userId: string): Promise<Role[]> {
  return (await prisma.userRole.findMany({ where: { userId }, select: { role: true } })).map(
    (r) => r.role,
  );
}

async function uniqueReferenceCode(prisma: PrismaClient): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = generateReferenceCode();
    if ((await prisma.user.count({ where: { referenceCode: code } })) === 0) return code;
  }
  throw new Error('could not allocate a reference code');
}

export function createAuth(deps: AuthDeps) {
  const { prisma, env, log } = deps;
  const staffFailures = deps.staffFailures ?? new StaffLoginFailureCounter();

  const googleOptions =
    deps.googleOverride ??
    (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
      : null);

  return betterAuth({
    appName: BRAND_NAME,
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.BETTER_AUTH_TRUSTED_ORIGINS,
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    advanced: {
      database: { generateId: () => uuidv7() }, // columns are @db.Uuid
      ipAddress: { disableIpTracking: true }, // raw IPs are never stored (PRD L.9)
    },
    // Our own limiter runs in front (route handler): per account and per /24 or /56 (PRD L.4).
    rateLimit: { enabled: false },
    onAPIError: { errorURL: '/login' },
    user: {
      fields: { name: 'displayName' },
      additionalFields: {
        status: { type: 'string', input: false, defaultValue: 'ACTIVE' },
        // `required: false` here: Better Auth validates before our create hook fills it; the column is NOT NULL.
        referenceCode: { type: 'string', input: false, required: false },
        mustChangePassword: { type: 'boolean', input: false, defaultValue: false },
      },
    },
    session: {
      expiresIn: STUDENT_SESSION_SECONDS, // rolling for students; staff are capped at request time (policy.ts)
      updateAge: SESSION_UPDATE_AGE_SECONDS,
      // No cookie cache: a suspended user must get 401 on the very next request (PRD C.1).
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: STUDENT_MIN_PASSWORD, // staff 12 enforced in the hooks below
      maxPasswordLength: MAX_PASSWORD,
      resetPasswordTokenExpiresIn: 30 * 60,
      revokeSessionsOnPasswordReset: true,
      requireEmailVerification: false, // verification gates payment and teacher application, not practice
      sendResetPassword: async ({ user, url }) => {
        // Not awaited: response time must not reveal whether the address exists.
        void deps.enqueueEmail({ kind: 'reset-password', to: user.email, url });
      },
      onPasswordReset: async ({ user }) => {
        await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: false } });
      },
    },
    emailVerification: {
      expiresIn: 24 * 60 * 60,
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      sendVerificationEmail: async ({ user, url }) => {
        const u = new URL(url);
        u.searchParams.set('callbackURL', '/verify-email?status=ok'); // AUTH-05 shows the result
        void deps.enqueueEmail({ kind: 'verify-email', to: user.email, url: u.toString() });
      },
    },
    // PRD C.1: Google onto an existing password account must NOT auto-link; the user signs in with
    // the password first. With linking disabled Better Auth refuses (error code OAUTH_LINK_ERROR /
    // `account_not_linked`) and the login page shows the Bengali explanation.
    account: { accountLinking: { enabled: false } },
    socialProviders: googleOptions
      ? { google: googleOptions as { clientId: string; clientSecret: string } }
      : {},
    plugins: deps.plugins ?? [],

    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, referenceCode: await uniqueReferenceCode(prisma) },
          }),
          // Everyone is a student; staff roles are added on top by a Super Admin (PRD C.0).
          after: async (user) => {
            try {
              await prisma.userRole.create({ data: { userId: user.id, role: 'STUDENT' } });
            } catch (err) {
              // authorize() still treats a role-less user as a student, so this is recoverable.
              log.error('auth: could not create STUDENT role', {
                userId: user.id,
                err: String(err),
              });
            }
            // PRD C.1: the default group is Science, for Google sign-ups as much as for the email form (which sets
            // it too). Only where no group is set yet, so a value chosen elsewhere is never overwritten.
            try {
              const group = await prisma.studyGroup.findFirst({
                where: { code: 'SCIENCE', status: 'ACTIVE', level: { slug: 'hsc' } },
                select: { id: true },
              });
              if (group)
                await prisma.user.updateMany({
                  where: { id: user.id, groupId: null },
                  data: { groupId: group.id },
                });
            } catch (err) {
              log.error('auth: could not set the default group', {
                userId: user.id,
                err: String(err),
              });
            }
          },
        },
      },
      session: {
        create: {
          before: async (session, ctx) => {
            const u = await prisma.user.findUnique({
              where: { id: session.userId },
              select: { status: true, mustChangePassword: true },
            });
            // Runs after credentials/OAuth were verified, so a wrong password never learns the status. Every non-ACTIVE
            // status (SUSPENDED, and DELETED from the moment a deletion is requested, OV-20) gets the same neutral refusal.
            if (!u || u.status !== 'ACTIVE') {
              throw new APIError('FORBIDDEN', {
                message: 'Account is not active',
                code: AUTH_ERROR.ACCOUNT_SUSPENDED,
              });
            }
            if (u.mustChangePassword && ctx?.path?.startsWith('/sign-in/email')) {
              throw new APIError('FORBIDDEN', {
                message: 'Password reset required',
                code: AUTH_ERROR.PASSWORD_RESET_REQUIRED,
              });
            }
            const roles = await rolesOf(prisma, session.userId);
            return {
              data: {
                ...session,
                expiresAt: new Date(Date.now() + sessionLifetimeSeconds(roles) * 1000),
              },
            };
          },
          // PRD J.14: login of staff accounts is audit-logged. Not in the sign-in transaction
          // (Better Auth owns it); a failure here is logged, never blocks the sign-in.
          after: async (session, ctx) => {
            try {
              const roles = await rolesOf(prisma, session.userId);
              if (!isStaff(roles)) return;
              const ip = ctx?.request ? clientIp(ctx.request.headers) : null;
              await writeAudit(prisma, {
                actorId: session.userId,
                actorRole: highestRole(roles),
                action: 'auth.staff_login',
                entityType: 'User',
                entityId: session.userId,
                ipHash: ip ? hashIp(ip, env.AUDIT_IP_HASH_SECRET) : null,
              });
            } catch (err) {
              log.error('auth: staff login audit failed', {
                userId: session.userId,
                err: String(err),
              });
            }
          },
        },
      },
    },

    hooks: {
      // Staff passwords are 12+ characters (PRD C.1). Better Auth's global minimum is the student 8.
      before: createAuthMiddleware(async (ctx) => {
        let roles: Role[] | null = null;
        let newPassword: unknown;

        if (ctx.path === '/reset-password') {
          const body = ctx.body as { token?: string; newPassword?: string } | undefined;
          const token = body?.token ?? (ctx.query as { token?: string } | undefined)?.token;
          newPassword = body?.newPassword;
          if (token) {
            const v = await prisma.verification.findFirst({
              where: { identifier: `reset-password:${token}` },
              select: { value: true },
            });
            if (v) roles = await rolesOf(prisma, v.value);
          }
        } else if (ctx.path === '/change-password' || ctx.path === '/set-password') {
          newPassword = (ctx.body as { newPassword?: string } | undefined)?.newPassword;
          const s = await getSessionFromCtx(ctx);
          if (s) roles = await rolesOf(prisma, s.user.id);
        }

        if (
          roles &&
          typeof newPassword === 'string' &&
          newPassword.length < minPasswordLength(roles)
        ) {
          throw new APIError('BAD_REQUEST', {
            message: `Password must be at least ${STAFF_MIN_PASSWORD} characters`,
            code: AUTH_ERROR.PASSWORD_TOO_SHORT_STAFF,
          });
        }
      }),

      // PRD L.12: failed staff sign-ins are counted and logged (alerting arrives in P2-S10).
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== '/sign-in/email') return;
        const returned = ctx.context.returned;
        if (!(returned instanceof APIError)) return;
        const email = (ctx.body as { email?: string } | undefined)?.email?.trim().toLowerCase();
        if (!email) return;
        const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
        if (!user) return;
        if (!isStaff(await rolesOf(prisma, user.id))) return;
        const { count, alert } = staffFailures.record(user.id);
        log.warn('auth.staff_login_failed', { userId: user.id, count });
        if (alert) log.error('auth.staff_login_alert', { userId: user.id, count });
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
