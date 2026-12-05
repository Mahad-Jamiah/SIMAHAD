import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type { InstitutionSettings, SimahadDataset, UserAccount } from '../types/simahad';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface SimahadContextValue {
  user: UserAccount | null;
  authMode: 'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV' | null;
  dataset: SimahadDataset | null;
  loading: boolean;
  publicOverview: {
    institution: InstitutionSettings;
    publicAnnouncements: SimahadDataset['announcements'];
    faculties?: SimahadDataset['faculties'];
    studyPrograms?: SimahadDataset['studyPrograms'];
    bootstrapRequired: boolean;
    demoSeeded: boolean;
    isProduction?: boolean;
  } | null;
  toasts: ToastItem[];
  pushToast: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
  refreshState: () => Promise<void>;
  refreshPublicOverview: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  loginWithCredentials: (identifier: string, password: string) => Promise<UserAccount>;
  loginWithDemoAccount: (userId: string) => Promise<UserAccount>;
  bootstrapSuperAdmin: (fullName: string, password: string) => Promise<UserAccount>;
  loginWithFirebaseGoogle: () => Promise<UserAccount>;
  logout: () => Promise<void>;
  updateCurrentUser: (nextUser: UserAccount) => void;
  syncInstitutionToFirestore: (inst: InstitutionSettings) => Promise<void>;
}

const SimahadContext = createContext<SimahadContextValue | null>(null);

