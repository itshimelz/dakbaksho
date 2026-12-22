'use client';

import {
  clearDeviceVaultKeys,
  loadDeviceVaultKeyring,
  saveDeviceVaultKey,
} from '@/lib/security/vault-storage';

export interface PlaintextLetterContent {
  salutation: string;
  body: string;
  closing: string;
}

export interface EncryptedLetterEnvelope {
  encryptionVersion: 1;
  encryptedPayload: string;
  payloadIv: string;
  recipientWrappedKey: string;
  senderWrappedKey: string | null;
}

export interface EncryptedPrivateKeyBackup {
  encryptedPrivateKey: string;
  privateKeySalt: string;
  privateKeyIv: string;
  keyVersion: number;
}

export interface CachedVaultKeyEntry {
  keyVersion: number;
  privateKey: CryptoKey;
}

export class VaultUnlockError extends Error {
  readonly code: 'INVALID_PASSPHRASE' | 'KEY_MISMATCH' | 'UNAVAILABLE';

  constructor(code: 'INVALID_PASSPHRASE' | 'KEY_MISMATCH' | 'UNAVAILABLE', message: string) {
    super(message);
    this.name = 'VaultUnlockError';
    this.code = code;
  }
}

const PBKDF2_ITERATIONS = 600_000;
const NON_EXTRACTABLE_KEY = false;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const enc = new TextEncoder();
const dec = new TextDecoder();

let cachedVaultKeyring: CachedVaultKeyEntry[] = [];
let cachedVaultUserId: string | null = null;

export function getCachedVaultKeyring(): CachedVaultKeyEntry[] {
  return [...cachedVaultKeyring];
}

export function getCachedVaultPrivateKey(): CryptoKey | null {
  return cachedVaultKeyring[0]?.privateKey ?? null;
}

export function addCachedVaultPrivateKey(key: CryptoKey, keyVersion = 1): void {
  const filtered = cachedVaultKeyring.filter((entry) => entry.keyVersion !== keyVersion);
  cachedVaultKeyring = [{ keyVersion, privateKey: key }, ...filtered].sort(
    (a, b) => b.keyVersion - a.keyVersion
  );
}

export function setCachedVaultPrivateKey(key: CryptoKey, keyVersion = 1): void {
  addCachedVaultPrivateKey(key, keyVersion);
}

export function clearCachedVaultPrivateKey(): void {
  cachedVaultKeyring = [];
  cachedVaultUserId = null;
}

export async function hydrateVaultKeyringForUser(userId: string): Promise<CachedVaultKeyEntry[]> {
  if (!userId) return [];
  if (cachedVaultUserId && cachedVaultUserId !== userId) {
    cachedVaultKeyring = [];
  }
  cachedVaultUserId = userId;
  const stored = await loadDeviceVaultKeyring(userId);
  for (const entry of stored) {
    addCachedVaultPrivateKey(entry.privateKey, entry.keyVersion);
  }
  return getCachedVaultKeyring();
}

export async function persistVaultKeyForUser(
  userId: string,
  privateKey: CryptoKey,
  keyVersion: number
): Promise<boolean> {
  if (!userId) return false;
  cachedVaultUserId = userId;
  const nonExtractable = privateKey.extractable
    ? await importNonExtractablePrivateKey(privateKey)
    : privateKey;
  addCachedVaultPrivateKey(nonExtractable, keyVersion);
  return saveDeviceVaultKey(userId, keyVersion, nonExtractable);
}

export async function lockVaultForUser(userId?: string | null): Promise<void> {
  clearCachedVaultPrivateKey();
  await clearDeviceVaultKeys(userId || undefined);
}

