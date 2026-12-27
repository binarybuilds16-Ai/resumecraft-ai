/**
 * Browser-side AES-256-GCM vault for encrypting local Guest Workspace data
 * stored in localStorage. Uses a non-extractable CryptoKey persisted in IndexedDB
 * so raw resume PII (email, phone, work history) is never stored as plaintext.
 */

const VAULT_DB_NAME = 'resumecraft_vault_v1';
const VAULT_STORE_NAME = 'keys';
const VAULT_KEY_ID = 'guest_aes_gcm_256';
const ENVELOPE_VERSION = 2;

interface EncryptedEnvelope {
  v: number;
  alg: 'AES-GCM-256';
  iv: string;
  ct: string;
}

let memoryFallbackKey: CryptoKey | null = null;
const memoryFallbackStore = new Map<string, string>();

function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.crypto?.subtle);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(VAULT_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VAULT_STORE_NAME)) {
        db.createObjectStore(VAULT_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB unavailable'));
  });
}

async function readStoredKey(): Promise<CryptoKey | null> {
  if (typeof indexedDB === 'undefined') return memoryFallbackKey;
  try {
    const db = await openKeyDb();
    return await new Promise<CryptoKey | null>((resolve, reject) => {
      const tx = db.transaction(VAULT_STORE_NAME, 'readonly');
      const req = tx.objectStore(VAULT_STORE_NAME).get(VAULT_KEY_ID);
      req.onsuccess = () => resolve((req.result as CryptoKey | undefined) || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return memoryFallbackKey;
  }
}

async function writeStoredKey(key: CryptoKey): Promise<void> {
  memoryFallbackKey = key;
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openKeyDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(VAULT_STORE_NAME, 'readwrite');
      tx.objectStore(VAULT_STORE_NAME).put(key, VAULT_KEY_ID);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Keep memoryFallbackKey if IndexedDB is blocked in private mode
  }
}

async function getOrCreateVaultKey(): Promise<CryptoKey | null> {
  if (!isWebCryptoAvailable()) return null;
  const existing = await readStoredKey();
  if (existing) return existing;
  try {
    const generated = await window.crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false, // Non-extractable so JS cannot export raw key material
      ['encrypt', 'decrypt']
    );
    await writeStoredKey(generated);
    return generated;
  } catch {
    return null;
  }
}

export async function writeEncryptedLocalJson(storageKey: string, value: unknown): Promise<void> {
  const serialized = JSON.stringify(value);
  const key = await getOrCreateVaultKey();

  if (!key) {
    // Restricted browser environment without Web Crypto: store in memory only, never plaintext localStorage
    memoryFallbackStore.set(storageKey, serialized);
    return;
  }

  try {
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(serialized);
    const cipherBuffer = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoded
    );
    const envelope: EncryptedEnvelope = {
      v: ENVELOPE_VERSION,
      alg: 'AES-GCM-256',
      iv: bytesToBase64(iv),
      ct: bytesToBase64(new Uint8Array(cipherBuffer)),
    };
    localStorage.setItem(storageKey, JSON.stringify(envelope));
    memoryFallbackStore.delete(storageKey);
  } catch {
    memoryFallbackStore.set(storageKey, serialized);
  }
}

export async function readEncryptedLocalJson<T>(storageKey: string): Promise<T | null> {
  try {
    const mem = memoryFallbackStore.get(storageKey);
    if (mem !== undefined) return JSON.parse(mem) as T;
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return null;

    const parsed = JSON.parse(raw) as Partial<EncryptedEnvelope> & Record<string, unknown>;

    // Transparently decrypt v2 AES-GCM-256 envelope
    if (
      parsed &&
      parsed.v === ENVELOPE_VERSION &&
      parsed.alg === 'AES-GCM-256' &&
      typeof parsed.iv === 'string' &&
      typeof parsed.ct === 'string'
    ) {
      const key = await readStoredKey();
      if (!key || !isWebCryptoAvailable()) throw new Error('Vault key unavailable');
      const iv = base64ToBytes(parsed.iv);
      const ct = base64ToBytes(parsed.ct);
      const plainBuffer = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        ct as BufferSource
      );
      const plainText = new TextDecoder().decode(plainBuffer);
      return JSON.parse(plainText) as T;
    }

    if (!parsed || typeof parsed !== 'object' || 'v' in parsed || !Array.isArray(parsed.resumes)) {
      throw new Error('Unrecognized guest workspace');
    }
    // Legacy v1 plaintext payload: migrate immediately to AES-256-GCM encrypted envelope
    const legacy = parsed as unknown as T;
    await writeEncryptedLocalJson(storageKey, legacy);
    return legacy;
  } catch {
    throw new Error('Cannot open saved guest data. Restore browser storage access and retry.');
  }
}

export async function destroyLocalVault(storageKey: string): Promise<void> {
  memoryFallbackStore.delete(storageKey);
  memoryFallbackKey = null;
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // ignore
  }
  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openKeyDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(VAULT_STORE_NAME, 'readwrite');
        tx.objectStore(VAULT_STORE_NAME).delete(VAULT_KEY_ID);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      });
    } catch {
      // ignore
    }
  }
}
