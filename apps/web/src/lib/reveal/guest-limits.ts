import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { PrismaClient, Prisma } from '@hsc/db';
import { z } from 'zod';
import { ipRangeKey } from '../client-ip';
import { numberSetting, settingDefault } from '../settings/registry';

// Guest reveal limits (PRD K.3, L.4, N.4 #14). The per-person limit is per signed `deviceId` cookie and Asia/Dhaka
// day; the IP /24 (/56) is only a high anti-abuse ceiling because carriers share addresses (CGNAT). With cookies
// disabled every request mints a fresh device, so only the IP ceiling can ever stop it. Counters live in
// `GuestRevealCounter`; the IP key is an HMAC, never a raw address.

type Db = PrismaClient | Prisma.TransactionClient;

export const DEVICE_COOKIE = 'hsc_device';
export const DEVICE_COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;
export const DEFAULT_GUEST_REVEALS_PER_DAY = settingDefault('guestRevealsPerDay');
export const DEFAULT_GUEST_REVEALS_PER_IP_RANGE_PER_DAY = settingDefault(
  'guestRevealsPerIpRangePerDay',
);
const KEY_GUEST_PER_DAY = 'guestRevealsPerDay';
const KEY_IP_RANGE_PER_DAY = 'guestRevealsPerIpRangePerDay';

export interface GuestLimits {
  perDevicePerDay: number;
  perIpRangePerDay: number;
}

/** AppSetting overrides with typed fallbacks: a missing or invalid value uses the PRD default. */
export async function loadGuestLimits(db: Db): Promise<GuestLimits> {
  const rows = await db.appSetting.findMany({
    where: { key: { in: [KEY_GUEST_PER_DAY, KEY_IP_RANGE_PER_DAY] } },
    select: { key: true, value: true },
  });
  const get = (key: 'guestRevealsPerDay' | 'guestRevealsPerIpRangePerDay', fallback: number) => {
    const r = rows.find((x) => x.key === key);
    const p = r ? numberSetting(key).safeParse(r.value) : null;
    return p?.success ? p.data : fallback;
  };
  return {
    perDevicePerDay: get(KEY_GUEST_PER_DAY, DEFAULT_GUEST_REVEALS_PER_DAY),
    perIpRangePerDay: get(KEY_IP_RANGE_PER_DAY, DEFAULT_GUEST_REVEALS_PER_IP_RANGE_PER_DAY),
  };
}

