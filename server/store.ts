import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SimahadDataset } from '../src/types/simahad';

export interface PasswordHashRecord {
  salt: string;
  hash: string;
}

export interface PersistedStorePayload {
  version: number;
  savedAt: string;
  dataset: SimahadDataset;
  adminPasscodeRecord: PasswordHashRecord | null;
  userPasswordRecords: Record<string, PasswordHashRecord>;
  pendingRegistrationPasswords: Record<string, PasswordHashRecord>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'simahad-store.json');

function migrateAssetPaths(dataset: SimahadDataset): SimahadDataset {
  for (const dorm of dataset.dormitories ?? []) {
    if (typeof dorm.imageUrl === 'string' && dorm.imageUrl.startsWith('/src/assets/images/')) {
      dorm.imageUrl = dorm.imageUrl.replace('/src/assets/images/', '/assets/images/');
    }
  }
  if (!Array.isArray(dataset.registrationRequests)) {
    dataset.registrationRequests = [];
  }
  if (!Array.isArray(dataset.passwordResetRequests)) {
    dataset.passwordResetRequests = [];
  }
  if (dataset.institution && dataset.institution.heroBannerDataUrl === undefined) {
    dataset.institution.heroBannerDataUrl = null;
  }
  return dataset;
}

export function loadPersistedStore(): PersistedStorePayload | null {
  try {
    if (!fs.existsSync(STORE_PATH)) return null;
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw) as PersistedStorePayload;
    if (!parsed || !parsed.dataset || !Array.isArray(parsed.dataset.users)) {
      return null;
    }
    parsed.dataset = migrateAssetPaths(parsed.dataset);
    return parsed;
  } catch (err) {
    console.warn('[SIMA’HAD Store] Failed to read persisted store; falling back to default seed:', err);
    return null;
  }
}

export function savePersistedStore(payload: Omit<PersistedStorePayload, 'version' | 'savedAt'>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const serialized = JSON.stringify({
      version: 1,
      savedAt: new Date().toISOString(),
      ...payload,
    });
    const tmpPath = `${STORE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, serialized, { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('[SIMA’HAD Store] Failed to persist state:', err);
  }
}

// ============================================================================
// CRYPTOGRAPHIC FIREBASE ID TOKEN VERIFIER (Google X.509 RSA-SHA256)
// ============================================================================
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleFirebaseCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Gagal memuat sertifikat publik Firebase (${res.status}).`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string
): Promise<VerifiedFirebaseIdentity> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Format token autentikasi Firebase tidak valid.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
    iss?: string;
    aud?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    exp?: number;
    iat?: number;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Algoritma atau key ID token Firebase tidak sah.');
  }

  const certs = await fetchGoogleFirebaseCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Sertifikat penanda tangan token Firebase tidak dikenali.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureOk = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
  if (!signatureOk) {
    throw new Error('Tanda tangan kriptografi token Firebase tidak valid.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (payload.iss !== expectedIssuer || payload.aud !== expectedProjectId) {
    throw new Error('Issuer atau audience token Firebase tidak sesuai dengan proyek SIMA’HAD.');
  }
  if (!payload.exp || payload.exp <= nowSec || !payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Token Firebase telah kedaluwarsa atau waktu terbit tidak valid.');
  }
  if (!payload.sub || !payload.email || payload.email_verified !== true) {
    throw new Error('Akun Firebase harus memiliki email yang terverifikasi.');
  }

  return {
    uid: payload.sub,
    email: payload.email.trim().toLowerCase(),
    emailVerified: true,
    displayName: typeof payload.name === 'string' ? payload.name : '',
  };
}
