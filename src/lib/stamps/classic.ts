import type { StampDefinition } from './types';

export const CLASSIC_STAMPS = [
  {
    id: 'bengal',
    label: '1 Anna',
    sub: 'BENGAL',
    denomination: '1A',
    color: '#8B3A2B',
    glyph: 'arch',
    series: 'classic',
    asset: { src: '/stamps/bengal.webp', width: 360, height: 441 },
  },
  {
    id: 'packet',
    label: '1 Penny',
    sub: 'PACKET',
    denomination: '1P',
    color: '#24415A',
    glyph: 'ship',
    series: 'classic',
    asset: { src: '/stamps/packet.webp', width: 360, height: 295 },
  },
  {
    id: 'rail',
    label: '25 Cts',
    sub: 'RAILWAY',
    denomination: '25¢',
    color: '#35513E',
    glyph: 'wheel',
    series: 'classic',
    asset: { src: '/stamps/rail.webp', width: 360, height: 432 },
  },
  {
    id: 'imperial',
    label: '2 Cents',
    sub: 'POST',
    denomination: '2¢',
    color: '#5A2B43',
    glyph: 'crown',
    series: 'classic',
    asset: { src: '/stamps/imperial.webp', width: 360, height: 426 },
  },
] as const satisfies readonly StampDefinition[];
