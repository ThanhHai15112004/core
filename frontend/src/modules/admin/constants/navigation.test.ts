import { describe, expect, it } from 'vitest';
import {
  ADMIN_PAGES,
  canAccessAdminPage,
  findActiveTabPath,
  getAdminPageDef,
  getAdminTab,
} from './navigation';

describe('admin tab modules', () => {
  it('finds the module of the open tab, falling back to the default tab', () => {
    expect(getAdminTab('/admin/roles/privileged')).toEqual({ module: 'privileged-access', isDefault: false });
    expect(getAdminTab('/admin/data-hub/')).toEqual({ module: 'imports', isDefault: true });
    expect(getAdminTab('/admin/data-hub/unknown')).toEqual({ module: 'imports', isDefault: true });
    expect(getAdminTab('/admin/settings/modules')).toBeNull();
    expect(getAdminTab('/admin')).toBeNull();
  });

  it('picks the first tab that still works', () => {
    expect(findActiveTabPath('governance', (name) => name === 'compliance')).toBe('/admin/governance/compliance');
    expect(findActiveTabPath('governance', () => true)).toBe('/admin/governance');
    expect(findActiveTabPath('governance', () => false)).toBeNull();
  });
});

describe('admin navigation RBAC rules', () => {
  it('allows super admin to access all 19 pages', () => {
    expect(ADMIN_PAGES).toHaveLength(19);
    for (const page of ADMIN_PAGES) {
      expect(canAccessAdminPage(page, true, () => false)).toBe(true);
    }
  });

  it('allows any authenticated admin user to access overview', () => {
    expect(canAccessAdminPage(getAdminPageDef('overview'), false, () => false)).toBe(true);
  });

  it('restricts feature pages when user lacks matching module permissions', () => {
    const grantFilesOnly = (perm: string) => perm === 'files.read';

    expect(canAccessAdminPage(getAdminPageDef('files'), false, grantFilesOnly)).toBe(true);
    expect(canAccessAdminPage(getAdminPageDef('users'), false, grantFilesOnly)).toBe(false);
    expect(canAccessAdminPage(getAdminPageDef('roles'), false, grantFilesOnly)).toBe(false);
    expect(canAccessAdminPage(getAdminPageDef('governance'), false, grantFilesOnly)).toBe(false);
    expect(canAccessAdminPage(getAdminPageDef('reliability'), false, grantFilesOnly)).toBe(false);
  });
});
