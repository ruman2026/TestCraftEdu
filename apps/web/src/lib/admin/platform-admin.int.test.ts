import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7, wipeAcademicForTests, writeAudit, type Role } from '@hsc/db';
import { restoreUser, suspendUser, updateUserAccess, type ActorContext } from '@/lib/auth/actions';
import { authorize } from '@/lib/auth/authorize';
import { DomainError } from '@/lib/auth/errors';
import { resolveSession } from '@/lib/auth/session';
import { cookieHeaderFrom, makeTestAuth } from '@/lib/auth/test-auth';
import { makeUser, testPrisma, wipeUsers } from '@/lib/auth/test-helpers';
import { getAuthUser, invalidateUserCache } from '@/lib/auth/user-context';
import { readPremiumExamCap } from '@/lib/antibot/exam-cap';
import { loadExamSettings } from '@/lib/exams/settings';
import { readDefaultPreviewPercent } from '@/lib/gating/preview';
import {
  createNotice,
  listAdminNotices,
  transitionNotice,
  updateNotice,
} from '@/lib/notices/admin';
import { listNotices } from '@/lib/notices/notices';
import { loadPracticeSettings } from '@/lib/practice/settings';
import { loadGuestLimits } from '@/lib/reveal/guest-limits';
import { loadSearchThreshold } from '@/lib/search/search';
import { readNumberSetting } from '@/lib/settings/read';
import { isSettingKey, SETTINGS, type SettingKey } from '@/lib/settings/registry';
import { loadSettingsPage, previewSettingChange, updateSetting } from '@/lib/settings/service';
import { adminTree, actorWith, cq, mcq, newQuestion } from '@/lib/questions/admin-test-world';
import { runBulkAction } from '@/lib/questions/bulk';
import { createQuestion, publishVersion, transitionQuestion } from '@/lib/questions/service';
import { listAudit, listAuditActors, startAuditExport } from './audit';
import { getUserDetail, listUsers } from './users';

// P2-S9b against real PostgreSQL: ADM-20/21 (users), OV-31/OV-32 (access, suspend), ADM-22 (notices), ADM-25 (settings,
// verification impact), ADM-26 (audit, CSV), the role-by-role 403 matrix, and the immediate 401 / 403 after a suspension
// or a staff-role removal with REAL sessions. `AuditLog` is append-only and never wiped: assert by entityId or actor.

const prisma = testPrisma();
const { auth } = makeTestAuth(prisma);

async function wipeAll() {
  await prisma.noticeRead.deleteMany();
  await prisma.notice.deleteMany();
  await prisma.appSetting.deleteMany();
  await prisma.entitlement.deleteMany();
  await wipeUsers(prisma);
  await wipeAcademicForTests(prisma);
}
beforeEach(wipeAll);
afterAll(async () => {
  await wipeAll();
  await prisma.$disconnect();
});

const ctx = (user: Awaited<ReturnType<typeof makeUser>>): ActorContext => ({
  user,
  ipHash: 'h'.repeat(64),
});
const as = (roles: Role[]) => makeUser(prisma, { roles, google: true });
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof DomainError ? e.code : String(e);
  }
};

// ───────── ADM-20 / ADM-21 ─────────

describe('ADM-20 users list', () => {
  it('masks every email, searches by email / name / reference code, filters by role and status, pages by cursor', async () => {
    const admin = await as(['ADMIN']);
    const a = await makeUser(prisma, { email: 'rafi.ahmed@gmail.com', roles: ['STUDENT'] });
    const b = await makeUser(prisma, {
      email: 'ab@example.com',
      roles: ['STUDENT', 'CONTENT_EDITOR'],
    });
    await prisma.user.update({ where: { id: a.id }, data: { displayName: 'রাফি আহমেদ' } });
    await prisma.user.update({ where: { id: b.id }, data: { status: 'SUSPENDED' } });
    const aRow = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });

    const all = await listUsers(prisma, admin, {});
    expect(all.status).toBe(200);
    if (all.status !== 200) return;
    const json = JSON.stringify(all.body);
    expect(json).not.toContain('rafi.ahmed@gmail.com');
    expect(json).not.toContain('ab@example.com');
    expect(all.body.items.find((u) => u.id === a.id)?.emailMasked).toBe('ra•••@gmail.com');
    expect(all.body.items.find((u) => u.id === b.id)?.emailMasked).toBe('a•••@example.com'); // 2-char local part

    const byName = await listUsers(prisma, admin, { q: 'আহমেদ' });
    expect(byName.status === 200 && byName.body.items.map((u) => u.id)).toEqual([a.id]);
    const byMail = await listUsers(prisma, admin, { q: 'RAFI.AHMED' }); // citext / insensitive
    expect(byMail.status === 200 && byMail.body.items.map((u) => u.id)).toEqual([a.id]);
    const byRef = await listUsers(prisma, admin, { q: aRow.referenceCode.toLowerCase() });
    expect(byRef.status === 200 && byRef.body.items.map((u) => u.id)).toContain(a.id);
    const editors = await listUsers(prisma, admin, { role: 'CONTENT_EDITOR' });
    expect(editors.status === 200 && editors.body.items.map((u) => u.id)).toEqual([b.id]);
    const suspended = await listUsers(prisma, admin, { status: 'SUSPENDED' });
    expect(suspended.status === 200 && suspended.body.items.map((u) => u.id)).toEqual([b.id]);

    const p1 = await listUsers(prisma, admin, { limit: 2 });
    expect(p1.status === 200 && p1.body.items).toHaveLength(2);
    if (p1.status !== 200 || !p1.body.nextCursor) throw new Error('expected a next page');
    const p2 = await listUsers(prisma, admin, { limit: 2, cursor: p1.body.nextCursor });
    expect(p2.status === 200 && p2.body.items).toHaveLength(1);
    expect(
      new Set([...p1.body.items, ...(p2.status === 200 ? p2.body.items : [])].map((u) => u.id))
        .size,
    ).toBe(3);
    expect((await listUsers(prisma, admin, { cursor: 'nope' })).status).toBe(400);
  });
});

