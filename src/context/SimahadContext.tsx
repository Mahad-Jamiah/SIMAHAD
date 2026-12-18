import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut as firebaseSignOut } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  buildFirestoreInstitutionPayload,
  buildFirestoreMahadProfilePayload,
} from '../lib/featureHelpers';
import {
  auth,
  db,
  getDriveAccessToken,
  getDriveConnectedEmail,
  handleFirestoreError,
  OperationType,
  setDriveAccessToken,
  signInWithGoogleAccount,
  signInWithGoogleForDrive,
  subscribeDriveTokenChange,
} from '../firebase';
import {
  shouldTriggerAutoDriveBackup,
  uploadBackupSnapshotToDrive,
  type DriveBackupUploadResult,
} from '../lib/googleDriveBackup';
import { deduplicateUsers } from '../lib/dataProtection';
import { MAINTENANCE_ERROR_CODE, canAccessDuringMaintenance } from '../lib/maintenanceMode';
import type { InstitutionSettings, PublicMaintenanceInfo, SimahadDataset, UserAccount } from '../types/simahad';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface DriveAutoBackupState {
  connected: boolean;
  connectedEmail: string | null;
  autoEnabled: boolean;
  syncing: boolean;
  lastBackupAt: string | null;
  lastFileName: string | null;
  lastError: string | null;
}

interface SimahadContextValue {
  user: UserAccount | null;
  authMode: 'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV' | null;
  authLoading: boolean;
  dataset: SimahadDataset | null;
  loading: boolean;
  publicOverview: {
    institution: InstitutionSettings;
    publicAnnouncements: SimahadDataset['announcements'];
    publicDormitories?: import('../lib/landingShowcase').PublicDormitoryShowcase[];
    publicGovernance?: import('../lib/mahadProfile').PublicGovernanceDirectory;
    faculties?: SimahadDataset['faculties'];
    studyPrograms?: SimahadDataset['studyPrograms'];
    bootstrapRequired: boolean;
    demoSeeded: boolean;
    isProduction?: boolean;
    maintenance?: PublicMaintenanceInfo | null;
  } | null;
  /** Terisi bila pengguna yang sedang masuk ditahan oleh Mode Pemeliharaan. */
  maintenanceBlock: PublicMaintenanceInfo | null;
  /** Status Mode Pemeliharaan terakhir dari server (untuk semua pengunjung, termasuk yang belum masuk). */
  publicMaintenance: PublicMaintenanceInfo | null;
  /** true setelah status pemeliharaan pertama kali diperiksa (atau pemeriksaan melewati batas waktu). */
  maintenanceChecked: boolean;
  /** Periksa ulang status pemeliharaan; mengembalikan true bila sistem sudah dapat dipakai lagi. */
  recheckMaintenance: () => Promise<boolean>;
  toasts: ToastItem[];
  driveBackup: DriveAutoBackupState;
  pushToast: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
  refreshState: () => Promise<void>;
  refreshPublicOverview: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  loginWithCredentials: (identifier: string, password: string) => Promise<UserAccount>;
  loginWithDemoAccount: (userId: string) => Promise<UserAccount>;
  bootstrapSuperAdmin: (fullName: string, password: string) => Promise<UserAccount>;
  loginWithFirebaseGoogle: () => Promise<UserAccount>;
  connectGoogleDriveBackup: () => Promise<boolean>;
  triggerGoogleDriveBackupNow: (mode?: 'AUTO' | 'MANUAL') => Promise<DriveBackupUploadResult | null>;
  setDriveAutoBackupEnabled: (enabled: boolean) => void;
  logout: () => Promise<void>;
  updateCurrentUser: (nextUser: UserAccount) => void;
  syncInstitutionToFirestore: (inst: InstitutionSettings) => Promise<void>;
}

