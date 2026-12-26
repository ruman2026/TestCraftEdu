import { describe, expect, it } from 'vitest';
import type { Role } from '@hsc/db';
import { ACTIONS, authorize, type Action, type AuthUser } from './authorize';

const user = (roles: Role[], extra: Partial<AuthUser> = {}): AuthUser => ({
  id: 'u1',
  status: 'ACTIVE',
  roles,
  emailVerified: true,
  editorSubjectIds: [],
  ...extra,
});

/**
 * PRD C.0 transcribed literally: columns Student, Teacher, Content Editor, Content Admin, Admin,
 * Super Admin (Guest is tested separately). Each row maps to an action; the test asserts every cell.
 */
const COLS: Role[] = [
  'STUDENT',
  'TEACHER',
  'CONTENT_EDITOR',
  'CONTENT_ADMIN',
  'ADMIN',
  'SUPER_ADMIN',
];
const MATRIX: Record<string, { action: Action; cells: string }> = {
  //                                                    S T E C A X   (1 = ✓)
  'Browse published questions': { action: 'content.browse', cells: '111111' },
  'Practice, bookmarks, mistakes, exams': { action: 'practice.use', cells: '111111' },
  'Submit payment': { action: 'payment.submit', cells: '110000' },
  'Paper Builder, PDFs': { action: 'paper.build', cells: '010001' },
  'Create/edit questions': { action: 'question.edit', cells: '001101' },
  'Publish / archive questions': { action: 'question.publish', cells: '001101' },
  'Bulk import, rollback': { action: 'import.run', cells: '000101' },
  'Academic structure, exam bodies, exam sources': { action: 'academic.manage', cells: '000101' },
  'Handle reports': { action: 'report.handle', cells: '001111' },
  'Approve/reject payments, grant entitlements': { action: 'payment.review', cells: '000011' },
  'Plans, prices, limits, quotas': { action: 'plan.manage', cells: '000011' },
  'Approve teachers': { action: 'teacher.approve', cells: '000011' },
  'Feature and system settings, role assignment': { action: 'settings.manage', cells: '000001' },
  'Role assignment': { action: 'role.assign', cells: '000001' },
  'View audit log (own for Content Admin)': { action: 'audit.view', cells: '000111' },
  'Author model tests (ADM-23/24, assumption)': { action: 'exam.manage', cells: '000111' },
};

describe('authorize: PRD C.0 matrix, one role at a time', () => {
  for (const [label, { action, cells }] of Object.entries(MATRIX)) {
    COLS.forEach((role, i) => {
      const expected = cells[i] === '1';
      it(`${label} / ${role}: ${expected ? 'allowed' : 'forbidden'}`, () => {
        // audit.view for Content Admin is only allowed with scope 'own' (checked below).
        const d = authorize(user([role]), action, action === 'audit.view' ? { scope: 'own' } : {});
        expect(d.ok).toBe(expected);
        if (!expected) expect(d).toEqual({ ok: false, reason: 'forbidden' });
      });
    });
  }

  it('matrix covers every C.0 action in the registry (no silently untested action)', () => {
    const covered = new Set(Object.values(MATRIX).map((m) => m.action));
    const extra: Action[] = [
      'admin.access',
      'user.suspend',
      'session.manage',
      'account.manage',
      'exam.attempt',
      'question.hide',
      'exam.manage',
      'question.view',
      'question.manage',
      'user.view',
      'notice.manage',
      'audit.export',
    ];
    for (const a of Object.keys(ACTIONS) as Action[])
      expect(covered.has(a) || extra.includes(a)).toBe(true);
  });
});

describe('authorize: P2-S9a content-admin actions (UI inventory ADM-07, ADM-12, OV-27)', () => {
  // S T E C A X
  const CELLS: Record<'question.view' | 'question.manage', string> = {
    'question.view': '001111', // every staff role; Admin is read-only (it has no `question.edit`)
    'question.manage': '000101', // Content Admin and Super Admin
  };
  for (const [action, cells] of Object.entries(CELLS) as [keyof typeof CELLS, string][])
    COLS.forEach((role, i) => {
      it(`${action} / ${role}: ${cells[i] === '1' ? 'allowed' : 'forbidden'}`, () => {
        expect(authorize(user([role]), action).ok).toBe(cells[i] === '1');
      });
    });

  it('Admin may list questions but not edit or publish them', () => {
    const admin = user(['ADMIN']);
    expect(authorize(admin, 'question.view').ok).toBe(true);
    expect(authorize(admin, 'question.edit').ok).toBe(false);
    expect(authorize(admin, 'question.publish').ok).toBe(false);
  });
});