describe('ADM-21 user detail', () => {
  it('shows the full email, roles, entitlements, payments, sessions without tokens, and an audit excerpt that includes entitlement rows', async () => {
    const sa = await as(['SUPER_ADMIN']);
    const target = await makeUser(prisma, { email: 'full.name@gmail.com', sessions: 2 });
    const plan = await prisma.plan.create({
      data: {
        id: uuidv7(),
        code: 'S9B_TEST_PLAN',
        audience: 'STUDENT',
        nameBn: 'পরীক্ষামূলক',
        nameEn: 'Test',
        priceBdt: 100,
        durationDays: 30,
        rank: 5,
        sortOrder: 1,
      },
    });
    const entId = uuidv7();
    await prisma.entitlement.create({
      data: {
        id: entId,
        userId: target.id,
        planId: plan.id,
        source: 'ADMIN_GRANT',
        startsAt: new Date(Date.now() - 3_600_000),
        endsAt: new Date(Date.now() + 86_400_000),
      },
    });
    await writeAudit(prisma, {
      actorId: sa.id,
      actorRole: 'SUPER_ADMIN',
      action: 'entitlement.grant',
      entityType: 'Entitlement',
      entityId: entId,
      after: { userId: target.id },
    });
    await writeAudit(prisma, {
      actorId: sa.id,
      actorRole: 'SUPER_ADMIN',
      action: 'user.suspend',
      entityType: 'User',
      entityId: target.id,
    });
    const r = await getUserDetail(prisma, sa, target.id);
    await prisma.entitlement.deleteMany();
    await prisma.plan.deleteMany({ where: { id: plan.id } });
    expect(r.status).toBe(200);
    if (r.status !== 200) return;
    expect(r.body.profile.email).toBe('full.name@gmail.com');
    expect(r.body.entitlements[0]).toMatchObject({ planCode: 'S9B_TEST_PLAN', inEffect: true });
    expect(r.body.sessions).toHaveLength(2);
    // The page never carries a bearer token.
    const tokens = (await prisma.session.findMany({ where: { userId: target.id } })).map(
      (s) => s.token,
    );
    for (const t of tokens) expect(JSON.stringify(r.body)).not.toContain(t);
    expect(r.body.audit.map((a) => a.action).sort()).toEqual(['entitlement.grant', 'user.suspend']);
    expect(r.body.viewer).toEqual({
      isSelf: false,
      canAssignRoles: true,
      canSuspend: true,
      canManageEntitlements: true,
    });
    expect(r.body.grantablePlans.map((p) => p.code)).toContain('S9B_TEST_PLAN');
  });

  it('what the viewer may do: an Admin cannot assign roles; nobody suspends self or an active Super Admin; unknown id is 404', async () => {
    const admin = await as(['ADMIN']);
    const sa = await as(['SUPER_ADMIN']);
    const own = await getUserDetail(prisma, admin, admin.id);
    expect(own.status === 200 && own.body.viewer).toMatchObject({
      isSelf: true,
      canAssignRoles: false,
      canSuspend: false,
    });
    const saView = await getUserDetail(prisma, admin, sa.id);
    expect(saView.status === 200 && saView.body.viewer.canSuspend).toBe(false);
    expect(saView.status === 200 && saView.body.subjectOptions).toEqual([]); // no OV-31 data for an Admin
    expect((await getUserDetail(prisma, admin, uuidv7())).status).toBe(404);
    expect((await getUserDetail(prisma, admin, 'not-a-uuid')).status).toBe(404);
  });
});

// ───────── ADM-25 settings ─────────

