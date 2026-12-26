import { highestRole, writeAudit, type Prisma, type PrismaClient } from '@hsc/db';
import {
  settingChangeInput,
  settingPreviewSchema,
  settingRowSchema,
  settingsPageSchema,
  type SettingPreviewDTO,
  type SettingsPageDTO,
} from '@/dto/admin/settings';
import type { ActorContext } from '../auth/actions';
import { authorize, type AuthUser } from '../auth/authorize';
import { DomainError } from '../auth/errors';
import { reauthorize } from '../auth/reauthorize';
import { verificationImpact } from './impact';
import {
  isSettingKey,
  SETTING_GROUPS,
  SETTINGS,
  settingSchema,
  VERIFICATION_KEYS,
  type SettingKey,
  type VerificationKey,
} from './registry';

// ADM-25 / OV-29 (PRD J.11, J.12). Super Admin only (`settings.manage`). Every change is audit-logged in the same
// transaction (before/after, and the impact count when a verification switch is turned on). Nothing here unpublishes.

export type SettingFail =
  | { ok: false; status: 403; code: 'FORBIDDEN' }
  | { ok: false; status: 400; code: 'BAD_REQUEST' | 'UNKNOWN_SETTING' }
  | { ok: false; status: 422; code: 'INVALID_VALUE' | 'LOCKED' };
const FORBIDDEN = { ok: false, status: 403, code: 'FORBIDDEN' } as const;

type Scalar = number | string | boolean;

/** The effective value of one setting given its stored JSON (invalid or missing -> the default). */
function effective(key: SettingKey, stored: unknown, present: boolean) {
  const parsed = present ? settingSchema(key).safeParse(stored) : null;
  if (parsed?.success) return { value: parsed.data as Scalar | null, invalid: false, stored: true };
  return {
    value: SETTINGS[key].default as Scalar | null,
    invalid: present,
    stored: false,
  };
}

export async function loadSettingsPage(
  prisma: PrismaClient,
  user: AuthUser | null,
): Promise<{ status: 200; body: SettingsPageDTO } | { status: 401 | 403 }> {
  const d = authorize(user, 'settings.manage');
  if (!d.ok) return { status: d.reason === 'unauthenticated' ? 401 : 403 };
  const [rows, ...impacts] = await Promise.all([
    prisma.appSetting.findMany({
      where: { key: { in: Object.keys(SETTINGS) } },
      select: {
        key: true,
        value: true,
        updatedAt: true,
        updatedBy: { select: { displayName: true } },
      },
    }),
    ...VERIFICATION_KEYS.map((k) => verificationImpact(prisma, k)),
  ]);
  const impact = new Map<string, number | null>(
    VERIFICATION_KEYS.map((k, i) => [k, impacts[i] ?? null]),
  );
  const groups = SETTING_GROUPS.map((group) => ({
    group,
    items: (Object.keys(SETTINGS) as SettingKey[])
      .filter((key) => SETTINGS[key].group === group)
      .map((key) => {
        const def = SETTINGS[key];
        const row = rows.find((r) => r.key === key);
        const e = effective(key, row?.value, row !== undefined);
        return settingRowSchema.parse({
          key,
          group,
          kind: def.kind,
          value: e.value,
          default: def.default,
          isDefault: !e.stored,
          storedInvalid: e.invalid,
          min: 'min' in def ? def.min : null,
          max: 'max' in def ? def.max : null,
          step: 'step' in def ? def.step : null,
          maxLength: 'maxLength' in def ? def.maxLength : null,
          locked: 'locked' in def,
          enforced: def.kind === 'switch' ? def.enforced : true,
          impactCount: impact.get(key) ?? null,
          updatedAt: row?.updatedAt.toISOString() ?? null,
          updatedByName: row?.updatedBy?.displayName ?? null,
        });
      }),
  }));
  return { status: 200, body: settingsPageSchema.parse({ groups }) };
}

