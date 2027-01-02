import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isBlockedTestOrDisposableEmail,
  maskEmailAddress,
  normalizeCanonicalEmail,
  parseBlockedDomainsInput,
} from '@/lib/security/email-policy';

test('normalizeCanonicalEmail folds plus aliases and gmail dots', () => {
  assert.equal(normalizeCanonicalEmail('R.a.h.a.t+test1@googlemail.com'), 'rahat@gmail.com');
  assert.equal(normalizeCanonicalEmail('user+spam@outlook.com'), 'user@outlook.com');
  assert.equal(normalizeCanonicalEmail('Alice.Smith+work@company.org'), 'alice.smith+work@company.org');
});

test('isBlockedTestOrDisposableEmail blocks test, disposable, subdomain, and custom domains', () => {
  assert.deepEqual(isBlockedTestOrDisposableEmail('bot@example.com'), {
    blocked: true,
    reason: 'test_domain',
    domain: 'example.com',
  });
  assert.equal(isBlockedTestOrDisposableEmail('qa@sub.mailinator.com').blocked, true);
  assert.equal(isBlockedTestOrDisposableEmail('qa@foo.test').blocked, true);
  assert.equal(isBlockedTestOrDisposableEmail('qa@spamdomain.org', ['spamdomain.org']).reason, 'blocked_domain');
  assert.equal(isBlockedTestOrDisposableEmail('reader@gmail.com').blocked, false);
  assert.equal(isBlockedTestOrDisposableEmail('team@dakbaksho.org').blocked, false);
});

test('maskEmailAddress redacts local part safely', () => {
  assert.equal(maskEmailAddress('rahat@gmail.com'), 'r***t@gmail.com');
  assert.equal(maskEmailAddress('ab@proton.me'), 'a***@proton.me');
  assert.equal(maskEmailAddress('invalid'), '***');
});

test('parseBlockedDomainsInput normalizes, deduplicates, and rejects invalid tokens', () => {
  assert.deepEqual(
    parseBlockedDomainsInput('@Bad.org\nbad.org, https://Sub.Evil.com/path not_valid'),
    ['bad.org', 'sub.evil.com']
  );
});
