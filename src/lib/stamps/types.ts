export type StampSeriesId = 'classic' | 'bangladesh-districts';

export type StampGlyph = 'arch' | 'ship' | 'wheel' | 'crown' | 'landmark';

export type BangladeshDivision =
  | 'Dhaka'
  | 'Chattogram'
  | 'Sylhet'
  | 'Khulna'
  | 'Rajshahi'
  | 'Barishal'
  | 'Rangpur'
  | 'Mymensingh';

export interface StampAssetSpec {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

export interface StampDefinition<Id extends string = string> {
  readonly id: Id;
  readonly label: string;
  readonly sub: string;
  readonly denomination: string;
  readonly color: string;
  readonly glyph: StampGlyph;
  readonly series: StampSeriesId;
  readonly asset: StampAssetSpec;
  readonly district?: string;
  readonly division?: BangladeshDivision;
  readonly landmark?: string;
}

export interface StampSeriesMeta {
  readonly id: StampSeriesId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly plannedTotal?: number;
}
