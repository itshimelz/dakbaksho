import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  BANGLADESH_DISTRICT_STAMPS,
  CLASSIC_STAMPS,
  STAMPS,
  STAMP_IDS,
  STAMP_MAP,
  STAMP_SERIES,
  getStampAsset,
  getStampById,
  getStampsBySeries,
  isValidStampId,
} from './index';
import { stationerySpecSchema } from '../security/validation';

test('stamp registry contains classic and 16 major Bangladesh districts with unique IDs', () => {
  assert.equal(CLASSIC_STAMPS.length, 4);
  assert.equal(BANGLADESH_DISTRICT_STAMPS.length, 16);
  assert.equal(STAMPS.length, CLASSIC_STAMPS.length + BANGLADESH_DISTRICT_STAMPS.length);
  assert.equal(new Set(STAMP_IDS).size, STAMPS.length);

  for (const stamp of STAMPS) {
    assert.equal(STAMP_MAP[stamp.id], stamp);
    assert.equal(isValidStampId(stamp.id), true);
  }
  assert.equal(isValidStampId('nonexistent_district'), false);
  assert.equal(getStampById('nonexistent_district').id, 'bengal');
});

test('every registered stamp has a lightweight webp asset present in public/', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  for (const stamp of STAMPS) {
    const asset = getStampAsset(stamp.id);
    assert.ok(asset.src.startsWith('/stamps/') && asset.src.endsWith('.webp'), asset.src);
    assert.ok(asset.width > 0 && asset.height > 0);
    const fullPath = path.join(publicDir, asset.src.replace(/^\//, ''));
    assert.equal(fs.existsSync(fullPath), true, `Missing stamp asset: ${fullPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 5_000 && stat.size < 150_000, `Unexpected size for ${asset.src}: ${stat.size}`);
  }
});

test('bangladesh-districts series metadata and validation schema support all district stamps', () => {
  const bdSeries = STAMP_SERIES.find((s) => s.id === 'bangladesh-districts');
  assert.ok(bdSeries);
  assert.equal(bdSeries.plannedTotal, 64);
  assert.equal(getStampsBySeries('bangladesh-districts').length, 16);

  for (const stamp of BANGLADESH_DISTRICT_STAMPS) {
    assert.ok(stamp.district && stamp.division && stamp.landmark);
    const parsed = stationerySpecSchema.safeParse({
      paper: 'stock-cream',
      ink: 'ink-sepia',
      font: 'font-literary',
      frame: 'frame-classic',
      stamp: stamp.id,
      seal: 'rose',
      waxColor: '#7A1C1C',
    });
    assert.equal(parsed.success, true, `Validation failed for ${stamp.id}`);
  }
});
