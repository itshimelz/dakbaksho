export interface ResendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  from?: string;
  headers?: Record<string, string>;
  idempotencyKey?: string;
}

export type ResendSendResult =
  | { ok: true; id: string }
  | {
      ok: false;
      reason: 'missing_key' | 'invalid_recipient' | 'http_error' | 'network_error';
      status?: number;
      message: string;
    };

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const DEFAULT_FROM_EMAIL = 'Dakbaksho <no-reply@dakbaksho.org>';
const REQUEST_TIMEOUT_MS = 10_000;

function readEnv(name: string): string {
  const value = process.env[name];
  return typeof value === 'string' ? value.trim() : '';
}

export function isResendConfigured(): boolean {
  return readEnv('RESEND_API_KEY').length > 0;
}

export function getResendFromEmail(): string {
  return readEnv('RESEND_FROM_EMAIL') || DEFAULT_FROM_EMAIL;
}

export function getResendReplyTo(): string | null {
  const configured = readEnv('RESEND_REPLY_TO');
  return configured.length > 0 ? configured : null;
}

function normalizeRecipients(to: string | string[]): string[] {
  const raw = Array.isArray(to) ? to : [to];
  return raw.map((item) => item.trim()).filter((item) => item.length > 3 && item.includes('@'));
}

export function formatResendHttpError(
  status: number,
  json: { message?: string; name?: string; statusCode?: number } | null,
  fallbackLabel: string
): string {
  const detail = json?.message?.trim() || json?.name?.trim() || '';
  const lower = detail.toLowerCase();

  if (status === 401 || lower.includes('api key is invalid')) {
    return `Resend API key is invalid or revoked (HTTP ${status}). Update RESEND_API_KEY in Altare environment variables.`;
  }
  if (lower.includes('only send testing emails to your own email address')) {
    return 'Resend sandbox restriction: verify dakbaksho.org in Resend Domains to send to other recipients.';
  }
  if (lower.includes('domain') && (lower.includes('not verified') || lower.includes('verify'))) {
    return `Sender domain is not verified in Resend (HTTP ${status}). Verify dakbaksho.org in Resend Domains.${detail ? ` (${detail})` : ''}`;
  }
  if (status === 403) {
    return `Resend rejected this request (HTTP 403). Check API key permissions and verified sender domain.${detail ? ` (${detail})` : ''}`;
  }
  if (lower.includes('daily_quota') || lower.includes('daily quota') || lower.includes('quota')) {
    return `Resend daily sending quota exceeded (HTTP ${status}). Resets at 00:00 UTC.${detail ? ` (${detail})` : ''}`;
  }
  if (status === 429) {
    return `Resend rate limit reached (HTTP 429). Wait a moment and try again.${detail ? ` (${detail})` : ''}`;
  }
  if (status === 422) {
    return `Resend rejected the email payload (HTTP 422): ${detail || 'check sender and recipient email addresses.'}`;
  }
  if (status >= 500) {
    return `Resend service is temporarily unavailable (HTTP ${status}). Please try again shortly.`;
  }
  return detail ? `Resend error (HTTP ${status}): ${detail}` : `${fallbackLabel} (HTTP ${status}).`;
}

function formatResendNetworkError(err: unknown, fallbackLabel: string): string {
  if (err instanceof Error) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      return `Resend request timed out after ${REQUEST_TIMEOUT_MS / 1000}s. Check connectivity or try again.`;
    }
    return `${fallbackLabel}: ${err.message}`;
  }
  return `${fallbackLabel}.`;
}

export async function sendResendEmail(input: ResendEmailInput): Promise<ResendSendResult> {
  const apiKey = readEnv('RESEND_API_KEY');
  if (!apiKey) {
    return {
      ok: false,
      reason: 'missing_key',
      message: 'RESEND_API_KEY is not configured.',
    };
  }

  const recipients = normalizeRecipients(input.to);
  if (recipients.length === 0) {
    return {
      ok: false,
      reason: 'invalid_recipient',
      message: 'No valid recipient email address provided.',
    };
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  if (input.idempotencyKey) {
    headers['Idempotency-Key'] = input.idempotencyKey;
  }

  const body: Record<string, unknown> = {
    from: input.from?.trim() || getResendFromEmail(),
    to: recipients,
    subject: input.subject,
    html: input.html,
    text: input.text,
  };
  const replyTo = input.replyTo?.trim() || getResendReplyTo();
  if (replyTo) {
    body.reply_to = replyTo;
  }
  if (input.headers && Object.keys(input.headers).length > 0) {
    body.headers = input.headers;
  }

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const json = (await response.json().catch(() => null)) as
      | { id?: string; message?: string; name?: string }
      | null;

    if (!response.ok) {
      return {
        ok: false,
        reason: 'http_error',
        status: response.status,
        message: formatResendHttpError(response.status, json, 'Resend returned an error'),
      };
    }

    return {
      ok: true,
      id: typeof json?.id === 'string' ? json.id : '',
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'network_error',
      message: formatResendNetworkError(err, 'Network error sending email'),
    };
  }
}

export type ResendBatchResult =
  | { ok: true; ids: string[] }
  | {
      ok: false;
      reason: 'missing_key' | 'invalid_recipient' | 'http_error' | 'network_error';
      status?: number;
      message: string;
    };

const RESEND_BATCH_ENDPOINT = 'https://api.resend.com/emails/batch';

export async function sendResendBatch(
  inputs: readonly ResendEmailInput[]
): Promise<ResendBatchResult> {
  const apiKey = readEnv('RESEND_API_KEY');
  if (!apiKey) {
    return {
      ok: false,
      reason: 'missing_key',
      message: 'RESEND_API_KEY is not configured.',
    };
  }

  const defaultFrom = getResendFromEmail();
  const defaultReplyTo = getResendReplyTo();
  const payloads: Record<string, unknown>[] = [];

  for (const input of inputs.slice(0, 100)) {
    const recipients = normalizeRecipients(input.to);
    if (recipients.length === 0) continue;
    const item: Record<string, unknown> = {
      from: input.from?.trim() || defaultFrom,
      to: recipients,
      subject: input.subject,
      html: input.html,
      text: input.text,
    };
    const replyTo = input.replyTo?.trim() || defaultReplyTo;
    if (replyTo) {
      item.reply_to = replyTo;
    }
    if (input.headers && Object.keys(input.headers).length > 0) {
      item.headers = input.headers;
    }
    payloads.push(item);
  }

  if (payloads.length === 0) {
    return {
      ok: false,
      reason: 'invalid_recipient',
      message: 'No valid recipient email addresses provided.',
    };
  }

  try {
    const response = await fetch(RESEND_BATCH_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payloads),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const json = (await response.json().catch(() => null)) as
      | { data?: Array<{ id?: string }>; message?: string; name?: string; statusCode?: number }
      | null;

    if (!response.ok) {
      return {
        ok: false,
        reason: 'http_error',
        status: response.status,
        message: formatResendHttpError(response.status, json, 'Resend batch returned an error'),
      };
    }

    const ids = Array.isArray(json?.data)
      ? json.data.map((entry) => (typeof entry?.id === 'string' ? entry.id : ''))
      : [];

    return { ok: true, ids };
  } catch (err) {
    return {
      ok: false,
      reason: 'network_error',
      message: formatResendNetworkError(err, 'Network error sending batch email'),
    };
  }
}
