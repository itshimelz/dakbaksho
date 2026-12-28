import type { StampSeriesId } from '@/lib/stamps/types';

export interface AdminCountryItem {
  countryCode: string;
  name: string;
  historicalName: string | null;
  currencyLabel: string;
  landmassGroup: string;
  isActive: boolean;
  cityCount: number;
  gpoCount: number;
}

export interface AdminCityItem {
  cityId: string;
  slug: string;
  countryCode: string;
  regionName: string;
  name: string;
  historicalAlias: string | null;
  primaryPostCode: string;
  isMajorHub: boolean;
  lodTier: number;
  gpoCount: number;
  activeGpoCount: number;
  userCount: number;
  sentLetterCount: number;
}

export interface AdminGpoItem {
  gpoId: string;
  gpoCode: string;
  officeName: string;
  citySlug: string;
  cityName: string;
  countryCode: string;
  postalCode: string;
  officeTier: string;
  supportsSteamer: boolean;
  supportsRailway: boolean;
  dailyCapacity: number;
  isActive: boolean;
}

export interface AdminStampItem {
  id: string;
  label: string;
  sub: string;
  denomination: string;
  series: StampSeriesId;
  color: string;
  assetSrc: string;
  assetWidth: number;
  assetHeight: number;
  assetPresent: boolean | null;
  district: string | null;
  division: string | null;
  collectorsCount: number;
  totalCollections: number;
}

export interface AdminAtlasSummary {
  countriesTotal: number;
  countriesActive: number;
  citiesTotal: number;
  majorHubsCount: number;
  gpoTotal: number;
  gpoActive: number;
  stampsRegistered: number;
  stampsCollectedDistinct: number;
  totalStampCollections: number;
}

export interface AdminAtlasSnapshot {
  checkedAt: string;
  summary: AdminAtlasSummary;
  countries: AdminCountryItem[];
  cities: AdminCityItem[];
  gpoOffices: AdminGpoItem[];
  stamps: AdminStampItem[];
  warnings: string[];
}
