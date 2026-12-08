import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
  projectId: string;
  firestoreDatabaseId: string;
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'rmkusalprabashwarakeerthirathn@gmail.com';

// Ephemeral HMAC key for short-lived in-memory role tokens (never stored in localStorage)
const SESSION_HMAC_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface RoleTokenPayload {
  uid: string;
  role: 'student' | 'admin';
  memberId?: string;
  exp: number;
}

interface JwkKey {
  kid: string;
  kty: string;
  alg?: string;
  use?: string;
  n: string;
  e: string;
}

let cachedJwks: { keys: JwkKey[]; expiresAtMs: number } | null = null;

function base64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

async function fetchFirebaseJwks(): Promise<JwkKey[]> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.expiresAtMs > now && cachedJwks.keys.length > 0) {
    return cachedJwks.keys;
  }

  const res = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error(`Unable to fetch Google SecureToken JWKS (${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;

  const data = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  if (keys.length === 0) {
    throw new Error('Google SecureToken JWKS returned empty key list');
  }

  cachedJwks = {
    keys,
    expiresAtMs: now + ttlSec * 1000,
  };
  return keys;
}

/**
 * Cryptographically verifies a Firebase Auth ID Token (RS256) without requiring IAM service-account privileges.
 */
export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  if (!token || typeof token !== 'string' || token.length > 16384) {
    throw new Error('Invalid Firebase ID token');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf-8')) as Record<string, any>;

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid JWT header algorithm or missing kid');
  }

  const keys = await fetchFirebaseJwks();
  let matchingKey = keys.find((k) => k.kid === header.kid);
  if (!matchingKey) {
    // Force refresh once in case Google rotated keys
    cachedJwks = null;
    const refreshed = await fetchFirebaseJwks();
    matchingKey = refreshed.find((k) => k.kid === header.kid);
  }
  if (!matchingKey) {
    throw new Error('Signing key not found in Google JWKS');
  }

  const publicKey = crypto.createPublicKey({
    key: matchingKey as any,
    format: 'jwk',
  });

  const signedContent = Buffer.from(`${headerB64}.${payloadB64}`, 'utf-8');
  const signature = base64UrlToBuffer(signatureB64);
  const isSignatureValid = crypto.verify('RSA-SHA256', signedContent, publicKey, signature);
  if (!isSignatureValid) {
    throw new Error('Invalid Firebase ID token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid Firebase token audience');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Invalid Firebase token issuer');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error('Invalid Firebase token subject');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase ID token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Firebase ID token issued in the future');
  }
  if (payload.email_verified !== true || typeof payload.email !== 'string') {
    throw new Error('Verified email address required');
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: true,
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}

/**
 * Hash a passcode using Node scrypt with a unique 16-byte random salt.
 */
export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Constant-time verification against a stored scrypt `${salt}:${hash}` string.
 */
export function verifyPasscode(passcode: string, storedHash: string): boolean {
  if (!passcode || !storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(passcode, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

export function issueRoleToken(
  payload: Omit<RoleTokenPayload, 'exp'>,
  ttlSeconds = 12 * 3600
): string {
  const fullPayload: RoleTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_HMAC_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyRoleToken(token: string | undefined, expectedUid: string): RoleTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_HMAC_SECRET)
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf-8');
    const expBuf = Buffer.from(expectedSig, 'utf-8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as RoleTokenPayload;
    if (
      !decoded ||
      decoded.uid !== expectedUid ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function isValidDocId(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function isValidIpv4(ip: unknown): ip is string {
  if (typeof ip !== 'string') return false;
  const clean = ip.trim();
  const parts = clean.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = Number(part);
    return num >= 0 && num <= 255;
  });
}

export function isSafeImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (url.length === 0 || url.length > 950000) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return true;
  }
  if (/^\/assets\/[a-zA-Z0-9_.\-/]+$/.test(url) && !url.includes('..')) {
    return true;
  }
  return false;
}

export function sanitizeImageUrls(urls: unknown, maxCount = 25): string[] {
  if (!Array.isArray(urls)) return [];
  const valid: string[] = [];
  for (const item of urls) {
    if (isSafeImageUrl(item)) {
      valid.push(item);
      if (valid.length >= maxCount) break;
    }
  }
  return valid;
}

// ------------------------------------------------------------------
// Cryptographic Admin Hardware Device Verification (ECDSA P-256 SPKI)
// ------------------------------------------------------------------

interface PendingChallenge {
  uid: string;
  expiresAtMs: number;
}

interface PendingPairingCode {
  issuedByUid: string;
  expiresAtMs: number;
}

const CHALLENGE_TTL_MS = 2 * 60 * 1000; // 2 minutes
const PAIRING_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const pendingChallenges = new Map<string, PendingChallenge>();
const pendingPairingCodes = new Map<string, PendingPairingCode>();

function pruneExpiredAuthTokens(): void {
  const now = Date.now();
  if (pendingChallenges.size > 500) {
    for (const [k, v] of pendingChallenges.entries()) {
      if (v.expiresAtMs <= now) pendingChallenges.delete(k);
    }
  }
  if (pendingPairingCodes.size > 100) {
    for (const [k, v] of pendingPairingCodes.entries()) {
      if (v.expiresAtMs <= now) pendingPairingCodes.delete(k);
    }
  }
}

export function isValidSpkiPublicKey(spkiB64: unknown): spkiB64 is string {
  if (typeof spkiB64 !== 'string') return false;
  const trimmed = spkiB64.trim();
  if (trimmed.length < 48 || trimmed.length > 512) return false;
  if (!/^[A-Za-z0-9+/=]+$/.test(trimmed)) return false;

  try {
    const derBuf = Buffer.from(trimmed, 'base64');
    const keyObj = crypto.createPublicKey({ key: derBuf, format: 'der', type: 'spki' });
    const details = keyObj.asymmetricKeyDetails;
    return keyObj.asymmetricKeyType === 'ec' && details?.namedCurve === 'prime256v1';
  } catch {
    return false;
  }
}

export function computeKeyFingerprint(spkiB64: string): {
  deviceId: string;
  fingerprint: string;
} {
  const derBuf = Buffer.from(spkiB64.trim(), 'base64');
  const hex = crypto.createHash('sha256').update(derBuf).digest('hex');
  const rawShort = hex.slice(0, 16).toUpperCase();
  return {
    deviceId: `dev-${hex.slice(0, 24)}`,
    fingerprint: `${rawShort.slice(0, 4)}-${rawShort.slice(4, 8)}-${rawShort.slice(8, 12)}-${rawShort.slice(12, 16)}`,
  };
}

export function verifyDeviceSignature(
  publicKeySpki: string,
  challenge: string,
  signatureB64: string
): boolean {
  if (!isValidSpkiPublicKey(publicKeySpki)) return false;
  if (!challenge || typeof challenge !== 'string' || challenge.length < 16 || challenge.length > 512) {
    return false;
  }
  if (!signatureB64 || typeof signatureB64 !== 'string' || signatureB64.length > 512) {
    return false;
  }
  try {
    const derBuf = Buffer.from(publicKeySpki.trim(), 'base64');
    const sigBuf = Buffer.from(signatureB64.trim(), 'base64');
    const pubKey = crypto.createPublicKey({ key: derBuf, format: 'der', type: 'spki' });
    return crypto.verify(
      'sha256',
      Buffer.from(challenge, 'utf-8'),
      { key: pubKey, dsaEncoding: 'ieee-p1363' },
      sigBuf
    );
  } catch {
    return false;
  }
}

export function issueDeviceChallenge(uid: string): string {
  pruneExpiredAuthTokens();
  const nonce = crypto.randomBytes(32).toString('base64url');
  pendingChallenges.set(nonce, {
    uid,
    expiresAtMs: Date.now() + CHALLENGE_TTL_MS,
  });
  return nonce;
}

export function consumeDeviceChallenge(challenge: unknown, expectedUid: string): boolean {
  if (typeof challenge !== 'string' || !challenge) return false;
  const entry = pendingChallenges.get(challenge);
  if (!entry) return false;
  pendingChallenges.delete(challenge); // Single-use strictly
  return entry.uid === expectedUid && entry.expiresAtMs > Date.now();
}

export function issuePairingCode(issuedByUid: string): {
  code: string;
  expiresAt: number;
  expiresInSeconds: number;
} {
  pruneExpiredAuthTokens();
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + PAIRING_CODE_TTL_MS;
  pendingPairingCodes.set(code, { issuedByUid, expiresAtMs: expiresAt });
  return { code, expiresAt, expiresInSeconds: Math.round(PAIRING_CODE_TTL_MS / 1000) };
}

export function consumePairingCode(code: unknown): boolean {
  if (typeof code !== 'string') return false;
  const normalized = code.replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(normalized)) return false;
  const entry = pendingPairingCodes.get(normalized);
  if (!entry) return false;
  pendingPairingCodes.delete(normalized);
  return entry.expiresAtMs > Date.now();
}

