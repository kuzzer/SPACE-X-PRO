/**
 * Browser-managed non-extractable ECDSA P-256 Hardware Device Identity.
 * Private keys stay inside IndexedDB as non-extractable CryptoKey handles and
 * cannot be read by JavaScript, surviving dynamic ISP public IP rotations,
 * VPN changes, and router reboots without any manual database updates.
 */

const DB_NAME = 'apexal_device_keystore';
const STORE_NAME = 'keys';
const IDENTITY_KEY = 'admin_hardware_identity_v1';

interface StoredDeviceIdentityRecord {
  version: number;
  deviceId: string;
  publicKeySpki: string;
  fingerprint: string;
  deviceName: string;
  privateKey: CryptoKey;
  publicKey: CryptoKey;
}

export interface PublicDeviceIdentity {
  deviceId: string;
  publicKeySpki: string;
  fingerprint: string;
  deviceName: string;
}

export interface SignedDeviceChallenge extends PublicDeviceIdentity {
  signature: string;
}

let cachedIdentityPromise: Promise<StoredDeviceIdentityRecord> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Admin Browser';
  const ua = navigator.userAgent || '';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  let os = 'Desktop';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} on ${os}`.slice(0, 100);
}

async function computeSpkiIdentifiers(spkiBuffer: ArrayBuffer): Promise<{
  deviceId: string;
  fingerprint: string;
}> {
  const digest = await crypto.subtle.digest('SHA-256', spkiBuffer);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const deviceId = `dev-${hex.slice(0, 24)}`;
  const rawShort = hex.slice(0, 16).toUpperCase();
  const fingerprint = `${rawShort.slice(0, 4)}-${rawShort.slice(4, 8)}-${rawShort.slice(8, 12)}-${rawShort.slice(12, 16)}`;

  return { deviceId, fingerprint };
}

function openKeystoreDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open device keystore.'));
  });
}

async function idbGetIdentity(): Promise<StoredDeviceIdentityRecord | null> {
  const db = await openKeystoreDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(IDENTITY_KEY);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as StoredDeviceIdentityRecord) || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Failed to read device identity.'));
    };
  });
}

async function idbSaveIdentity(record: StoredDeviceIdentityRecord): Promise<void> {
  const db = await openKeystoreDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record, IDENTITY_KEY);
    req.onsuccess = () => {
      db.close();
      resolve();
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Failed to store device identity.'));
    };
  });
}

async function loadOrGenerateDeviceRecord(): Promise<StoredDeviceIdentityRecord> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API is required for cryptographic device verification.');
  }

  try {
    const existing = await idbGetIdentity();
    if (
      existing &&
      existing.version === 1 &&
      existing.deviceId &&
      existing.publicKeySpki &&
      existing.privateKey
    ) {
      return existing;
    }
  } catch {
    // Fall through to fresh generation
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false, // Non-extractable private key
    ['sign', 'verify']
  );

  const spkiBuffer = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  const publicKeySpki = arrayBufferToBase64(spkiBuffer);
  const { deviceId, fingerprint } = await computeSpkiIdentifiers(spkiBuffer);
  const deviceName = detectDeviceLabel();

  const record: StoredDeviceIdentityRecord = {
    version: 1,
    deviceId,
    publicKeySpki,
    fingerprint,
    deviceName,
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
  };

  try {
    await idbSaveIdentity(record);
  } catch {
    // Even if private browsing blocks IndexedDB, keep in memory for this session
  }

  return record;
}

export async function getOrCreateDeviceIdentity(): Promise<PublicDeviceIdentity> {
  if (!cachedIdentityPromise) {
    cachedIdentityPromise = loadOrGenerateDeviceRecord().catch((err) => {
      cachedIdentityPromise = null;
      throw err;
    });
  }
  const rec = await cachedIdentityPromise;
  return {
    deviceId: rec.deviceId,
    publicKeySpki: rec.publicKeySpki,
    fingerprint: rec.fingerprint,
    deviceName: rec.deviceName,
  };
}

export async function signDeviceChallenge(challenge: string): Promise<SignedDeviceChallenge> {
  if (!cachedIdentityPromise) {
    cachedIdentityPromise = loadOrGenerateDeviceRecord().catch((err) => {
      cachedIdentityPromise = null;
      throw err;
    });
  }
  const rec = await cachedIdentityPromise;
  const encodedChallenge = new TextEncoder().encode(challenge);
  const sigBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    rec.privateKey,
    encodedChallenge
  );

  return {
    deviceId: rec.deviceId,
    publicKeySpki: rec.publicKeySpki,
    fingerprint: rec.fingerprint,
    deviceName: detectDeviceLabel(),
    signature: arrayBufferToBase64(sigBuffer),
  };
}
