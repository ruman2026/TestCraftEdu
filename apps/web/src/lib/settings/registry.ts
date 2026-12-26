import { z } from 'zod';

// The typed `AppSetting` registry (PRD J.11, J.12, D "AppSetting: typed in code with defaults"). ONE definition per key:
// its group on ADM-25, its type, bounds and default. The runtime loaders (exam, practice, guest limits, search, payments)
// import their bounds and defaults from here, so the editor can never store a value a loader would silently ignore.
//
// Only settings that something READS are listed (CLAUDE.md: no invented keys, no controls that do nothing). PDF, Notices
// and the rest of Engagement (daily-goal default, streak freeze) have no consumer yet and appear on ADM-25 as groups with
// no entries. The explanation and chapter-mapping switches are enforced by `publish-gate.ts` at every publish path; the
// human-check and review switches are locked off until something can satisfy them (see `locked`).

export const SETTING_GROUPS = [
  'guest',
  'access',
  'exam',
  'search',
  'engagement',
  'payments',
  'pdf',
  'notices',
  'verification',
] as const;
export type SettingGroup = (typeof SETTING_GROUPS)[number];

interface Base {
  group: SettingGroup;
}
type IntDef = Base & { kind: 'int'; min: number; max: number; default: number };
type FloatDef = Base & { kind: 'float'; min: number; max: number; default: number; step: number };
type TextDef = Base & { kind: 'text'; maxLength: number; default: null };
type SwitchDef = Base & {
  kind: 'switch';
  default: false;
  /** True when `publish-gate.ts` reads the switch on every publish path (a question that fails it is not published). */
  enforced: boolean;
  /**
   * The switch cannot be turned on yet: review (Phase 4, PRD B.4, J.11) has no workflow, and human check has no screen
   * that can mark a question as checked, so enforcing either would make every editor-created question unpublishable.
   */
  locked?: true;
};
export type SettingDef = IntDef | FloatDef | TextDef | SwitchDef;

const int = (group: SettingGroup, min: number, max: number, dflt: number): IntDef => ({
  group,
  kind: 'int',
  min,
  max,
  default: dflt,
});

export const SETTINGS = {
  // Guest limits (PRD K.3, L.4)
  guestRevealsPerDay: int('guest', 1, 100_000, 10),
  guestPracticeQuestionsPerDay: int('guest', 1, 1_000, 10),
  guestRevealsPerIpRangePerDay: int('guest', 1, 100_000, 250),
  // Free preview and silent fair-use caps (P2-S10a). The caps are never shown on a student screen or on /pricing.
  defaultFreeChapterPreviewPercent: int('access', 0, 100, 30),
  premiumDailyExamFairUseCap: int('access', 1, 1_000, 25),
  dailyDistinctQuestionCap: int('access', 50, 5_000, 800),
  // Exam defaults (PRD G.8, C.4)
  graceSeconds: int('exam', 0, 300, 30),
  unrankedLateSyncSeconds: int('exam', 0, 86_400, 900),
  practiceSessionSize: int('exam', 1, 50, 20),
  // Search (PRD L.8)
  searchWordSimilarityThreshold: {
    group: 'search',
    kind: 'float',
    min: 0.05,
    max: 0.95,
    step: 0.01,
    default: 0.35,
  },
  // Engagement (PRD C.7)
  mistakeMasteryStreak: int('engagement', 1, 10, 2),
  // Payments (PRD I.3, J.12): the pending cap and the "expected approval" sentence
  pendingPaymentsMax: int('payments', 1, 10, 3),
  paymentVerificationEta: { group: 'payments', kind: 'text', maxLength: 120, default: null },
  // Verification switches (PRD J.11), default off
  requireExplanationToPublish: {
    group: 'verification',
    kind: 'switch',
    default: false,
    enforced: true,
  },
  requireChapterMappingToPublish: {
    group: 'verification',
    kind: 'switch',
    default: false,
    enforced: true,
  },
  requireHumanCheckToPublish: {
    group: 'verification',
    kind: 'switch',
    default: false,
    enforced: false,
    locked: true,
  },
  requireReviewBeforePublish: {
    group: 'verification',
    kind: 'switch',
    default: false,
    enforced: false,
    locked: true,
  },
} as const satisfies Record<string, SettingDef>;

export type SettingKey = keyof typeof SETTINGS;
export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];

export function isSettingKey(k: string): k is SettingKey {
  return Object.prototype.hasOwnProperty.call(SETTINGS, k);
}

/** The Zod schema that decides whether a stored or submitted value is valid for `key`. */
export function settingSchema(key: SettingKey): z.ZodType<number | string | boolean> {
  const d: SettingDef = SETTINGS[key];
  switch (d.kind) {
    case 'int':
      return z.number().int().min(d.min).max(d.max);
    case 'float':
      return z.number().min(d.min).max(d.max);
    case 'text':
      return z.string().trim().min(1).max(d.maxLength);
    case 'switch':
      return z.boolean();
  }
}

/** The switches `publish-gate.ts` enforces today. */
export const ENFORCED_KEYS = [
  'requireExplanationToPublish',
  'requireChapterMappingToPublish',
] as const;
export type EnforcedKey = (typeof ENFORCED_KEYS)[number];

/** The four J.11 switches that gate publishing. */
export const VERIFICATION_KEYS = [
  'requireExplanationToPublish',
  'requireChapterMappingToPublish',
  'requireHumanCheckToPublish',
  'requireReviewBeforePublish',
] as const satisfies readonly SettingKey[];
export type VerificationKey = (typeof VERIFICATION_KEYS)[number];

/** Number schema helpers for the runtime loaders (one definition: this file). */
export const numberSetting = (key: SettingKey): z.ZodType<number> =>
  settingSchema(key) as z.ZodType<number>;
export const textSetting = (key: SettingKey): z.ZodType<string> =>
  settingSchema(key) as z.ZodType<string>;
export const settingDefault = <K extends SettingKey>(key: K): (typeof SETTINGS)[K]['default'] =>
  SETTINGS[key].default;
