import { z } from 'zod';
import { SETTING_GROUPS } from '@/lib/settings/registry';

// ADM-25 / OV-29 (PRD J.11, J.12). Built from an explicit `select` and parsed by these `.strict()` schemas. A setting is
// shown with its default, description (from the copy files, keyed by `key`) and last change (who / when).

const scalar = z.union([z.number(), z.string(), z.boolean()]);

export const settingRowSchema = z
  .object({
    key: z.string().max(80),
    group: z.enum(SETTING_GROUPS),
    kind: z.enum(['int', 'float', 'text', 'switch']),
    /** The effective value: the stored one when valid, else the default (null = "none", a text setting with no value). */
    value: scalar.nullable(),
    default: scalar.nullable(),
    isDefault: z.boolean(),
    /** A row exists but its value no longer passes the type's bounds: the default is in effect. */
    storedInvalid: z.boolean(),
    min: z.number().nullable(),
    max: z.number().nullable(),
    step: z.number().nullable(),
    maxLength: z.number().int().nullable(),
    /** A switch that cannot be turned on yet (Phase 4 review). */
    locked: z.boolean(),
    /** False for the verification switches until the publish paths read them. */
    enforced: z.boolean(),
    /** Verification switches: published questions that would fail the rule today (null = not countable). */
    impactCount: z.number().int().nonnegative().nullable(),
    updatedAt: z.iso.datetime().nullable(),
    updatedByName: z.string().nullable(),
  })
  .strict();
export type SettingRowDTO = z.infer<typeof settingRowSchema>;

export const settingsPageSchema = z
  .object({
    groups: z
      .array(z.object({ group: z.enum(SETTING_GROUPS), items: z.array(settingRowSchema) }).strict())
      .max(SETTING_GROUPS.length),
  })
  .strict();
export type SettingsPageDTO = z.infer<typeof settingsPageSchema>;

/** `value: null` means "back to the default" (the stored row is removed). */
export const settingChangeInput = z
  .object({
    key: z.string().min(1).max(80),
    value: scalar.nullable(),
  })
  .strict();
export type SettingChangeInput = z.infer<typeof settingChangeInput>;

export const settingPreviewSchema = z
  .object({
    key: z.string(),
    current: scalar.nullable(),
    next: scalar.nullable(),
    /** Set when the change turns a verification switch ON: how many published questions the rule would hold. */
    impactCount: z.number().int().nonnegative().nullable(),
  })
  .strict();
export type SettingPreviewDTO = z.infer<typeof settingPreviewSchema>;
