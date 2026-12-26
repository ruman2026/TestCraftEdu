import { describe, expect, it } from 'vitest';
import { neededRoleFor, neededRoleForPath } from './needed-role';

describe('needed role for the 403 page', () => {
  it('is derived from the authorization matrix', () => {
    expect(neededRoleFor('admin.access')).toBe('STAFF');
    expect(neededRoleFor('import.run')).toBe('CONTENT_ADMIN');
  });
  it('resolves paths by the longest manifest prefix', () => {
    expect(neededRoleForPath('/admin')).toBe('STAFF');
    expect(neededRoleForPath('/admin/imports/123')).toBe('CONTENT_ADMIN');
    expect(neededRoleForPath('/nowhere')).toBeUndefined();
    // P2-S9b: the audit log opens to Content Admin (own actions), CSV export and settings only to Super Admin.
    expect(neededRoleFor('audit.view', { scope: 'own' })).toBe('CONTENT_ADMIN');
    expect(neededRoleForPath('/admin/audit')).toBe('CONTENT_ADMIN');
    expect(neededRoleForPath('/api/admin/audit/export')).toBe('SUPER_ADMIN');
    expect(neededRoleForPath('/admin/settings')).toBe('SUPER_ADMIN');
    expect(neededRoleForPath('/admin/users/abc')).toBe('ADMIN');
  });
});