describe('ADM-25 settings', () => {
  it('lists every group with defaults and no last change before the first save', async () => {
    const sa = await as(['SUPER_ADMIN']);
    const r = await loadSettingsPage(prisma, sa);
    expect(r.status).toBe(200);
    if (r.status !== 200) return;
    const groups = Object.fromEntries(r.body.groups.map((g) => [g.group, g.items]));
    expect(Object.keys(groups).sort()).toEqual(
      [
        'access',
        'engagement',
        'exam',
        'guest',
        'notices',
        'payments',
        'pdf',
        'search',
        'verification',
      ].sort(),
    );
    expect(groups['pdf']).toEqual([]); // no consumer yet: no invented keys
    expect(groups['notices']).toEqual([]);
    const reveals = groups['guest']?.find((s) => s.key === 'guestRevealsPerDay');
    expect(reveals).toMatchObject({ value: 10, default: 10, isDefault: true, updatedAt: null });
    expect(groups['verification']?.every((s) => s.value === false)).toBe(true);
    // Which switches the publish paths enforce, and which are locked off until something can satisfy them.
    expect(
      Object.fromEntries(groups['verification']?.map((s) => [s.key, [s.enforced, s.locked]]) ?? []),
    ).toEqual({
      requireExplanationToPublish: [true, false],
      requireChapterMappingToPublish: [true, false],
      requireHumanCheckToPublish: [false, true],
      requireReviewBeforePublish: [false, true],
    });
  });

  it('saves a value, audits before/after, shows who changed it, and the real loader reads it', async () => {
    const sa = await as(['SUPER_ADMIN']);
    expect(await updateSetting(prisma, ctx(sa), { key: 'graceSeconds', value: 45 })).toEqual({
      ok: true,
      changed: true,
      impactCount: null,
    });
    expect((await loadExamSettings(prisma)).graceSeconds).toBe(45);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entityType: 'AppSetting', entityId: 'graceSeconds', actorId: sa.id },
    });
    expect(audit).toMatchObject({ action: 'setting.update', actorRole: 'SUPER_ADMIN' });
    expect(audit.before).toMatchObject({ value: 30, isDefault: true });
    expect(audit.after).toMatchObject({ value: 45, isDefault: false });
    const page = await loadSettingsPage(prisma, sa);
    const row =
      page.status === 200
        ? page.body.groups.flatMap((g) => g.items).find((s) => s.key === 'graceSeconds')
        : null;
    expect(row).toMatchObject({ value: 45, isDefault: false });
    expect(row?.updatedAt).not.toBeNull();
    // Saving the same value again is a no-op: no write, no second audit row.
    expect(await updateSetting(prisma, ctx(sa), { key: 'graceSeconds', value: 45 })).toMatchObject({
      changed: false,
    });
    expect(
      await prisma.auditLog.count({
        where: { entityType: 'AppSetting', entityId: 'graceSeconds', actorId: sa.id },
      }),
    ).toBe(1);
    // null = back to the default (the row goes away).
    expect(
      await updateSetting(prisma, ctx(sa), { key: 'graceSeconds', value: null }),
    ).toMatchObject({
      changed: true,
    });
    expect(await prisma.appSetting.count({ where: { key: 'graceSeconds' } })).toBe(0);
    expect((await loadExamSettings(prisma)).graceSeconds).toBe(30);
  });

  it('rejects unknown keys, wrong types, out-of-bounds values and the locked Phase 4 switch', async () => {
    const sa = await as(['SUPER_ADMIN']);
    const code = async (raw: unknown) => {
      const r = await updateSetting(prisma, ctx(sa), raw);
      return r.ok ? 'ok' : r.code;
    };
    expect(await code({ key: 'nope', value: 1 })).toBe('UNKNOWN_SETTING');
    expect(await code({ key: 'graceSeconds', value: 301 })).toBe('INVALID_VALUE');
    expect(await code({ key: 'graceSeconds', value: 1.5 })).toBe('INVALID_VALUE');
    expect(await code({ key: 'graceSeconds', value: '30' })).toBe('INVALID_VALUE');
    expect(await code({ key: 'paymentVerificationEta', value: '' })).toBe('INVALID_VALUE');
    expect(await code({ key: 'requireExplanationToPublish', value: 'yes' })).toBe('INVALID_VALUE');
    expect(await code({ key: 'requireReviewBeforePublish', value: true })).toBe('LOCKED');
    // No screen can mark a question human-checked, so enforcing it would block every editor-created question.
    expect(await code({ key: 'requireHumanCheckToPublish', value: true })).toBe('LOCKED');
    expect(await code({ key: 'graceSeconds' })).toBe('BAD_REQUEST');
    expect(await code({ key: 'graceSeconds', value: 5, extra: 1 })).toBe('BAD_REQUEST');
    expect(await prisma.appSetting.count()).toBe(0);
  });

  it('the editor and the runtime loaders share ONE definition: every bound the editor accepts is read back, every value it refuses is not stored', async () => {
    const sa = await as(['SUPER_ADMIN']);
    // key -> how the application reads it back
    const read: Partial<Record<SettingKey, () => Promise<number>>> = {
      guestRevealsPerDay: async () => (await loadGuestLimits(prisma)).perDevicePerDay,
      guestRevealsPerIpRangePerDay: async () => (await loadGuestLimits(prisma)).perIpRangePerDay,
      guestPracticeQuestionsPerDay: async () =>
        (await loadPracticeSettings(prisma)).guestQuestionsPerDay,
      practiceSessionSize: async () => (await loadPracticeSettings(prisma)).sessionSize,
      mistakeMasteryStreak: async () => (await loadPracticeSettings(prisma)).masteryStreak,
      graceSeconds: async () => (await loadExamSettings(prisma)).graceSeconds,
      unrankedLateSyncSeconds: async () => (await loadExamSettings(prisma)).unrankedLateSyncSeconds,
      searchWordSimilarityThreshold: () => loadSearchThreshold(prisma),
      pendingPaymentsMax: () => readNumberSetting(prisma, 'pendingPaymentsMax'),
      defaultFreeChapterPreviewPercent: () => readDefaultPreviewPercent(prisma),
      premiumDailyExamFairUseCap: () => readPremiumExamCap(prisma),
      dailyDistinctQuestionCap: () => readNumberSetting(prisma, 'dailyDistinctQuestionCap'),
    };
    for (const key of Object.keys(SETTINGS)) {
      if (!isSettingKey(key)) continue;
      const def = SETTINGS[key];
      if (def.kind !== 'int' && def.kind !== 'float') continue;
      const reader = read[key];
      expect(reader, `${key} has a runtime reader in this test`).toBeDefined();
      for (const v of [def.min, def.max]) {
        expect(await updateSetting(prisma, ctx(sa), { key, value: v })).toMatchObject({ ok: true });
        expect(await reader!(), `${key}=${v}`).toBe(v);
      }
      const step = def.kind === 'float' ? 0.01 : 1;
      for (const v of [def.min - step, def.max + step]) {
        const r = await updateSetting(prisma, ctx(sa), { key, value: v });
        expect(r.ok, `${key}=${v} must be refused`).toBe(false);
      }
      await updateSetting(prisma, ctx(sa), { key, value: null });
    }
  });

  it('a stored value that no loader accepts is shown as the default with a warning flag (never trusted)', async () => {
    const sa = await as(['SUPER_ADMIN']);
    await prisma.appSetting.create({ data: { key: 'graceSeconds', value: 9999 } });
    const page = await loadSettingsPage(prisma, sa);
    const row =
      page.status === 200
        ? page.body.groups.flatMap((g) => g.items).find((s) => s.key === 'graceSeconds')
        : null;
    expect(row).toMatchObject({ value: 30, storedInvalid: true, isDefault: true });
    expect((await loadExamSettings(prisma)).graceSeconds).toBe(30);
  });
});

