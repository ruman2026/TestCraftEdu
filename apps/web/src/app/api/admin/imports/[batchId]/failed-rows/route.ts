import { NextResponse, type NextRequest } from 'next/server';
import { batchIdInput } from '@/dto/admin/imports.schema';
import { requireApiAccess } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * GET /api/admin/imports/[batchId]/failed-rows: the "fix and upload again" file the commit job left behind
 * (only the rows that did not import, plus the passages they use). This is the one read of `ImportPayload`
 * outside the row drawer, and it only answers for a finished batch.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ batchId: string }> }) {
  const access = await requireApiAccess('import.run');
  if (!access.ok) return access.response;
  const input = batchIdInput.safeParse(await ctx.params);
  if (!input.success)
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  const prisma = getPrisma();
  const batch = await prisma.importBatch.findUnique({
    where: { id: input.data.batchId },
    select: { status: true, fileName: true },
  });
  if (!batch || (batch.status !== 'COMMITTED' && batch.status !== 'PARTIAL'))
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  const payload = await prisma.importPayload.findUnique({
    where: { batchId: input.data.batchId },
    select: { json: true },
  });
  if (!payload)
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  const base =
    batch.fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[^\w.-]+/g, '_')
      .slice(0, 80) || 'import';
  return new Response(Buffer.from(payload.json), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${base}-failed-rows.json"`,
      ...NO_STORE,
    },
  });
}
