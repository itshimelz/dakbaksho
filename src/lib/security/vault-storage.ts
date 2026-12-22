'use client';

export interface StoredDeviceVaultKey {
  id: string;
  userId: string;
  keyVersion: number;
  privateKey: CryptoKey;
  savedAt: number;
}

const VAULT_DB_NAME = 'dakbaksho-e2ee-vault';
const VAULT_DB_VERSION = 1;
const VAULT_STORE_NAME = 'device_keys';

function hasIndexedDb(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined';
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = globalThis.indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VAULT_STORE_NAME)) {
          const store = db.createObjectStore(VAULT_STORE_NAME, { keyPath: 'id' });
          store.createIndex('by_user', 'userId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDeviceVaultKey(
  userId: string,
  keyVersion: number,
  privateKey: CryptoKey
): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VAULT_STORE_NAME, 'readwrite');
      const store = tx.objectStore(VAULT_STORE_NAME);
      const record: StoredDeviceVaultKey = {
        id: `${userId}:v${keyVersion}`,
        userId,
        keyVersion,
        privateKey,
        savedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadDeviceVaultKeyring(
  userId: string
): Promise<Array<{ keyVersion: number; privateKey: CryptoKey }>> {
  const db = await openVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VAULT_STORE_NAME, 'readonly');
      const store = tx.objectStore(VAULT_STORE_NAME);
      const index = store.index('by_user');
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const rows = (req.result as StoredDeviceVaultKey[] | undefined) ?? [];
        const sorted = rows
          .filter((row) => Boolean(row && row.privateKey))
          .sort((a, b) => b.keyVersion - a.keyVersion || b.savedAt - a.savedAt)
          .map((row) => ({ keyVersion: row.keyVersion, privateKey: row.privateKey }));
        db.close();
        resolve(sorted);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function clearDeviceVaultKeys(userId?: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VAULT_STORE_NAME, 'readwrite');
      const store = tx.objectStore(VAULT_STORE_NAME);
      if (!userId) {
        store.clear();
      } else {
        const index = store.index('by_user');
        const req = index.getAllKeys(userId);
        req.onsuccess = () => {
          const keys = req.result ?? [];
          for (const key of keys) {
            store.delete(key);
          }
        };
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
