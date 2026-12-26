import type { Role } from '@hsc/db';
import type { AuditActorOption, AuditListDTO } from '@/dto/admin/audit';
import type { NoticeListDTO } from '@/dto/admin/notices';
import type { SettingRowDTO, SettingsPageDTO } from '@/dto/admin/settings';
import type { UserDetailDTO, UserListDTO } from '@/dto/admin/users';
import { SETTING_GROUPS, SETTINGS, type SettingKey } from '@/lib/settings/registry';

// ADM-20, ADM-21, ADM-22, ADM-25, ADM-26 and OV-29..OV-32 preview data. Fake ids, names and emails only (`example.com`).
// Nothing here is read by a real route.

const id = (n: number) => `018f0000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const day = (d: number, h = 8) => new Date(Date.UTC(2026, 11, d, h, 0, 0)).toISOString();

// ───────── ADM-20 ─────────

export const MOCK_USER_LIST: UserListDTO = {
  items: [
    {
      id: id(901),
      displayName: 'রাফি আহমেদ',
      emailMasked: 'ra•••@example.com',
      referenceCode: 'RF4K2M',
      roles: ['STUDENT'],
      status: 'ACTIVE',
      planNameBn: 'প্রিমিয়াম ৬ মাস',
      createdAt: day(2),
    },
    {
      id: id(902),
      displayName: 'তানিয়া ইসলাম',
      emailMasked: 'ta•••@example.com',
      referenceCode: 'TN7Q9B',
      roles: ['STUDENT', 'CONTENT_EDITOR'],
      status: 'ACTIVE',
      planNameBn: null,
      createdAt: day(5),
    },
    {
      id: id(903),
      displayName: 'মাহমুদ হাসান',
      emailMasked: 'm•••@example.com',
      referenceCode: 'MH3X8C',
      roles: ['STUDENT'],
      status: 'SUSPENDED',
      planNameBn: null,
      createdAt: day(8),
    },
    {
      id: id(904),
      displayName: 'নুসরাত জাহান',
      emailMasked: 'nu•••@example.com',
      referenceCode: 'NJ5P1D',
      roles: ['STUDENT', 'ADMIN'],
      status: 'ACTIVE',
      planNameBn: null,
      createdAt: day(11),
    },
    {
      id: id(905),
      displayName: 'সাকিব রহমান',
      emailMasked: 'sa•••@example.com',
      referenceCode: 'SR9T6E',
      roles: ['STUDENT', 'SUPER_ADMIN'],
      status: 'ACTIVE',
      planNameBn: null,
      createdAt: day(14),
    },
  ],
  nextCursor: null,
};

// ───────── ADM-21 ─────────

export type UserDetailKind = 'student' | 'editor' | 'suspended' | 'super-admin';

const SUBJECTS = [
  { id: id(11), code: 'PHY', nameBn: 'পদার্থবিজ্ঞান', nameEn: 'Physics' },
  { id: id(12), code: 'CHEM', nameBn: 'রসায়ন', nameEn: 'Chemistry' },
  { id: id(13), code: 'BIO', nameBn: 'জীববিজ্ঞান', nameEn: 'Biology' },
  { id: id(14), code: 'MATH', nameBn: 'উচ্চতর গণিত', nameEn: 'Higher Mathematics' },
];

/** What the signed-in viewer may do: Admin suspends and grants; only a Super Admin assigns roles (PRD C.1). */
export function userDetail(kind: UserDetailKind, viewer: Role | 'GUEST'): UserDetailDTO {
  const sa = viewer === 'SUPER_ADMIN';
  const adminish = sa || viewer === 'ADMIN';
  const target =
    kind === 'editor'
      ? { id: id(902), name: 'তানিয়া ইসলাম', email: 'tania@example.com', ref: 'TN7Q9B' }
      : kind === 'suspended'
        ? { id: id(903), name: 'মাহমুদ হাসান', email: 'mahmud@example.com', ref: 'MH3X8C' }
        : kind === 'super-admin'
          ? { id: id(905), name: 'সাকিব রহমান', email: 'sakib@example.com', ref: 'SR9T6E' }
          : { id: id(901), name: 'রাফি আহমেদ', email: 'rafi@example.com', ref: 'RF4K2M' };
  const roles: UserDetailDTO['roles'] = [
    { role: 'STUDENT', grantedAt: day(2), grantedByName: null },
    ...(kind === 'editor'
      ? [{ role: 'CONTENT_EDITOR' as const, grantedAt: day(6), grantedByName: 'রুমান আহমেদ' }]
      : []),
    ...(kind === 'super-admin'
      ? [{ role: 'SUPER_ADMIN' as const, grantedAt: day(3), grantedByName: null }]
      : []),
  ];
  return {
    profile: {
      id: target.id,
      displayName: target.name,
      email: target.email,
      emailVerified: kind !== 'suspended',
      status: kind === 'suspended' ? 'SUSPENDED' : 'ACTIVE',
      referenceCode: target.ref,
      hscYear: 2026,
      uiLanguage: 'BN',
      createdAt: day(2),
      deleteRequestedAt: null,
    },
    roles,
    editorSubjects: kind === 'editor' ? SUBJECTS.slice(0, 2) : [],
    entitlements:
      kind === 'student'
        ? [
            {
              id: id(31),
              planCode: 'STUDENT_PREMIUM_6M',
              planNameBn: 'প্রিমিয়াম ৬ মাস',
              source: 'PAYMENT',
              status: 'ACTIVE',
              startsAt: day(9),
              endsAt: new Date(Date.UTC(2027, 5, 7)).toISOString(),
              inEffect: true,
            },
            {
              id: id(32),
              planCode: 'STUDENT_PREMIUM_1M',
              planNameBn: 'প্রিমিয়াম ১ মাস',
              source: 'ADMIN_GRANT',
              status: 'REVOKED',
              startsAt: day(1),
              endsAt: day(8),
              inEffect: false,
            },
          ]
        : [],
    payments:
      kind === 'student'
        ? [
            {
              id: id(801),
              status: 'APPROVED',
              planNameBn: 'প্রিমিয়াম ৬ মাস',
              amountBdt: 499,
              submittedAt: day(9, 4),
            },
          ]
        : [],
    sessions:
      kind === 'suspended'
        ? []
        : [
            {
              id: id(41),
              device: 'Chrome · Android',
              createdAt: day(20, 5),
              expiresAt: new Date(Date.UTC(2027, 0, 19)).toISOString(),
            },
          ],
    audit: [
      { id: id(51), action: 'role.grant', actorName: 'রুমান আহমেদ', createdAt: day(6) },
      ...(kind === 'suspended'
        ? [{ id: id(52), action: 'user.suspend', actorName: 'রুমান আহমেদ', createdAt: day(18) }]
        : []),
    ],
    viewer: {
      isSelf: false,
      canAssignRoles: sa,
      canSuspend: adminish,
      canManageEntitlements: adminish,
    },
    subjectOptions: sa ? SUBJECTS : [],
    grantablePlans: adminish
      ? [
          { code: 'STUDENT_PREMIUM_6M', nameBn: 'প্রিমিয়াম ৬ মাস' },
          { code: 'STUDENT_PREMIUM_1M', nameBn: 'প্রিমিয়াম ১ মাস' },
        ]
      : [],
  };
}

// ───────── ADM-22 / OV-30 ─────────

export const MOCK_NOTICES: NoticeListDTO = {
  items: [
    {
      id: id(701),
      title: 'মডেল টেস্ট ৩ — শনিবার রাত ৯টা',
      body: 'এইচএসসি পদার্থবিজ্ঞান মডেল টেস্ট ৩ এই শনিবার রাত ৯টায়। সময়মতো লগ ইন করে রেখো।',
      audience: 'STUDENTS',
      audienceHscYear: null,
      startsAt: day(19),
      endsAt: day(27),
      isPinned: true,
      status: 'PUBLISHED',
      live: true,
      createdAt: day(18),
    },
    {
      id: id(702),
      title: 'এইচএসসি ২০২৬ ব্যাচের জন্য রিভিশন সপ্তাহ',
      body: 'আগামী সপ্তাহ থেকে রিভিশন সপ্তাহ শুরু। প্রতিদিন নতুন অনুশীলন সেট পাবে।',
      audience: 'HSC_YEAR',
      audienceHscYear: 2026,
      startsAt: day(28),
      endsAt: null,
      isPinned: false,
      status: 'DRAFT',
      live: false,
      createdAt: day(20),
    },
    {
      id: id(703),
      title: 'প্রিমিয়াম সদস্যদের জন্য নতুন সুবিধা',
      body: 'প্রিমিয়াম সদস্যরা এখন প্রতিদিন আরও বেশি পরীক্ষা দিতে পারবে।',
      audience: 'PREMIUM',
      audienceHscYear: null,
      startsAt: day(10),
      endsAt: day(17),
      isPinned: false,
      status: 'PUBLISHED',
      live: false,
      createdAt: day(9),
    },
    {
      id: id(704),
      title: 'রক্ষণাবেক্ষণের নোটিশ',
      body: 'রাত ২টা থেকে ৩টা পর্যন্ত সাইট ধীর হতে পারে।',
      audience: 'ALL',
      audienceHscYear: null,
      startsAt: day(3),
      endsAt: day(4),
      isPinned: false,
      status: 'ARCHIVED',
      live: false,
      createdAt: day(2),
    },
  ],
  nextCursor: null,
};

// ───────── ADM-25 / OV-29 ─────────

function settingRow(key: SettingKey, over: Partial<SettingRowDTO> = {}): SettingRowDTO {
  const d: (typeof SETTINGS)[SettingKey] = SETTINGS[key];
  return {
    key,
    group: d.group,
    kind: d.kind,
    value: d.default,
    default: d.default,
    isDefault: true,
    storedInvalid: false,
    min: 'min' in d ? d.min : null,
    max: 'max' in d ? d.max : null,
    step: 'step' in d ? d.step : null,
    maxLength: 'maxLength' in d ? d.maxLength : null,
    locked: 'locked' in d,
    enforced: d.kind === 'switch' ? d.enforced : true,
    impactCount: null,
    updatedAt: null,
    updatedByName: null,
    ...over,
  };
}

const ROWS: Partial<Record<SettingKey, Partial<SettingRowDTO>>> = {
  guestRevealsPerDay: {
    value: 15,
    isDefault: false,
    updatedAt: day(15, 10),
    updatedByName: 'রুমান আহমেদ',
  },
  paymentVerificationEta: {
    value: 'সাধারণত ২৪ ঘণ্টার মধ্যে',
    isDefault: false,
    updatedAt: day(12, 7),
    updatedByName: 'রুমান আহমেদ',
  },
  requireExplanationToPublish: { impactCount: 42 },
  requireChapterMappingToPublish: { impactCount: 7 },
  requireHumanCheckToPublish: { impactCount: 0 },
};

export function settingsPage(opts: { storedInvalid?: boolean } = {}): SettingsPageDTO {
  return {
    groups: SETTING_GROUPS.map((group) => ({
      group,
      items: (Object.keys(SETTINGS) as SettingKey[])
        .filter((k) => SETTINGS[k].group === group)
        .map((k) =>
          settingRow(k, {
            ...ROWS[k],
            ...(opts.storedInvalid && k === 'graceSeconds' ? { storedInvalid: true } : {}),
          }),
        ),
    })),
  };
}

export function settingRowFor(key: SettingKey): SettingRowDTO {
  const found = settingsPage()
    .groups.flatMap((g) => g.items)
    .find((r) => r.key === key);
  if (!found) throw new Error(`unknown setting ${key}`);
  return found;
}

// ───────── ADM-26 ─────────

export const MOCK_AUDIT_ACTORS: AuditActorOption[] = [
  { id: id(1), displayName: 'রুমান আহমেদ', role: 'SUPER_ADMIN' },
  { id: id(2), displayName: 'নুসরাত জাহান', role: 'ADMIN' },
  { id: id(3), displayName: 'তানিয়া ইসলাম', role: 'CONTENT_EDITOR' },
];

export function auditList(scope: 'own' | 'all'): AuditListDTO {
  const items: AuditListDTO['items'] = [
    {
      id: id(601),
      createdAt: day(21, 9),
      actorId: id(1),
      actorName: 'রুমান আহমেদ',
      actorRole: 'SUPER_ADMIN',
      action: 'setting.update',
      entityType: 'AppSetting',
      entityId: 'guestRevealsPerDay',
      entityCode: null,
      entityHref: null,
      before: { value: 10 },
      after: { value: 15 },
    },
    {
      id: id(602),
      createdAt: day(21, 7),
      actorId: id(1),
      actorName: 'রুমান আহমেদ',
      actorRole: 'SUPER_ADMIN',
      action: 'question.publish',
      entityType: 'Question',
      entityId: id(88),
      entityCode: 'Q7K2M9',
      entityHref: '/admin/questions/Q7K2M9',
      before: { status: 'DRAFT' },
      after: { status: 'PUBLISHED' },
    },
    {
      id: id(603),
      createdAt: day(20, 15),
      actorId: id(2),
      actorName: 'নুসরাত জাহান',
      actorRole: 'ADMIN',
      action: 'user.suspend',
      entityType: 'User',
      entityId: id(903),
      entityCode: null,
      entityHref: `/admin/users/${id(903)}`,
      before: { status: 'ACTIVE' },
      after: { status: 'SUSPENDED', reason: 'ভুয়া অ্যাকাউন্ট', sessionsRevoked: 2 },
    },
    {
      id: id(604),
      createdAt: day(20, 11),
      actorId: null,
      actorName: null,
      actorRole: null,
      action: 'import.commit',
      entityType: 'ImportBatch',
      entityId: id(77),
      entityCode: null,
      entityHref: null,
      before: null,
      after: { created: 48, skipped: 2 },
    },
  ];
  return {
    items: scope === 'own' ? items.filter((r) => r.actorId === id(1)).slice(0, 2) : items,
    nextCursor: null,
    scope,
  };
}
