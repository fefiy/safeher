import { describe, expect, it } from 'vitest';
import { homeFor, isCaseAdmin, isOrgStaff, isPartnerAdmin } from '@/lib/roles';

describe('roles', () => {
  it('sends each role to its own home page', () => {
    expect(homeFor('sysadmin')).toBe('/admin');
    expect(homeFor('coordinator')).toBe('/admin/orgs');
    expect(homeFor('provider')).toBe('/org');
    expect(homeFor('case_manager')).toBe('/portal');
    expect(homeFor('survivor')).toBe('/my-cases');
    expect(homeFor(null)).toBe('/my-cases');
  });

  it('groups roles as in the shared contract', () => {
    expect(isCaseAdmin('case_manager')).toBe(true);
    expect(isCaseAdmin('sysadmin')).toBe(true);
    expect(isCaseAdmin('coordinator')).toBe(false);
    expect(isPartnerAdmin('coordinator')).toBe(true);
    expect(isPartnerAdmin('sysadmin')).toBe(true);
    expect(isPartnerAdmin('provider')).toBe(false);
    expect(isOrgStaff('provider')).toBe(true);
    expect(isOrgStaff('sysadmin')).toBe(false);
  });
});
