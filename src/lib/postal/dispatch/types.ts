import type { z } from 'zod';
import type { users } from '@/db/schema';
import type { dispatchLetterSchema } from '@/lib/security/validation';

export type DispatchInput = z.infer<typeof dispatchLetterSchema>;

export type DispatchErrorResult = {
  ok: false;
  kind: 'error';
  status: number;
  body: Record<string, unknown>;
};

export type DispatchSilentDropResult = {
  ok: false;
  kind: 'silent_drop';
  carrier: string;
  postage: string;
  durationMs: number;
  encrypted: boolean;
};

export type DispatchSessionUser = {
  id: string;
  email?: string | null;
};

export interface ResolvedRecipientData {
  recipientUser: typeof users.$inferSelect | undefined;
  recipientEmailHash: string | null;
  recipientPoBoxCode: string | null;
  recipientPostalAddress: string | null;
  recipientAddressedByHandle: boolean;
  recipientGuestDeskId: string | null;
  couponTargetDisplayName: string | null;
  couponTargetCitySlug: string | null;
  hideReplyDestination: boolean;
  deliveryState: string;
  validatedReplyToLetterId: string | null;
}

export const LOCAL_DEV_TRANSIT_MS = 3 * 60 * 1000;

export function resolveTransitDurationMs(durationMs: number): number {
  return process.env.NODE_ENV === 'development' ? LOCAL_DEV_TRANSIT_MS : durationMs;
}
