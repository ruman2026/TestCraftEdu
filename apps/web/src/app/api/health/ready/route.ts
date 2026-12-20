import path from 'node:path';
import { NextResponse } from 'next/server';
import { checkMigrations } from '@hsc/db';
import { errorFields } from '@hsc/runtime';
import { getEnv } from '@/lib/env';
import { getLogger } from '@/lib/logger';
import { getPrisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Readiness: DB reachable and migrations at the expected version (PRD M.13). Public, no details. */
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const migrationsDir = path.resolve(getEnv().MIGRATIONS_DIR);
    const status = await checkMigrations(getPrisma(), migrationsDir);
    if (!status.ok) {
      getLogger().warn('readiness: migrations behind', { missing: status.missing });
      return NextResponse.json({ status: 'migrations_pending' }, { status: 503, headers });
    }
    return NextResponse.json({ status: 'ready' }, { headers });
  } catch (err) {
    getLogger().error('readiness: failed', errorFields(err));
    return NextResponse.json({ status: 'unavailable' }, { status: 503, headers });
  }
}
