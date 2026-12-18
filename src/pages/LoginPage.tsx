import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  Phone,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { InstitutionLogo, PasswordInput } from '../components/UiPrimitives';
import { UIN_KENDARI_FACULTIES, UIN_KENDARI_STUDY_PROGRAMS } from '../lib/uinKendariAcademics';

interface DemoDirectoryItem {
  portal: string;
  userId: string;
  role: string;
  label: string;
  fullName: string;
  scope: string;
  identifier: string;
  altIdentifier?: string;
}

type AuthViewMode = 'LOGIN' | 'REGISTER' | 'FORGOT';

const ROLE_FILTERS = [
  { id: 'ALL', label: 'Semua' },
  { id: 'PIMPINAN', label: 'Pimpinan' },
  { id: 'PENGASUH', label: 'Pengasuh' },
  { id: 'MUDABBIR', label: 'Mudabbir' },
  { id: 'MAHASANTRI', label: 'Mahasantri' },
  { id: 'ALUMNI', label: 'Alumni' },
  { id: 'ADMIN', label: 'Admin' },
] as const;

export default function LoginPage() {
  const navigate = useNavigate();
  const {
    user,
    publicOverview,
    loginWithCredentials,
    loginWithDemoAccount,
    bootstrapSuperAdmin,
    loginWithFirebaseGoogle,
    pushToast,
  } = useSimahad();

  const [authModeView, setAuthModeView] = useState<AuthViewMode>('LOGIN');
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [simulationEnabled, setSimulationEnabled] = useState(false);
  const [showBootstrapForm, setShowBootstrapForm] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoDirectoryItem[]>([]);
  const [demoFilter, setDemoFilter] = useState<string>('ALL');

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [bootstrapName, setBootstrapName] = useState('Administrator Utama SIMA’HAD');
  const [bootstrapPass, setBootstrapPass] = useState('');
  const [bootstrapConfirm, setBootstrapConfirm] = useState('');

  // Registration form state
  const [regForm, setRegForm] = useState({
    requestedRole: 'MAHASANTRI' as 'MAHASANTRI' | 'MUDABBIR' | 'PENGASUH' | 'PIMPINAN',
    fullName: '',
    nim: '',
    nip: '',
    email: '',
    phone: '',
    gender: 'PUTRA' as 'PUTRA' | 'PUTRI',
    facultyId: 'fac_ftik',
    studyProgramId: 'prodi_pai',
    kipStatus: '' as '' | 'AKTIF_KIP' | 'NON_KIP',
    password: '',
    confirmPassword: '',
    note: '',
  });
  const [regSuccess, setRegSuccess] = useState<{ ticketCode: string; message: string } | null>(null);

  // Forgot password form state
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotReason, setForgotReason] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState<{ ticketCode: string; message: string } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [loadingDemoId, setLoadingDemoId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const filteredDemos = useMemo(
    () => (demoFilter === 'ALL' ? demoAccounts : demoAccounts.filter((acc) => acc.portal === demoFilter)),
    [demoAccounts, demoFilter]
  );

  const faculties = useMemo(
    () => (publicOverview?.faculties && publicOverview.faculties.length > 0 ? publicOverview.faculties : UIN_KENDARI_FACULTIES),
    [publicOverview?.faculties]
  );

  const allStudyPrograms = useMemo(
    () =>
      publicOverview?.studyPrograms && publicOverview.studyPrograms.length > 0
        ? publicOverview.studyPrograms
        : UIN_KENDARI_STUDY_PROGRAMS,
    [publicOverview?.studyPrograms]
  );

  const studyPrograms = useMemo(
    () => allStudyPrograms.filter((p) => p.facultyId === regForm.facultyId),
    [allStudyPrograms, regForm.facultyId]
  );

  useEffect(() => {
    if (user) {
      if (user.role === 'MAHASANTRI' && user.requiresProfileOnboarding) {
        navigate('/app/lengkapi-profil', { replace: true });
      } else {
        navigate('/app', { replace: true });
      }
    }
  }, [user, navigate]);

  useEffect(() => {
    fetch('/api/auth/bootstrap-status')
      .then((r) => r.json())
      .then((data) => {
        setBootstrapRequired(Boolean(data.bootstrapRequired));
        setSimulationEnabled(Boolean(data.simulationEnabled));
        if (Array.isArray(data.demoAccountsDirectory)) setDemoAccounts(data.demoAccountsDirectory);
      })
      .catch(() => {});
  }, []);

  function switchView(next: AuthViewMode) {
    setAuthModeView(next);
    setShowBootstrapForm(false);
    setError('');
  }

  async function handleBootstrap(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (bootstrapPass.length < 8) {
      setError('Kata sandi Super Admin minimal 8 karakter.');
      return;
    }
    if (bootstrapPass !== bootstrapConfirm) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      await bootstrapSuperAdmin(bootstrapName, bootstrapPass);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal inisialisasi Super Admin.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !password) {
      setError('NIM/Email dan kata sandi wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithCredentials(identifier.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setRegSuccess(null);

    if (regForm.fullName.trim().length < 3) {
      setError('Nama lengkap minimal 3 karakter.');
      return;
    }
    const registerUsesNim = regForm.requestedRole === 'MAHASANTRI' || regForm.requestedRole === 'MUDABBIR';
    if (registerUsesNim && regForm.nim.trim().length < 6) {
      setError('NIM wajib diisi (minimal 6 karakter) untuk pendaftar Mahasantri atau Mudabbir/Mudabbirah.');
      return;
    }
    if (regForm.requestedRole === 'PIMPINAN' && regForm.nip.replace(/[^0-9]/g, '').length < 8) {
      setError('NIP wajib diisi (minimal 8 digit angka) untuk pendaftaran akun Pimpinan.');
      return;
    }
    if (regForm.requestedRole === 'MAHASANTRI' && !regForm.kipStatus) {
      setError('Pilih status beasiswa: Penerima KIP Kuliah atau Non KIP.');
      return;
    }
    if (regForm.password.length < 8) {
      setError('Kata sandi minimal 8 karakter.');
      return;
    }
    if (regForm.password !== regForm.confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestedRole: regForm.requestedRole,
          fullName: regForm.fullName.trim(),
          nim: registerUsesNim ? regForm.nim.trim() : undefined,
          nip: !registerUsesNim ? regForm.nip.trim() : undefined,
          email: regForm.email.trim(),
          phone: regForm.phone.trim(),
          gender: regForm.gender,
          facultyId: regForm.requestedRole === 'MAHASANTRI' ? regForm.facultyId : undefined,
          studyProgramId:
            regForm.requestedRole === 'MAHASANTRI'
              ? regForm.studyProgramId || studyPrograms[0]?.id
              : undefined,
          kipStatus: regForm.requestedRole === 'MAHASANTRI' ? regForm.kipStatus : undefined,
          password: regForm.password,
          note: regForm.note.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengirim permohonan pendaftaran akun.');
      }
      setRegSuccess({ ticketCode: data.ticketCode, message: data.message });
      setRegForm({
        requestedRole: 'MAHASANTRI',
        fullName: '',
        nim: '',
        nip: '',
        email: '',
        phone: '',
        gender: 'PUTRA',
        facultyId: 'fac_ftik',
        studyProgramId: 'prodi_pai',
        kipStatus: '',
        password: '',
        confirmPassword: '',
        note: '',
      });
      pushToast('success', 'Pendaftaran akun terkirim ke antrean verifikasi Administrator.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran akun.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setForgotSuccess(null);

    if (forgotIdentifier.trim().length < 4) {
      setError('Masukkan NIM atau alamat Email terdaftar Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: forgotIdentifier.trim(),
          contactPhone: forgotPhone.trim(),
          reason: forgotReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengirim permohonan reset kata sandi.');
      }
      setForgotSuccess({ ticketCode: data.ticketCode, message: data.message });
      setForgotIdentifier('');
      setForgotPhone('');
      setForgotReason('');
      pushToast('success', 'Permohonan reset kata sandi berhasil dikirim ke Administrator.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim permohonan reset kata sandi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin(acc: DemoDirectoryItem) {
    setError('');
    setLoadingDemoId(acc.userId);
    try {
      await loginWithDemoAccount(acc.userId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk ke akun simulasi.';
      setError(msg);
      pushToast('error', msg);
    } finally {
      setLoadingDemoId(null);
    }
  }

  async function handleGoogleLogin() {
    setError('');
    setSubmitting(true);
    try {
      await loginWithFirebaseGoogle();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      let msg = raw || 'Gagal autentikasi Google Firebase.';
      if (raw.includes('auth/unauthorized-domain')) {
        msg =
          'Domain ini belum terdaftar di Firebase Auth untuk Login Google. Anda tetap dapat masuk secara manual menggunakan NIP / NIM / Email dan kata sandi.';
      } else if (raw.includes('auth/popup-blocked')) {
        msg =
          'Jendela popup Login Google diblokir oleh browser. Izinkan popup atau masuk secara manual menggunakan NIP / NIM / Email dan kata sandi.';
      } else if (raw.includes('auth/popup-closed-by-user')) {
        msg = 'Login Google dibatalkan sebelum selesai. Silakan coba lagi atau masuk secara manual.';
      } else if (raw.includes('auth/account-exists-with-different-credential') || raw.includes('auth/user-token-expired')) {
        msg = 'Sesi Google perlu disegarkan. Silakan klik "Masuk dengan Google" sekali lagi atau masuk menggunakan email & kata sandi.';
      }
      setError(msg);
      pushToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  }

  const inst = publicOverview?.institution;
  const heroSrc = (inst?.heroBannerDataUrl || '').trim() || null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Panel kiri: foto lembaga dengan sapaan singkat */}
      <div className="relative lg:w-5/12 overflow-hidden bg-[#093F69] text-white">
        {heroSrc && (
          <img
            src={heroSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-[#093F69]/80" aria-hidden="true" />
        <div className="relative h-full p-8 lg:p-12 flex flex-col justify-between gap-8 lg:gap-10">
          <Link to="/" className="inline-flex items-center gap-2 text-xs font-medium text-sky-100/90 hover:text-white w-fit">
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Beranda
          </Link>

          <div className="space-y-4">
            <InstitutionLogo logoDataUrl={inst?.logoDataUrl} size="lg" />
            <h1 className="font-display text-3xl font-bold leading-tight">Assalamu’alaikum.</h1>
            <p className="text-sm text-sky-100/90 leading-relaxed max-w-sm">
              Silakan masuk ke {inst?.appName || 'SIMA’HAD'} dengan akun yang sudah terdaftar.
            </p>
          </div>

          <p className="text-xs font-semibold text-[#F4D654]">
            {inst?.unitName || 'UPT. Ma’had Al-Jami’ah'} · {inst?.parentInstitution || 'Universitas Islam Negeri Kendari'}
          </p>
        </div>
      </div>

      {/* Right Panel: Auth Tabs (Masuk | Daftar Akun | Lupa Sandi) + Simulation Tester */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-10">
        <div className="w-full max-w-lg space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Mode Navigation Bar */}
            <div
              role="tablist"
              aria-label="Menu Autentikasi SIMA’HAD"
              className="grid grid-cols-3 border-b border-slate-200 bg-[#F8FAFC]"
            >
              {[
                { key: 'LOGIN' as const, label: 'Masuk', icon: LogIn },
                { key: 'REGISTER' as const, label: 'Daftar Akun', icon: UserPlus },
                { key: 'FORGOT' as const, label: 'Lupa Sandi', icon: KeyRound },
              ].map((item) => {
                const Icon = item.icon;
                const active = authModeView === item.key && !showBootstrapForm;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchView(item.key)}
                    className={`flex items-center justify-center gap-1.5 py-3 px-2 text-xs font-semibold border-b-2 ${
                      active
                        ? 'bg-white text-[#005F99] border-[#005F99]'
                        : 'text-[#64748B] border-transparent hover:text-[#093F69]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-6 sm:p-7 space-y-5">
              {publicOverview?.maintenance?.active && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2"
                >
                  <Wrench className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Mode Pemeliharaan:</strong> {publicOverview.maintenance.message} Selama pemeliharaan, login,
                    pendaftaran akun, dan permohonan lupa sandi ditutup sementara (kecuali Super Admin).
                  </span>
                </div>
              )}
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626] flex items-start gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* VIEW 1: LOGIN & BOOTSTRAP */}
              {authModeView === 'LOGIN' && (
                <>
                  {showBootstrapForm && (
                    <div className="space-y-1">
                      <h2 className="text-xl font-bold text-[#093F69]">Inisialisasi Sandi Super Admin Pertama</h2>
                      <p className="text-xs text-[#64748B] leading-relaxed">
                        Tetapkan kata sandi awal yang kuat (min. 8 karakter) untuk mengaktifkan login manual lokal.
                      </p>
                    </div>
                  )}

                  {/* Firebase Google Auth Button */}
                  <button
                    type="button"
                    disabled={submitting || loadingDemoId !== null}
                    onClick={handleGoogleLogin}
                    className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-[#1E293B] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                    </svg>
                    <span>Masuk dengan Google</span>
                  </button>

                  <div className="relative flex items-center">
                    <div className="flex-1 border-t border-slate-200" />
                    <span className="px-3 text-xs text-[#64748B]">
                      {showBootstrapForm ? 'inisialisasi sandi Super Admin' : 'atau NIP / No. Identitas / NIM / Email'}
                    </span>
                    <div className="flex-1 border-t border-slate-200" />
                  </div>

                  {showBootstrapForm ? (
                    <form onSubmit={handleBootstrap} className="space-y-4">
                      <div>
                        <label htmlFor="bs-email" className="block text-xs font-medium text-[#1E293B] mb-1">
                          Akun Super Admin Utama
                        </label>
                        <input
                          id="bs-email"
                          type="text"
                          value=""
                          placeholder="Dikonfigurasi di server (akun Super Admin utama)"
                          disabled
                          className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-lg text-[#64748B]"
                        />
                      </div>
                      <div>
                        <label htmlFor="bs-name" className="block text-xs font-medium text-[#1E293B] mb-1">
                          Nama Lengkap Super Admin
                        </label>
                        <input
                          id="bs-name"
                          type="text"
                          required
                          value={bootstrapName}
                          onChange={(e) => setBootstrapName(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#005F99]/20 focus:border-[#005F99]"
                        />
                      </div>
                      <div>
                        <label htmlFor="bs-pass" className="block text-xs font-medium text-[#1E293B] mb-1">
                          Tetapkan Kata Sandi (Min. 8 Karakter)
                        </label>
                        <PasswordInput
                          id="bs-pass"
                          required
                          minLength={8}
                          value={bootstrapPass}
                          onChange={(e) => setBootstrapPass(e.target.value)}
                          placeholder="Masukkan kata sandi pilihan Anda"
                          inputClassName="text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="bs-confirm" className="block text-xs font-medium text-[#1E293B] mb-1">
                          Konfirmasi Kata Sandi
                        </label>
                        <PasswordInput
                          id="bs-confirm"
                          required
                          minLength={8}
                          value={bootstrapConfirm}
                          onChange={(e) => setBootstrapConfirm(e.target.value)}
                          placeholder="Ulangi kata sandi"
                          inputClassName="text-sm"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowBootstrapForm(false)}
                          className="px-4 py-2.5 text-xs font-medium text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          <KeyRound className="w-4 h-4" />
                          <span>{submitting ? 'Memproses...' : 'Kunci Inisialisasi & Masuk'}</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleLogin} className="space-y-4">
                      <div>
                        <label htmlFor="login-identifier" className="block text-xs font-medium text-[#1E293B] mb-1">
                          NIP / Nomor Identitas / NIM / Email
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                          <input
                            id="login-identifier"
                            type="text"
                            required
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            placeholder="Masukkan NIP, No. Identitas, NIM, atau Email"
                            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#005F99]/20 focus:border-[#005F99]"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="login-password" className="block text-xs font-medium text-[#1E293B] mb-1">
                          Kata Sandi
                        </label>
                        <PasswordInput
                          id="login-password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          leadingIcon={<Lock className="w-4 h-4" />}
                          inputClassName="text-sm"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submitting || loadingDemoId !== null}
                        className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] transition-colors disabled:opacity-50"
                      >
                        {submitting ? 'Memverifikasi...' : 'Masuk ke Dashboard'}
                      </button>

                      {bootstrapRequired && (
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#64748B]">Belum mengatur kata sandi Super Admin lokal?</span>
                          <button
                            type="button"
                            onClick={() => setShowBootstrapForm(true)}
                            className="font-semibold text-[#0075BA] hover:underline whitespace-nowrap"
                          >
                            Atur Sandi Awal
                          </button>
                        </div>
                      )}
                    </form>
                  )}
                </>
              )}

              {/* VIEW 2: DAFTAR AKUN (MASUK ANTREAN VERIFIKASI ADMIN) */}
              {authModeView === 'REGISTER' && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold text-[#093F69]">Daftar Akun SIMA’HAD</h2>
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      Lengkapi formulir pendaftaran di bawah ini. Pengajuan Anda otomatis masuk ke akun Administrator UPT. Ma’had untuk diverifikasi sebelum aktif.
                    </p>
                  </div>

                  {regSuccess && (
                    <div
                      role="status"
                      className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1.5"
                    >
                      <div className="flex items-center gap-2 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-[#1A9343] shrink-0" />
                        <span>Pendaftaran Terkirim · Kode Tiket {regSuccess.ticketCode}</span>
                      </div>
                      <p className="leading-relaxed">{regSuccess.message}</p>
                    </div>
                  )}

                  <form onSubmit={handleRegister} className="space-y-3.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-role" className="block font-medium text-[#1E293B] mb-1">
                          Jenis Akun / Peran
                        </label>
                        <select
                          id="reg-role"
                          value={regForm.requestedRole}
                          onChange={(e) =>
                            setRegForm({
                              ...regForm,
                              requestedRole: e.target.value as 'MAHASANTRI' | 'MUDABBIR' | 'PENGASUH' | 'PIMPINAN',
                            })
                          }
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                        >
                          <option value="MAHASANTRI">Mahasantri</option>
                          <option value="MUDABBIR">Mudabbir / Mudabbirah</option>
                          <option value="PENGASUH">Musyrif / Musyrifah (Pengasuh)</option>
                          <option value="PIMPINAN">Pimpinan (Wajib NIP)</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="reg-gender" className="block font-medium text-[#1E293B] mb-1">
                          Gedung Ma’had / Gender
                        </label>
                        <select
                          id="reg-gender"
                          value={regForm.gender}
                          onChange={(e) =>
                            setRegForm({ ...regForm, gender: e.target.value as 'PUTRA' | 'PUTRI' })
                          }
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                        >
                          <option value="PUTRA">Putra (Ma’had Putra)</option>
                          <option value="PUTRI">Putri (Ma’had Putri)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-fullname" className="block font-medium text-[#1E293B] mb-1">
                        Nama Lengkap
                      </label>
                      <input
                        id="reg-fullname"
                        type="text"
                        required
                        minLength={3}
                        value={regForm.fullName}
                        onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                        placeholder="Masukkan nama lengkap sesuai KTM / KTP"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {regForm.requestedRole === 'MAHASANTRI' || regForm.requestedRole === 'MUDABBIR' ? (
                        <div>
                          <label htmlFor="reg-nim" className="block font-medium text-[#1E293B] mb-1">
                            NIM (Nomor Induk Mahasiswa)
                          </label>
                          <input
                            id="reg-nim"
                            type="text"
                            required
                            minLength={6}
                            value={regForm.nim}
                            onChange={(e) => setRegForm({ ...regForm, nim: e.target.value })}
                            placeholder="contoh: 2025010501"
                            className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                          />
                        </div>
                      ) : (
                        <div>
                          <label htmlFor="reg-nip" className="block font-medium text-[#1E293B] mb-1">
                            {regForm.requestedRole === 'PIMPINAN'
                              ? 'NIP (Wajib untuk Pimpinan)'
                              : 'NIP / ID Pembina (Opsional)'}
                          </label>
                          <input
                            id="reg-nip"
                            type="text"
                            required={regForm.requestedRole === 'PIMPINAN'}
                            minLength={regForm.requestedRole === 'PIMPINAN' ? 8 : undefined}
                            value={regForm.nip}
                            onChange={(e) => setRegForm({ ...regForm, nip: e.target.value })}
                            placeholder={
                              regForm.requestedRole === 'PIMPINAN'
                                ? 'contoh: 190001012000011001'
                                : 'NIP / kode pegawai'
                            }
                            className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                          />
                        </div>
                      )}

                      <div>
                        <label htmlFor="reg-phone" className="block font-medium text-[#1E293B] mb-1">
                          Nomor HP / WhatsApp Aktif
                        </label>
                        <input
                          id="reg-phone"
                          type="text"
                          required
                          minLength={8}
                          value={regForm.phone}
                          onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                          placeholder="contoh: 085241009988"
                          className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-email" className="block font-medium text-[#1E293B] mb-1">
                        Email Aktif
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={regForm.email}
                        onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                        placeholder="nama@uinkendari.ac.id atau email aktif Anda"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                      />
                    </div>

                    {regForm.requestedRole === 'MAHASANTRI' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="reg-faculty" className="block font-medium text-[#1E293B] mb-1">
                            Fakultas
                          </label>
                          <select
                            id="reg-faculty"
                            value={regForm.facultyId}
                            onChange={(e) => {
                              const nextFac = e.target.value;
                              const firstProdi = allStudyPrograms.find((p) => p.facultyId === nextFac);
                              setRegForm({
                                ...regForm,
                                facultyId: nextFac,
                                studyProgramId: firstProdi?.id || '',
                              });
                            }}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                          >
                            {faculties.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.code} — {f.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="reg-prodi" className="block font-medium text-[#1E293B] mb-1">
                            Program Studi
                          </label>
                          <select
                            id="reg-prodi"
                            value={regForm.studyProgramId}
                            onChange={(e) => setRegForm({ ...regForm, studyProgramId: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                          >
                            {studyPrograms.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.code})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label htmlFor="reg-kip" className="block font-medium text-[#1E293B] mb-1">
                            Status Beasiswa KIP Kuliah <span className="text-[#DC2626]">*</span>
                          </label>
                          <select
                            id="reg-kip"
                            required
                            value={regForm.kipStatus}
                            onChange={(e) =>
                              setRegForm({ ...regForm, kipStatus: e.target.value as '' | 'AKTIF_KIP' | 'NON_KIP' })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                          >
                            <option value="">-- Pilih Status Beasiswa --</option>
                            <option value="AKTIF_KIP">Penerima KIP Kuliah</option>
                            <option value="NON_KIP">Non KIP</option>
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-password" className="block font-medium text-[#1E293B] mb-1">
                          Kata Sandi (Min. 8 Karakter)
                        </label>
                        <PasswordInput
                          id="reg-password"
                          required
                          minLength={8}
                          value={regForm.password}
                          onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                          placeholder="Minimal 8 karakter"
                          inputClassName="text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-confirm" className="block font-medium text-[#1E293B] mb-1">
                          Konfirmasi Kata Sandi
                        </label>
                        <PasswordInput
                          id="reg-confirm"
                          required
                          minLength={8}
                          value={regForm.confirmPassword}
                          onChange={(e) => setRegForm({ ...regForm, confirmPassword: e.target.value })}
                          placeholder="Ulangi kata sandi"
                          inputClassName="text-xs"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] transition-colors disabled:opacity-50"
                    >
                      {submitting ? 'Mengirim Pendaftaran...' : 'Kirim Pendaftaran untuk Verifikasi Admin'}
                    </button>

                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => switchView('LOGIN')}
                        className="text-xs font-medium text-[#0075BA] hover:underline"
                      >
                        Sudah memiliki akun? Kembali ke halaman Masuk
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* VIEW 3: LUPA SANDI */}
              {authModeView === 'FORGOT' && (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold text-[#093F69]">Pemulihan Lupa Kata Sandi</h2>
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      Masukkan NIP, Nomor Identitas, NIM, atau Email akun SIMA’HAD Anda. Permohonan pemulihan akan diteruskan ke Administrator UPT. Ma’had untuk verifikasi identitas dan penerbitan sandi sementara.
                    </p>
                  </div>

                  {forgotSuccess && (
                    <div
                      role="status"
                      className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1.5"
                    >
                      <div className="flex items-center gap-2 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-[#1A9343] shrink-0" />
                        <span>Permohonan Tercatat · Kode Tiket {forgotSuccess.ticketCode}</span>
                      </div>
                      <p className="leading-relaxed">{forgotSuccess.message}</p>
                    </div>
                  )}

                  <form onSubmit={handleForgotPassword} className="space-y-4 text-xs">
                    <div>
                      <label htmlFor="forgot-identifier" className="block font-medium text-[#1E293B] mb-1">
                        NIP / Nomor Identitas / NIM / Email Terdaftar
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          id="forgot-identifier"
                          type="text"
                          required
                          minLength={4}
                          value={forgotIdentifier}
                          onChange={(e) => setForgotIdentifier(e.target.value)}
                          placeholder="Masukkan NIP, No. Identitas, NIM, atau Email"
                          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="forgot-phone" className="block font-medium text-[#1E293B] mb-1">
                        Nomor HP / WhatsApp Aktif (Untuk Konfirmasi Admin)
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          id="forgot-phone"
                          type="text"
                          required
                          minLength={8}
                          value={forgotPhone}
                          onChange={(e) => setForgotPhone(e.target.value)}
                          placeholder="contoh: 085241000001"
                          className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="forgot-reason" className="block font-medium text-[#1E293B] mb-1">
                        Keterangan Tambahan (Opsional)
                      </label>
                      <textarea
                        id="forgot-reason"
                        rows={2}
                        value={forgotReason}
                        onChange={(e) => setForgotReason(e.target.value)}
                        placeholder="contoh: Lupa sandi setelah ganti perangkat"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] transition-colors disabled:opacity-50"
                    >
                      {submitting ? 'Mengirim Permohonan...' : 'Ajukan Reset Kata Sandi ke Admin'}
                    </button>

                    <div className="text-center pt-1">
                      <button
                        type="button"
                        onClick={() => switchView('LOGIN')}
                        className="text-xs font-medium text-[#0075BA] hover:underline"
                      >
                        Kembali ke halaman Masuk
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>

          {/* Bantuan masuk: aturan identitas login per peran */}
          <details className="group bg-white border border-slate-200 rounded-xl px-5 py-3.5 text-xs text-[#475569]">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-2 font-semibold text-[#005F99]">
              <span>Bantuan masuk: pakai NIM, NIP, atau email?</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-open:rotate-90" aria-hidden="true" />
            </summary>
            <div className="pt-3 space-y-2 leading-relaxed">
              <p className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#005F99] shrink-0 mt-0.5" />
                <span><strong className="text-[#1E293B]">Mudir, Sekretaris &amp; Pengasuh (ASN):</strong> masuk menggunakan <strong>NIP</strong> terdaftar.</span>
              </p>
              <p className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#005F99] shrink-0 mt-0.5" />
                <span><strong className="text-[#1E293B]">Pengasuh (Non-ASN), Musyrif/Musyrifah &amp; Mudabbir/ah:</strong> gunakan <strong>NIM</strong> (untuk Mudabbir/ah), <strong>NIP / Nomor Identitas lain</strong>, atau email terdaftar.</span>
              </p>
              <p className="flex items-start gap-2">
                <Users className="w-4 h-4 text-[#005F99] shrink-0 mt-0.5" />
                <span><strong className="text-[#1E293B]">Mahasantri (Ma’had Putra &amp; Ma’had Putri):</strong> gunakan <strong>NIM</strong> atau email terdaftar.</span>
              </p>
              <p className="pt-2 border-t border-slate-100">Belum memiliki akun? Gunakan menu <strong>Daftar Akun</strong>; pendaftaran masuk ke antrean verifikasi Administrator UPT. Ma’had.</p>
              <p>Lupa kata sandi? Ajukan pemulihan melalui menu <strong>Lupa Sandi</strong> untuk diverifikasi Administrator.</p>
            </div>
          </details>

          {/* Dev/Demo Simulation Accounts Panel (Strictly Hidden in Production) */}
          {simulationEnabled && demoAccounts.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#093F69]">
                    Akun Simulasi Pengujian Semua Portal ({demoAccounts.length} Akun)
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Klik <strong>Masuk</strong> untuk uji langsung tiap portal tanpa kata sandi, atau <strong>Isi</strong> untuk mengisi kolom login manual.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter peran akun simulasi">
                {ROLE_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDemoFilter(f.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                      demoFilter === f.id
                        ? 'bg-[#005F99] text-white border-[#005F99]'
                        : 'bg-[#F8FAFC] text-[#64748B] border-slate-200 hover:text-[#005F99]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {filteredDemos.map((acc) => {
                  const isBusy = loadingDemoId === acc.userId;
                  return (
                    <div
                      key={acc.userId}
                      className="px-3.5 py-2.5 bg-white hover:bg-slate-50/70 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-[#093F69] truncate">{acc.label}</p>
                        <p className="text-[11px] text-[#1E293B] truncate">
                          {acc.fullName} · <span className="font-mono text-[#0075BA]">{acc.identifier}</span>
                          {acc.altIdentifier && (
                            <span className="text-[#64748B] font-mono"> ({acc.altIdentifier})</span>
                          )}
                        </p>
                        <p className="text-[10px] text-[#64748B] truncate">{acc.scope}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            switchView('LOGIN');
                            setIdentifier(acc.identifier);
                          }}
                          className="px-2 py-1 text-[11px] font-medium text-[#1E293B] bg-white border border-slate-200 rounded hover:bg-slate-100"
                        >
                          Isi
                        </button>
                        <button
                          type="button"
                          disabled={submitting || loadingDemoId !== null}
                          onClick={() => void handleDemoLogin(acc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#005F99] rounded hover:bg-[#0075BA] disabled:opacity-50 whitespace-nowrap"
                        >
                          <span>{isBusy ? '...' : 'Masuk'}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
