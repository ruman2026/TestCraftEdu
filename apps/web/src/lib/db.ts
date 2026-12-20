import { createPrismaClient, type PrismaClient } from '@hsc/db';
import { getEnv } from './env';

// Cached on globalThis so Next dev hot reload does not open new pools. Pool max 10 (PRD M.6).
const g = globalThis as unknown as { __hscPrisma?: PrismaClient };

export function getPrisma(): PrismaClient {
  g.__hscPrisma ??= createPrismaClient(getEnv().DATABASE_URL, 10);
  return g.__hscPrisma;
}
