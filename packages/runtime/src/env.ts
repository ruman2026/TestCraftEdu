import { z } from 'zod';

const logLevel = z.enum(['debug', 'info', 'warn', 'error']);

/** Shared by web and worker. Invalid or missing values fail fast at startup. */
export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: logLevel.default('info'),
  DATABASE_URL: z.string().url(),
  MIGRATIONS_DIR: z.string().min(1).default('packages/db/prisma/migrations'),
});

export const workerEnvSchema = baseEnvSchema
  .extend({
    WORKER_HEARTBEAT_SECONDS: z.coerce.number().int().min(5).max(300).default(30),
    // Transactional email (DEPLOYMENT §2.3). `dev` logs metadata only and is refused in production.
    EMAIL_PROVIDER: z.enum(['dev', 'resend']).default('dev'),
    EMAIL_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(3).default('TestCraftEdu <no-reply@localhost>'),
    EMAIL_REPLY_TO: z.string().min(3).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.EMAIL_PROVIDER === 'resend' && !v.EMAIL_API_KEY) {
      ctx.addIssue({ code: 'custom', path: ['EMAIL_API_KEY'], message: 'required for resend' });
    }
    if (v.NODE_ENV === 'production' && v.EMAIL_PROVIDER === 'dev') {
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_PROVIDER'],
        message: 'dev adapter not allowed',
      });
    }
  });

const csv = z
  .string()
  .min(1)
  .transform((s) =>
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.string().url()).min(1));

/** Web env: base + Better Auth (DEPLOYMENT §2.2) + support contact + audit IP-hash secret. */
export const webEnvSchema = baseEnvSchema.extend({
  BETTER_AUTH_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_TRUSTED_ORIGINS: csv,
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  /** HMAC key for AuditLog.ipHash (PRD D.9 "ip hash"); the raw IP is never stored. */
  AUDIT_IP_HASH_SECRET: z.string().min(32),
  /** Shown to suspended users (PRD C.1). */
  SUPPORT_CONTACT: z.string().min(3),
});

export type BaseEnv = z.infer<typeof baseEnvSchema>;
export type WorkerEnv = z.infer<typeof workerEnvSchema>;
export type WebEnv = z.infer<typeof webEnvSchema>;

/** Parse env; throws an Error naming each bad variable (never the values). */
export function parseEnv<T extends z.ZodType>(schema: T, source: NodeJS.ProcessEnv): z.infer<T> {
  const r = schema.safeParse(source);
  if (r.success) return r.data;
  const names = [...new Set(r.error.issues.map((i) => i.path.join('.') || '(root)'))];
  throw new Error(`Invalid environment: ${names.join(', ')}`);
}