describe('authorize: P2-S9b platform-admin actions (UI inventory ADM-20..22, ADM-25, ADM-26)', () => {
  // S T E C A X
  const CELLS: Record<'user.view' | 'notice.manage' | 'audit.export', string> = {
    'user.view': '000011', // ADM-20/21: Admin and Super Admin
    'notice.manage': '000011', // ADM-22: Admin and Super Admin
    'audit.export': '000001', // ADM-26 CSV export: Super Admin only
  };
  for (const [action, cells] of Object.entries(CELLS) as [keyof typeof CELLS, string][])
    COLS.forEach((role, i) => {
      it(`${action} / ${role}: ${cells[i] === '1' ? 'allowed' : 'forbidden'}`, () => {
        expect(authorize(user([role]), action).ok).toBe(cells[i] === '1');
      });
    });

  it('the audit log: Content Admin only with scope "own"; Admin and Super Admin see everything; an editor never', () => {
    expect(authorize(user(['CONTENT_ADMIN']), 'audit.view').ok).toBe(false);
    expect(authorize(user(['CONTENT_ADMIN']), 'audit.view', { scope: 'own' }).ok).toBe(true);
    expect(authorize(user(['ADMIN']), 'audit.view').ok).toBe(true);
    expect(authorize(user(['SUPER_ADMIN']), 'audit.view', { scope: 'all' }).ok).toBe(true);
    expect(authorize(user(['CONTENT_EDITOR']), 'audit.view', { scope: 'own' }).ok).toBe(false);
  });
});

describe('authorize: guests, status, default deny', () => {
  it('guests may browse only; everything else is 401', () => {
    expect(authorize(null, 'content.browse')).toEqual({ ok: true });
    for (const a of Object.keys(ACTIONS) as Action[]) {
      if (a === 'content.browse') continue;
      expect(authorize(null, a, { ownerId: 'x' })).toEqual({
        ok: false,
        reason: 'unauthenticated',
      });
    }
  });

  it('suspended and deleted users are treated as unauthenticated (401), even for staff', () => {
    expect(authorize(user(['SUPER_ADMIN'], { status: 'SUSPENDED' }), 'admin.access')).toEqual({
      ok: false,
      reason: 'unauthenticated',
    });
    expect(authorize(user(['STUDENT'], { status: 'DELETED' }), 'practice.use')).toEqual({
      ok: false,
      reason: 'unauthenticated',
    });
  });

  it('unknown actions fail closed', () => {
    expect(authorize(user(['SUPER_ADMIN']), 'nope' as Action)).toEqual({
      ok: false,
      reason: 'forbidden',
    });
  });

  it('a user with no role rows still counts as a student', () => {
    expect(authorize(user([]), 'practice.use').ok).toBe(true);
    expect(authorize(user([]), 'admin.access').ok).toBe(false);
  });

  it('roles union: student + content editor can practise and reach /admin', () => {
    const u = user(['STUDENT', 'CONTENT_EDITOR']);
    expect(authorize(u, 'practice.use').ok).toBe(true);
    expect(authorize(u, 'admin.access').ok).toBe(true);
    expect(authorize(u, 'import.run').ok).toBe(false);
  });
});

