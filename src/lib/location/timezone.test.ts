import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCityIdFromTimezone } from './timezone';

test('resolveCityIdFromTimezone maps known IANA timezones to postal city IDs', () => {
  assert.equal(resolveCityIdFromTimezone('Asia/Dhaka'), 'dhaka');
  assert.equal(resolveCityIdFromTimezone('Asia/Dacca'), 'dhaka');
  assert.equal(resolveCityIdFromTimezone('Asia/Kolkata'), 'kolkata');
  assert.equal(resolveCityIdFromTimezone('Europe/Vienna'), 'vienna');
  assert.equal(resolveCityIdFromTimezone('Europe/London'), 'london');
  assert.equal(resolveCityIdFromTimezone('America/New_York'), 'new_york');
  assert.equal(resolveCityIdFromTimezone('Unknown/Zone'), null);
  assert.equal(resolveCityIdFromTimezone(''), null);
  assert.equal(resolveCityIdFromTimezone(null), null);
});