/** The Asia/Dhaka calendar day (UTC+6, no DST) as the UTC-midnight Date a `@db.Date` column stores. */
export function dhakaDay(now: Date): Date {
  const d = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

// ───────── signed device cookie ─────────

const subKey = (secret: string, purpose: string) =>
  createHmac('sha256', secret).update(`hsc:${purpose}:v1`).digest();

const sign = (secret: string, id: string) =>
  createHmac('sha256', subKey(secret, 'device-cookie')).update(id).digest('base64url');

export function signDeviceId(secret: string, id: string): string {
  return `${id}.${sign(secret, id)}`;
}

/** The device id inside a valid signed cookie, else null (missing, malformed or forged). */
export function verifyDeviceCookie(secret: string, value: string | undefined): string | null {
  if (!value) return null;
  const dot = value.indexOf('.');
  if (dot < 1) return null;
  const id = value.slice(0, dot);
  if (!z.uuid().safeParse(id).success) return null;
  const given = Buffer.from(value.slice(dot + 1));
  const want = Buffer.from(sign(secret, id));
  return given.length === want.length && timingSafeEqual(given, want) ? id : null;
}

export interface GuestIdentity {
  deviceId: string;
  /** Set when the request had no valid cookie: the caller must send the cookie value back. */
  newCookieValue: string | null;
}

export function resolveGuestIdentity(
  secret: string,
  cookieValue: string | undefined,
): GuestIdentity {
  const existing = verifyDeviceCookie(secret, cookieValue);
  if (existing) return { deviceId: existing, newCookieValue: null };
  const deviceId = randomUUID();
  return { deviceId, newCookieValue: signDeviceId(secret, deviceId) };
}

/** HMAC of the IP range; `null` address (no proxy header) shares one bucket rather than skipping the ceiling. */
export function ipRangeScopeKey(secret: string, ip: string | null): string {
  const range = ip ? ipRangeKey(ip) : 'unknown';
  return createHmac('sha256', subKey(secret, 'guest-ip')).update(range).digest('hex');
}

// ───────── counters ─────────

export type ConsumeResult =
  | { allowed: true; deviceCount: number; ipCount: number }
  | { allowed: false; reason: 'DEVICE' | 'IP_RANGE' };

/**
 * The per-device counter a guest action uses. Reveals and practice checks are separate K.3 budgets (DEVICE,
 * PRACTICE_DEVICE); both share the one IP-range ceiling L.4 sets for "practice check / reveal".
 */
export type GuestBudget = 'REVEAL' | 'PRACTICE';
const DEVICE_SCOPE = { REVEAL: 'DEVICE', PRACTICE: 'PRACTICE_DEVICE' } as const;

/**
 * Atomic check-and-increment of the device counter and the IP-range counter. Rows are created at 0, locked in a fixed
 * order (by scope name, the same for every budget, so concurrent requests never deadlock), checked, then both
 * incremented; nothing is incremented when either limit is reached, so a denied request never burns quota.
 */
export async function consumeGuestBudget(
  prisma: PrismaClient,
  args: {
    budget: GuestBudget;
    deviceId: string;
    ipScopeKey: string;
    now: Date;
    perDevicePerDay: number;
    perIpRangePerDay: number;
  },
): Promise<ConsumeResult> {
  const day = dhakaDay(args.now);
  const deviceScope = DEVICE_SCOPE[args.budget];
  return prisma.$transaction(async (tx) => {
    for (const [scope, key] of [
      [deviceScope, args.deviceId],
      ['IP_RANGE', args.ipScopeKey],
    ] as const) {
      await tx.$executeRaw`
        INSERT INTO "GuestRevealCounter" ("scopeType", "scopeKey", "day", "count")
        VALUES (${scope}::"GuestScope", ${key}, ${day}::date, 0)
        ON CONFLICT ("scopeType", "scopeKey", "day") DO NOTHING`;
    }
    const rows = await tx.$queryRaw<{ scopeType: string; count: number }[]>`
      SELECT "scopeType"::text AS "scopeType", "count"
      FROM "GuestRevealCounter"
      WHERE "day" = ${day}::date
        AND (("scopeType" = ${deviceScope}::"GuestScope" AND "scopeKey" = ${args.deviceId})
          OR ("scopeType" = 'IP_RANGE' AND "scopeKey" = ${args.ipScopeKey}))
      ORDER BY "scopeType"
      FOR UPDATE`;
    const device = rows.find((r) => r.scopeType === deviceScope)?.count ?? 0;
    const ip = rows.find((r) => r.scopeType === 'IP_RANGE')?.count ?? 0;
    if (device >= args.perDevicePerDay) return { allowed: false, reason: 'DEVICE' } as const;
    if (ip >= args.perIpRangePerDay) return { allowed: false, reason: 'IP_RANGE' } as const;
    await tx.$executeRaw`
      UPDATE "GuestRevealCounter" SET "count" = "count" + 1
      WHERE "day" = ${day}::date
        AND (("scopeType" = ${deviceScope}::"GuestScope" AND "scopeKey" = ${args.deviceId})
          OR ("scopeType" = 'IP_RANGE' AND "scopeKey" = ${args.ipScopeKey}))`;
    return { allowed: true, deviceCount: device + 1, ipCount: ip + 1 } as const;
  });
}

/** Reveal budget (P2-S1): 10 per device per day by default. */
export async function consumeGuestReveal(
  prisma: PrismaClient,
  args: { deviceId: string; ipScopeKey: string; now: Date; limits: GuestLimits },
): Promise<ConsumeResult> {
  return consumeGuestBudget(prisma, {
    budget: 'REVEAL',
    deviceId: args.deviceId,
    ipScopeKey: args.ipScopeKey,
    now: args.now,
    perDevicePerDay: args.limits.perDevicePerDay,
    perIpRangePerDay: args.limits.perIpRangePerDay,
  });
}

/** Read-only: today's count of a guest counter (the practice session start checks it before building). */
export async function guestCounterToday(
  db: Db,
  scope: 'PRACTICE_DEVICE' | 'IP_RANGE',
  scopeKey: string,
  now: Date,
): Promise<number> {
  const row = await db.guestRevealCounter.findUnique({
    where: { scopeType_scopeKey_day: { scopeType: scope, scopeKey, day: dhakaDay(now) } },
    select: { count: true },
  });
  return row?.count ?? 0;
}