describe('authorize: resource rules', () => {
  it('report.handle (P2-S5): a Content Editor with assignments is limited to them; Admin, Content Admin and Super Admin never are', () => {
    const scoped = { editorSubjectIds: ['s1'] };
    expect(
      authorize(user(['CONTENT_EDITOR'], scoped), 'report.handle', { subjectId: 's1' }).ok,
    ).toBe(true);
    expect(
      authorize(user(['CONTENT_EDITOR'], scoped), 'report.handle', { subjectId: 's2' }).ok,
    ).toBe(false);
    expect(authorize(user(['CONTENT_EDITOR']), 'report.handle', { subjectId: 's2' }).ok).toBe(true);
    for (const r of ['CONTENT_ADMIN', 'ADMIN', 'SUPER_ADMIN'] as const)
      expect(authorize(user([r], scoped), 'report.handle', { subjectId: 's2' }).ok).toBe(true);
    // Admin who is also a scoped editor: the wider role wins, so the queue and the actions agree.
    expect(
      authorize(user(['ADMIN', 'CONTENT_EDITOR'], scoped), 'report.handle', { subjectId: 's2' }).ok,
    ).toBe(true);
  });

  it('B.1 #9: Content Editor cannot import or manage academic structure; Student cannot reach /admin', () => {
    expect(authorize(user(['CONTENT_EDITOR']), 'import.run')).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(authorize(user(['CONTENT_EDITOR']), 'academic.manage')).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(authorize(user(['STUDENT']), 'admin.access')).toEqual({
      ok: false,
      reason: 'forbidden',
    });
  });

  it('editor subject scope: assigned subjects only; none assigned = all; admins unscoped', () => {
    const scoped = user(['CONTENT_EDITOR'], { editorSubjectIds: ['phy'] });
    expect(authorize(scoped, 'question.publish', { subjectId: 'phy' }).ok).toBe(true);
    expect(authorize(scoped, 'question.publish', { subjectId: 'chem' }).ok).toBe(false);
    expect(authorize(scoped, 'question.edit', { subjectId: 'chem' }).ok).toBe(false);
    expect(authorize(user(['CONTENT_EDITOR']), 'question.edit', { subjectId: 'chem' }).ok).toBe(
      true,
    );
    expect(
      authorize(user(['CONTENT_ADMIN'], { editorSubjectIds: ['phy'] }), 'question.publish', {
        subjectId: 'chem',
      }).ok,
    ).toBe(true);
  });

  it('audit.view: Content Admin sees only own actions; Admin and Super Admin see all', () => {
    expect(authorize(user(['CONTENT_ADMIN']), 'audit.view', { scope: 'all' }).ok).toBe(false);
    expect(authorize(user(['CONTENT_ADMIN']), 'audit.view', { scope: 'own' }).ok).toBe(true);
    expect(authorize(user(['ADMIN']), 'audit.view', { scope: 'all' }).ok).toBe(true);
  });

  it('exam.attempt requires ownership, for staff too (P2-S6a)', () => {
    expect(authorize(user(['STUDENT']), 'exam.attempt', { ownerId: 'u1' }).ok).toBe(true);
    expect(authorize(user(['STUDENT']), 'exam.attempt', { ownerId: 'u2' }).ok).toBe(false);
    expect(authorize(user(['SUPER_ADMIN']), 'exam.attempt', { ownerId: 'u2' }).ok).toBe(false);
    expect(authorize(user(['STUDENT']), 'exam.attempt').ok).toBe(false);
    expect(authorize(null, 'exam.attempt', { ownerId: 'u1' }).ok).toBe(false);
  });

  it('account.manage requires ownership, for staff too (P2-S4)', () => {
    expect(authorize(user(['STUDENT']), 'account.manage', { ownerId: 'u1' }).ok).toBe(true);
    expect(authorize(user(['STUDENT']), 'account.manage', { ownerId: 'u2' }).ok).toBe(false);
    expect(authorize(user(['SUPER_ADMIN']), 'account.manage', { ownerId: 'u2' }).ok).toBe(false);
    expect(authorize(user(['STUDENT']), 'account.manage').ok).toBe(false);
  });

  it('session.manage requires ownership, for staff too', () => {
    expect(authorize(user(['STUDENT']), 'session.manage', { ownerId: 'u1' }).ok).toBe(true);
    expect(authorize(user(['STUDENT']), 'session.manage', { ownerId: 'u2' }).ok).toBe(false);
    expect(authorize(user(['SUPER_ADMIN']), 'session.manage', { ownerId: 'u2' }).ok).toBe(false);
    expect(authorize(user(['STUDENT']), 'session.manage').ok).toBe(false);
  });

  it('user.suspend: Admin and Super Admin only, never yourself', () => {
    expect(authorize(user(['ADMIN']), 'user.suspend', { targetUserId: 'u2' }).ok).toBe(true);
    expect(authorize(user(['ADMIN']), 'user.suspend', { targetUserId: 'u1' }).ok).toBe(false);
    expect(authorize(user(['CONTENT_ADMIN']), 'user.suspend', { targetUserId: 'u2' }).ok).toBe(
      false,
    );
  });
});
