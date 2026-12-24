import { BANGLADESH_DISTRICT_STAMPS } from './bangladesh-districts';
import { CLASSIC_STAMPS } from './classic';
import type { StampAssetSpec, StampDefinition, StampSeriesId, StampSeriesMeta } from './types';

const ALL_STAMPS = [
  ...CLASSIC_STAMPS,
  ...BANGLADESH_DISTRICT_STAMPS,
] as const satisfies readonly StampDefinition[];

export type StampId = (typeof ALL_STAMPS)[number]['id'];

export const STAMPS: readonly StampDefinition<StampId>[] = ALL_STAMPS;

export const STAMP_IDS = STAMPS.map((s) => s.id) as unknown as readonly [StampId, ...StampId[]];

export const DEFAULT_STAMP_ID: StampId = 'bengal';

export const STAMP_SERIES: readonly StampSeriesMeta[] = [
  {
    id: 'classic',
    label: 'Classic 1886 Postal',
    shortLabel: 'Classic',
    description: 'Original engraved postal issues of the 1886 desk.',
  },
  {
    id: 'bangladesh-districts',
    label: 'Bangladesh Districts',
    shortLabel: 'Bangladesh',
    description: 'Heritage landmarks and river symbols across the districts of Bangladesh.',
    plannedTotal: 64,
  },
];

export const STAMP_MAP: Record<StampId, StampDefinition<StampId>> = Object.fromEntries(
  STAMPS.map((stamp) => [stamp.id, stamp])
) as Record<StampId, StampDefinition<StampId>>;

export function isValidStampId(value: string): value is StampId {
  return Object.prototype.hasOwnProperty.call(STAMP_MAP, value);
}

export function getStampById(id?: string | null): StampDefinition<StampId> {
  if (id && isValidStampId(id)) {
    return STAMP_MAP[id];
  }
  return STAMP_MAP[DEFAULT_STAMP_ID];
}

export function getStampAsset(id?: string | null): StampAssetSpec {
  return getStampById(id).asset;
}

export function getStampsBySeries(series: StampSeriesId): readonly StampDefinition<StampId>[] {
  return STAMPS.filter((stamp) => stamp.series === series);
}
