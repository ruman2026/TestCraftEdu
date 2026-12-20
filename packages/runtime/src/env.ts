import { z } from 'zod';

const logLevel = z.enum(['debug', 'info', 'warn', 'error']);

/** Shared by web and worker. Invalid or missing values fail fast at startup. */
export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: logLevel.default('info'),
  DATABASE_URL: z.string().url(),
  MIGRATIONS_DIR: z.string().min(1).default('packages/db/prisma/migrations'),
});

export const workerEnvSchema = baseEnvSchema.extend({
  WORKER_HEARTBEAT_SECONDS: z.coerce.number().int().min(5).max(300).default(30),
});

export type BaseEnv = z.infer<typeof baseEnvSchema>;
export type WorkerEnv = z.infer<typeof workerEnvSchema>;

/** Parse env; throws an Error naming each bad variable (never the values). */
export function parseEnv<T extends z.ZodType>(schema: T, source: NodeJS.ProcessEnv): z.infer<T> {
  const r = schema.safeParse(source);
  if (r.success) return r.data;
  const names = [...new Set(r.error.issues.map((i) => i.path.join('.') || '(root)'))];
  throw new Error(`Invalid environment: ${names.join(', ')}`);
}
