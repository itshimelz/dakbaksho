import { getCityById } from '@/lib/constants/cities';
import type { CarrierMode } from '@/types/postal';
import type { TransitEstimate } from './transit';

export const CONCEALED_TRANSIT_MINUTES = 180;
export const CONCEALED_CARRIER: CarrierMode = 'Horse Mail Coach';
export const CONCEALED_POSTAGE = '1 Anna (12 Pies)';

export function calculateConcealedTransit(destId: string): TransitEstimate {
  const dest = getCityById(destId);
  return {
    origin: dest,
    dest,
    distanceKm: 0,
    leagues: 0,
    carrier: CONCEALED_CARRIER,
    totalMinutes: CONCEALED_TRANSIT_MINUTES,
    totalHours: CONCEALED_TRANSIT_MINUTES / 60,
    durationMs: CONCEALED_TRANSIT_MINUTES * 60 * 1000,
    postage: CONCEALED_POSTAGE,
    express: false,
  };
}