export function generateDeviceRecoveryKey(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]);
  return `DAK-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
}

function requireSubtle(): SubtleCrypto {
  if (typeof globalThis === 'undefined' || !globalThis.crypto?.subtle) {
    throw new VaultUnlockError(
      'UNAVAILABLE',
      'Web Crypto API is unavailable in this environment (HTTPS required).'
    );
  }
  return globalThis.crypto.subtle;
}

function bytesToBase64(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64Url(data: ArrayBuffer | Uint8Array): string {
  return bytesToBase64(data).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const padLen = (4 - (b64u.length % 4)) % 4;
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return base64ToBytes(b64);
}

export async function generateIdentityKeyPair(): Promise<CryptoKeyPair> {
  const subtle = requireSubtle();
  return subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['wrapKey', 'unwrapKey']
  );
}

export async function importNonExtractablePrivateKey(privateKey: CryptoKey): Promise<CryptoKey> {
  if (!privateKey.extractable) return privateKey;
  const subtle = requireSubtle();
  const pkcs8 = await subtle.exportKey('pkcs8', privateKey);
  return subtle.importKey(
    'pkcs8',
    pkcs8,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    NON_EXTRACTABLE_KEY,
    ['unwrapKey']
  );
}

export async function exportPublicKeyJwk(publicKey: CryptoKey): Promise<JsonWebKey> {
  const subtle = requireSubtle();
  return subtle.exportKey('jwk', publicKey);
}

async function derivePassphraseKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  usage: 'encrypt' | 'decrypt'
): Promise<CryptoKey> {
  const subtle = requireSubtle();
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

export async function wrapPrivateKeyWithPassphrase(
  privateKey: CryptoKey,
  passphrase: string,
  keyVersion = 1
): Promise<EncryptedPrivateKeyBackup> {
  if (passphrase.length < 10) {
    throw new Error('Recovery passphrase must be at least 10 characters.');
  }
  const subtle = requireSubtle();
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const pkcs8 = await subtle.exportKey('pkcs8', privateKey);
  const kek = await derivePassphraseKey(passphrase, salt, 'encrypt');
  const encrypted = await subtle.encrypt({ name: 'AES-GCM', iv }, kek, pkcs8);

  return {
    encryptedPrivateKey: bytesToBase64(encrypted),
    privateKeySalt: bytesToBase64(salt),
    privateKeyIv: bytesToBase64(iv),
    keyVersion,
  };
}

export async function unwrapPrivateKeyWithPassphrase(
  backup: EncryptedPrivateKeyBackup,
  passphrase: string
): Promise<CryptoKey> {
  const subtle = requireSubtle();
  try {
    const salt = base64ToBytes(backup.privateKeySalt);
    const iv = base64ToBytes(backup.privateKeyIv);
    const ciphertext = base64ToBytes(backup.encryptedPrivateKey);

    const kek = await derivePassphraseKey(passphrase, salt, 'decrypt');
    const pkcs8 = await subtle.decrypt({ name: 'AES-GCM', iv }, kek, ciphertext);

    return subtle.importKey(
      'pkcs8',
      pkcs8,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      NON_EXTRACTABLE_KEY,
      ['unwrapKey']
    );
  } catch {
    throw new VaultUnlockError(
      'INVALID_PASSPHRASE',
      'Incorrect recovery key or passphrase. Please check and try again.'
    );
  }
}

export async function encryptLetterForPair(
  content: PlaintextLetterContent,
  recipientPublicKeyJwk: JsonWebKey,
  senderPublicKeyJwk?: JsonWebKey | null
): Promise<EncryptedLetterEnvelope> {
  const subtle = requireSubtle();
  const letterKey = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const iv = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(iv);

  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    letterKey,
    enc.encode(JSON.stringify(content))
  );

  const importPub = (jwk: JsonWebKey) =>
    subtle.importKey('jwk', jwk, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['wrapKey']);

  const recipientPub = await importPub(recipientPublicKeyJwk);
  const recipientWrapped = await subtle.wrapKey('raw', letterKey, recipientPub, {
    name: 'RSA-OAEP',
  });

  let senderWrapped: ArrayBuffer | null = null;
  if (senderPublicKeyJwk) {
    const senderPub = await importPub(senderPublicKeyJwk);
    senderWrapped = await subtle.wrapKey('raw', letterKey, senderPub, { name: 'RSA-OAEP' });
  }

  return {
    encryptionVersion: 1,
    encryptedPayload: bytesToBase64(ciphertext),
    payloadIv: bytesToBase64(iv),
    recipientWrappedKey: bytesToBase64(recipientWrapped),
    senderWrappedKey: senderWrapped ? bytesToBase64(senderWrapped) : null,
  };
}

export async function decryptLetterPayload(
  envelope: { encryptedPayload: string; payloadIv: string; wrappedKey: string },
  myPrivateKey: CryptoKey
): Promise<PlaintextLetterContent> {
  const subtle = requireSubtle();
  const letterKey = await subtle.unwrapKey(
    'raw',
    base64ToBytes(envelope.wrappedKey),
    myPrivateKey,
    { name: 'RSA-OAEP' },
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  const plaintext = await subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(envelope.payloadIv) },
    letterKey,
    base64ToBytes(envelope.encryptedPayload)
  );

  const parsed = JSON.parse(dec.decode(plaintext)) as Partial<PlaintextLetterContent>;
  return {
    salutation: typeof parsed.salutation === 'string' ? parsed.salutation : '',
    body: typeof parsed.body === 'string' ? parsed.body : '',
    closing: typeof parsed.closing === 'string' ? parsed.closing : '',
  };
}

export async function decryptLetterWithKeyring(
  envelope: { encryptedPayload: string; payloadIv: string; wrappedKey: string },
  keyring: CachedVaultKeyEntry[]
): Promise<PlaintextLetterContent> {
  for (const entry of keyring) {
    try {
      return await decryptLetterPayload(envelope, entry.privateKey);
    } catch {
      continue;
    }
  }
  throw new VaultUnlockError(
    'KEY_MISMATCH',
    'This letter was sealed with a different or older vault key than the one unlocked on this device.'
  );
}

export async function encryptLetterWithSecretLink(content: PlaintextLetterContent): Promise<{
  encryptedPayload: string;
  payloadIv: string;
  secretKeyFragment: string;
}> {
  const subtle = requireSubtle();
  const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const iv = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(iv);

  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(JSON.stringify(content))
  );
  const rawKey = await subtle.exportKey('raw', key);

  return {
    encryptedPayload: bytesToBase64(ciphertext),
    payloadIv: bytesToBase64(iv),
    secretKeyFragment: bytesToBase64Url(rawKey),
  };
}

export async function decryptLetterWithSecretLink(
  encryptedPayload: string,
  payloadIv: string,
  secretKeyFragment: string
): Promise<PlaintextLetterContent> {
  const subtle = requireSubtle();
  const rawKey = base64UrlToBytes(secretKeyFragment);
  const key = await subtle.importKey('raw', rawKey, { name: 'AES-GCM', length: 256 }, false, [
    'decrypt',
  ]);
  const plaintext = await subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(payloadIv) },
    key,
    base64ToBytes(encryptedPayload)
  );
  const parsed = JSON.parse(dec.decode(plaintext)) as Partial<PlaintextLetterContent>;
  return {
    salutation: typeof parsed.salutation === 'string' ? parsed.salutation : '',
    body: typeof parsed.body === 'string' ? parsed.body : '',
    closing: typeof parsed.closing === 'string' ? parsed.closing : '',
  };
}