/** A change request, validated: a known, unlocked key and a value that passes the key's type (or `null` = default). */
function parseChange(
  raw: unknown,
): { ok: true; key: SettingKey; value: Scalar | null } | SettingFail {
  const input = settingChangeInput.safeParse(raw);
  if (!input.success) return { ok: false, status: 400, code: 'BAD_REQUEST' };
  const { key, value } = input.data;
  if (!isSettingKey(key)) return { ok: false, status: 400, code: 'UNKNOWN_SETTING' };
  const def = SETTINGS[key];
  if ('locked' in def) return { ok: false, status: 422, code: 'LOCKED' };
  if (value === null) return { ok: true, key, value: null };
  const ok = settingSchema(key).safeParse(value);
  return ok.success
    ? { ok: true, key, value: ok.data }
    : { ok: false, status: 422, code: 'INVALID_VALUE' };
}

const isSwitchOn = (key: SettingKey, value: Scalar | null) =>
  SETTINGS[key].kind === 'switch' && value === true;

/**
 * OV-29: what saving this value would do, so the dialog can say it before the Super Admin confirms. A verification
 * switch turned ON carries the live count of published questions the rule would hold (J.11).
 */
export async function previewSettingChange(
  prisma: PrismaClient,
  actor: ActorContext,
  raw: unknown,
): Promise<{ ok: true; preview: SettingPreviewDTO } | SettingFail> {
  if (!authorize(actor.user, 'settings.manage').ok) return FORBIDDEN;
  const c = parseChange(raw);
  if (!c.ok) return c;
  const row = await prisma.appSetting.findUnique({
    where: { key: c.key },
    select: { value: true },
  });
  const cur = effective(c.key, row?.value, row !== null);
  const next = c.value ?? (SETTINGS[c.key].default as Scalar | null);
  const impact =
    isSwitchOn(c.key, next) && cur.value !== true
      ? await verificationImpact(prisma, c.key as VerificationKey)
      : null;
  return {
    ok: true,
    preview: settingPreviewSchema.parse({
      key: c.key,
      current: cur.value,
      next,
      impactCount: impact,
    }),
  };
}

/** Save one setting (or reset it with `value: null`). Re-checks the actor's role inside the transaction (PRD I.6). */
export async function updateSetting(
  prisma: PrismaClient,
  actor: ActorContext,
  raw: unknown,
): Promise<{ ok: true; changed: boolean; impactCount: number | null } | SettingFail> {
  if (!authorize(actor.user, 'settings.manage').ok) return FORBIDDEN;
  const c = parseChange(raw);
  if (!c.ok) return c;
  try {
    return await prisma.$transaction(async (tx) => {
      const me = await reauthorize(tx, actor.user.id, 'settings.manage');
      const row = await tx.appSetting.findUnique({
        where: { key: c.key },
        select: { value: true },
      });
      const cur = effective(c.key, row?.value, row !== null);
      const next = c.value ?? (SETTINGS[c.key].default as Scalar | null);
      // Same effective value and the same storage state: nothing to write, nothing to audit.
      if (cur.value === next && (c.value === null ? !cur.stored : cur.stored)) {
        return { ok: true as const, changed: false, impactCount: null };
      }
      const impactCount =
        isSwitchOn(c.key, next) && cur.value !== true
          ? await verificationImpact(tx, c.key as VerificationKey)
          : null;
      if (c.value === null) {
        await tx.appSetting.deleteMany({ where: { key: c.key } });
      } else {
        await tx.appSetting.upsert({
          where: { key: c.key },
          create: { key: c.key, value: c.value as Prisma.InputJsonValue, updatedById: me.id },
          update: { value: c.value as Prisma.InputJsonValue, updatedById: me.id },
        });
      }
      await writeAudit(tx, {
        actorId: me.id,
        actorRole: highestRole(me.roles),
        action: 'setting.update',
        entityType: 'AppSetting',
        entityId: c.key,
        before: { value: cur.value, isDefault: !cur.stored },
        after: {
          value: next,
          isDefault: c.value === null,
          ...(impactCount !== null ? { impactCount } : {}),
        },
        ipHash: actor.ipHash,
      });
      return { ok: true as const, changed: true, impactCount };
    });
  } catch (e) {
    if (e instanceof DomainError && e.code === 'FORBIDDEN') return FORBIDDEN;
    throw e;
  }
}