describe('ADM-25 / OV-29 verification switches (PRD J.11)', () => {
  async function world() {
    const t = await adminTree();
    const editor = await actorWith(['CONTENT_ADMIN']);
    const fullyGood = await newQuestion(editor, mcq(), { publish: true });
    const noExplanation = await newQuestion(
      editor,
      mcq({ stem: 'ব্যাখ্যা ছাড়া প্রশ্ন', explanation: undefined }),
      {
        publish: true,
      },
    );
    const draft = await newQuestion(editor, mcq({ stem: 'খসড়া প্রশ্ন' }));
    // Map every published question except `noMapping`.
    const noMapping = await newQuestion(editor, mcq({ stem: 'ম্যাপিং ছাড়া প্রশ্ন' }), {
      publish: true,
    });
    for (const q of [fullyGood, noExplanation, draft])
      await prisma.questionAcademicMapping.create({
        data: {
          id: uuidv7(),
          questionId: q.questionId,
          chapterId: t.phy.ch1.id,
          isPrimary: true,
          source: 'EDITOR',
        },
      });
    await prisma.question.update({
      where: { id: fullyGood.questionId },
      data: { verificationStatus: 'HUMAN_CHECKED' },
    });
    return { fullyGood, noExplanation, draft, noMapping };
  }

  it('counts the published questions each rule would hold, previews it only when switching ON, audits it, and unpublishes NOTHING', async () => {
    const w = await world();
    const sa = await as(['SUPER_ADMIN']);
    const page = await loadSettingsPage(prisma, sa);
    const counts = Object.fromEntries(
      (page.status === 200 ? page.body.groups.flatMap((g) => g.items) : [])
        .filter((s) => s.group === 'verification')
        .map((s) => [s.key, s.impactCount]),
    );
    expect(counts).toEqual({
      requireExplanationToPublish: 1, // the MCQ without an explanation row
      requireChapterMappingToPublish: 1, // the published question with no mapping
      requireHumanCheckToPublish: 2, // two published questions are still UNVERIFIED
      requireReviewBeforePublish: null, // Phase 4: nothing to count
    });

    const preview = await previewSettingChange(prisma, ctx(sa), {
      key: 'requireExplanationToPublish',
      value: true,
    });
    expect(preview).toMatchObject({
      ok: true,
      preview: { current: false, next: true, impactCount: 1 },
    });
    // Turning OFF previews no impact.
    const off = await previewSettingChange(prisma, ctx(sa), {
      key: 'requireExplanationToPublish',
      value: false,
    });
    expect(off).toMatchObject({ ok: true, preview: { impactCount: null } });

    const before = await prisma.question.count({ where: { status: 'PUBLISHED' } });
    expect(
      await updateSetting(prisma, ctx(sa), { key: 'requireExplanationToPublish', value: true }),
    ).toEqual({ ok: true, changed: true, impactCount: 1 });
    // Never auto-unpublish.
    expect(await prisma.question.count({ where: { status: 'PUBLISHED' } })).toBe(before);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entityType: 'AppSetting', entityId: 'requireExplanationToPublish', actorId: sa.id },
    });
    expect(audit.before).toMatchObject({ value: false });
    expect(audit.after).toMatchObject({ value: true, impactCount: 1 });

    // Turning it OFF again audits too, without an impact figure.
    await updateSetting(prisma, ctx(sa), { key: 'requireExplanationToPublish', value: false });
    const rows = await prisma.auditLog.findMany({
      where: { entityType: 'AppSetting', entityId: 'requireExplanationToPublish', actorId: sa.id },
      orderBy: { id: 'asc' },
    });
    expect(rows).toHaveLength(2);
    expect(rows[1]?.after).toMatchObject({ value: false });
    expect(JSON.stringify(rows[1]?.after)).not.toContain('impactCount');
    expect(w.fullyGood.questionId).toBeTruthy();
  });

  it('ADM-01 and OV-29 agree: the dashboard "without explanation" tile is the same predicate', async () => {
    await world();
    const { loadDashboard } = await import('./dashboard');
    const sa = await as(['SUPER_ADMIN']);
    const d = await loadDashboard(prisma, await getAuthUser(prisma, sa.id).then((u) => u!));
    const page = await loadSettingsPage(prisma, sa);
    const impact =
      page.status === 200
        ? page.body.groups
            .flatMap((g) => g.items)
            .find((s) => s.key === 'requireExplanationToPublish')?.impactCount
        : null;
    expect(d.totals.withoutExplanation).toBe(impact);
  });
});

// ───────── J.11 publish gate ─────────

describe('J.11 publish gate: a question that fails an ON switch is not published; nothing is unpublished', () => {
  async function setup() {
    const t = await adminTree();
    const editor = await actorWith(['CONTENT_ADMIN']);
    const sa = await as(['SUPER_ADMIN']);
    const map = (questionId: string) =>
      prisma.questionAcademicMapping.create({
        data: {
          id: uuidv7(),
          questionId,
          chapterId: t.phy.ch1.id,
          isPrimary: true,
          source: 'EDITOR',
        },
      });
    const status = async (id: string) =>
      (await prisma.question.findUniqueOrThrow({ where: { id } })).status;
    const turnOn = async (key: string) =>
      expect(await updateSetting(prisma, ctx(sa), { key, value: true })).toMatchObject({
        ok: true,
      });
    const publish = (q: { questionId: string; versionId: string }) =>
      publishVersion(prisma, editor, { questionId: q.questionId, versionId: q.versionId });
    return { t, editor, sa, map, status, turnOn, publish };
  }

  it('with every switch OFF (the default) nothing changes: an MCQ with no explanation and no mapping publishes', async () => {
    const w = await setup();
    const q = await newQuestion(w.editor, mcq({ explanation: undefined }));
    expect(await w.publish(q)).toMatchObject({ ok: true, status: 'PUBLISHED' });
    expect(await w.status(q.questionId)).toBe('PUBLISHED');
  });

  it('requireExplanationToPublish ON: publish, create-and-publish, restore and bulk publish refuse an MCQ with no explanation; one with an explanation and a CQ still publish; published questions stay published', async () => {
    const w = await setup();
    // Made while the switch is OFF: published, and archived.
    const alreadyLive = await newQuestion(w.editor, mcq({ explanation: undefined }), {
      publish: true,
    });
    const archived = await newQuestion(w.editor, mcq({ explanation: undefined }), {
      publish: true,
    });
    await transitionQuestion(prisma, w.editor, {
      questionId: archived.questionId,
      action: 'archive',
    });
    await w.turnOn('requireExplanationToPublish');

    // Turning it on unpublished nothing.
    expect(await w.status(alreadyLive.questionId)).toBe('PUBLISHED');

    const noExpl = await newQuestion(w.editor, mcq({ stem: 'ব্যাখ্যা নেই', explanation: undefined }));
    const refused = await w.publish(noExpl);
    expect(refused).toMatchObject({ ok: false, error: 'verification_required' });
    expect(refused.ok ? null : refused.issues?.[0]?.code).toBe('requireExplanationToPublish');
    expect(await w.status(noExpl.questionId)).toBe('DRAFT');

    // Create-and-publish rolls back whole: no half-created draft is left behind.
    const before = await prisma.question.count();
    const created = await createQuestion(prisma, w.editor, {
      content: mcq({ stem: 'আরেকটি', explanation: undefined }),
      publish: true,
    });
    expect(created).toMatchObject({ ok: false, error: 'verification_required' });
    expect(await prisma.question.count()).toBe(before);

    // Restore from the archive is a publish too.
    expect(
      await transitionQuestion(prisma, w.editor, {
        questionId: archived.questionId,
        action: 'restore',
      }),
    ).toMatchObject({ ok: false, error: 'verification_required' });
    expect(await w.status(archived.questionId)).toBe('ARCHIVED');

    // Bulk publish skips the failing one with a reason and publishes the rest.
    const good = await newQuestion(w.editor, mcq({ stem: 'ব্যাখ্যা আছে' }));
    const r = await runBulkAction(prisma, w.editor, {
      kind: 'PUBLISH',
      publicCodes: [noExpl.publicCode, good.publicCode],
    });
    expect(r).toMatchObject({ ok: true, changed: 1 });
    if (r.ok)
      expect(r.skipped).toEqual([
        { publicCode: noExpl.publicCode, reason: 'verification_required' },
      ]);
    expect(await w.status(good.questionId)).toBe('PUBLISHED');
    expect(await w.status(noExpl.questionId)).toBe('DRAFT');

    // A CQ has no tier-1 explanation to require.
    const cqq = await newQuestion(w.editor, cq());
    expect(await w.publish(cqq)).toMatchObject({ ok: true });
    expect(await w.status(alreadyLive.questionId)).toBe('PUBLISHED');
  });

  it('requireChapterMappingToPublish ON: an unmapped question is refused until it is mapped', async () => {
    const w = await setup();
    await w.turnOn('requireChapterMappingToPublish');
    const q = await newQuestion(w.editor, mcq());
    const refused = await w.publish(q);
    expect(refused).toMatchObject({ ok: false, error: 'verification_required' });
    expect(refused.ok ? null : refused.issues?.[0]?.code).toBe('requireChapterMappingToPublish');
    await w.map(q.questionId);
    expect(await w.publish(q)).toMatchObject({ ok: true });
    expect(await w.status(q.questionId)).toBe('PUBLISHED');
  });

  it('turning a switch back OFF lets the refused question publish again', async () => {
    const w = await setup();
    await w.turnOn('requireExplanationToPublish');
    const q = await newQuestion(w.editor, mcq({ explanation: undefined }));
    expect(await w.publish(q)).toMatchObject({ ok: false, error: 'verification_required' });
    await updateSetting(prisma, ctx(w.sa), { key: 'requireExplanationToPublish', value: false });
    expect(await w.publish(q)).toMatchObject({ ok: true });
  });
});

