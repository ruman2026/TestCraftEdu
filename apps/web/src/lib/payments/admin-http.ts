import { hashIp } from '@hsc/db';
import { NextResponse, type NextRequest } from 'next/server';
import type { ZodType } from 'zod';
import type { Action } from '../auth/authorize';
import type { ActorContext } from '../auth/actions';
import { requireApiAccess } from '../auth/guards';
import { clientIp } from '../client-ip';
import { getEnv } from '../env';
import { readBody } from '../exams/http';
import { sameOrigin } from '../same-origin';

// Shared plumbing of the P2-S8b admin API routes (PRD I.4, L.10): authorize FIRST (a guest gets 401, the wrong role 403,
// before any parsing or data access), then same-origin + small-body checks for writes. Responses are never cached and a
// request body is never logged.

const HEADERS = { 'Cache-Control': 'private, no-store' };
export const json = (status: number, body: unknown) =>
  NextResponse.json(body, { status, headers: HEADERS });

export type Guarded = { ok: true; actor: ActorContext } | { ok: false; response: Response };

export async function guard(action: Action, req: NextRequest): Promise<Guarded> {
  const access = await requireApiAccess(action);
  if (!access.ok) return access;
  const ip = clientIp(req.headers);
  return {
    ok: true,
    actor: {
      user: access.session.user,
      ipHash: ip ? hashIp(ip, getEnv().AUDIT_IP_HASH_SECRET) : null,
    },
  };
}

/** Guard + JSON body for a write. `maxBytes` keeps a stray upload from being buffered. */
export async function guardedBody(
  action: Action,
  req: NextRequest,
  maxBytes = 4_096,
): Promise<{ ok: true; actor: ActorContext; body: unknown } | { ok: false; response: Response }> {
  const g = await guard(action, req);
  if (!g.ok) return g;
  // A bare POST (approve, reopen) has no body: that is `{}`, not a 400. Still same-origin only.
  if ((await req.clone().text()).trim() === '') {
    if (!sameOrigin(req)) return { ok: false, response: json(403, { code: 'BAD_ORIGIN' }) };
    return { ok: true, actor: g.actor, body: {} };
  }
  const b = await readBody(req, maxBytes);
  if (!b.ok) return { ok: false, response: b.res };
  return { ok: true, actor: g.actor, body: b.json };
}

/** A path parameter, validated; a bad id is a plain 404 (it can name nothing). */
export async function param<T>(
  params: Promise<Record<string, string>>,
  schema: ZodType<T>,
): Promise<T | null> {
  const p = schema.safeParse(await params);
  return p.success ? p.data : null;
}

type Result =
  | { ok: true; [k: string]: unknown }
  | { ok: false; status: number; code: string; heldPaymentId?: string | null };

/** `{ ok:true, … }` -> 200 with the extra fields; a failure -> its status with `{ code }` (and the holder's id for a reopen conflict). */
export function respond(r: Result, okStatus = 200): NextResponse {
  if (r.ok) {
    const rest: Record<string, unknown> = { ...r };
    delete rest['ok'];
    return json(okStatus, rest);
  }
  return json(r.status, {
    code: r.code,
    ...(r.heldPaymentId !== undefined ? { heldPaymentId: r.heldPaymentId } : {}),
  });
}
