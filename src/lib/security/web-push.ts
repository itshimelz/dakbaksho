import {
  extractFcmToken,
  isFcmConfigured,
  isFcmTokenEndpoint,
  sendFcmNotification,
} from '@/lib/security/fcm-push';

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface WebPushPayload {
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

export function hasVapidKeys(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export function isWebPushConfigured(): boolean {
  return hasVapidKeys() || isFcmConfigured();
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

async function hmacSha256(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, data as BufferSource);
  return new Uint8Array(sig);
}

async function hkdfExpand(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  length: number
): Promise<Uint8Array> {
  const prk = await hmacSha256(salt, ikm);
  const t1 = await hmacSha256(prk, concatBytes(info, new Uint8Array([1])));
  return t1.slice(0, length);
}

async function buildVapidAuthHeader(endpoint: string): Promise<string> {
  const publicKey = process.env.VAPID_PUBLIC_KEY!;
  const privateKey = process.env.VAPID_PRIVATE_KEY!;
  const subject = process.env.VAPID_SUBJECT || 'mailto:postmaster@dakbaksho.org';

  const pubBytes = base64UrlToBytes(publicKey);
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID_PUBLIC_KEY format (expected uncompressed P-256 point).');
  }

  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    x: bytesToBase64Url(pubBytes.slice(1, 33)),
    y: bytesToBase64Url(pubBytes.slice(33, 65)),
    d: privateKey,
    ext: true,
  };

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const origin = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  const headerB64 = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claimsB64 = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify({ aud: origin, exp, sub: subject }))
  );
  const unsigned = `${headerB64}.${claimsB64}`;
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    new TextEncoder().encode(unsigned)
  );
  const jwt = `${unsigned}.${bytesToBase64Url(new Uint8Array(sig))}`;
  return `vapid t=${jwt}, k=${publicKey}`;
}

async function encryptAes128GcmPayload(
  sub: PushSubscriptionRecord,
  plaintext: Uint8Array
): Promise<Uint8Array> {
  const clientPubBytes = base64UrlToBytes(sub.p256dh);
  const authSecret = base64UrlToBytes(sub.auth);

  const localKeyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  )) as CryptoKeyPair;

  const clientPubKey = await crypto.subtle.importKey(
    'raw',
    clientPubBytes as BufferSource,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: clientPubKey },
      localKeyPair.privateKey,
      256
    )
  );
  const serverPubBytes = new Uint8Array(await crypto.subtle.exportKey('raw', localKeyPair.publicKey));

  const enc = new TextEncoder();
  const keyInfo = concatBytes(
    enc.encode('WebPush: info\0'),
    clientPubBytes,
    serverPubBytes
  );
  const ikm = await hkdfExpand(authSecret, sharedSecret, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdfExpand(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdfExpand(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt']);
  const padded = concatBytes(plaintext, new Uint8Array([2]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, aesKey, padded as BufferSource)
  );

  const rsBytes = new Uint8Array(4);
  new DataView(rsBytes.buffer).setUint32(0, 4096, false);
  const header = concatBytes(salt, rsBytes, new Uint8Array([serverPubBytes.length]), serverPubBytes);
  return concatBytes(header, ciphertext);
}

const ALLOWED_PUSH_EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
]);

function isIpLiteralHost(hostname: string): boolean {
  if (hostname.includes(':') || hostname.startsWith('[')) return true;
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
}

export function isAllowedWebPushEndpoint(raw: string): boolean {
  if (!raw || raw.length > 2048 || raw.includes('\\')) return false;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || isIpLiteralHost(host)) return false;
  if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true;
  if (host.endsWith('.push.apple.com')) return true;
  if (host.endsWith('.notify.windows.com')) return true;
  if (host.endsWith('.push.services.mozilla.com')) return true;
  return false;
}

export async function sendWebPushNotification(
  sub: PushSubscriptionRecord,
  payload: WebPushPayload
): Promise<{ ok: boolean; status: number; expired: boolean }> {
  if (isFcmTokenEndpoint(sub.endpoint)) {
    return sendFcmNotification(extractFcmToken(sub.endpoint), payload);
  }
  if (!isAllowedWebPushEndpoint(sub.endpoint)) {
    return { ok: false, status: 400, expired: true };
  }
  if (!hasVapidKeys()) {
    return { ok: false, status: 503, expired: false };
  }

  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const [authorization, body] = await Promise.all([
    buildVapidAuthHeader(sub.endpoint),
    encryptAes128GcmPayload(sub, encoded),
  ]);

  const response = await fetch(sub.endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
    headers: {
      Authorization: authorization,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high',
    },
    body: body as BodyInit,
  });

  return {
    ok: response.ok,
    status: response.status,
    expired: response.status === 404 || response.status === 410,
  };
}
