import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { isMaintenanceLoginUnlocked } from './lib/maintenanceGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SimahadProvider, useSimahad } from './context/SimahadContext';
import { ToastStack } from './components/UiPrimitives';
import MaintenanceScreen from './components/MaintenanceScreen';
import { canAccessDuringMaintenance } from './lib/maintenanceMode';
import AppShell from './components/AppShell';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import LetterVerificationPage from './pages/LetterVerificationPage';
import DashboardPage from './pages/DashboardPage';
import StudentsPage from './pages/StudentsPage';
import DormitoryPage from './pages/DormitoryPage';
import ActivitiesPage from './pages/ActivitiesPage';
import QrAttendancePage from './pages/QrAttendancePage';
import MudabbirActivityPage from './pages/MudabbirActivityPage';
import DisciplinePage from './pages/DisciplinePage';
import JournalsPage from './pages/JournalsPage';
import { FinalExamGraduationPage } from './pages/FinalExamGraduationPage';
import LettersPage from './pages/LettersPage';
import AnnouncementsPage from './pages/AnnouncementsPage';
import TahfidzPage from './pages/TahfidzPage';
import HalaqahPage from './pages/HalaqahPage';
import LanguageProgramPage from './pages/LanguageProgramPage';
import PembinaanKeagamaanPage, { ReligiousProgramIndex } from './pages/PembinaanKeagamaanPage';
import ProfilePage from './pages/ProfilePage';
import MahasantriOnboardingPage from './pages/MahasantriOnboardingPage';
import AccountVerificationPage from './pages/AccountVerificationPage';
import GuidePage from './pages/GuidePage';
import MahadProfilePage from './pages/MahadProfilePage';
import AboutPage from './pages/AboutPage';
import GraduationAlumniPage from './pages/GraduationAlumniPage';
import DatabaseAlumniPage from './pages/DatabaseAlumniPage';
import { AuditLogsPage, ReportsPage, SettingsPage } from './pages/ReportsAuditSettingsPage';
import type { SystemRole } from './types/simahad';