// ───────── ADM-22 notices ─────────

describe('ADM-22 notices', () => {
  const NOW = new Date('2027-01-10T04:00:00Z');
  const base = {
    title: 'মডেল টেস্ট ১',
    body: 'শুক্রবার রাত ৯টায় পরীক্ষা শুরু।',
    audience: 'STUDENTS',
  } as const;

  it('create is a draft (invisible); publish makes it visible to its audience inside its window; archive hides it; restore returns a draft', async () => {
    const admin = await as(['ADMIN']);
    const student = await as(['STUDENT']);
    const made = await createNotice(prisma, ctx(admin), { ...base, isPinned: true }, NOW);
    expect(made.status).toBe(201);
    if (made.status !== 201) return;
    const id = made.body.id;
    expect(made.body).toMatchObject({ status: 'DRAFT', live: false, isPinned: true });

    const seen = async () => {
      const r = await listNotices(prisma, student, NOW);
      return r.status === 200 ? r.body.items.map((n) => n.id) : [];
    };
    expect(await seen()).toEqual([]);

    expect(
      (await transitionNotice(prisma, ctx(admin), id, { action: 'publish' }, NOW)).status,
    ).toBe(200);
    expect(await seen()).toEqual([id]);
    // Not yet started / already ended: published but not live.
    await updateNotice(prisma, ctx(admin), id, { ...base, startsAt: '2027-02-01T00:00:00Z' }, NOW);
    expect(await seen()).toEqual([]);
    const reopened = await updateNotice(
      prisma,
      ctx(admin),
      id,
      { ...base, startsAt: '2027-01-01T00:00:00Z', endsAt: '2027-01-20T00:00:00Z' },
      NOW,
    );
    expect(reopened.status === 200 && reopened.body.live).toBe(true);
    expect(await seen()).toEqual([id]);

    expect(
      (await transitionNotice(prisma, ctx(admin), id, { action: 'archive' }, NOW)).status,
    ).toBe(200);
    expect(await seen()).toEqual([]);
    expect((await updateNotice(prisma, ctx(admin), id, base, NOW)).status).toBe(422); // archived = read-only
    expect(
      (await transitionNotice(prisma, ctx(admin), id, { action: 'publish' }, NOW)).status,
    ).toBe(409);
    const restored = await transitionNotice(prisma, ctx(admin), id, { action: 'restore' }, NOW);
    expect(restored.status === 200 && restored.body.status).toBe('DRAFT');

    const actions = (
      await prisma.auditLog.findMany({
        where: { entityType: 'Notice', entityId: id },
        orderBy: { id: 'asc' },
      })
    ).map((a) => a.action);
    expect(actions).toEqual([
      'notice.create',
      'notice.publish',
      'notice.update',
      'notice.update',
      'notice.archive',
      'notice.restore',
    ]);
  });

  it('HSC_YEAR needs a year (and only HSC_YEAR may have one); the window must end after it starts; limits mirror the DB checks', async () => {
    const admin = await as(['ADMIN']);
    const c = async (over: Record<string, unknown>) =>
      (await createNotice(prisma, ctx(admin), { ...base, ...over }, NOW)).status;
    expect(await c({ audience: 'HSC_YEAR' })).toBe(400);
    expect(await c({ audience: 'STUDENTS', audienceHscYear: 2027 })).toBe(400);
    expect(await c({ audience: 'HSC_YEAR', audienceHscYear: 2027 })).toBe(201);
    expect(await c({ startsAt: '2027-01-10T00:00:00Z', endsAt: '2027-01-09T00:00:00Z' })).toBe(422);
    expect(await c({ title: '' })).toBe(400);
    expect(await c({ title: 'x'.repeat(121) })).toBe(400);
    expect(await c({ body: 'x'.repeat(2001) })).toBe(400);
    expect(await c({ audience: 'USER' })).toBe(400); // the per-user channel is never authored here
  });

  it('audience USER (payment decisions) is never listed, edited or transitioned', async () => {
    const admin = await as(['ADMIN']);
    const student = await as(['STUDENT']);
    const n = await prisma.notice.create({
      data: {
        id: uuidv7(),
        title: 'পেমেন্ট অনুমোদিত',
        body: 'ধন্যবাদ',
        audience: 'USER',
        audienceUserId: student.id,
        status: 'PUBLISHED',
        createdById: admin.id,
      },
    });
    const list = await listAdminNotices(prisma, admin, {}, NOW);
    expect(list.status === 200 && list.body.items).toEqual([]);
    expect((await updateNotice(prisma, ctx(admin), n.id, base, NOW)).status).toBe(404);
    expect(
      (await transitionNotice(prisma, ctx(admin), n.id, { action: 'archive' }, NOW)).status,
    ).toBe(404);
    expect((await prisma.notice.findUniqueOrThrow({ where: { id: n.id } })).status).toBe(
      'PUBLISHED',
    );
  });

  it('lists newest first with a stable cursor and a status filter', async () => {
    const admin = await as(['ADMIN']);
    for (let i = 0; i < 3; i++)
      await createNotice(
        prisma,
        ctx(admin),
        { ...base, title: `নোটিশ ${i}`, startsAt: `2027-01-0${i + 1}T00:00:00Z`, publish: i !== 1 },
        NOW,
      );
    const p1 = await listAdminNotices(prisma, admin, { limit: 2 }, NOW);
    expect(p1.status === 200 && p1.body.items.map((n) => n.title)).toEqual(['নোটিশ 2', 'নোটিশ 1']);
    if (p1.status !== 200 || !p1.body.nextCursor) throw new Error('expected a next page');
    const p2 = await listAdminNotices(prisma, admin, { limit: 2, cursor: p1.body.nextCursor }, NOW);
    expect(p2.status === 200 && p2.body.items.map((n) => n.title)).toEqual(['নোটিশ 0']);
    const drafts = await listAdminNotices(prisma, admin, { status: 'DRAFT' }, NOW);
    expect(drafts.status === 200 && drafts.body.items.map((n) => n.title)).toEqual(['নোটিশ 1']);
  });
});