const SimahadContext = createContext<SimahadContextValue | null>(null);
const AUTO_DRIVE_DEBOUNCE_MS = 6000;
const AUTO_DRIVE_MIN_COOLDOWN_MS = 45000;
const PUBLIC_OVERVIEW_CACHE_KEY = 'simahad_public_overview_v1';

function readCachedPublicOverview(): SimahadContextValue['publicOverview'] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PUBLIC_OVERVIEW_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SimahadContextValue['publicOverview'];
    if (parsed && parsed.institution && typeof parsed.institution.appName === 'string') {
      return parsed;
    }
  } catch {
    // ignore corrupt/unavailable storage
  }
  return null;
}

function writeCachedPublicOverview(data: SimahadContextValue['publicOverview']): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage || !data) return;
    // Status pemeliharaan selalu dibaca langsung dari server, tidak dari cache.
    window.localStorage.setItem(PUBLIC_OVERVIEW_CACHE_KEY, JSON.stringify({ ...data, maintenance: null }));
  } catch {
    // ignore QuotaExceededError safely
  }
}

export function SimahadProvider({ children }: { children: React.ReactNode }) {
  // Security rule: keep Bearer session token strictly in React memory (NEVER localStorage/sessionStorage);
  // reload persistence relies on server-set HttpOnly; Secure; SameSite=None; Partitioned session cookie + Firebase Auth fallback.
  const tokenRef = useRef<string | null>(null);
  const userRef = useRef<UserAccount | null>(null);
  const datasetRef = useRef<SimahadDataset | null>(null);
  const manualAuthVersionRef = useRef(0);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authMode, setAuthMode] = useState<'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV' | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataset, setDataset] = useState<SimahadDataset | null>(null);
  const [loading, setLoading] = useState(false);
  const [publicOverview, setPublicOverview] = useState<SimahadContextValue['publicOverview']>(() =>
    readCachedPublicOverview()
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [maintenanceBlock, setMaintenanceBlock] = useState<PublicMaintenanceInfo | null>(null);
  const [publicMaintenance, setPublicMaintenance] = useState<PublicMaintenanceInfo | null>(null);
  const [maintenanceChecked, setMaintenanceChecked] = useState(false);
  const maintenanceBlockRef = useRef<PublicMaintenanceInfo | null>(null);
  maintenanceBlockRef.current = maintenanceBlock;

  // Automatic Google Drive backup state (token stays strictly in memory via firebase.ts)
  const [driveBackup, setDriveBackup] = useState<DriveAutoBackupState>(() => ({
    connected: Boolean(getDriveAccessToken()),
    connectedEmail: getDriveConnectedEmail(),
    autoEnabled: true,
    syncing: false,
    lastBackupAt: null,
    lastFileName: null,
    lastError: null,
  }));
  const driveAutoEnabledRef = useRef(true);
  const driveSyncInFlightRef = useRef(false);
  const lastAutoDriveSuccessMsRef = useRef(0);
  const autoDriveTimerRef = useRef<number | null>(null);
  const pendingAutoDriveAfterInFlightRef = useRef(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    return subscribeDriveTokenChange(() => {
      const hasToken = Boolean(getDriveAccessToken());
      setDriveBackup((prev) => ({
        ...prev,
        connected: hasToken,
        connectedEmail: getDriveConnectedEmail(),
        lastError: hasToken ? null : prev.lastError,
      }));
    });
  }, []);

  useEffect(() => {
    return () => {
      if (autoDriveTimerRef.current !== null) {
        window.clearTimeout(autoDriveTimerRef.current);
      }
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshPublicOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/public/overview');
      if (res.ok) {
        const data = await res.json();
        // Terapkan status Mode Pemeliharaan seketika, tanpa menunggu pemuatan logo/identitas dari cloud,
        // agar halaman pemberitahuan langsung tampil (termasuk saat halaman login dimuat ulang).
        setPublicOverview((prev) =>
          prev ? { ...prev, maintenance: data?.maintenance ?? null } : data ? { ...data } : prev
        );
        setPublicMaintenance(data?.maintenance?.active ? data.maintenance : null);
        setMaintenanceChecked(true);
        if (data?.institution) {
          const inst = data.institution as InstitutionSettings;
          const localUpdatedMs = Date.parse(inst.updatedAt || '');
          const isUntouchedSeed =
            !Number.isFinite(localUpdatedMs) ||
            localUpdatedMs <= Date.parse('1970-01-02T00:00:00.000Z') ||
            ((inst.leaderName || '').trim() === 'Dr. H. Muh. Ikhsan, M.Ag.' &&
              (inst.phone || '').trim() === '(0401) 3193710' &&
              (inst.email || '').trim().toLowerCase() === 'mahad@iainkendari.ac.id');

          if (isUntouchedSeed || !inst.logoDataUrl || !inst.heroBannerDataUrl) {
            try {
              const snap = await getDoc(doc(db, 'institutionSettings', 'main'));
              if (snap.exists()) {
                const cloud = snap.data() as Record<string, unknown>;
                const cloudUpdatedAt =
                  cloud.updatedAt && typeof (cloud.updatedAt as { toDate?: () => Date }).toDate === 'function'
                    ? (cloud.updatedAt as { toDate: () => Date }).toDate().toISOString()
                    : '';
                const cloudUpdatedMs = Date.parse(cloudUpdatedAt);
                const cloudWins =
                  isUntouchedSeed ||
                  (Number.isFinite(cloudUpdatedMs) && (!Number.isFinite(localUpdatedMs) || cloudUpdatedMs > localUpdatedMs));

                const safeImg = /^data:image\/(png|jpeg|jpg|webp);base64,/;
                if (typeof cloud.logoDataUrl === 'string' && safeImg.test(cloud.logoDataUrl) && (!inst.logoDataUrl || cloudWins)) {
                  inst.logoDataUrl = cloud.logoDataUrl;
                }
                if (
                  typeof cloud.heroBannerDataUrl === 'string' &&
                  safeImg.test(cloud.heroBannerDataUrl) &&
                  (!inst.heroBannerDataUrl || cloudWins)
                ) {
                  inst.heroBannerDataUrl = cloud.heroBannerDataUrl;
                }
                if (cloudWins) {
                  const textKeys = [
                    'appName',
                    'fullName',
                    'unitName',
                    'parentInstitution',
                    'tagline',
                    'leaderName',
                    'leaderTitle',
                    'leaderNip',
                    'address',
                    'phone',
                    'email',
                    'website',
                    'activeCoachingYear',
                    'activePeriod',
                  ] as const;
                  for (const key of textKeys) {
                    const val = cloud[key];
                    if (typeof val === 'string' && val.trim().length > 0) {
                      (inst as unknown as Record<string, unknown>)[key] = val.trim();
                    }
                  }
                  if (cloudUpdatedAt) {
                    inst.updatedAt = cloudUpdatedAt;
                  }
                }
              }
            } catch {
              // non-fatal cloud media/identity fallback
            }
          }
        }
        setPublicOverview(data);
        writeCachedPublicOverview(data);
      }
    } catch {
      // handled gracefully in UI
    }
  }, []);

  useEffect(() => {
    void refreshPublicOverview();
  }, [refreshPublicOverview]);

  // Status pemeliharaan diperiksa seketika lewat endpoint ringan (tidak menunggu data beranda),
  // dan formulir masuk ditahan sampai status diketahui (paling lama 5 detik bila server lambat).
  useEffect(() => {
    void recheckMaintenance();
    const giveUp = window.setTimeout(() => setMaintenanceChecked(true), 5000);
    return () => window.clearTimeout(giveUp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const performRawFetch = useCallback(async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
    const headers = new Headers(options.headers);
    if (!headers.has('Content-Type') && options.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (!headers.has('X-Requested-With')) {
      headers.set('X-Requested-With', 'SIMAHAD-SPA');
    }
    if (tokenRef.current) {
      headers.set('Authorization', `Bearer ${tokenRef.current}`);
    }
    if (auth.currentUser && !headers.has('X-Firebase-Id-Token')) {
      try {
        const fbToken = await auth.currentUser.getIdToken();
        if (fbToken) {
          headers.set('X-Firebase-Id-Token', fbToken);
        }
      } catch {
        // Non-fatal if Firebase session needs refresh
      }
    }
    const res = await fetch(url, { ...options, credentials: 'same-origin', headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 503 && data?.code === MAINTENANCE_ERROR_CODE && tokenRef.current) {
        setMaintenanceBlock(
          data.maintenance ?? { active: true, message: String(data.error || ''), startedAt: new Date().toISOString() }
        );
      }
      throw Object.assign(new Error(data?.error || `Permintaan gagal (${res.status})`), { code: data?.code, details: data });
    }
    return data as T;
  }, []);

  const triggerGoogleDriveBackupNow = useCallback(
    async (mode: 'AUTO' | 'MANUAL' = 'MANUAL'): Promise<DriveBackupUploadResult | null> => {
      const activeUser = userRef.current;
      const accessToken = getDriveAccessToken();
      if (!activeUser || activeUser.role !== 'SUPER_ADMIN' || !tokenRef.current || !accessToken) {
        return null;
      }
      if (driveSyncInFlightRef.current) {
        if (mode === 'AUTO') {
          pendingAutoDriveAfterInFlightRef.current = true;
        }
        return null;
      }
      driveSyncInFlightRef.current = true;
      setDriveBackup((prev) => ({ ...prev, syncing: true, lastError: null }));
      try {
        const backupPackage = await performRawFetch<Record<string, unknown>>(
          mode === 'AUTO' ? '/api/admin/export-backup?silent=1' : '/api/admin/export-backup'
        );
        const uploaded = await uploadBackupSnapshotToDrive(accessToken, backupPackage, mode);
        lastAutoDriveSuccessMsRef.current = Date.now();
        setDriveBackup((prev) => ({
          ...prev,
          connected: true,
          connectedEmail: getDriveConnectedEmail(),
          syncing: false,
          lastBackupAt: uploaded.uploadedAt,
          lastFileName: uploaded.fileName,
          lastError: null,
        }));
        return uploaded;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal mencadangkan ke Google Drive.';
        if (message === 'DRIVE_AUTH_EXPIRED') {
          setDriveAccessToken(null);
          setDriveBackup((prev) => ({
            ...prev,
            connected: false,
            connectedEmail: null,
            syncing: false,
            lastError: 'Sesi Google Drive berakhir. Hubungkan kembali akun Google Anda untuk melanjutkan pencadangan otomatis.',
          }));
        } else {
          setDriveBackup((prev) => ({
            ...prev,
            syncing: false,
            lastError: message,
          }));
        }
        if (mode === 'MANUAL') {
          throw err;
        }
        return null;
      } finally {
        driveSyncInFlightRef.current = false;
        if (pendingAutoDriveAfterInFlightRef.current) {
          pendingAutoDriveAfterInFlightRef.current = false;
          if (autoDriveTimerRef.current !== null) {
            window.clearTimeout(autoDriveTimerRef.current);
          }
          autoDriveTimerRef.current = window.setTimeout(() => {
            autoDriveTimerRef.current = null;
            void triggerGoogleDriveBackupNow('AUTO');
          }, AUTO_DRIVE_MIN_COOLDOWN_MS);
        }
      }
    },
    [performRawFetch]
  );

  const scheduleAutoDriveBackup = useCallback(
    (initialDelayMs?: number) => {
      const activeUser = userRef.current;
      if (!activeUser || activeUser.role !== 'SUPER_ADMIN') return;
      if (!driveAutoEnabledRef.current || !getDriveAccessToken()) return;

      const elapsed = Date.now() - lastAutoDriveSuccessMsRef.current;
      const cooldownWait = Math.max(0, AUTO_DRIVE_MIN_COOLDOWN_MS - elapsed);
      const delay = initialDelayMs ?? Math.max(AUTO_DRIVE_DEBOUNCE_MS, cooldownWait);

      if (autoDriveTimerRef.current !== null) {
        window.clearTimeout(autoDriveTimerRef.current);
      }
      autoDriveTimerRef.current = window.setTimeout(() => {
        autoDriveTimerRef.current = null;
        void triggerGoogleDriveBackupNow('AUTO');
      }, delay);
    },
    [triggerGoogleDriveBackupNow]
  );

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const data = await performRawFetch<T>(url, options);
      if (shouldTriggerAutoDriveBackup(url, options.method)) {
        scheduleAutoDriveBackup();
      }
      return data;
    },
    [performRawFetch, scheduleAutoDriveBackup]
  );

  const setDriveAutoBackupEnabled = useCallback(
    (enabled: boolean) => {
      driveAutoEnabledRef.current = enabled;
      setDriveBackup((prev) => ({ ...prev, autoEnabled: enabled }));
      if (!enabled && autoDriveTimerRef.current !== null) {
        window.clearTimeout(autoDriveTimerRef.current);
        autoDriveTimerRef.current = null;
      } else if (enabled && getDriveAccessToken()) {
        scheduleAutoDriveBackup(2000);
      }
    },
    [scheduleAutoDriveBackup]
  );

  const connectGoogleDriveBackup = useCallback(async (): Promise<boolean> => {
    const signInResult = await signInWithGoogleForDrive();
    if (!signInResult.accessToken) {
      throw new Error('Izin akses Google Drive tidak diterima. Silakan pilih akun Google dan setujui akses pencadangan.');
    }
    setDriveBackup((prev) => ({
      ...prev,
      connected: true,
      connectedEmail: signInResult.user.email || getDriveConnectedEmail(),
      lastError: null,
    }));
    // Immediately run an automatic snapshot when Super Admin connects Google Drive
    if (userRef.current?.role === 'SUPER_ADMIN') {
      void triggerGoogleDriveBackupNow('AUTO');
    }
    return true;
  }, [triggerGoogleDriveBackupNow]);

  const refreshState = useCallback(async () => {
    if (!tokenRef.current) return;
    const isInitialLoad = datasetRef.current === null;
    if (isInitialLoad) {
      setLoading(true);
    }
    try {
      const data = await performRawFetch<SimahadDataset>('/api/state');
      if (data && Array.isArray(data.users)) {
        data.users = deduplicateUsers(data.users);
      }
      datasetRef.current = data;
      setDataset(data);
    } finally {
      if (isInitialLoad) {
        setLoading(false);
      }
    }
  }, [performRawFetch]);

  // Mode Pemeliharaan: periksa status ringan secara berkala bagi pengguna selain Super Admin,
  // agar mereka langsung dialihkan ke halaman pemberitahuan dan kembali otomatis setelah selesai.
  const recheckMaintenance = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/public/maintenance', { cache: 'no-store' });
      if (!res.ok) return false;
      const data = (await res.json()) as { maintenance: PublicMaintenanceInfo | null };
      setPublicOverview((prev) => (prev ? { ...prev, maintenance: data.maintenance } : prev));
      setPublicMaintenance(data.maintenance?.active ? data.maintenance : null);
      setMaintenanceChecked(true);
      const activeUser = userRef.current;
      if (data.maintenance?.active) {
        if (activeUser && !canAccessDuringMaintenance(activeUser.role)) {
          setMaintenanceBlock(data.maintenance);
        }
        return false;
      }
      const wasBlocked = maintenanceBlockRef.current !== null;
      setMaintenanceBlock(null);
      if (wasBlocked && tokenRef.current) {
        void refreshState().catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }, [refreshState]);

  const publicMaintenanceActive = Boolean(publicMaintenance?.active || publicOverview?.maintenance?.active);
  useEffect(() => {
    if (user && canAccessDuringMaintenance(user.role)) {
      setMaintenanceBlock(null);
      return;
    }
    // Pengunjung yang belum masuk juga ikut diperiksa, agar halaman pemberitahuan muncul/hilang otomatis.
    const intervalMs = maintenanceBlock || publicMaintenanceActive ? 30_000 : 60_000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void recheckMaintenance();
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [user, maintenanceBlock, publicMaintenanceActive, recheckMaintenance]);

  // Restore active session seamlessly on page reload via server HttpOnly cookie,
  // with automatic Firebase Auth token exchange fallback for serverless/cold-start restarts.
  useEffect(() => {
    let cancelled = false;
    const startVersion = manualAuthVersionRef.current;

    const waitForFirebaseUser = () =>
      new Promise<import('firebase/auth').User | null>((resolve) => {
        if (auth.currentUser) {
          resolve(auth.currentUser);
          return;
        }
        let settled = false;
        const finish = (fbUser: import('firebase/auth').User | null) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          unsubscribe();
          resolve(fbUser);
        };
        const timer = window.setTimeout(() => finish(auth.currentUser), 2000);
        const unsubscribe = onAuthStateChanged(
          auth,
          (fbUser) => finish(fbUser),
          () => finish(null)
        );
      });

    (async () => {
      try {
        // 1. Primary path: verify server-set HttpOnly session cookie
        const meRes = await fetch('/api/auth/me', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'SIMAHAD-SPA' },
        });
        if (meRes.ok) {
          const data = (await meRes.json()) as {
            user: UserAccount;
            authMode: 'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV';
            token?: string;
          };
          if (!cancelled && manualAuthVersionRef.current === startVersion && data?.user) {
            if (data.token) {
              tokenRef.current = data.token;
            }
            userRef.current = data.user;
            setUser(data.user);
            setAuthMode(data.authMode || 'BOOTSTRAP_DEV');
            await refreshState().catch(() => {});
            return;
          }
        }

        // 2. Cold-start fallback: if container rotated its ephemeral session secret,
        // re-establish server session seamlessly from active Firebase Auth user.
        if (cancelled || manualAuthVersionRef.current !== startVersion) return;
        const fbUser = await waitForFirebaseUser();
        if (
          cancelled ||
          manualAuthVersionRef.current !== startVersion ||
          !fbUser ||
          !fbUser.email ||
          fbUser.email.toLowerCase().endsWith('.simahad.internal')
        ) {
          return;
        }

        const idToken = await fbUser.getIdToken(true);
        if (!idToken || cancelled || manualAuthVersionRef.current !== startVersion) return;

        const exRes = await fetch('/api/auth/firebase-exchange', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'SIMAHAD-SPA',
          },
          body: JSON.stringify({ idToken }),
        });
        if (exRes.ok) {
          const data = (await exRes.json()) as {
            token: string;
            user: UserAccount;
            authMode: 'FIREBASE_GOOGLE';
          };
          if (!cancelled && manualAuthVersionRef.current === startVersion && data?.user && data?.token) {
            tokenRef.current = data.token;
            userRef.current = data.user;
            setUser(data.user);
            setAuthMode(data.authMode);
            await refreshState().catch(() => {});
          }
        }
      } catch {
        // Unauthenticated visitor — keep logged out cleanly
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshState]);

  const syncInstitutionToFirestore = useCallback(async (inst: InstitutionSettings) => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) return;
    const path = 'institutionSettings/main';
    try {
      await setDoc(doc(db, 'institutionSettings', 'main'), {
        ...buildFirestoreInstitutionPayload(inst),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      // Admin Operator may update mahadProfiles/main even when institutionSettings/main is Super Admin-only
      if (!inst.mahadProfile) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }
    if (inst.mahadProfile) {
      const profilePath = 'mahadProfiles/main';
      try {
        await setDoc(doc(db, 'mahadProfiles', 'main'), {
          ...buildFirestoreMahadProfilePayload(inst.mahadProfile),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, profilePath);
      }
    }
  }, []);

  const bootstrapSuperAdmin = useCallback(
    async (fullName: string, password: string): Promise<UserAccount> => {
      const data = await performRawFetch<{
        token: string;
        user: UserAccount;
        authMode: 'BOOTSTRAP_DEV';
        firebaseAuthEmail?: string;
      }>('/api/auth/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ fullName, password }),
      });
      manualAuthVersionRef.current += 1;
      tokenRef.current = data.token;
      userRef.current = data.user;
      setUser(data.user);
      setAuthMode(data.authMode);
      setAuthLoading(false);
      if (data.firebaseAuthEmail && !auth.currentUser) {
        try {
          await signInWithEmailAndPassword(auth, data.firebaseAuthEmail, password);
        } catch {
          // Non-fatal background Firebase session sync
        }
      }
      await refreshState();
      await refreshPublicOverview();
      pushToast('success', 'Inisialisasi Super Admin berhasil. Selamat datang di SIMA’HAD.');
      return data.user;
    },
    [performRawFetch, pushToast, refreshPublicOverview, refreshState]
  );

  const loginWithCredentials = useCallback(
    async (identifier: string, password: string): Promise<UserAccount> => {
      const data = await performRawFetch<{
        token: string;
        user: UserAccount;
        authMode: 'BOOTSTRAP_DEV';
        firebaseAuthEmail?: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      manualAuthVersionRef.current += 1;
      tokenRef.current = data.token;
      userRef.current = data.user;
      setUser(data.user);
      setAuthMode(data.authMode);
      setAuthLoading(false);
      if (data.firebaseAuthEmail && !auth.currentUser) {
        try {
          await signInWithEmailAndPassword(auth, data.firebaseAuthEmail, password);
        } catch {
          // Non-fatal background Firebase session sync
        }
      }
      await refreshState();
      pushToast('success', `Berhasil masuk sebagai ${data.user.fullName} (${data.user.roleLabel}).`);
      return data.user;
    },
    [performRawFetch, pushToast, refreshState]
  );

  const loginWithDemoAccount = useCallback(
    async (userId: string): Promise<UserAccount> => {
      const data = await performRawFetch<{ token: string; user: UserAccount; authMode: 'BOOTSTRAP_DEV' }>(
        '/api/auth/demo-login',
        {
          method: 'POST',
          body: JSON.stringify({ userId }),
        }
      );
      manualAuthVersionRef.current += 1;
      tokenRef.current = data.token;
      userRef.current = data.user;
      setUser(data.user);
      setAuthMode(data.authMode);
      setAuthLoading(false);
      await refreshState();
      pushToast('success', `Mode simulasi aktif: ${data.user.fullName} (${data.user.roleLabel}).`);
      return data.user;
    },
    [performRawFetch, pushToast, refreshState]
  );

  const loginWithFirebaseGoogle = useCallback(async (): Promise<UserAccount> => {
    const { user: fbUser, idToken } = await signInWithGoogleAccount();
    const data = await performRawFetch<{ token: string; user: UserAccount; authMode: 'FIREBASE_GOOGLE' }>(
      '/api/auth/firebase-exchange',
      {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      }
    );
    manualAuthVersionRef.current += 1;
    tokenRef.current = data.token;
    userRef.current = data.user;
    setUser(data.user);
    setAuthMode(data.authMode);
    setAuthLoading(false);

    // Ensure owner profile doc exists or updates cleanly in Cloud Firestore when authenticated via Google
    if (fbUser.emailVerified) {
      try {
        const userDocRef = doc(db, 'users', fbUser.uid);
        const existingSnap = await getDoc(userDocRef);
        const nowIso = new Date().toISOString();
        if (existingSnap.exists()) {
          await updateDoc(userDocRef, {
            fullName: data.user.fullName.slice(0, 150),
            lastLoginAt: nowIso,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(
            userDocRef,
            {
              uid: fbUser.uid,
              fullName: data.user.fullName.slice(0, 150),
              role: data.user.role,
              roleLabel: data.user.roleLabel.slice(0, 80),
              status: 'ACTIVE',
              lastLoginAt: nowIso,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: false }
          );
        }
      } catch {
        // Non-fatal background sync guard
      }
    }

    await refreshState();
    const existingDriveToken = getDriveAccessToken();
    if (data.user.role === 'SUPER_ADMIN' && existingDriveToken && driveAutoEnabledRef.current) {
      scheduleAutoDriveBackup(2500);
      pushToast(
        'success',
        `Autentikasi Google berhasil (${data.user.roleLabel}). Pencadangan otomatis Firebase Cloud & Google Drive aktif.`
      );
    } else {
      pushToast('success', `Berhasil masuk dengan Google sebagai ${data.user.fullName} (${data.user.roleLabel}).`);
    }
    return data.user;
  }, [performRawFetch, pushToast, refreshState, scheduleAutoDriveBackup]);

  const logout = useCallback(async () => {
    manualAuthVersionRef.current += 1;
    if (autoDriveTimerRef.current !== null) {
      window.clearTimeout(autoDriveTimerRef.current);
      autoDriveTimerRef.current = null;
    }
    try {
      await performRawFetch('/api/auth/logout', { method: 'POST' });
      if (auth.currentUser) {
        await firebaseSignOut(auth);
      }
    } catch {
      // always clear local session state
    } finally {
      setDriveAccessToken(null);
      tokenRef.current = null;
      userRef.current = null;
      datasetRef.current = null;
      setUser(null);
      setAuthMode(null);
      setAuthLoading(false);
      setDataset(null);
      setDriveBackup((prev) => ({
        ...prev,
        connected: false,
        connectedEmail: null,
        syncing: false,
        lastError: null,
      }));
      pushToast('info', 'Anda telah keluar dari sesi SIMA’HAD.');
    }
  }, [performRawFetch, pushToast]);

  const updateCurrentUser = useCallback((nextUser: UserAccount) => {
    userRef.current = nextUser;
    setUser(nextUser);
  }, []);

  const value = useMemo<SimahadContextValue>(
    () => ({
      user,
      authMode,
      authLoading,
      dataset,
      loading,
      publicOverview,
      maintenanceBlock,
      publicMaintenance,
      maintenanceChecked,
      recheckMaintenance,
      toasts,
      driveBackup,
      pushToast,
      dismissToast,
      refreshState,
      refreshPublicOverview,
      apiFetch,
      loginWithCredentials,
      loginWithDemoAccount,
      bootstrapSuperAdmin,
      loginWithFirebaseGoogle,
      connectGoogleDriveBackup,
      triggerGoogleDriveBackupNow,
      setDriveAutoBackupEnabled,
      logout,
      updateCurrentUser,
      syncInstitutionToFirestore,
    }),
    [
      maintenanceBlock,
      publicMaintenance,
      maintenanceChecked,
      recheckMaintenance,
      user,
      authMode,
      authLoading,
      dataset,
      loading,
      publicOverview,
      toasts,
      driveBackup,
      pushToast,
      dismissToast,
      refreshState,
      refreshPublicOverview,
      apiFetch,
      loginWithCredentials,
      loginWithDemoAccount,
      bootstrapSuperAdmin,
      loginWithFirebaseGoogle,
      connectGoogleDriveBackup,
      triggerGoogleDriveBackupNow,
      setDriveAutoBackupEnabled,
      logout,
      updateCurrentUser,
      syncInstitutionToFirestore,
    ]
  );

  return <SimahadContext.Provider value={value}>{children}</SimahadContext.Provider>;
}

export function useSimahad() {
  const ctx = useContext(SimahadContext);
  if (!ctx) throw new Error('useSimahad harus digunakan di dalam SimahadProvider.');
  return ctx;
}