function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: SystemRole[];
}) {
  const { user, authLoading, maintenanceBlock } = useSimahad();
  const location = useLocation();
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 shadow-sm flex items-center gap-3">
          <div className="w-5 h-5 rounded-full border-2 border-[#005F99] border-t-transparent animate-spin" aria-hidden="true" />
          <p className="text-sm font-medium text-[#093F69]">Memulihkan sesi SIMA’HAD...</p>
        </div>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (maintenanceBlock && !canAccessDuringMaintenance(user.role)) {
    return <MaintenanceScreen info={maintenanceBlock} />;
  }
  const isOnboardingPath = location.pathname === '/app/lengkapi-profil';
  if (user.role === 'MAHASANTRI' && user.requiresProfileOnboarding && !isOnboardingPath) {
    return <Navigate to="/app/lengkapi-profil" replace />;
  }
  if (isOnboardingPath && (!user.requiresProfileOnboarding || user.role !== 'MAHASANTRI')) {
    return <Navigate to="/app" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
}

function SimahadRouter() {
  const { toasts, dismissToast, user, authLoading, maintenanceBlock, publicMaintenance, maintenanceChecked, publicOverview } =
    useSimahad();
  const location = useLocation();
  const navigate = useNavigate();
  // Mode Pemeliharaan: semua pengunjung (website & aplikasi Android) diarahkan ke beranda dan hanya melihat
  // halaman pemberitahuan. Pengecualian: halaman cek keaslian surat, Super Admin yang sudah masuk, dan
  // formulir masuk yang dibuka lewat ketuk logo 5x (izinnya hilang saat halaman dimuat ulang).
  const maintenanceInfo =
    maintenanceBlock ?? publicMaintenance ?? (publicOverview?.maintenance?.active ? publicOverview.maintenance : null);
  const bypassMaintenance =
    (location.pathname === '/login' && isMaintenanceLoginUnlocked()) ||
    location.pathname.startsWith('/verifikasi/') ||
    (user !== null && canAccessDuringMaintenance(user.role));
  // Saat sesi masih dipulihkan di halaman portal, tunggu dulu (ProtectedRoute menampilkan indikator memuat)
  // agar Super Admin yang memuat ulang halaman tidak terlempar ke beranda.
  const waitingForSession = authLoading && location.pathname.startsWith('/app');
  const showMaintenance = Boolean(maintenanceInfo) && !bypassMaintenance && !waitingForSession;
  useEffect(() => {
    if (showMaintenance && !authLoading && location.pathname !== '/') {
      navigate('/', { replace: true });
    }
  }, [showMaintenance, authLoading, location.pathname, navigate]);
  // Formulir masuk baru ditampilkan setelah status pemeliharaan diketahui, agar halaman login
  // tidak sempat tampil (lalu dipakai) saat pemeliharaan sedang aktif.
  if (location.pathname === '/login' && !maintenanceChecked && !isMaintenanceLoginUnlocked() && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FA]" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-3 text-[#093F69]">
          <span className="h-9 w-9 rounded-full border-[3px] border-[#093F69]/20 border-t-[#EDC72A] animate-spin" />
          <span className="text-sm font-medium">Memuat SIMA’HAD…</span>
        </div>
      </div>
    );
  }
  if (maintenanceInfo && showMaintenance) {
    return (
      <>
        <MaintenanceScreen info={maintenanceInfo} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }
  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/verifikasi/:code" element={<LetterVerificationPage />} />
        <Route
          path="/app"
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route
            path="lengkapi-profil"
            element={
              <ProtectedRoute allowedRoles={['MAHASANTRI']}>
                <MahasantriOnboardingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="mahasantri"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR']}>
                <StudentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="asrama"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR']}>
                <DormitoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="database-alumni"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN']}>
                <DatabaseAlumniPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="kelulusan"
            element={
              <ProtectedRoute allowedRoles={['MAHASANTRI', 'ALUMNI']}>
                <GraduationAlumniPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="kegiatan"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI']}>
                <ActivitiesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="presensi"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI']}>
                <QrAttendancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="keaktifan-mudabbir"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR']}>
                <MudabbirActivityPage />
              </ProtectedRoute>
            }
          />
          <Route path="perizinan" element={<Navigate to="/app/persuratan?tab=perizinan" replace />} />
          <Route
            path="kedisiplinan"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI']}>
                <DisciplinePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="jurnal"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR']}>
                <JournalsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="ujian-wisuda"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MAHASANTRI', 'ALUMNI']}>
                <FinalExamGraduationPage />
              </ProtectedRoute>
            }
          />
          <Route path="evaluasi" element={<Navigate to="/app/ujian-wisuda" replace />} />
          <Route
            path="pembinaan-keagamaan"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI']}>
                <PembinaanKeagamaanPage />
              </ProtectedRoute>
            }
          >
            <Route index element={<ReligiousProgramIndex />} />
            <Route path="tahfidz" element={<TahfidzPage />} />
            <Route path="halaqah" element={<HalaqahPage />} />
            <Route path="program-bahasa" element={<LanguageProgramPage />} />
            <Route path="mutabaah" element={<Navigate to="/app/pembinaan-keagamaan/tahfidz" replace />} />
          </Route>
          {/* Alamat lama (sebelum digabung ke satu menu) tetap diarahkan ke tab yang sesuai */}
          <Route path="tahfidz" element={<Navigate to="/app/pembinaan-keagamaan/tahfidz" replace />} />
          <Route path="halaqah" element={<Navigate to="/app/pembinaan-keagamaan/halaqah" replace />} />
          <Route path="program-bahasa" element={<Navigate to="/app/pembinaan-keagamaan/program-bahasa" replace />} />
          <Route path="mutabaah" element={<Navigate to="/app/pembinaan-keagamaan/tahfidz" replace />} />
          <Route
            path="persuratan"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI']}>
                <LettersPage />
              </ProtectedRoute>
            }
          />
          <Route path="pengumuman" element={<AnnouncementsPage />} />
          <Route path="profil" element={<ProfilePage />} />
          <Route path="profil-mahad" element={<MahadProfilePage />} />
          <Route path="panduan" element={<GuidePage />} />
          <Route path="tentang" element={<AboutPage />} />
          <Route
            path="laporan"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH']}>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="audit"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR']}>
                <AuditLogsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="verifikasi-akun"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR']}>
                <AccountVerificationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="pengaturan"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN_OPERATOR']}>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <SimahadProvider>
          <SimahadRouter />
        </SimahadProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
