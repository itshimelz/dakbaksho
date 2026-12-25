import { getCityById, type PostalCity } from '@/lib/constants/cities';
import {
  parseInlineFormat,
  segmentsToInlineMarkup,
  type FormatSegment,
} from '@/lib/postal/inline-format';
import type { CarrierMode } from '@/types/postal';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const FOOT_POST_MAX_KM = 30;
const HORSE_COACH_MAX_KM = 350;
const STEAM_RAIL_MAX_KM = 3500;

const MIN_FOOT_POST_MINUTES = 20;
const FOOT_POST_BASE_MINUTES = 15;
const FOOT_POST_MINUTES_PER_KM = 1.45;

const HORSE_COACH_BASE_MINUTES = 35;
const HORSE_COACH_MINUTES_PER_KM = 0.9;

const STEAM_RAIL_BASE_MINUTES = 350;
const STEAM_RAIL_MINUTES_PER_KM = 0.25;

const OCEAN_STEAMER_PORT_MINUTES = 180;
const OCEAN_STEAMER_EXPONENT = 0.78;
const OCEAN_STEAMER_SCALE = 1.55;

const EXPRESS_TIME_MULTIPLIER = 0.35;
const MIN_EXPRESS_MINUTES = 6;

export function getOrdinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function format1886Date(realMs: number): string {
  const d = new Date(realMs);
  return `${getOrdinal(d.getDate())} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
}

export function format1886ShortDate(realMs: number): string {
  const d = new Date(realMs);
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatPostalTime(realMs: number): string {
  const d = new Date(realMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatPostalDateTime(realMs: number): string {
  return `${format1886Date(realMs)} · ${formatPostalTime(realMs)}`;
}

let graphemeSegmenter: Intl.Segmenter | null | undefined;

function splitGraphemes(text: string): string[] {
  if (!text) return [];
  if (graphemeSegmenter === undefined) {
    graphemeSegmenter =
      typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
        : null;
  }
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

export function hasNonAscii(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    if (value.charCodeAt(i) > 0x7f) return true;
  }
  return false;
}

export function getInitialGraphemes(name: string): string[] {
  const parts = (name || 'E R').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return ['E', 'R'];
  if (parts.length === 1) {
    const graphemes = splitGraphemes(parts[0]);
    if (graphemes.length === 0) return ['E', 'R'];
    if (/^[A-Za-z0-9]+$/.test(parts[0])) {
      return graphemes.slice(0, 2).map((g) => g.toUpperCase());
    }
    return [graphemes[0]];
  }
  const first = splitGraphemes(parts[0])[0] ?? '';
  const last = splitGraphemes(parts[parts.length - 1])[0] ?? '';
  const result = [first, last].filter(Boolean).map((g) => (hasNonAscii(g) ? g : g.toUpperCase()));
  return result.length > 0 ? result : ['E', 'R'];
}

export function getInitials(name: string): string {
  return getInitialGraphemes(name).join('');
}

export function formatMonogram(name: string): string {
  const graphemes = getInitialGraphemes(name);
  if (graphemes.length === 1 && hasNonAscii(graphemes[0])) {
    return graphemes[0];
  }
  return `${graphemes.join('. ')}.`;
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
  totalMinutes: number;
  totalHours: number;
  durationMs: number;
  postage: string;
  express: boolean;
}

export function calculate1886Transit(
  originId: string,
  destId: string,
  options?: { express?: boolean }
): TransitEstimate {
  const origin = getCityById(originId);
  const dest = getCityById(destId);
  const isExpress = Boolean(options?.express);
  const rawKm = haversineKm(origin, dest);
  const distanceKm = Math.round(rawKm);
  const leagues = Math.max(1, Math.round(rawKm / 4.828));
  const sameLandmass = origin.landmass === dest.landmass;

  let carrier: CarrierMode;
  let minutes: number;

  if (rawKm < FOOT_POST_MAX_KM) {
    carrier = 'City Foot Post';
    minutes = Math.max(
      MIN_FOOT_POST_MINUTES,
      FOOT_POST_BASE_MINUTES + rawKm * FOOT_POST_MINUTES_PER_KM
    );
  } else if (sameLandmass && rawKm <= HORSE_COACH_MAX_KM) {
    carrier = 'Horse Mail Coach';
    minutes = HORSE_COACH_BASE_MINUTES + rawKm * HORSE_COACH_MINUTES_PER_KM;
  } else if (sameLandmass && rawKm <= STEAM_RAIL_MAX_KM) {
    carrier = 'Steam Railway Post';
    minutes =
      STEAM_RAIL_BASE_MINUTES +
      (rawKm - HORSE_COACH_MAX_KM) * STEAM_RAIL_MINUTES_PER_KM;
  } else {
    carrier = 'Ocean Mail Steamer';
    minutes =
      OCEAN_STEAMER_PORT_MINUTES +
      Math.pow(rawKm, OCEAN_STEAMER_EXPONENT) * OCEAN_STEAMER_SCALE;
  }

  const totalMinutes = isExpress
    ? Math.max(MIN_EXPRESS_MINUTES, Math.round(minutes * EXPRESS_TIME_MULTIPLIER))
    : Math.max(MIN_FOOT_POST_MINUTES, Math.round(minutes));
  const totalHours = Math.max(1, Math.round(totalMinutes / 60));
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
  if (isExpress) {
    postage = `${postage} · Express`;
  }

  return {
    origin,
    dest,
    distanceKm,
    leagues,
    carrier,
    totalMinutes,
    totalHours,
    durationMs: totalMinutes * 60 * 1000,
    postage,
    express: isExpress,
  };
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safeMins = Math.max(1, Math.round(totalMinutes));
  if (safeMins < 60) return `${safeMins} min`;
  const totalHrs = Math.floor(safeMins / 60);
  const remMins = safeMins % 60;
  if (totalHrs < 24) {
    return remMins === 0 ? `${totalHrs}h` : `${totalHrs}h ${remMins}m`;
  }
  const days = Math.floor(totalHrs / 24);
  const remHrs = totalHrs % 24;
  return remHrs === 0 ? `${days}d` : `${days}d ${remHrs}h`;
}

export function formatDurationMs(durationMs: number): string {
  return formatDurationMinutes(Math.max(1, Math.round(durationMs / 60_000)));
}

export interface TransitProgress {
  totalMs: number;
  elapsedMs: number;
  remainingMs: number;
  ratio: number;
  percent: number;
  arrived: boolean;
}

export function computeTransitProgress(
  sentAtMs: number,
  arrivesAtMs: number,
  nowMs: number
): TransitProgress {
  const totalMs = Math.max(1, arrivesAtMs - sentAtMs);
  const remainingMs = Math.max(0, arrivesAtMs - nowMs);
  if (nowMs >= arrivesAtMs) {
    return {
      totalMs,
      elapsedMs: totalMs,
      remainingMs: 0,
      ratio: 1,
      percent: 100,
      arrived: true,
    };
  }
  const elapsedMs = Math.max(0, Math.min(totalMs, nowMs - sentAtMs));
  const ratio = elapsedMs / totalMs;
  const percent = Math.min(99, Math.max(0, Math.floor(ratio * 100)));
  return {
    totalMs,
    elapsedMs,
    remainingMs,
    ratio,
    percent,
    arrived: false,
  };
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

export function splitFormattedLineIntoWords(line: string): FormatSegment[][] {
  const segments = parseInlineFormat(line);
  const words: FormatSegment[][] = [];
  let current: FormatSegment[] = [];

  for (const seg of segments) {
    const parts = seg.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        if (current.length > 0) {
          words.push(current);
          current = [];
        }
      } else {
        current.push({ ...seg, text: part });
      }
    }
  }
  if (current.length > 0) words.push(current);
  return words;
}

export function joinFormattedWords(words: FormatSegment[][]): string {
  const flat: FormatSegment[] = [];
  const push = (seg: FormatSegment) => {
    const prev = flat[flat.length - 1];
    if (
      prev &&
      Boolean(prev.bold) === Boolean(seg.bold) &&
      Boolean(prev.italic) === Boolean(seg.italic) &&
      Boolean(prev.underline) === Boolean(seg.underline) &&
      Boolean(prev.strike) === Boolean(seg.strike)
    ) {
      prev.text += seg.text;
      return;
    }
    flat.push({ ...seg });
  };

  words.forEach((word, idx) => {
    if (idx > 0) {
      const a = words[idx - 1][words[idx - 1].length - 1];
      const b = word[0];
      const space: FormatSegment = { text: ' ' };
      if (a.bold && b.bold) space.bold = true;
      if (a.italic && b.italic) space.italic = true;
      if (a.underline && b.underline) space.underline = true;
      if (a.strike && b.strike) space.strike = true;
      push(space);
    }
    for (const seg of word) push(seg);
  });
  return segmentsToInlineMarkup(flat);
}

export function paginateLetterText(text: string, maxWords: number): string[] {
  const clean = (text || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [''];
  const rawLines = clean.split('\n');
  const pages: string[] = [];
  let curWordCount = 0;
  let curLines: string[] = [];

  const flush = () => {
    while (curLines.length > 0 && curLines[curLines.length - 1] === '') {
      curLines.pop();
    }
    if (curLines.length > 0) {
      pages.push(curLines.join('\n'));
    }
    curLines = [];
    curWordCount = 0;
  };

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) {
      if (curLines.length > 0 && curLines[curLines.length - 1] !== '') {
        curLines.push('');
      }
      continue;
    }

    const words = splitFormattedLineIntoWords(line);
    if (words.length === 0) continue;

    if (curWordCount > 0 && curWordCount + words.length > maxWords) {
      flush();
    }
    if (words.length <= maxWords) {
      curLines.push(joinFormattedWords(words));
      curWordCount += words.length;
    } else {
      let idx = 0;
      while (idx < words.length) {
        const spaceLeft = Math.max(18, maxWords - curWordCount);
        const slice = words.slice(idx, idx + spaceLeft);
        curLines.push(joinFormattedWords(slice));
        curWordCount += slice.length;
        idx += slice.length;
        if (idx < words.length) flush();
      }
    }
  }
  flush();
  return pages.length ? pages : [''];
}
