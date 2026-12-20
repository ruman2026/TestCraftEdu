import { createAuthGuard } from './auth-guard';

const g = globalThis as unknown as { __hscAuthGuard?: ReturnType<typeof createAuthGuard> };

/** One limiter set per process, shared by the /api/auth handler and the sign-in server actions. */
export function getAuthGuard(): ReturnType<typeof createAuthGuard> {
  g.__hscAuthGuard ??= createAuthGuard();
  return g.__hscAuthGuard;
}
