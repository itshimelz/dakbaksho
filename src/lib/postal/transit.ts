import { getCityById, type PostalCity } from '@/lib/constants/cities';
import { ERA_YEAR_SHIFT } from '@/lib/constants/stationery';
import type { CarrierMode } from '@/types/postal';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function getOrdinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function format1886Date(realMs: number): string {
  const d = new Date(realMs);
  return `${getOrdinal(d.getDate())} ${MONTHS[d.getMonth()]}, ${d.getFullYear() - ERA_YEAR_SHIFT}`;
}

export function format1886ShortDate(realMs: number): string {
  const d = new Date(realMs);
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear() - ERA_YEAR_SHIFT}`;
}

export function getInitials(name: string): string {
  const parts = (name || 'E R').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function haversineKm(c1: PostalCity, c2: PostalCity): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(c2.lat - c1.lat);
  const dLng = toRad(c2.lng - c1.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(c1.lat)) * Math.cos(toRad(c2.lat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface TransitEstimate {
  origin: PostalCity;
  dest: PostalCity;
  distanceKm: number;
  leagues: number;
  carrier: CarrierMode;
  totalHours: number;
  durationMs: number;
  postage: string;
}

export function calculate1886Transit(originId: string, destId: string): TransitEstimate {
  const origin = getCityById(originId);
  const dest = getCityById(destId);
  const rawKm = haversineKm(origin, dest);
  const distanceKm = Math.round(rawKm);
  const leagues = Math.max(1, Math.round(rawKm / 4.828));
  const sameLandmass = origin.landmass === dest.landmass;

  let carrier: CarrierMode;
  let hours: number;

  if (rawKm < 30) {
    carrier = 'City Foot Post';
    hours = Math.max(3, 2 + rawKm / 8);
  } else if (sameLandmass && rawKm <= 350) {
    carrier = 'Horse Mail Coach';
    hours = 4 + rawKm / 12;
  } else if (sameLandmass && rawKm <= 3500) {
    carrier = 'Steam Railway Post';
    hours = 8 + rawKm / 35;
  } else {
    carrier = 'Ocean Mail Steamer';
    hours = 18 + (rawKm * 1.35) / 22;
  }

  const totalHours = Math.max(3, Math.round(hours));
  const isDomesticBD =
    origin.region.includes('Div.') && dest.region.includes('Div.');
  let postage = '4d (4 Pence)';
  if (isDomesticBD) {
    if (carrier === 'City Foot Post') postage = '½ Anna (6 Pies)';
    else if (carrier === 'Horse Mail Coach') postage = '1 Anna (12 Pies)';
    else postage = '2 Annas';
  } else if (sameLandmass && rawKm <= 2200) {
    postage = '2½ Annas';
  } else if (rawKm > 9000) {
    postage = '6d (6 Pence · Steamer)';
  }

  return {
    origin,
    dest,
    distanceKm,
    leagues,
    carrier,
    totalHours,
    durationMs: totalHours * 3600 * 1000,
    postage,
  };
}

export function formatDurationHours(totalHours: number): string {
  if (totalHours < 24) return `${totalHours} hrs`;
  const days = Math.floor(totalHours / 24);
  const rem = totalHours % 24;
  return rem === 0 ? `${days}d` : `${days}d ${rem}h`;
}

export function formatRemainingMs(ms: number): string {
  if (ms <= 0) return 'Arrived at Post Office';
  const totalMins = Math.ceil(ms / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hours}h remaining`;
  if (hours > 0) return `${hours}h ${mins}m remaining`;
  return `${mins}m remaining`;
}

export function formatLatLng(lon: number, lat: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lon).toFixed(2)}°${lonDir}`;
}

export function paginateLetterText(text: string, maxWords: number): string[] {
  const clean = (text || '').trim();
  if (!clean) return [''];
  const paragraphs = clean.split(/\n+/);
  const pages: string[] = [];
  let curWords: string[] = [];
  let curParts: string[] = [];

  const flush = () => {
    if (curParts.length) {
      pages.push(curParts.join('\n\n'));
      curParts = [];
      curWords = [];
    }
  };

  for (const rawPara of paragraphs) {
    const para = rawPara.trim();
    if (!para) continue;
    const words = para.split(/\s+/);
    if (curWords.length > 0 && curWords.length + words.length > maxWords) {
      flush();
    }
    if (words.length <= maxWords) {
      curParts.push(para);
      curWords = curWords.concat(words);
    } else {
      let idx = 0;
      while (idx < words.length) {
        const spaceLeft = Math.max(18, maxWords - curWords.length);
        const slice = words.slice(idx, idx + spaceLeft);
        curParts.push(slice.join(' '));
        curWords = curWords.concat(slice);
        idx += slice.length;
        if (idx < words.length) flush();
      }
    }
  }
  flush();
  return pages.length ? pages : [''];
}
