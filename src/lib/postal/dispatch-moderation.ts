import { checkLetterModeration, checkNameModeration } from '@/lib/security/moderation-store';

export type DispatchModerationResult =
  | { ok: true; quarantine: boolean }
  | { ok: false; error: string };

export async function runDispatchModeration(input: {
  senderName?: string;
  recipientName?: string;
  encryptionVersion: number;
  salutation?: string;
  body?: string;
  closing?: string;
}): Promise<DispatchModerationResult> {
  const nameModeration = await checkNameModeration({
    senderName: input.senderName,
    recipientName: input.recipientName,
  });
  if (!nameModeration.allowed) {
    return {
      ok: false,
      error: 'Please use a respectful name. Offensive or abusive names are not permitted on Dakbaksho.',
    };
  }

  if (input.encryptionVersion !== 0) {
    return { ok: true, quarantine: false };
  }

  const letterModeration = await checkLetterModeration({
    salutation: input.salutation,
    body: input.body,
    closing: input.closing,
  });
  if (!letterModeration.allowed && letterModeration.action === 'BLOCK') {
    return {
      ok: false,
      error: 'Your letter contains language that violates Dakbaksho community safety guidelines and cannot be posted.',
    };
  }

  return {
    ok: true,
    quarantine: !letterModeration.allowed && letterModeration.action === 'QUARANTINE',
  };
}
