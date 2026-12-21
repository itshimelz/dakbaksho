import { CITY_MAP } from '@/lib/constants/cities';

const TIMEZONE_TO_CITY_ID: Readonly<Record<string, string>> = {
  'Asia/Dhaka': 'dhaka',
  'Asia/Dacca': 'dhaka',
  'Asia/Kolkata': 'kolkata',
  'Asia/Calcutta': 'kolkata',
  'Asia/Singapore': 'singapore',
  'Asia/Tokyo': 'tokyo',
  'Asia/Riyadh': 'riyadh',
  'Asia/Dubai': 'dubai',
  'Asia/Qatar': 'doha',
  'Asia/Kuwait': 'kuwait_city',
  'Asia/Muscat': 'muscat',
  'Asia/Bahrain': 'manama',
  'Africa/Cairo': 'cairo',
  'Europe/Istanbul': 'istanbul',
  'Asia/Istanbul': 'istanbul',
  'Europe/Vienna': 'vienna',
  'Europe/Rome': 'rome',
  'Europe/Paris': 'paris',
  'Europe/London': 'london',
  'America/New_York': 'new_york',
  'America/Chicago': 'chicago',
  'America/Los_Angeles': 'los_angeles',
  'Australia/Sydney': 'sydney',
};

export function resolveCityIdFromTimezone(rawTimeZone: string | null | undefined): string | null {
  if (!rawTimeZone) return null;
  const trimmed = rawTimeZone.trim();
  if (!trimmed) return null;
  const candidate = TIMEZONE_TO_CITY_ID[trimmed];
  if (!candidate) return null;
  return Object.prototype.hasOwnProperty.call(CITY_MAP, candidate) ? candidate : null;
}

export function detectBrowserTimezone(): string | null {
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) return null;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === 'string' && tz.trim() ? tz.trim() : null;
  } catch {
    return null;
  }
}
