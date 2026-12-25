import { type NextRequest } from 'next/server';
import { claimDeviceInput } from '@/dto/exam/attempt';
import { currentSession } from '@/lib/auth/guards';
import { getPrisma } from '@/lib/db';
import { claimDevice } from '@/lib/exams/attempt';
import { attemptIdParam, generalLimited, readBody, reply } from '@/lib/exams/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// POST /api/attempts/{id}/claim-device (PRD G.7.1 step 3): the student's explicit confirmation moves the lease to this
// device and bumps the epoch atomically. The response is the attempt state for the new lease.
type Ctx = { params: Promise<{ attemptId: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  const params = attemptIdParam.safeParse(await ctx.params);
  if (!params.success) return reply(404, { code: 'NOT_FOUND' });
  const body = await readBody(req, 256);
  if (!body.ok) return body.res;
  const input = claimDeviceInput.safeParse(body.json);
  if (!input.success) return reply(400, { code: 'BAD_REQUEST' });
  const session = await currentSession();
  const user = session?.user ?? null;
  if (user) {
    const limited = generalLimited(user.id);
    if (limited) return limited;
  }
  const out = await claimDevice(getPrisma(), user, params.data.attemptId, input.data.deviceId);
  return out.status === 200 ? reply(200, out.body) : reply(out.status, { code: out.code });
}
