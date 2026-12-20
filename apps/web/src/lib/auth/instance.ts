import { nextCookies } from 'better-auth/next-js';
import { getPrisma } from '../db';
import { getEnv } from '../env';
import { enqueueEmail } from '../email/enqueue';
import { getLogger } from '../logger';
import { createAuth, type Auth } from './config';

const g = globalThis as unknown as { __hscAuth?: Auth };

/** The one Better Auth instance of this process (cached across Next dev hot reloads). */
export function getAuth(): Auth {
  g.__hscAuth ??= createAuth({
    prisma: getPrisma(),
    env: getEnv(),
    enqueueEmail,
    log: getLogger(),
    plugins: [nextCookies()], // lets server actions set the session cookie; must be last
  });
  return g.__hscAuth;
}