export function SimahadProvider({ children }: { children: React.ReactNode }) {
  // Security rule: keep Bearer session token strictly in React memory (NEVER localStorage/sessionStorage)
  const tokenRef = useRef<string | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authMode, setAuthMode] = useState<'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV' | null>(null);
  const [dataset, setDataset] = useState<SimahadDataset | null>(null);
  const [loading, setLoading] = useState(false);
  const [publicOverview, setPublicOverview] = useState<SimahadContextValue['publicOverview']>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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
        if (data?.institution && (!data.institution.logoDataUrl || !data.institution.heroBannerDataUrl)) {
          try {
            const snap = await getDoc(doc(db, 'institutionSettings', 'main'));
            if (snap.exists()) {
              const cloud = snap.data() as Record<string, unknown>;
              const safeImg = /^data:image\/(png|jpeg|jpg|webp);base64,/;
              if (!data.institution.logoDataUrl && typeof cloud.logoDataUrl === 'string' && safeImg.test(cloud.logoDataUrl)) {
                data.institution.logoDataUrl = cloud.logoDataUrl;
              }
              if (
                !data.institution.heroBannerDataUrl &&
                typeof cloud.heroBannerDataUrl === 'string' &&
                safeImg.test(cloud.heroBannerDataUrl)
              ) {
                data.institution.heroBannerDataUrl = cloud.heroBannerDataUrl;
              }
            }
          } catch {
            // non-fatal cloud media fallback
          }
        }
        setPublicOverview(data);
      }
    } catch {
      // handled gracefully in UI
    }
  }, []);

  useEffect(() => {
    void refreshPublicOverview();
  }, [refreshPublicOverview]);

  const apiFetch = useCallback(async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
    const headers = new Headers(options.headers);
    if (!headers.has('Content-Type') && options.body) {
      headers.set('Content-Type', 'application/json');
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
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Permintaan gagal (${res.status})`);
    }
    return data as T;
  }, []);

  const refreshState = useCallback(async () => {
    if (!tokenRef.current) return;
    setLoading(true);
    try {
      const data = await apiFetch<SimahadDataset>('/api/state');
      setDataset(data);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  const syncInstitutionToFirestore = useCallback(async (inst: InstitutionSettings) => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) return;
    const path = 'institutionSettings/main';
    try {
      const safeLogo =
        inst.logoDataUrl && inst.logoDataUrl.length <= 300000 ? inst.logoDataUrl : '';
      const safeHero =
        inst.heroBannerDataUrl && inst.heroBannerDataUrl.length <= 750000 ? inst.heroBannerDataUrl : '';
      await setDoc(doc(db, 'institutionSettings', 'main'), {
        appName: inst.appName.slice(0, 60),
        fullName: inst.fullName.slice(0, 200),
        unitName: inst.unitName.slice(0, 150),
        parentInstitution: inst.parentInstitution.slice(0, 150),
        tagline: (inst.tagline || '').slice(0, 200),
        leaderName: (inst.leaderName || '').slice(0, 150),
        leaderTitle: (inst.leaderTitle || '').slice(0, 120),
        address: (inst.address || '').slice(0, 300),
        phone: (inst.phone || '').slice(0, 40),
        email: (inst.email || '').slice(0, 150),
        logoDataUrl: safeLogo,
        heroBannerDataUrl: safeHero,
        activeCoachingYear: (inst.activeCoachingYear || '').slice(0, 40),
        activePeriod: (inst.activePeriod || '').slice(0, 60),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }, []);

  const bootstrapSuperAdmin = useCallback(
    async (fullName: string, password: string): Promise<UserAccount> => {
      const data = await apiFetch<{
        token: string;
        user: UserAccount;
        authMode: 'BOOTSTRAP_DEV';
        firebaseAuthEmail?: string;
      }>('/api/auth/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ fullName, password }),
      });
      tokenRef.current = data.token;
      setUser(data.user);
      setAuthMode(data.authMode);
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
    [apiFetch, pushToast, refreshPublicOverview, refreshState]
  );

  const loginWithCredentials = useCallback(
    async (identifier: string, password: string): Promise<UserAccount> => {
      const data = await apiFetch<{
        token: string;
        user: UserAccount;
        authMode: 'BOOTSTRAP_DEV';
        firebaseAuthEmail?: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      tokenRef.current = data.token;
      setUser(data.user);
      setAuthMode(data.authMode);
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
    [apiFetch, pushToast, refreshState]
  );

  const loginWithDemoAccount = useCallback(
    async (userId: string): Promise<UserAccount> => {
      const data = await apiFetch<{ token: string; user: UserAccount; authMode: 'BOOTSTRAP_DEV' }>(
        '/api/auth/demo-login',
        {
          method: 'POST',
          body: JSON.stringify({ userId }),
        }
      );
      tokenRef.current = data.token;
      setUser(data.user);
      setAuthMode(data.authMode);
      await refreshState();
      pushToast('success', `Mode simulasi aktif: ${data.user.fullName} (${data.user.roleLabel}).`);
      return data.user;
    },
    [apiFetch, pushToast, refreshState]
  );

  const loginWithFirebaseGoogle = useCallback(async (): Promise<UserAccount> => {
    const result = await signInWithPopup(auth, googleProvider);
    const fbUser = result.user;
    const idToken = await fbUser.getIdToken();
    const data = await apiFetch<{ token: string; user: UserAccount; authMode: 'FIREBASE_GOOGLE' }>(
      '/api/auth/firebase-exchange',
      {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      }
    );
    tokenRef.current = data.token;
    setUser(data.user);
    setAuthMode(data.authMode);

    // Ensure owner profile doc exists in Cloud Firestore when authenticated via Google
    if (fbUser.emailVerified) {
      try {
        await setDoc(
          doc(db, 'users', fbUser.uid),
          {
            uid: fbUser.uid,
            fullName: data.user.fullName.slice(0, 150),
            role: data.user.role,
            roleLabel: data.user.roleLabel.slice(0, 80),
            status: 'ACTIVE',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: false }
        );
      } catch {
        // Document may already exist; ignore duplicate create safely
      }
    }

    await refreshState();
    pushToast('success', `Autentikasi Firebase berhasil (${data.user.roleLabel}).`);
    return data.user;
  }, [apiFetch, pushToast, refreshState]);

  const logout = useCallback(async () => {
    try {
      if (tokenRef.current) {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      }
      if (auth.currentUser) {
        await firebaseSignOut(auth);
      }
    } catch {
      // always clear local session state
    } finally {
      tokenRef.current = null;
      setUser(null);
      setAuthMode(null);
      setDataset(null);
      pushToast('info', 'Anda telah keluar dari sesi SIMA’HAD.');
    }
  }, [apiFetch, pushToast]);

  const updateCurrentUser = useCallback((nextUser: UserAccount) => {
    setUser(nextUser);
  }, []);

  const value = useMemo<SimahadContextValue>(
    () => ({
      user,
      authMode,
      dataset,
      loading,
      publicOverview,
      toasts,
      pushToast,
      dismissToast,
      refreshState,
      refreshPublicOverview,
      apiFetch,
      loginWithCredentials,
      loginWithDemoAccount,
      bootstrapSuperAdmin,
      loginWithFirebaseGoogle,
      logout,
      updateCurrentUser,
      syncInstitutionToFirestore,
    }),
    [
      user,
      authMode,
      dataset,
      loading,
      publicOverview,
      toasts,
      pushToast,
      dismissToast,
      refreshState,
      refreshPublicOverview,
      apiFetch,
      loginWithCredentials,
      loginWithDemoAccount,
      bootstrapSuperAdmin,
      loginWithFirebaseGoogle,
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