// ───────── ADM-26 audit ─────────

describe('ADM-26 audit log', () => {
  async function seedAudit() {
    const ca1 = await as(['CONTENT_ADMIN']);
    const ca2 = await as(['CONTENT_ADMIN']);
    const t = await adminTree();
    const q = await newQuestion(await actorWith(['CONTENT_ADMIN']), mcq(), { publish: true });
    void t;
    const row = (
      actor: { id: string },
      action: string,
      entityId: string,
      entityType = 'Question',
    ) =>
      writeAudit(prisma, {
        actorId: actor.id,
        actorRole: 'CONTENT_ADMIN',
        action,
        entityType,
        entityId,
        before: { status: 'DRAFT' },
        after: { status: 'PUBLISHED' },
        ipHash: 'secret-ip-hash'.padEnd(64, '0'),
      });
    await row(ca1, 'question.publish', q.questionId);
    await row(ca1, 'question.version.create', q.questionId);
    await row(ca2, 'question.publish', q.questionId);
    await row(ca2, 'bulk.run', uuidv7(), 'BulkAction');
    return { ca1, ca2, q };
  }

  it('Content Admin sees ONLY their own actions, whatever the query asks for', async () => {
    const { ca1, ca2 } = await seedAudit();
    const mine = await listAudit(prisma, ca1, {});
    expect(mine.status).toBe(200);
    if (mine.status !== 200) return;
    expect(mine.body.scope).toBe('own');
    expect(mine.body.items.length).toBeGreaterThanOrEqual(2);
    expect(mine.body.items.every((r) => r.actorId === ca1.id)).toBe(true);
    // Asking for the colleague's actions changes nothing.
    const crafted = await listAudit(prisma, ca1, { actor: ca2.id });
    expect(crafted.status === 200 && crafted.body.items.every((r) => r.actorId === ca1.id)).toBe(
      true,
    );
    // Nor does an entity filter reach into someone else's rows.
    const bulk = await listAudit(prisma, ca1, { action: 'bulk.' });
    expect(bulk.status === 200 && bulk.body.items).toEqual([]);
    expect(await listAuditActors(prisma, ca1)).toEqual([]); // no staff picker for a Content Admin
  });

  it('Admin and Super Admin see everything; filters: actor, entity by public code, action prefix, date range; cursor paging; no ipHash', async () => {
    const { ca1, ca2, q } = await seedAudit();
    const admin = await as(['ADMIN']);
    const all = await listAudit(prisma, admin, {});
    expect(all.status).toBe(200);
    if (all.status !== 200) return;
    expect(all.body.scope).toBe('all');
    const ids = new Set(all.body.items.map((r) => r.actorId));
    expect(ids.has(ca1.id) && ids.has(ca2.id)).toBe(true);
    expect(JSON.stringify(all.body)).not.toContain('secret-ip-hash');
    expect(Object.keys(all.body.items[0] ?? {}).sort()).not.toContain('ipHash');

    const code = (await prisma.question.findUniqueOrThrow({ where: { id: q.questionId } }))
      .publicCode;
    const byCode = await listAudit(prisma, admin, { entity: code.toLowerCase(), actor: ca1.id });
    expect(byCode.status === 200 && byCode.body.items.map((r) => r.action).sort()).toEqual([
      'question.publish',
      'question.version.create',
    ]);
    expect(byCode.status === 200 && byCode.body.items[0]?.entityCode).toBe(code);
    expect((await listAudit(prisma, admin, { entity: 'Q000000' })).status === 200).toBe(true);
    const none = await listAudit(prisma, admin, { entity: 'Q000000' });
    expect(none.status === 200 && none.body.items).toEqual([]);
    const byAction = await listAudit(prisma, admin, { action: 'bulk.', actor: ca2.id });
    expect(byAction.status === 200 && byAction.body.items.map((r) => r.action)).toEqual([
      'bulk.run',
    ]);

    const today = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);
    const inRange = await listAudit(prisma, admin, { from: today, to: today, actor: ca1.id });
    expect(inRange.status === 200 && inRange.body.items.length).toBeGreaterThanOrEqual(2);
    const past = await listAudit(prisma, admin, { from: '2020-01-01', to: '2020-01-02' });
    expect(past.status === 200 && past.body.items).toEqual([]);

    const p1 = await listAudit(prisma, admin, { actor: ca1.id, limit: 1 });
    if (p1.status !== 200 || !p1.body.nextCursor) throw new Error('expected a next page');
    const p2 = await listAudit(prisma, admin, {
      actor: ca1.id,
      limit: 1,
      cursor: p1.body.nextCursor,
    });
    expect(p2.status === 200 && p2.body.items[0]?.id).not.toBe(p1.body.items[0]?.id);
    expect((await listAudit(prisma, admin, { cursor: 'x' })).status).toBe(400);
    expect((await listAuditActors(prisma, admin)).map((a) => a.id)).toContain(ca1.id);
  });

  it('an editor and a student cannot open it; a guest is 401', async () => {
    expect((await listAudit(prisma, await as(['CONTENT_EDITOR']), {})).status).toBe(403);
    expect((await listAudit(prisma, await as(['STUDENT']), {})).status).toBe(403);
    expect((await listAudit(prisma, null, {})).status).toBe(401);
  });

  it('CSV export: Super Admin only (everyone else 403), recorded in the audit log, BOM + header, formulas neutralised, no IP hash, bounded batches', async () => {
    const { ca1 } = await seedAudit();
    for (const roles of [
      ['CONTENT_ADMIN'],
      ['ADMIN'],
      ['CONTENT_EDITOR'],
      ['STUDENT'],
    ] as Role[][]) {
      const who = await as(roles);
      const r = await startAuditExport(prisma, ctx(who), {});
      expect(r.status, roles.join()).toBe(403);
    }
    expect(
      (
        await startAuditExport(
          prisma,
          { user: { ...(await as(['SUPER_ADMIN'])), status: 'SUSPENDED' }, ipHash: null },
          {},
        )
      ).status,
    ).toBe(401);

    await writeAudit(prisma, {
      actorId: ca1.id,
      actorRole: 'CONTENT_ADMIN',
      action: '=HYPERLINK("http://evil")',
      entityType: 'Question',
      entityId: uuidv7(),
      after: { note: '@SUM(1+1), "quoted"' },
    });
    const sa = await as(['SUPER_ADMIN']);
    const r = await startAuditExport(prisma, ctx(sa), { actor: ca1.id });
    expect(r.status).toBe(200);
    if (r.status !== 200) return;
    let csv = '';
    for await (const chunk of r.chunks) csv += chunk;
    expect(
      csv.startsWith(
        '\uFEFFcreatedAt,actorName,actorId,actorRole,action,entityType,entityId,entityCode,before,after\r\n',
      ),
    ).toBe(true);
    expect(csv).toContain("'=HYPERLINK(");
    expect(csv).not.toMatch(/(^|,)=HYPERLINK/m);
    expect(csv).not.toContain('secret-ip-hash');
    expect(csv).toContain('\\""quoted\\""'); // the JSON cell's quotes are doubled for CSV
    expect(csv.split('\r\n').filter(Boolean).length).toBeGreaterThanOrEqual(4);
    // The export itself is audited, with its filters.
    const rec = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'audit.export', actorId: sa.id },
    });
    expect(rec.after).toMatchObject({ filters: { actor: ca1.id } });
  });
});

