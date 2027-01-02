import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeRedirectPath } from './session-sync';

test('sanitizeRedirectPath allows safe internal workspace routes', () => {
  assert.equal(sanitizeRedirectPath('/profile'), '/profile');
  assert.equal(sanitizeRedirectPath('/letterbox?tab=inbox'), '/letterbox?tab=inbox');
  assert.equal(sanitizeRedirectPath('/admin/health'), '/admin/health');
});

test('sanitizeRedirectPath blocks open redirects and auth loops', () => {
  assert.equal(sanitizeRedirectPath('https://evil.example/phish'), '/profile');
  assert.equal(sanitizeRedirectPath('//evil.example/phish'), '/profile');
  assert.equal(sanitizeRedirectPath('/\\evil.example'), '/profile');
  assert.equal(sanitizeRedirectPath('/.//evil.example'), '/profile');
  assert.equal(sanitizeRedirectPath('/a/..//evil.example'), '/profile');
  assert.equal(sanitizeRedirectPath('/login?next=/profile'), '/profile');
  assert.equal(sanitizeRedirectPath('/signup'), '/profile');
  assert.equal(sanitizeRedirectPath('/api/auth/sign-out'), '/profile');
  assert.equal(sanitizeRedirectPath('', '/letterbox'), '/letterbox');
});
