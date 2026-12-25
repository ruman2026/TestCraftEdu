import { z } from 'zod';

const logLevel = z.enum(['debug', 'info', 'warn', 'error']);

/** Shared by web and worker. Invalid or missing values fail fast at startup. */
export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: logLevel.default('info'),
  DATABASE_URL: z.string().url(),
  MIGRATIONS_DIR: z.string().min(1).default('packages/db/prisma/migrations'),
});

/** Image storage (PRD D.3.5): R2 in production, a local directory otherwise. */
const assetStoreFields = {
  ASSET_STORE_DIR: z.string().optional(),
  R2_ENDPOINT: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_MEDIA_BUCKET: z.string().optional(),
  R2_PRIVATE_BUCKET: z.string().optional(),
  R2_REGION: z.string().optional(),
};
const R2_REQUIRED = [
  'R2_ENDPOINT',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_MEDIA_BUCKET',
  'R2_PRIVATE_BUCKET',
] as const;

/** All R2 settings or none; production has no filesystem fallback. */
function checkAssetStore(
  v: { NODE_ENV: string } & Partial<Record<keyof typeof assetStoreFields, string | undefined>>,
  ctx: z.RefinementCtx,
): void {
  if (v.NODE_ENV !== 'production' && !R2_REQUIRED.some((k) => v[k])) return;
  for (const k of R2_REQUIRED)
    if (!v[k]) ctx.addIssue({ code: 'custom', path: [k], message: 'required for image storage' });
}

export interface R2Config {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  mediaBucket: string;
  privateBucket: string;
  region: string;
}

const assetStoreSchema = z
  .object({ NODE_ENV: z.string().default('development'), ...assetStoreFields })
  .superRefine(checkAssetStore)
  .transform((v): { r2: R2Config | null; dir: string | undefined } => ({
    r2: v.R2_ENDPOINT
      ? {
          endpoint: v.R2_ENDPOINT,
          accessKeyId: v.R2_ACCESS_KEY_ID!,
          secretAccessKey: v.R2_SECRET_ACCESS_KEY!,
          mediaBucket: v.R2_MEDIA_BUCKET!,
          privateBucket: v.R2_PRIVATE_BUCKET!,
          region: v.R2_REGION || 'auto',
        }
      : null,
    dir: v.ASSET_STORE_DIR || undefined,
  }));

export function parseAssetStoreEnv(source: NodeJS.ProcessEnv) {
  return parseEnv(assetStoreSchema, source);
}

export const workerEnvSchema = baseEnvSchema
  .extend({
    ...assetStoreFields,
    WORKER_HEARTBEAT_SECONDS: z.coerce.number().int().min(5).max(300).default(30),
    // Transactional email (DEPLOYMENT §2.3). `dev` logs metadata only and is refused in production.
    EMAIL_PROVIDER: z.enum(['dev', 'resend']).default('dev'),
    EMAIL_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(3).default('TestCraftEdu <no-reply@localhost>'),
    EMAIL_REPLY_TO: z.string().min(3).optional(),
    // Operations alerts (PRD M.12; founder decision P1-S9: a Telegram bot). Required in production.
    TELEGRAM_BOT_TOKEN: z.string().min(1).optional(),
    TELEGRAM_CHAT_ID: z.string().min(1).optional(),
    /** Tests point this at a local stub. */
    TELEGRAM_API_BASE: z.string().url().default('https://api.telegram.org'),
    // On-demand ISR revalidation after an import commit/rollback (PRD K.7): the web app's internal URL (container
    // network, never through the proxy) and the shared secret. Both or neither; unset = no hook (pages refresh on
    // their 1-hour ISR window).
    WEB_INTERNAL_URL: z.string().url().optional(),
    REVALIDATE_SECRET: z.string().min(32).optional(),
  })
  .superRefine((v, ctx) => {
    if (!!v.WEB_INTERNAL_URL !== !!v.REVALIDATE_SECRET) {
      const k = v.WEB_INTERNAL_URL ? 'REVALIDATE_SECRET' : 'WEB_INTERNAL_URL';
      ctx.addIssue({ code: 'custom', path: [k], message: 'required for revalidation' });
    }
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
    for (const k of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'] as const) {
      const other = k === 'TELEGRAM_BOT_TOKEN' ? v.TELEGRAM_CHAT_ID : v.TELEGRAM_BOT_TOKEN;
      if (!v[k] && (v.NODE_ENV === 'production' || other)) {
        ctx.addIssue({ code: 'custom', path: [k], message: 'required for alerts' });
      }
    }
    checkAssetStore(v, ctx);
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
export const webEnvSchema = baseEnvSchema
  .extend({
    ...assetStoreFields,
    BETTER_AUTH_URL: z.string().url(),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_TRUSTED_ORIGINS: csv,
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    /** HMAC key for AuditLog.ipHash (PRD D.9 "ip hash"); the raw IP is never stored. */
    AUDIT_IP_HASH_SECRET: z.string().min(32),
    /** Shown to suspended users (PRD C.1). */
    SUPPORT_CONTACT: z.string().min(3),
    /** Shared with the worker: POST /api/internal/revalidate (PRD K.7). Unset = the endpoint is off (404). */
    REVALIDATE_SECRET: z.string().min(32).optional(),
    /** Optional Cloudflare cache purge after revalidation (both or neither; unset = a clean no-op). */
    CLOUDFLARE_ZONE_ID: z.string().min(1).optional(),
    CLOUDFLARE_API_TOKEN: z.string().min(1).optional(),
  })
  .superRefine((v, ctx) => {
    if (!!v.CLOUDFLARE_ZONE_ID !== !!v.CLOUDFLARE_API_TOKEN) {
      const k = v.CLOUDFLARE_ZONE_ID ? 'CLOUDFLARE_API_TOKEN' : 'CLOUDFLARE_ZONE_ID';
      ctx.addIssue({ code: 'custom', path: [k], message: 'required for the Cloudflare purge' });
    }
    checkAssetStore(v, ctx);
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