// ───────── RBAC ─────────

describe('RBAC: every operation of this slice, every role (403, never a silent success)', () => {
  const ROLES: Role[] = [
    'STUDENT',
    'TEACHER',
    'CONTENT_EDITOR',
    'CONTENT_ADMIN',
    'ADMIN',
    'SUPER_ADMIN',
  ];
  // Roles that may run each operation (PRD C.0 + the founder's slice rules).
  const MATRIX: Record<string, readonly Role[]> = {
    'ADM-20 listUsers': ['ADMIN', 'SUPER_ADMIN'],
    'ADM-21 getUserDetail': ['ADMIN', 'SUPER_ADMIN'],
    'OV-32 suspendUser / restoreUser': ['ADMIN', 'SUPER_ADMIN'],
    'OV-31 updateUserAccess': ['SUPER_ADMIN'],
    'ADM-25 loadSettingsPage / updateSetting': ['SUPER_ADMIN'],
    'ADM-22 listAdminNotices / createNotice': ['ADMIN', 'SUPER_ADMIN'],
    'ADM-26 listAudit': ['CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    'ADM-26 startAuditExport': ['SUPER_ADMIN'],
  };

  for (const role of ROLES) {
    it(`${role}: allowed exactly where the matrix says`, async () => {
      const me = await as([role]);
      const target = await makeUser(prisma, { google: true });
      const ok = (op: string) => MATRIX[op]!.includes(role);
      const status = (r: { status: number }) => r.status;

      expect(status(await listUsers(prisma, me, {})) === 200, 'listUsers').toBe(
        ok('ADM-20 listUsers'),
      );
      expect(status(await getUserDetail(prisma, me, target.id)) === 200, 'getUserDetail').toBe(
        ok('ADM-21 getUserDetail'),
      );
      expect(
        (await codeOf(suspendUser(prisma, ctx(me), { targetUserId: target.id, reason: 'x' }))) ===
          'ok',
        'suspendUser',
      ).toBe(ok('OV-32 suspendUser / restoreUser'));
      expect(
        (await codeOf(restoreUser(prisma, ctx(me), { targetUserId: target.id, reason: 'x' }))) ===
          'ok',
        'restoreUser',
      ).toBe(ok('OV-32 suspendUser / restoreUser'));
      const spare = await makeUser(prisma, { google: true });
      expect(
        (await codeOf(
          updateUserAccess(prisma, ctx(me), { targetUserId: spare.id, grant: ['CONTENT_EDITOR'] }),
        )) === 'ok',
        'updateUserAccess',
      ).toBe(ok('OV-31 updateUserAccess'));
      expect(status(await loadSettingsPage(prisma, me)) === 200, 'loadSettingsPage').toBe(
        ok('ADM-25 loadSettingsPage / updateSetting'),
      );
      const upd = await updateSetting(prisma, ctx(me), { key: 'practiceSessionSize', value: 25 });
      expect(upd.ok, 'updateSetting').toBe(ok('ADM-25 loadSettingsPage / updateSetting'));
      if (!upd.ok) expect(upd.status).toBe(403);
      expect(status(await listAdminNotices(prisma, me, {})) === 200, 'listAdminNotices').toBe(
        ok('ADM-22 listAdminNotices / createNotice'),
      );
      const made = await createNotice(prisma, ctx(me), {
        title: 'ক',
        body: 'খ',
        audience: 'ALL',
      });
      expect(made.status === 201, 'createNotice').toBe(
        ok('ADM-22 listAdminNotices / createNotice'),
      );
      if (made.status !== 201) expect(made.status).toBe(403);
      expect(status(await listAudit(prisma, me, {})) === 200, 'listAudit').toBe(
        ok('ADM-26 listAudit'),
      );
      expect((await startAuditExport(prisma, ctx(me), {})).status === 200, 'startAuditExport').toBe(
        ok('ADM-26 startAuditExport'),
      );
    });
  }

  it('a guest gets 401 from every read and write', async () => {
    const t = await makeUser(prisma);
    expect((await listUsers(prisma, null, {})).status).toBe(401);
    expect((await getUserDetail(prisma, null, t.id)).status).toBe(401);
    expect((await loadSettingsPage(prisma, null)).status).toBe(401);
    expect((await listAdminNotices(prisma, null, {})).status).toBe(401);
    expect((await listAudit(prisma, null, {})).status).toBe(401);
  });

  it('the authorization table agrees with the matrix for every slice action', () => {
    const user = (role: Role) => ({
      id: 'u',
      status: 'ACTIVE' as const,
      roles: [role],
      emailVerified: true,
      editorSubjectIds: [],
    });
    for (const role of ROLES) {
      expect(authorize(user(role), 'user.view').ok).toBe(
        MATRIX['ADM-20 listUsers']!.includes(role),
      );
      expect(authorize(user(role), 'settings.manage').ok).toBe(role === 'SUPER_ADMIN');
      expect(authorize(user(role), 'role.assign').ok).toBe(role === 'SUPER_ADMIN');
      expect(authorize(user(role), 'audit.export').ok).toBe(role === 'SUPER_ADMIN');
      expect(authorize(user(role), 'notice.manage').ok).toBe(
        role === 'ADMIN' || role === 'SUPER_ADMIN',
      );
    }
  });
});

// ───────── immediate effect, with real sessions ─────────

const PW = 'correct horse battery';
async function signedIn(email: string, firstTime = false) {
  if (firstTime) await auth.api.signUpEmail({ body: { email, password: PW, name: 'Test' } });
  const r = await auth.api.signInEmail({
    body: { email, password: PW },
    headers: new Headers({
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/126.0 Safari/537.36',
    }),
    returnHeaders: true,
  });
  return cookieHeaderFrom(r.headers);
}

describe('immediate effect with real Better Auth sessions (PRD C.1)', () => {
  it('suspendUser revokes ALL sessions and calls invalidateUserCache: the open tab is 401 on its very next request', async () => {
    const admin = await as(['ADMIN']);
    const phone = await signedIn('victim@example.com', true);
    const laptop = await signedIn('victim@example.com');
    const me = await resolveSession(prisma, auth, phone); // warms the 60 s cache
    expect(me).not.toBeNull();
    expect(await resolveSession(prisma, auth, laptop)).not.toBeNull();

    await suspendUser(prisma, ctx(admin), { targetUserId: me!.user.id, reason: 'abuse' });

    expect(await resolveSession(prisma, auth, phone)).toBeNull(); // 401
    expect(await resolveSession(prisma, auth, laptop)).toBeNull(); // 401
    expect(await prisma.session.count({ where: { userId: me!.user.id } })).toBe(0);
    // Even a session that somehow survived is refused: the cache was invalidated, so the status is re-read.
    expect((await getAuthUser(prisma, me!.user.id))?.status).toBe('SUSPENDED');
    expect(authorize(await getAuthUser(prisma, me!.user.id), 'practice.use')).toEqual({
      ok: false,
      reason: 'unauthenticated',
    });
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: me!.user.id, action: 'user.suspend' },
    });
    expect(audit.after).toMatchObject({ status: 'SUSPENDED', reason: 'abuse', sessionsRevoked: 3 }); // sign-up opens one session, then two sign-ins

    // Restore: the account works again, with a fresh sign-in.
    await restoreUser(prisma, ctx(admin), { targetUserId: me!.user.id, reason: 'appeal' });
    const again = await signedIn('victim@example.com');
    expect(await resolveSession(prisma, auth, again)).not.toBeNull();
  });

  it('removing a staff role revokes the staff sessions (old cookie: 401) and invalidates the cache (a fresh session: 403 on /admin)', async () => {
    const sa = await as(['SUPER_ADMIN']);
    const staffCookies = await signedIn('staff@example.com', true);
    const me = await resolveSession(prisma, auth, staffCookies);
    const staffId = me!.user.id;
    await prisma.userRole.create({ data: { userId: staffId, role: 'ADMIN' } });
    invalidateUserCache(staffId);
    const asAdmin = await resolveSession(prisma, auth, staffCookies); // warms the cache WITH the staff role
    expect(authorize(asAdmin?.user ?? null, 'admin.access').ok).toBe(true);

    const r = await updateUserAccess(prisma, ctx(sa), { targetUserId: staffId, revoke: ['ADMIN'] });
    expect(r.changed).toBe(true);

    expect(await resolveSession(prisma, auth, staffCookies)).toBeNull(); // the staff session is gone: 401
    const fresh = await signedIn('staff@example.com'); // signs in again as a plain student
    const now = await resolveSession(prisma, auth, fresh);
    expect(now).not.toBeNull();
    expect(authorize(now!.user, 'admin.access')).toEqual({ ok: false, reason: 'forbidden' }); // 403, not a stale 200
  });

  it('a stale cached actor cannot keep acting after the role was removed (re-read inside the transaction)', async () => {
    const sa = await as(['SUPER_ADMIN']);
    const other = await as(['SUPER_ADMIN']);
    const stale = ctx(other);
    await updateUserAccess(prisma, ctx(sa), { targetUserId: other.id, revoke: ['SUPER_ADMIN'] });
    expect(
      await codeOf(updateUserAccess(prisma, stale, { targetUserId: sa.id, grant: ['ADMIN'] })),
    ).toBe('FORBIDDEN');
    expect((await updateSetting(prisma, stale, { key: 'graceSeconds', value: 60 })).ok).toBe(false);
    expect(await prisma.appSetting.count({ where: { key: 'graceSeconds' } })).toBe(0);
  });
});
