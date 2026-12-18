import React, { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpenCheck,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileText,
  GraduationCap,
  HelpCircle,
  Home,
  Info,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  QrCode,
  Scale,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { InstitutionLogo, Modal, PasswordInput } from './UiPrimitives';
import { formatDateTimeWita, formatYmdWita, formatClock } from '../lib/domainLogic';
import type { SystemRole } from '../types/simahad';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: SystemRole[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Beranda',
    items: [
      {
        to: '/app',
        label: 'Dashboard',
        icon: LayoutDashboard,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI', 'ALUMNI'],
      },
      {
        to: '/app/profil-mahad',
        label: 'Profil',
        icon: Landmark,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI', 'ALUMNI'],
      },
    ],
  },
  {
    title: 'Master Data & Asrama',
    items: [
      {
        to: '/app/mahasantri',
        label: 'Data Mahasantri',
        icon: Users,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR'],
      },
      {
        to: '/app/asrama',
        label: 'Manajemen Asrama',
        icon: Building2,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR'],
      },
      {
        to: '/app/database-alumni',
        label: 'Database & Alumni',
        icon: Database,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN'],
      },
    ],
  },
  {
    title: 'Pembinaan & Presensi',
    items: [
      {
        to: '/app/kegiatan',
        label: 'Jadwal Kegiatan',
        icon: CalendarDays,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI'],
      },
      {
        to: '/app/presensi',
        label: 'Presensi QR Digital',
        icon: QrCode,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI'],
      },
      {
        to: '/app/keaktifan-mudabbir',
        label: 'Keaktifan Mudabbir',
        icon: UserCheck,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR'],
      },
      {
        to: '/app/jurnal',
        label: 'Jurnal Pengasuhan',
        icon: BookOpen,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR'],
      },
      {
        to: '/app/pembinaan-keagamaan',
        label: 'Pembinaan Keagamaan',
        icon: BookOpenCheck,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI'],
      },
      {
        to: '/app/ujian-wisuda',
        label: 'Ujian Akhir & Wisuda',
        icon: ClipboardCheck,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MAHASANTRI', 'ALUMNI'],
      },
      {
        to: '/app/kelulusan',
        label: 'Kelulusan & Output',
        icon: GraduationCap,
        roles: ['MAHASANTRI'],
      },
    ],
  },
  {
    title: 'Administrasi & Disiplin',
    items: [
      {
        to: '/app/kedisiplinan',
        label: 'Kedisiplinan & Prestasi',
        icon: Scale,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI'],
      },
      {
        to: '/app/persuratan',
        label: 'Administrasi Persuratan',
        icon: FileText,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI'],
      },
      {
        to: '/app/pengumuman',
        label: 'Pengumuman',
        icon: Megaphone,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI', 'ALUMNI'],
      },
    ],
  },
  {
    title: 'Laporan & Pengaturan',
    items: [
      {
        to: '/app/laporan',
        label: 'Monitoring & Laporan',
        icon: BarChart3,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'],
      },
      {
        to: '/app/audit',
        label: 'Audit Log',
        icon: ScrollText,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR'],
      },
      {
        to: '/app/verifikasi-akun',
        label: 'Verifikasi Akun',
        icon: ShieldCheck,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR'],
      },
      {
        to: '/app/pengaturan',
        label: 'Pengaturan Sistem',
        icon: Settings,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR'],
      },
    ],
  },
  {
    title: 'Informasi & Bantuan',
    items: [
      {
        to: '/app/panduan',
        label: 'Panduan Aplikasi',
        icon: HelpCircle,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI', 'ALUMNI'],
      },
      {
        to: '/app/tentang',
        label: 'Tentang',
        icon: Info,
        roles: ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR', 'MAHASANTRI', 'ALUMNI'],
      },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/app': 'Dashboard',
  '/app/mahasantri': 'Data Mahasantri',
  '/app/asrama': 'Manajemen Asrama',
  '/app/database-alumni': 'Database & Alumni Ma’had',
  '/app/kelulusan': 'Output Pembinaan & Kelulusan',
  '/app/kegiatan': 'Jadwal Kegiatan Pembinaan',
  '/app/presensi': 'Presensi QR Code Dinamis',
  '/app/keaktifan-mudabbir': 'Keaktifan Mudabbir/Mudabbirah',
  '/app/jurnal': 'Jurnal Pembinaan & Pengasuhan',
  '/app/ujian-wisuda': 'Ujian Akhir Mahasantri & Data Wisuda',
  '/app/pembinaan-keagamaan/tahfidz': 'Pembinaan Keagamaan · Tahfidz Al-Qur’an',
  '/app/pembinaan-keagamaan/halaqah': 'Pembinaan Keagamaan · Halaqah Tahsin & Kitab',
  '/app/pembinaan-keagamaan/program-bahasa': 'Pembinaan Keagamaan · Program Bahasa',
  '/app/perizinan': 'Administrasi Persuratan & Perizinan',
  '/app/kedisiplinan': 'Kedisiplinan & Prestasi',
  '/app/persuratan': 'Administrasi Persuratan & Perizinan',
  '/app/pengumuman': 'Pengumuman & Notifikasi',
  '/app/laporan': 'Monitoring & Pelaporan',
  '/app/audit': 'Jejak Audit Sistem',
  '/app/verifikasi-akun': 'Verifikasi Akun & Reset Sandi',
  '/app/pengaturan': 'Pengaturan Kelembagaan & Hak Akses',
  '/app/profil': 'Profil Pengguna',
  '/app/profil-mahad': 'Profil UPT. Ma’had Al-Jami’ah',
  '/app/panduan': 'Panduan Penggunaan Aplikasi',
  '/app/tentang': 'Tentang Aplikasi',
  '/app/lengkapi-profil': 'Lengkapi Profil & Penempatan Asrama',
};

export default function AppShell() {
  const { user, authMode, dataset, logout, apiFetch, refreshState, pushToast } = useSimahad();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const visibleGroups = useMemo(() => {
    if (!user) return [];
    return NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((it) => it.roles.includes(user.role)),
    })).filter((g) => g.items.length > 0);
  }, [user]);

  const notifications = dataset?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !n.read).length;

  // Scoped global search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !dataset) return [];
    const results: { label: string; sub: string; to: string }[] = [];

    dataset.students
      .filter((s) => s.fullName.toLowerCase().includes(q) || s.nim.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((s) =>
        results.push({ label: s.fullName, sub: `Mahasantri · NIM ${s.nim}`, to: '/app/mahasantri' })
      );

    dataset.activities
      .filter((a) => a.title.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((a) =>
        results.push({ label: a.title, sub: `Kegiatan · ${formatYmdWita(a.date)} ${formatClock(a.startTime)}`, to: '/app/kegiatan' })
      );

    dataset.announcements
      .filter((a) => a.title.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((a) =>
        results.push({ label: a.title, sub: `Pengumuman · ${a.category}`, to: '/app/pengumuman' })
      );

    return results;
  }, [searchQuery, dataset]);

  async function markNotificationRead(id: string) {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
      await refreshState();
    } catch {
      // silent
    }
  }

  async function handlePasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      pushToast('error', 'Kata sandi baru minimal 8 karakter.');
      return;
    }
    setSavingPwd(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      setNewPassword('');
      setPwdModalOpen(false);
      pushToast('success', 'Kata sandi akun berhasil diperbarui.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setSavingPwd(false);
    }
  }

  if (!user) return null;

  const currentTitle = ROUTE_TITLES[location.pathname] || 'Dashboard';
  const inst = dataset?.institution;
  const isMandatoryOnboarding = user.role === 'MAHASANTRI' && Boolean(user.requiresProfileOnboarding);

  if (isMandatoryOnboarding) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b-2 border-[#EDC72A] px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <InstitutionLogo logoDataUrl={inst?.logoDataUrl} size="sm" />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#093F69] truncate">{inst?.appName || 'SIMA’HAD'} · UIN Kendari</p>
              <p className="text-[11px] text-[#64748B] truncate">{currentTitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-[#1E293B]">{user.fullName}</p>
              <p className="text-[11px] text-[#64748B]">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-6 w-full mx-auto">
          <Outlet />
        </main>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#093F69] to-[#062C4B] text-slate-200 select-none">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
        <Link to="/app" className="flex items-center gap-2.5 min-w-0">
          <InstitutionLogo logoDataUrl={inst?.logoDataUrl} size="sm" />
          {!collapsed && (
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white truncate">{inst?.appName || 'SIMA’HAD'}</p>
              <p className="text-[11px] text-[#EDC72A] truncate">UIN Kendari</p>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Tutup menu navigasi"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-3.5" aria-label="Menu Dashboard">
        {visibleGroups.map((group) => (
          <div key={group.title} className="space-y-0.5">
            {!collapsed && (
              <p className="px-3 text-[10px] font-semibold tracking-wide text-slate-400 mb-1">{group.title}</p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/app'}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-white/12 text-white shadow-[inset_3px_0_0_#EDC72A]'
                        : 'text-slate-300 hover:text-white hover:bg-white/8'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-white/10">
        {!collapsed ? (
          <Link
            to="/app/profil"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 px-2.5 py-2 mb-1.5 rounded-lg hover:bg-white/10 transition-colors"
          >
            {user.photoDataUrl ? (
              <img
                src={user.photoDataUrl}
                alt={`Foto akun ${user.fullName}`}
                className="w-9 h-9 rounded-lg object-cover border border-[#EDC72A] bg-white shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-white/15 border border-[#EDC72A]/70 text-[#EDC72A] text-xs font-bold flex items-center justify-center shrink-0">
                {user.fullName
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user.fullName}</p>
              <p className="text-[11px] text-[#EDC72A] truncate">{user.roleLabel} · Lihat Profil</p>
            </div>
          </Link>
        ) : (
          <Link
            to="/app/profil"
            onClick={() => setMobileOpen(false)}
            title={`Profil ${user.fullName}`}
            className="flex justify-center py-1.5 mb-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            {user.photoDataUrl ? (
              <img
                src={user.photoDataUrl}
                alt={`Foto akun ${user.fullName}`}
                className="w-8 h-8 rounded-lg object-cover border border-[#EDC72A] bg-white"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-white/15 border border-[#EDC72A]/70 text-[#EDC72A] text-[11px] font-bold flex items-center justify-center">
                {user.fullName
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase()}
              </div>
            )}
          </Link>
        )}
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/');
          }}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Keluar</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-slate-200 transition-all duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-[270px] max-w-[82vw] h-full">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Tutup latar belakang menu"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-slate-950/50"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b-2 border-[#EDC72A] px-4 lg:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                <Link to="/app" className="hover:text-[#005F99] whitespace-nowrap">
                  SIMA’HAD
                </Link>
                <span>/</span>
                <span className="text-[#1E293B] font-semibold truncate">{currentTitle}</span>
              </div>
              <p className="hidden sm:block text-[11px] text-[#64748B] truncate">
                {inst?.activePeriod || 'Semester Ganjil 2025/2026'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Scoped Global Search */}
            <div className="relative hidden md:block w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari sesuai hak akses..."
                aria-label="Pencarian global sesuai hak akses"
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
              {searchResults.length > 0 && (
                <div className="absolute right-0 mt-1.5 w-80 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-40">
                  {searchResults.map((res, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        navigate(res.to);
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-slate-50 transition-colors"
                    >
                      <p className="text-xs font-semibold text-[#1E293B] truncate">{res.label}</p>
                      <p className="text-[11px] text-[#64748B] truncate">{res.sub}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Notification Center */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label="Pusat notifikasi"
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1E293B]">Notifikasi Internal</span>
                    <span className="text-[11px] text-[#64748B] tabular-nums">{unreadCount} belum dibaca</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#64748B] text-center">Belum ada notifikasi.</p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => void markNotificationRead(n.id)}
                          className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors ${
                            n.read ? 'opacity-70' : 'bg-[#005F99]/[0.03]'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#1E293B]">{n.title}</p>
                          <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">{n.message}</p>
                          <p className="text-[10px] text-slate-400 mt-1">{formatDateTimeWita(n.createdAt)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="Menu profil pengguna"
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
              >
                {user.photoDataUrl ? (
                  <img
                    src={user.photoDataUrl}
                    alt={user.fullName}
                    className="w-7 h-7 rounded-md object-cover shrink-0 border border-slate-200"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-md bg-[#005F99] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {user.fullName
                      .split(' ')
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </div>
                )}
                <div className="hidden sm:block text-left max-w-[140px]">
                  <p className="text-xs font-semibold text-[#1E293B] truncate">{user.fullName}</p>
                  <p className="text-[10px] text-[#64748B] truncate">{user.roleLabel}</p>
                </div>
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <p className="text-xs font-semibold text-[#1E293B] truncate">{user.fullName}</p>
                    <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
                    <p className="text-[11px] font-medium text-[#0075BA] mt-0.5 flex items-center gap-1">
                      <Shield className="w-3 h-3" /> {user.roleLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/app/profil');
                    }}
                    className="w-full text-left px-4 py-2 text-xs text-[#1E293B] hover:bg-slate-50 flex items-center gap-2"
                  >
                    <User className="w-3.5 h-3.5 text-[#64748B]" />
                    Profil Lengkap Saya
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setPwdModalOpen(true);
                    }}
                    className="w-full text-left px-4 py-2 text-xs text-[#1E293B] hover:bg-slate-50 flex items-center gap-2"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#64748B]" />
                    Ubah Kata Sandi
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileOpen(false);
                      await logout();
                      navigate('/');
                    }}
                    className="w-full text-left px-4 py-2 text-xs text-[#DC2626] hover:bg-red-50 flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Keluar dari SIMA’HAD
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className={`flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto ${user.role === 'MAHASANTRI' ? 'pb-20 lg:pb-6' : ''}`}>
          {dataset?.systemNotice && (
            <div role="alert" className="mb-4 px-4 py-3 text-xs rounded-lg border border-amber-300 bg-amber-50 text-[#92400E]">
              {dataset.systemNotice}
            </div>
          )}
          {user.role === 'SUPER_ADMIN' && dataset?.maintenance?.active && (
            <div role="status" className="mb-4 px-4 py-3 text-xs rounded-lg border border-amber-300 bg-amber-50 text-[#92400E]">
              <strong>Mode Pemeliharaan AKTIF</strong> — pengguna lain tidak dapat masuk atau menyimpan data. Nonaktifkan
              melalui Pengaturan Sistem → Data Demonstrasi &amp; Backup setelah redeploy selesai diperiksa.
            </div>
          )}
          <Outlet />
        </main>

        {/* Dedicated Mobile Bottom Navigation for Mahasantri (<= 15% viewport height) */}
        {user.role === 'MAHASANTRI' && (
          <nav
            aria-label="Navigasi Cepat Mahasantri"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-slate-200 grid grid-cols-5 no-print"
          >
            {[
              { to: '/app', label: 'Beranda', icon: Home },
              { to: '/app/kegiatan', label: 'Jadwal', icon: CalendarDays },
              { to: '/app/presensi', label: 'Presensi', icon: QrCode },
              { to: '/app/persuratan?tab=perizinan', label: 'Izin & Surat', icon: UserCheck },
              { to: '/app/ujian-wisuda', label: 'Ujian Akhir', icon: Award },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.to === '/app'}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                      isActive ? 'text-[#005F99]' : 'text-[#64748B]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}
          </nav>
        )}
      </div>

      {/* Change Password Modal */}
      <Modal
        open={pwdModalOpen}
        title="Ubah Kata Sandi Akun"
        subtitle="Kata sandi Anda disimpan dalam bentuk terenkripsi dan tidak dapat dibaca oleh siapa pun."
        onClose={() => setPwdModalOpen(false)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handlePasswordUpdate} className="space-y-4">
          <div>
            <label htmlFor="new-pwd" className="block text-xs font-medium text-[#1E293B] mb-1">
              Kata Sandi Baru (Min. 8 Karakter)
            </label>
            <PasswordInput
              id="new-pwd"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              inputClassName="text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPwdModalOpen(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingPwd}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              {savingPwd ? 'Menyimpan...' : 'Simpan Sandi'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
