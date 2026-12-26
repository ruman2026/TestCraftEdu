import { type NextRequest } from 'next/server';
import { auditQuery } from '@/dto/admin/audit';
import { startAuditExport } from '@/lib/admin/audit';
import { getPrisma } from '@/lib/db';
import { guard, json } from '@/lib/payments/admin-http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/admin/audit/export (PRD J.14, L.9; ADM-26): the audit log as CSV. `audit.export` is Super Admin only: a guest
// gets 401 and everyone else 403 before any query. The export itself is audit-logged first, rows are streamed in keyset
// batches (bounded memory, capped at AUDIT_EXPORT_MAX_ROWS), the IP hash is never selected, and nothing is cached.
export async function GET(req: NextRequest) {
  const g = await guard('audit.export', req);
  if (!g.ok) return g.response;
  const q = auditQuery.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success) return json(400, { code: 'BAD_REQUEST' });
  const out = await startAuditExport(getPrisma(), g.actor, q.data);
  if (out.status !== 200) return json(out.status, { code: out.code });
  const encoder = new TextEncoder();
  const chunks = out.chunks;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const n = await chunks.next();
        if (n.done) controller.close();
        else controller.enqueue(encoder.encode(n.value));
      } catch (e) {
        controller.error(e);
      }
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="audit-${day}.csv"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
