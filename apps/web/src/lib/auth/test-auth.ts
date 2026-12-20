import { createLogger, type EmailJob } from '@hsc/runtime';
import type { PrismaClient } from '@hsc/db';
import { createAuth } from './config';

/** Auth instance for integration tests: real Better Auth + real DB, captured email jobs, quiet logs. */
export function makeTestAuth(prisma: PrismaClient) {
  const jobs: EmailJob[] = [];
  const auth = createAuth({
    prisma,
    log: createLogger({ service: 'test', level: 'error', write: () => undefined }),
    enqueueEmail: async (j) => void jobs.push(j),
    env: {
      BETTER_AUTH_URL: 'http://localhost:3000',
      BETTER_AUTH_SECRET: 's'.repeat(40),
      BETTER_AUTH_TRUSTED_ORIGINS: ['http://localhost:3000'],
      AUDIT_IP_HASH_SECRET: 'h'.repeat(40),
    },
  });
  return { auth, jobs };
}

/** Build a Cookie request header from a Set-Cookie response (what a browser would send back). */
export function cookieHeaderFrom(res: Headers): Headers {
  const pairs = res.getSetCookie().map((c) => c.split(';')[0] as string);
  return new Headers({ cookie: pairs.join('; ') });
}
