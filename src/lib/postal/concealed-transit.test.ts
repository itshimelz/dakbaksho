import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONCEALED_CARRIER,
  CONCEALED_POSTAGE,
  CONCEALED_TRANSIT_MINUTES,
  calculateConcealedTransit,
} from './concealed-transit';

test('calculateConcealedTransit returns constant non-instant duration across cities', () => {
  const dhaka = calculateConcealedTransit('dhaka');
  const london = calculateConcealedTransit('london');

  for (const est of [dhaka, london]) {
    assert.equal(est.totalMinutes, CONCEALED_TRANSIT_MINUTES);
    assert.equal(est.totalMinutes, 180);
    assert.equal(est.totalHours, 3);
    assert.equal(est.durationMs, 180 * 60 * 1000);
    assert.equal(est.distanceKm, 0);
    assert.equal(est.leagues, 0);
    assert.equal(est.carrier, CONCEALED_CARRIER);
    assert.equal(est.postage, CONCEALED_POSTAGE);
    assert.equal(est.express, false);
  }
});
