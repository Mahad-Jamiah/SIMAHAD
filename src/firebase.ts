import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

const PROVISIONED_FIRESTORE_DB_ID = 'ai-studio-baf72ae3-5ab4-403c-93af-7d630bd6f6f6';
const resolvedFirestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || PROVISIONED_FIRESTORE_DB_ID;

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, resolvedFirestoreDatabaseId);
export const auth = getAuth(app);
export const googleLoginProvider = new GoogleAuthProvider();
googleLoginProvider.setCustomParameters({ prompt: 'select_account' });

export const googleProvider = new GoogleAuthProvider();
GOOGLE_DRIVE_SCOPES.forEach((scope) => googleProvider.addScope(scope));
googleProvider.setCustomParameters({ prompt: 'select_account' });

// In-memory cache ONLY for Google Drive OAuth access token (never localStorage/sessionStorage)
let isSigningInWithGoogle = false;
let cachedDriveAccessToken: string | null = null;
let cachedDriveEmail: string | null = null;
const driveTokenListeners = new Set<() => void>();

function notifyDriveTokenListeners() {
  driveTokenListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  });
}

onAuthStateChanged(auth, (fbUser) => {
  if (!fbUser && !isSigningInWithGoogle) {
    if (cachedDriveAccessToken !== null || cachedDriveEmail !== null) {
      cachedDriveAccessToken = null;
      cachedDriveEmail = null;
      notifyDriveTokenListeners();
    }
  }
});

export function setDriveAccessToken(token: string | null, email?: string | null) {
  cachedDriveAccessToken = token || null;
  cachedDriveEmail = token ? (email ?? auth.currentUser?.email ?? null) : null;
  notifyDriveTokenListeners();
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function getDriveConnectedEmail(): string | null {
  return cachedDriveAccessToken ? cachedDriveEmail || auth.currentUser?.email || null : null;
}

export function subscribeDriveTokenChange(listener: () => void): () => void {
  driveTokenListeners.add(listener);
  return () => {
    driveTokenListeners.delete(listener);
  };
}

/**
 * Clean Google Sign-In for all registered SIMA’HAD users without requesting extra Google Drive scopes.
 * Always force-refreshes the Firebase ID token so prior password sessions never return stale/revoked tokens.
 */
export async function signInWithGoogleAccount(): Promise<{
  user: NonNullable<typeof auth.currentUser>;
  idToken: string;
}> {
  isSigningInWithGoogle = true;
  try {
    const result = await signInWithPopup(auth, googleLoginProvider);
    const idToken = await result.user.getIdToken(true);
    return {
      user: result.user,
      idToken,
    };
  } finally {
    isSigningInWithGoogle = false;
  }
}

export async function signInWithGoogleForDrive(): Promise<{
  user: NonNullable<typeof auth.currentUser>;
  idToken: string;
  accessToken: string | null;
}> {
  isSigningInWithGoogle = true;
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken || null;
    const idToken = await result.user.getIdToken(true);
    if (accessToken) {
      setDriveAccessToken(accessToken, result.user.email);
    }
    return {
      user: result.user,
      idToken,
      accessToken,
    };
  } finally {
    isSigningInWithGoogle = false;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export let firestoreConnectionStatus: 'checking' | 'connected' | 'offline' = 'checking';

export async function testFirestoreConnection(): Promise<'connected' | 'offline'> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    firestoreConnectionStatus = 'connected';
    return 'connected';
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      firestoreConnectionStatus = 'offline';
      return 'offline';
    }
    // Missing document / permission error still confirms network reachability to Firestore
    firestoreConnectionStatus = 'connected';
    return 'connected';
  }
}

void testFirestoreConnection();
