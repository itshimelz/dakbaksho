export type OriginalDeliveryStatus =
  | 'IN_TRANSIT'
  | 'ARRIVED'
  | 'OPENED'
  | 'RECALLED'
  | 'DISPATCHED';

export function resolveOriginalStatus(
  deliveryState: string,
  arrivesAt: Date | string,
  openedAt: Date | string | null,
  nowMs: number
): OriginalDeliveryStatus {
  if (deliveryState === 'RECALLED') return 'RECALLED';
  if (deliveryState === 'QUARANTINED') return 'DISPATCHED';
  if (openedAt || deliveryState === 'OPENED') return 'OPENED';
  const arrivesMs = new Date(arrivesAt).getTime();
  if (
    arrivesMs <= nowMs ||
    deliveryState === 'ARRIVED_AT_POSTBOX' ||
    deliveryState === 'COLLECTED'
  ) {
    return 'ARRIVED';
  }
  return 'IN_TRANSIT';
}
