import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getConfiguredAdminCount,
  hasAdminPermission,
  parseEmailAllowlist,
  resolveAdminRoleForEmail,
} from './rbac';

test('parseEmailAllowlist normalizes case, whitespace, and separators', () => {
  const set = parseEmailAllowlist(' Admin@Dakbaksho.org , owner@example.com; invalid-entry ');
  assert.equal(set.size, 2);
  assert.equal(set.has('admin@dakbaksho.org'), true);
  assert.equal(set.has('owner@example.com'), true);
  assert.equal(set.has('invalid-entry'), false);
});

test('resolveAdminRoleForEmail assigns RBAC roles by env allowlists', () => {
  const env = {
    NODE_ENV: 'test',
    ADMIN_EMAILS: 'boss@dakbaksho.org',
    ADMIN_MODERATOR_EMAILS: 'mod@dakbaksho.org',
    ADMIN_ANALYST_EMAILS: 'stats@dakbaksho.org',
  } as unknown as NodeJS.ProcessEnv;

  assert.equal(resolveAdminRoleForEmail('BOSS@dakbaksho.org', env), 'SUPER_ADMIN');
  assert.equal(resolveAdminRoleForEmail('mod@dakbaksho.org', env), 'MODERATOR');
  assert.equal(resolveAdminRoleForEmail('stats@dakbaksho.org', env), 'ANALYST');
  assert.equal(resolveAdminRoleForEmail('regular@dakbaksho.org', env), null);
  assert.equal(resolveAdminRoleForEmail('', env), null);
  assert.equal(getConfiguredAdminCount(env), 3);
});

test('hasAdminPermission enforces role permissions', () => {
  assert.equal(hasAdminPermission('SUPER_ADMIN', 'system:read'), true);
  assert.equal(hasAdminPermission('SUPER_ADMIN', 'system:write'), true);
  assert.equal(hasAdminPermission('SUPER_ADMIN', 'users:write'), true);
  assert.equal(hasAdminPermission('SUPER_ADMIN', 'content:write'), true);
  assert.equal(hasAdminPermission('ADMIN', 'content:write'), true);
  assert.equal(hasAdminPermission('MODERATOR', 'users:read'), true);
  assert.equal(hasAdminPermission('MODERATOR', 'users:write'), true);
  assert.equal(hasAdminPermission('MODERATOR', 'system:read'), false);
  assert.equal(hasAdminPermission('MODERATOR', 'system:write'), false);
  assert.equal(hasAdminPermission('MODERATOR', 'content:read'), true);
  assert.equal(hasAdminPermission('MODERATOR', 'content:write'), false);
  assert.equal(hasAdminPermission('ANALYST', 'overview:read'), true);
  assert.equal(hasAdminPermission('ANALYST', 'users:read'), false);
  assert.equal(hasAdminPermission('ANALYST', 'users:write'), false);
  assert.equal(hasAdminPermission('ANALYST', 'content:read'), true);
  assert.equal(hasAdminPermission('ANALYST', 'content:write'), false);
});
