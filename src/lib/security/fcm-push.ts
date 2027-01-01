export interface FcmPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  kind?:
    | 'dispatch'
    | 'arrival'
    | 'delivered'
    | 'contact'
    | 'sealed_link_opened'
    | 'sealed_link_frozen'
    | 'announcement'
    | 'test';
  count?: number;
  timestamp?: number;
}

const FCM_TOKEN_PREFIX = 'fcm:';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

interface CachedAccessToken {
  token: string;
  expiresAtMs: number;
}

let cachedAccessToken: CachedAccessToken | null = null;
let cachedPrivateKey: { pem: string; key: CryptoKey } | null = null;

export function isFcmTokenEndpoint(endpoint: string): boolean {
  return endpoint.startsWith(FCM_TOKEN_PREFIX);
}

export function extractFcmToken(endpoint: string): string {
  return endpoint.slice(FCM_TOKEN_PREFIX.length);
}

export function toFcmEndpoint(token: string): string {
  return `${FCM_TOKEN_PREFIX}${token}`;
}

export function isFcmConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY
  );
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function pemToDerBytes(pemRaw: string): Uint8Array {
  const normalized = pemRaw
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getSigningKey(pem: string): Promise<CryptoKey> {
  if (cachedPrivateKey && cachedPrivateKey.pem === pem) {
    return cachedPrivateKey.key;
  }
  const der = pemToDerBytes(pem);
  const key = await crypto.subtle.importKey(
    'pkcs8',
    der as BufferSource,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  cachedPrivateKey = { pem, key };
  return key;
}

async function getGoogleAccessToken(): Promise<string> {
  const nowMs = Date.now();
  if (cachedAccessToken && cachedAccessToken.expiresAtMs > nowMs + 60_000) {
    return cachedAccessToken.token;
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL!;
  const privateKeyPem = process.env.FIREBASE_PRIVATE_KEY!;
  const nowSec = Math.floor(nowMs / 1000);

  const header = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  );
  const claims = bytesToBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        iss: clientEmail,
        scope: FCM_SCOPE,
        aud: GOOGLE_TOKEN_URL,
        iat: nowSec,
        exp: nowSec + 3600,
      })
    )
  );
  const unsigned = `${header}.${claims}`;
  const key = await getSigningKey(privateKeyPem);
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned)
  );
  const assertion = `${unsigned}.${bytesToBase64Url(new Uint8Array(sig))}`;

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    throw new Error(`FCM OAuth token exchange failed (${res.status})`);
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('FCM OAuth token response missing access_token');
  }
  const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 3600;
  cachedAccessToken = {
    token: data.access_token,
    expiresAtMs: nowMs + expiresInSec * 1000,
  };
  return data.access_token;
}

function resolveChannelId(kind?: FcmPushPayload['kind']): string {
  if (kind === 'dispatch' || kind === 'delivered') return 'dakbaksho_transit';
  if (kind === 'contact') return 'dakbaksho_contacts';
  if (kind === 'sealed_link_opened' || kind === 'sealed_link_frozen') {
    return 'dakbaksho_sealed_links';
  }
  return 'dakbaksho_mail';
}

export async function sendFcmNotification(
  fcmToken: string,
  payload: FcmPushPayload
): Promise<{ ok: boolean; status: number; expired: boolean }> {
  if (!isFcmConfigured()) {
    return { ok: false, status: 503, expired: false };
  }

  const projectId = process.env.FIREBASE_PROJECT_ID!;
  const accessToken = await getGoogleAccessToken();
  const kind = payload.kind ?? 'arrival';
  const tag = payload.tag || `dakbaksho-${kind}`;
  const url = payload.url || '/';

  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token: fcmToken,
          data: {
            title: payload.title,
            body: payload.body,
            url,
            tag,
            kind,
            count: String(payload.count && payload.count > 0 ? payload.count : 1),
            timestamp: String(payload.timestamp || Date.now()),
            channelId: resolveChannelId(kind),
          },
          android: {
            priority: 'HIGH',
            ttl: '86400s',
          },
        },
      }),
    }
  );

  if (response.ok) {
    return { ok: true, status: response.status, expired: false };
  }

  let expired = response.status === 404 || response.status === 410;
  if (!expired && response.status === 400) {
    const errText = await response.text().catch(() => '');
    if (errText.includes('UNREGISTERED') || errText.includes('INVALID_ARGUMENT')) {
      expired = true;
    }
  } else if (!expired && response.status === 403) {
    cachedAccessToken = null;
  }

  return { ok: false, status: response.status, expired };
}
