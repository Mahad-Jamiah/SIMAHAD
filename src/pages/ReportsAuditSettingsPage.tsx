import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CheckCircle2,
  Cloud,
  CloudUpload,
  Database,
  Download,
  ExternalLink,
  GraduationCap,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Pencil,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSimahad } from '../context/SimahadContext';
import { PermanentStorageCard } from '../components/PermanentStorageCard';
import MaintenanceModeCard from '../components/MaintenanceModeCard';
import { AttendanceHistoryExport } from '../components/AttendanceHistoryExport';
import { deduplicateUsers, isSyntheticDemoUserId } from '../lib/dataProtection';
import { ConfirmDialog, InstitutionLogo, LoadingSkeleton, Modal, PasswordInput, StatusText } from '../components/UiPrimitives';
import { formatDateTimeWita, formatDateWita } from '../lib/domainLogic';
import { countAttendances, presentRate, sumCounts } from '../lib/attendanceStats';
import { STAFF_PRESETS, getStaffPreset, inferNonAsnIdentityType } from '../lib/staffRoles';
import { isDataProtectionLocked, isProtectedPrimarySuperAdmin } from '../lib/dataProtection';
import {
  inspectFirestoreCloudStatus,
  syncDatasetToFirestoreCloud,
  syncSingleDormitoryToFirestore,
  type CloudStatusSnapshot,
  type CloudSyncSummary,
} from '../lib/cloudSync';
import { getDriveAccessToken } from '../firebase';
import {
  deleteDriveBackupSnapshot,
  downloadDriveBackupSnapshot,
  DRIVE_BACKUP_FOLDER_NAME,
  formatFileSizeShort,
  listDriveBackupSnapshots,
  type DriveBackupFileItem,
} from '../lib/googleDriveBackup';
import type {
  AttendanceStatusCounts,
  EmploymentStatus,
  GenderType,
  SimahadDataset,
  StaffCategory,
  SystemRole,
  UserAccount,
} from '../types/simahad';

// ============================================================================
// MONITORING & PELAPORAN PAGE
// ============================================================================
export function ReportsPage() {
  const { dataset, loading, apiFetch, pushToast } = useSimahad();
  const [dormFilter, setDormFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');

  const summary = useMemo(() => {
    if (!dataset) return null;
    const students = dataset.students.filter((s) => {
      if (dormFilter !== 'ALL' && s.dormitoryId !== dormFilter) return false;
      if (facultyFilter !== 'ALL' && s.facultyId !== facultyFilter) return false;
      return true;
    });
    // Rekap per mahasantri untuk seluruh periode (server hanya mengirim daftar presensi periode aktif).
    const byStudent: Record<string, AttendanceStatusCounts> = dataset.attendanceStats?.byStudent ?? {};
    if (!dataset.attendanceStats) {
      for (const s of students) byStudent[s.id] = countAttendances(dataset.attendances.filter((a) => a.studentId === s.id));
    }
    const totals = sumCounts(students.map((s) => byStudent[s.id]));
    const { HADIR: hadir, TERLAMBAT: terlambat, IZIN: izin, SAKIT: sakit, ALPA: alpa } = totals;
    const rate = presentRate(totals);

    const byFaculty = dataset.faculties.map((f) => ({
      name: f.code,
      Mahasantri: students.filter((s) => s.facultyId === f.id).length,
    }));

    return { students, totalRecords: totals.total, byStudent, hadir, terlambat, izin, sakit, alpa, rate, byFaculty };
  }, [dataset, dormFilter, facultyFilter]);

  if (loading || !dataset || !summary) return <LoadingSkeleton rows={6} />;
  const summaryStudentIds = new Set(summary.students.map((s) => s.id));

  function exportReportPdf() {
    const inst = dataset!.institution;
    const pdf = new jsPDF();
    pdf.setFontSize(12);
    pdf.setFont('times', 'bold');
    pdf.text(`${inst.unitName} — ${inst.parentInstitution}`, 14, 16);
    pdf.setFontSize(10);
    pdf.setFont('times', 'normal');
    pdf.text(`Laporan Rekapitulasi Pembinaan · Periode ${inst.activePeriod} · Dicetak ${formatDateWita(new Date())}`, 14, 22);

    autoTable(pdf, {
      startY: 28,
      head: [['Metrik', 'Nilai Aktual']],
      body: [
        ['Total Mahasantri (Filter)', String(summary!.students.length)],
        ['Total Rekaman Presensi', String(summary!.totalRecords)],
        ['Persentase Kehadiran', `${summary!.rate}%`],
        ['Rincian Status', `Hadir: ${summary!.hadir}, Terlambat: ${summary!.terlambat}, Izin: ${summary!.izin}, Sakit: ${summary!.sakit}, Alpa: ${summary!.alpa}`],
      ],
      styles: { font: 'times' },
      headStyles: { fillColor: [0, 95, 153] },
    });

    pdf.save(`Laporan_SIMAHAD_${new Date().toISOString().slice(0, 10)}.pdf`);
    void apiFetch('/api/audit/export', {
      method: 'POST',
      body: JSON.stringify({ reportName: 'Laporan Monitoring Pembinaan', format: 'PDF' }),
    }).catch(() => {});
    pushToast('success', 'Laporan PDF berhasil diunduh.');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Monitoring &amp; Statistik Pimpinan</h1>
          <p className="text-xs text-[#64748B]">
            Fokus pada grafik statistik pimpinan, ringkasan PDF eksekutif, dan riwayat presensi berkala. Unduhan Excel database induk dan sertifikat wisuda terpusat di Database &amp; Alumni serta Ujian Akhir &amp; Wisuda.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 bg-white rounded-lg hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak Ringkasan
          </button>
          <button
            type="button"
            onClick={exportReportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
          >
            <Download className="w-3.5 h-3.5" /> Ringkasan PDF
          </button>
        </div>
      </div>

      {/* Shortcut ke Pusat Unduhan Excel */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div className="text-xs text-[#475569]">
          <p className="font-semibold text-[#093F69]">Pusat Unduhan Database &amp; Sertifikat Wisuda (Excel)</p>
          <p className="mt-0.5">
            Untuk mengunduh database lengkap mahasantri, output alumni, atau data sertifikat wisuda (Putra/Putri), buka menu terpusat di samping.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/app/database-alumni"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#093F69] bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
          >
            <Database className="w-3.5 h-3.5" /> Database &amp; Alumni
          </Link>
          <Link
            to="/app/ujian-wisuda"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#093F69] rounded-lg hover:bg-[#073153]"
          >
            <GraduationCap className="w-3.5 h-3.5" /> Ujian Akhir &amp; Wisuda
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 no-print">
        <select
          value={dormFilter}
          onChange={(e) => setDormFilter(e.target.value)}
          aria-label="Filter gedung laporan"
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Asrama</option>
          {dataset.dormitories.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <select
          value={facultyFilter}
          onChange={(e) => setFacultyFilter(e.target.value)}
          aria-label="Filter fakultas laporan"
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Fakultas</option>
          {dataset.faculties.map((f) => (
            <option key={f.id} value={f.id}>{f.code} — {f.name}</option>
          ))}
        </select>
      </div>

      <AttendanceHistoryExport studentFilter={(id) => summaryStudentIds.has(id)} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Mahasantri Terfilter</p>
          <p className="text-2xl font-bold text-[#093F69] tabular-nums mt-1">{summary.students.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Kehadiran Aktual</p>
          <p className="text-2xl font-bold text-[#0075BA] tabular-nums mt-1">{summary.rate}%</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Izin &amp; Sakit Tercatat</p>
          <p className="text-2xl font-bold text-[#1E293B] tabular-nums mt-1">{summary.izin + summary.sakit}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Catatan Alpa</p>
          <p className="text-2xl font-bold text-[#DC2626] tabular-nums mt-1">{summary.alpa}</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-[#1E293B]">Distribusi Mahasantri Berdasarkan Fakultas</h2>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={summary.byFaculty}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
              <Tooltip />
              <Bar dataKey="Mahasantri" fill="#005F99" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// IMMUTABLE AUDIT LOGS PAGE
// ============================================================================
export function AuditLogsPage() {
  const { dataset, loading } = useSimahad();
  const [entityFilter, setEntityFilter] = useState('ALL');

  if (loading || !dataset) return <LoadingSkeleton rows={6} />;

  const entities = Array.from(new Set(dataset.auditLogs.map((l) => l.entity)));
  const logs = dataset.auditLogs.filter((l) => entityFilter === 'ALL' || l.entity === entityFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Jejak Audit Aktivitas Sistem (Audit Trail)</h1>
          <p className="text-xs text-[#64748B]">
            Bersifat append-only (tidak dapat diubah atau dihapus). Mencatat login, perubahan peran, mutasi, penerbitan QR, izin, evaluasi, dan ekspor.
          </p>
        </div>
        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          aria-label="Filter entitas audit"
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Entitas ({dataset.auditLogs.length})</option>
          {entities.map((e) => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[780px] text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[#64748B]">
              <th className="py-2.5 px-3">Waktu Server (WITA)</th>
              <th className="py-2.5 px-3">Pengguna &amp; Peran</th>
              <th className="py-2.5 px-3">Aksi / Entitas</th>
              <th className="py-2.5 px-3">Ringkasan Perubahan</th>
              <th className="py-2.5 px-3">Hasil</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 px-3 font-mono text-[#64748B] whitespace-nowrap tabular-nums">
                  {formatDateTimeWita(l.createdAt)}
                </td>
                <td className="py-2.5 px-3">
                  <p className="font-semibold text-[#1E293B]">{l.userName}</p>
                  <p className="text-[11px] text-[#64748B]">{l.role}</p>
                </td>
                <td className="py-2.5 px-3">
                  <p className="font-mono text-[#005F99] font-semibold">{l.action}</p>
                  <p className="text-[11px] text-[#64748B]">{l.entity}</p>
                </td>
                <td className="py-2.5 px-3 text-[#1E293B]">{l.summary}</td>
                <td className="py-2.5 px-3">
                  <StatusText status={l.success ? 'BERHASIL' : 'DITOLAK'} tone={l.success ? 'success' : 'danger'} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// SYSTEM SETTINGS, OFFICIAL LOGO UPLOAD, RBAC & DEMO SEEDER PAGE
// ============================================================================

function compressImageToDataUrl(file: File, maxWidth: number, isLogo: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      reject(new Error('Format gambar harus PNG, JPG, atau WEBP.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Ukuran berkas asli maksimal 10MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        const renderAt = (targetW: number, mime: string, quality?: number): string => {
          const scale = img.width > targetW ? targetW / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas browser tidak tersedia.');
          ctx.drawImage(img, 0, 0, w, h);
          return quality !== undefined ? canvas.toDataURL(mime, quality) : canvas.toDataURL(mime);
        };

        try {
          if (isLogo) {
            // Keep strictly <= 285,000 chars so Firestore (300,000 max) NEVER truncates PNG/WEBP/JPEG base64
            const MAX_LOGO_CHARS = 285000;
            const preferredMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
            let dataUrl = renderAt(Math.min(maxWidth, 360), preferredMime, preferredMime === 'image/png' ? undefined : 0.9);
            if (dataUrl.length > MAX_LOGO_CHARS && preferredMime === 'image/png') {
              dataUrl = renderAt(256, 'image/png');
            }
            if (dataUrl.length > MAX_LOGO_CHARS && preferredMime === 'image/png') {
              dataUrl = renderAt(256, 'image/webp', 0.88);
            }
            if (dataUrl.length > MAX_LOGO_CHARS) {
              dataUrl = renderAt(256, 'image/jpeg', 0.85);
            }
            resolve(dataUrl);
            return;
          }

          // Keep hero/dormitory banners strictly <= 700,000 chars so Firestore (750,000 max) stores them intact
          const MAX_BANNER_CHARS = 700000;
          let dataUrl = renderAt(maxWidth, 'image/jpeg', 0.84);
          if (dataUrl.length > MAX_BANNER_CHARS) {
            dataUrl = renderAt(Math.min(maxWidth, 1120), 'image/jpeg', 0.74);
          }
          if (dataUrl.length > MAX_BANNER_CHARS) {
            dataUrl = renderAt(960, 'image/jpeg', 0.66);
          }
          resolve(dataUrl);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Gagal memproses gambar.'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface StaffFormState {
  staffCategory: StaffCategory;
  role: SystemRole;
  fullName: string;
  loginId: string; // Unified NIP / NIM / NIK / Nomor Identitas input
  email: string;
  phone: string;
  gender: GenderType;
  employmentStatus: EmploymentStatus;
  scopeDormitoryId: string;
  scopeFloorId: string;
  password: string;
  confirmPassword: string;
}

function buildDefaultStaffForm(category: StaffCategory = 'MUDIR'): StaffFormState {
  const preset = getStaffPreset(category) || STAFF_PRESETS[0];
  return {
    staffCategory: preset.category,
    role: preset.role,
    fullName: '',
    loginId: '',
    email: '',
    phone: '',
    gender: preset.defaultGender,
    employmentStatus: preset.defaultEmploymentStatus,
    scopeDormitoryId: preset.defaultScopeDormitoryId || '',
    scopeFloorId: '',
    password: '',
    confirmPassword: '',
  };
}

function inferStaffCategory(u: UserAccount): StaffCategory {
  if (u.staffCategory) return u.staffCategory;
  const label = (u.roleLabel || '').toLowerCase();
  if (u.role === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (u.role === 'ADMIN_OPERATOR') return 'ADMIN_OPERATOR';
  if (u.role === 'PIMPINAN') return label.includes('sekretaris') ? 'SEKRETARIS' : 'MUDIR';
  if (u.role === 'PENGASUH') {
    if (label.includes('musyrifah')) return 'MUSYRIFAH';
    if (label.includes('musyrif')) return 'MUSYRIF';
    return 'PENGASUH';
  }
  if (u.role === 'MUDABBIR') return u.gender === 'PUTRI' ? 'MUDABBIRAH' : 'MUDABBIR';
  return 'PENGASUH';
}

const QUICK_PENGURUS_CATEGORIES: StaffCategory[] = [
  'MUDIR',
  'SEKRETARIS',
  'PENGASUH',
  'MUSYRIF',
  'MUSYRIFAH',
];

export function SettingsPage() {
  const {
    user,
    dataset,
    publicOverview,
    loading,
    apiFetch,
    refreshState,
    refreshPublicOverview,
    syncInstitutionToFirestore,
    pushToast,
    driveBackup,
    connectGoogleDriveBackup,
    triggerGoogleDriveBackupNow,
    setDriveAutoBackupEnabled,
  } = useSimahad();

  const [tab, setTab] = useState<'LEMBAGA' | 'MEDIA' | 'AKUN' | 'DATABASE'>('LEMBAGA');
  const [mediaBusyKey, setMediaBusyKey] = useState<string | null>(null);
  const [instForm, setInstForm] = useState(() => dataset?.institution || null);
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [staffForm, setStaffForm] = useState<StaffFormState>(() => buildDefaultStaffForm('MUDIR'));
  const [accountFilter, setAccountFilter] = useState<'ALL' | 'PENGURUS' | 'MAHASANTRI' | 'ALUMNI'>('PENGURUS');
  const [accountSearch, setAccountSearch] = useState('');
  const [cloudStatus, setCloudStatus] = useState<CloudStatusSnapshot | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [lastCloudSync, setLastCloudSync] = useState<CloudSyncSummary | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveBackupFileItem[]>([]);
  const [driveLoadingFiles, setDriveLoadingFiles] = useState(false);
  const [driveConnecting, setDriveConnecting] = useState(false);
  const [restoreDriveConfirmFile, setRestoreDriveConfirmFile] = useState<DriveBackupFileItem | null>(null);
  const [deleteDriveConfirmFile, setDeleteDriveConfirmFile] = useState<DriveBackupFileItem | null>(null);

  useEffect(() => {
    if (tab !== 'DATABASE') return;
    let active = true;
    void inspectFirestoreCloudStatus().then((snap) => {
      if (active) setCloudStatus(snap);
    });
    const token = getDriveAccessToken();
    if (token) {
      setDriveLoadingFiles(true);
      void listDriveBackupSnapshots(token)
        .then((files) => {
          if (active) setDriveFiles(files);
        })
        .catch(() => {
          // non-fatal initial listing error
        })
        .finally(() => {
          if (active) setDriveLoadingFiles(false);
        });
    }
    return () => {
      active = false;
    };
  }, [tab, driveBackup.connected, driveBackup.lastBackupAt]);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [deleteUserTarget, setDeleteUserTarget] = useState<UserAccount | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const uniqueUsers = useMemo(
    () => deduplicateUsers(dataset?.users ?? []),
    [dataset?.users]
  );

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const activeInst = instForm || dataset.institution;
  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const demoUserCount = dataset.users.filter((u) => u.id !== 'usr_super_admin' && isSyntheticDemoUserId(u.id)).length;
  const protectionLocked = isDataProtectionLocked(dataset);

  const activePreset = getStaffPreset(staffForm.staffCategory) || STAFF_PRESETS[0];
  const isGenderLocked =
    staffForm.staffCategory === 'MUSYRIF' ||
    staffForm.staffCategory === 'MUSYRIFAH' ||
    staffForm.staffCategory === 'MUDABBIR' ||
    staffForm.staffCategory === 'MUDABBIRAH';
  const showDormScope =
    staffForm.staffCategory === 'PENGASUH' ||
    staffForm.staffCategory === 'MUSYRIF' ||
    staffForm.staffCategory === 'MUSYRIFAH' ||
    staffForm.staffCategory === 'MUDABBIR' ||
    staffForm.staffCategory === 'MUDABBIRAH';
  const showFloorScope =
    staffForm.staffCategory === 'MUDABBIR' || staffForm.staffCategory === 'MUDABBIRAH';

  const availableFloorsForScope = dataset.floors.filter(
    (f) => !staffForm.scopeDormitoryId || f.dormitoryId === staffForm.scopeDormitoryId
  );

  const staffUsers = uniqueUsers.filter((u) => u.role !== 'MAHASANTRI' && u.role !== 'ALUMNI');
  const studentUsers = uniqueUsers.filter((u) => u.role === 'MAHASANTRI');
  const alumniUsers = uniqueUsers.filter((u) => u.role === 'ALUMNI');

  const filteredUsers = uniqueUsers
    .filter((u) => {
      if (accountFilter === 'PENGURUS' && (u.role === 'MAHASANTRI' || u.role === 'ALUMNI')) return false;
      if (accountFilter === 'MAHASANTRI' && u.role !== 'MAHASANTRI') return false;
      if (accountFilter === 'ALUMNI' && u.role !== 'ALUMNI') return false;
      const q = accountSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        (u.nip || '').toLowerCase().includes(q) ||
        (u.identityNumber || '').toLowerCase().includes(q) ||
        (u.nim || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.roleLabel || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const rank = (role: SystemRole) => (role === 'ALUMNI' ? 2 : role === 'MAHASANTRI' ? 1 : 0);
      if (rank(a.role) !== rank(b.role)) return rank(a.role) - rank(b.role);
      return a.fullName.localeCompare(b.fullName, 'id');
    });

  function openCreateStaffModal(category: StaffCategory = 'MUDIR') {
    setEditingUserId(null);
    setStaffForm(buildDefaultStaffForm(category));
    setStaffModalOpen(true);
  }

  function openEditStaffModal(target: UserAccount) {
    const category = inferStaffCategory(target);
    const preset = getStaffPreset(category) || STAFF_PRESETS[0];
    const empStatus: EmploymentStatus = preset.requiresNip
      ? 'ASN'
      : target.employmentStatus || (target.nip ? 'ASN' : 'NON_ASN');
    setEditingUserId(target.id);
    setStaffForm({
      staffCategory: category,
      role: target.role,
      fullName: target.fullName,
      loginId: target.nip || target.identityNumber || target.nim || '',
      email: target.email.endsWith('@pengurus.simahad.internal') ? '' : target.email,
      phone: target.phone || '',
      gender: target.gender || preset.defaultGender,
      employmentStatus: empStatus,
      scopeDormitoryId: target.scopeDormitoryId || preset.defaultScopeDormitoryId || '',
      scopeFloorId: target.scopeFloorId || '',
      password: '',
      confirmPassword: '',
    });
    setStaffModalOpen(true);
  }

  function handleSelectStaffCategory(category: StaffCategory) {
    const preset = getStaffPreset(category) || STAFF_PRESETS[0];
    setStaffForm((prev) => ({
      ...prev,
      staffCategory: preset.category,
      role: preset.role,
      gender: preset.defaultGender,
      employmentStatus: preset.requiresNip ? 'ASN' : preset.defaultEmploymentStatus,
      scopeDormitoryId: preset.defaultScopeDormitoryId || '',
      scopeFloorId: '',
    }));
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, true);
      setInstForm({ ...activeInst, logoDataUrl: dataUrl });
      pushToast('info', 'Pratinjau logo resmi dimuat. Klik "Simpan Identitas Lembaga" untuk menerapkan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses logo resmi.');
    }
  }

  async function handleSaveInstitution(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ institution: typeof activeInst }>('/api/institution', {
        method: 'PUT',
        body: JSON.stringify(activeInst),
      });
      await syncInstitutionToFirestore(res.institution).catch(() => {});
      await refreshState();
      await refreshPublicOverview();
      pushToast('success', 'Identitas lembaga & logo resmi berhasil diperbarui tanpa perubahan source code.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan lembaga.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadWebsiteMedia(
    target: 'LOGO' | 'HERO_BANNER' | 'DORMITORY',
    file: File | undefined,
    dormitoryId?: string,
    label?: string
  ) {
    if (!file || !isSuperAdmin) return;
    const busyKey = dormitoryId ? `DORM_${dormitoryId}` : target;
    setMediaBusyKey(busyKey);
    try {
      const maxWidth = target === 'LOGO' ? 360 : 1280;
      const dataUrl = await compressImageToDataUrl(file, maxWidth, target === 'LOGO');
      const res = await apiFetch<{
        ok: boolean;
        institution?: typeof activeInst;
        dormitory?: SimahadDataset['dormitories'][number];
      }>('/api/admin/media', {
        method: 'PUT',
        body: JSON.stringify({ target, dormitoryId, imageDataUrl: dataUrl }),
      });
      if (res.institution) {
        setInstForm(res.institution);
        await syncInstitutionToFirestore(res.institution).catch(() => {});
      }
      if (res.dormitory) {
        await syncSingleDormitoryToFirestore(res.dormitory).catch(() => {});
      }
      await refreshState();
      await refreshPublicOverview();
      pushToast('success', `${label || 'Gambar website'} berhasil diperbarui dan langsung aktif di seluruh halaman.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengunggah gambar website.');
    } finally {
      setMediaBusyKey(null);
    }
  }

  async function handleResetWebsiteMedia(
    target: 'LOGO' | 'HERO_BANNER' | 'DORMITORY',
    dormitoryId?: string,
    label?: string
  ) {
    if (!isSuperAdmin) return;
    const busyKey = dormitoryId ? `DORM_${dormitoryId}` : target;
    setMediaBusyKey(busyKey);
    try {
      const res = await apiFetch<{
        ok: boolean;
        institution?: typeof activeInst;
        dormitory?: SimahadDataset['dormitories'][number];
      }>('/api/admin/media', {
        method: 'PUT',
        body: JSON.stringify({ target, dormitoryId, imageDataUrl: null }),
      });
      if (res.institution) {
        setInstForm(res.institution);
        await syncInstitutionToFirestore(res.institution).catch(() => {});
      }
      if (res.dormitory) {
        await syncSingleDormitoryToFirestore(res.dormitory).catch(() => {});
      }
      await refreshState();
      await refreshPublicOverview();
      pushToast('info', `${label || 'Gambar website'} dikembalikan ke gambar bawaan.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mereset gambar website.');
    } finally {
      setMediaBusyKey(null);
    }
  }

  async function handleSaveStaffAccount(e: React.FormEvent) {
    e.preventDefault();
    const isEdit = Boolean(editingUserId);

    if (!isEdit && staffForm.password.length < 8) {
      pushToast('error', 'Kata sandi awal akun pengurus minimal 8 karakter wajib diisi.');
      return;
    }
    if (staffForm.password.length > 0) {
      if (staffForm.password.length < 8) {
        pushToast('error', 'Kata sandi baru minimal 8 karakter.');
        return;
      }
      if (staffForm.password !== staffForm.confirmPassword) {
        pushToast('error', 'Konfirmasi kata sandi tidak cocok.');
        return;
      }
    }

    const useAsnNip = activePreset.requiresNip || staffForm.employmentStatus === 'ASN';
    const cleanLoginId = staffForm.loginId.trim();
    const payload = {
      staffCategory: staffForm.staffCategory,
      role: staffForm.role,
      roleLabel: activePreset.defaultRoleLabel,
      fullName: staffForm.fullName.trim(),
      email: staffForm.email.trim(),
      phone: staffForm.phone.trim(),
      gender: staffForm.gender,
      employmentStatus: useAsnNip ? 'ASN' : 'NON_ASN',
      nip: useAsnNip ? cleanLoginId : '',
      identityNumber: !useAsnNip ? cleanLoginId : '',
      identityType: useAsnNip ? 'NIP' : inferNonAsnIdentityType(cleanLoginId),
      scopeDormitoryId: showDormScope ? staffForm.scopeDormitoryId : '',
      scopeFloorId: showFloorScope ? staffForm.scopeFloorId : '',
      ...(staffForm.password ? { password: staffForm.password } : {}),
    };

    setSubmitting(true);
    try {
      if (isEdit && editingUserId) {
        await apiFetch(`/api/users/${editingUserId}`, { method: 'PUT', body: JSON.stringify(payload) });
        pushToast('success', `Data akun ${payload.roleLabel} (${payload.fullName}) berhasil diperbarui.`);
      } else {
        await apiFetch('/api/users', { method: 'POST', body: JSON.stringify(payload) });
        pushToast('success', `Akun ${payload.roleLabel} (${payload.fullName}) berhasil dibuat dan siap digunakan untuk login.`);
      }
      await refreshState();
      setStaffModalOpen(false);
      setEditingUserId(null);
      setStaffForm(buildDefaultStaffForm('MUDIR'));
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan akun pengelola.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleUserStatus(userId: string, current: string) {
    try {
      const next = current === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await apiFetch(`/api/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      await refreshState();
      pushToast('success', `Status akun diperbarui menjadi ${next}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui status akun.');
    }
  }

  async function handleConfirmDeleteUser() {
    if (!deleteUserTarget) return;
    const target = deleteUserTarget;
    setSubmitting(true);
    try {
      await apiFetch(`/api/users/${target.id}`, { method: 'DELETE' });
      await refreshState();
      await refreshPublicOverview();
      setDeleteUserTarget(null);
      pushToast(
        'success',
        `Akun ${target.fullName} berhasil dihapus permanen. Email/identitas yang sama kini dapat didaftarkan ulang.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus akun pengguna.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSeedDemo() {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ addedUsers: number; addedStudents: number; addedRecords: number }>('/api/admin/seed-demo', {
        method: 'POST',
      });
      await refreshState();
      await refreshPublicOverview();
      pushToast(
        'success',
        `Mode simulasi aktif: ${res.addedUsers} akun & ${res.addedStudents} mahasantri contoh ditambahkan tanpa mengubah data nyata.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengaktifkan akun simulasi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetDemo() {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ removedUsers: number; removedStudents: number; removedRecords: number }>('/api/admin/reset-demo', {
        method: 'POST',
      });
      await refreshState();
      await refreshPublicOverview();
      setResetConfirmOpen(false);
      pushToast(
        'success',
        `Akun & data demo dihapus: ${res.removedUsers} akun, ${res.removedStudents} mahasantri, ${res.removedRecords} data terkait.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membersihkan data demo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleDataProtection(nextLocked: boolean) {
    if (!isSuperAdmin) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/admin/data-protection', {
        method: 'PATCH',
        body: JSON.stringify({ locked: nextLocked }),
      });
      await refreshState();
      pushToast(
        nextLocked ? 'success' : 'info',
        nextLocked
          ? 'Kunci Proteksi Aktif: akun terdaftar, data pembinaan, logo, dan gambar website terkunci aman.'
          : 'Kunci Proteksi dibuka sementara. Aktifkan kembali setelah selesai melakukan pemeliharaan.'
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengubah status kunci proteksi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadServerBackup() {
    if (!isSuperAdmin) return;
    setSubmitting(true);
    try {
      const backupPackage = await apiFetch<Record<string, unknown>>('/api/admin/export-backup');
      const blob = new Blob([JSON.stringify(backupPackage, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SIMAHAD_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast('success', 'Cadangan JSON lengkap (akun, data pembinaan, logo & gambar) berhasil diunduh dan tercatat di Audit Log.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengunduh cadangan JSON.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSyncToFirebaseCloud() {
    if (!isSuperAdmin || !dataset) return;
    setCloudSyncing(true);
    try {
      const serverPushPromise = apiFetch<{
        syncedUsers?: number;
        syncedStudents?: number;
        syncedReports?: number;
      }>('/api/admin/cloud-push-all', { method: 'POST' }).catch(() => null);
      const [summary, serverSummary] = await Promise.all([
        syncDatasetToFirestoreCloud(dataset),
        serverPushPromise,
      ]);
      setLastCloudSync(summary);
      const freshStatus = await inspectFirestoreCloudStatus();
      setCloudStatus(freshStatus);
      pushToast(
        'success',
        `Sinkronisasi penuh Firebase Cloud selesai (${serverSummary?.syncedUsers ?? dataset.users.length} akun, ${summary.syncedStudents} mahasantri, ${summary.syncedDormitories} asrama, ${summary.syncedActivities} kegiatan, serta profil & media lembaga).`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Sinkronisasi Firebase Cloud gagal.');
    } finally {
      setCloudSyncing(false);
    }
  }

  async function handleRefreshDriveFiles() {
    const token = getDriveAccessToken();
    if (!token) return;
    setDriveLoadingFiles(true);
    try {
      const files = await listDriveBackupSnapshots(token);
      setDriveFiles(files);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error && err.message === 'DRIVE_AUTH_EXPIRED'
          ? 'Sesi Google Drive berakhir. Silakan hubungkan kembali akun Google.'
          : 'Gagal memuat daftar berkas cadangan Google Drive.'
      );
    } finally {
      setDriveLoadingFiles(false);
    }
  }

  async function handleConnectGoogleDrive() {
    if (!isSuperAdmin) return;
    setDriveConnecting(true);
    try {
      await connectGoogleDriveBackup();
      pushToast(
        'success',
        'Google Drive berhasil terhubung. Pencadangan otomatis ganda (Firebase Cloud + Google Drive) kini aktif.'
      );
      await handleRefreshDriveFiles();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menghubungkan Google Drive.');
    } finally {
      setDriveConnecting(false);
    }
  }

  async function handleBackupToDriveNow() {
    if (!isSuperAdmin) return;
    try {
      const res = await triggerGoogleDriveBackupNow('MANUAL');
      if (res) {
        pushToast('success', `Cadangan berhasil disimpan ke Google Drive (${res.fileName}).`);
        await handleRefreshDriveFiles();
      }
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error && err.message === 'DRIVE_AUTH_EXPIRED'
          ? 'Sesi Google Drive berakhir. Silakan hubungkan kembali Google Drive.'
          : err instanceof Error
            ? err.message
            : 'Gagal menyimpan cadangan ke Google Drive.'
      );
    }
  }

  async function handleConfirmRestoreFromDrive() {
    if (!isSuperAdmin || !restoreDriveConfirmFile) return;
    const token = getDriveAccessToken();
    if (!token) {
      pushToast('error', 'Hubungkan Google Drive terlebih dahulu untuk memulihkan cadangan.');
      setRestoreDriveConfirmFile(null);
      return;
    }
    setSubmitting(true);
    try {
      const parsed = await downloadDriveBackupSnapshot(token, restoreDriveConfirmFile.id);
      if (!parsed.ok || !parsed.dataset) {
        throw new Error(parsed.error || 'Format cadangan Google Drive tidak valid.');
      }
      await apiFetch('/api/admin/restore-backup', {
        method: 'POST',
        body: JSON.stringify({ dataset: parsed.dataset, credentials: parsed.credentials }),
      });
      await refreshState();
      await refreshPublicOverview();
      setRestoreDriveConfirmFile(null);
      pushToast(
        'success',
        `Data berhasil dipulihkan dari Google Drive (${restoreDriveConfirmFile.name}) dan langsung disinkronkan ke Firebase Cloud.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memulihkan data dari Google Drive.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDeleteFromDrive() {
    if (!isSuperAdmin || !deleteDriveConfirmFile) return;
    const token = getDriveAccessToken();
    if (!token) {
      setDeleteDriveConfirmFile(null);
      return;
    }
    setSubmitting(true);
    try {
      await deleteDriveBackupSnapshot(token, deleteDriveConfirmFile.id);
      setDriveFiles((prev) => prev.filter((f) => f.id !== deleteDriveConfirmFile.id));
      pushToast('info', `Berkas cadangan "${deleteDriveConfirmFile.name}" telah dihapus dari Google Drive.`);
      setDeleteDriveConfirmFile(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus berkas cadangan di Google Drive.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRestoreBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isSuperAdmin) return;
    setSubmitting(true);
    try {
      // Cadangan otomatis server berupa .json.gz (terkompresi); cadangan manual berupa .json.
      const text = /\.gz$/i.test(file.name)
        ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text()
        : await file.text();
      const parsed = JSON.parse(text);
      const payloadDataset = parsed?.dataset ?? parsed;
      await apiFetch('/api/admin/restore-backup', {
        method: 'POST',
        body: JSON.stringify({ dataset: payloadDataset, credentials: parsed?.credentials }),
      });
      await refreshState();
      await refreshPublicOverview();
      pushToast('success', 'Cadangan data JSON berhasil dipulihkan dan langsung dikunci aman.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memulihkan cadangan JSON.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#093F69]">Pengaturan Kelembagaan, Akun &amp; Sistem</h1>
        <p className="text-xs text-[#64748B]">
          Konfigurasi identitas UPT. Ma’had Al-Jami’ah UIN Kendari, manajemen akun &amp; RBAC, media website, dan data sistem.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {([
          { id: 'LEMBAGA' as const, label: 'Identitas & Logo Resmi' },
          ...(isSuperAdmin ? [{ id: 'MEDIA' as const, label: 'Gambar Website' }] : []),
          { id: 'AKUN' as const, label: `Manajemen Akun & RBAC (${dataset.users.length})` },
          { id: 'DATABASE' as const, label: 'Data Demonstrasi & Backup' },
        ]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
              tab === t.id ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'LEMBAGA' && (
        <form onSubmit={handleSaveInstitution} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs max-w-3xl">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-200">
            <InstitutionLogo logoDataUrl={activeInst.logoDataUrl} size="lg" />
            <div className="space-y-1.5 flex-1">
              <p className="font-semibold text-[#1E293B]">Unggah Logo Resmi UIN Kendari / UPT. Ma’had</p>
              <p className="text-[#64748B]">
                Sistem tidak membuat logo resmi fiktif. Unggah berkas logo resmi institusi (PNG/JPG/WEBP/SVG, maks. 240KB).
              </p>
              {isSuperAdmin && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-[#005F99] border border-[#005F99]/30 rounded-lg cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5" />
                    Pilih Logo Resmi
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={handleLogoUpload} className="hidden" />
                  </label>
                  {activeInst.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setInstForm({ ...activeInst, logoDataUrl: null })}
                      className="px-3 py-1.5 text-[#DC2626] hover:underline"
                    >
                      Hapus Logo
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium mb-1">Nama Aplikasi</label>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={activeInst.appName}
                onChange={(e) => setInstForm({ ...activeInst, appName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Nama Unit / Instansi</label>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={activeInst.unitName}
                onChange={(e) => setInstForm({ ...activeInst, unitName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Nama Pimpinan Ma’had</label>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={activeInst.leaderName}
                onChange={(e) => setInstForm({ ...activeInst, leaderName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Periode Pembinaan Aktif</label>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={activeInst.activePeriod}
                onChange={(e) => setInstForm({ ...activeInst, activePeriod: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Alamat Resmi</label>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={activeInst.address}
                onChange={(e) => setInstForm({ ...activeInst, address: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Telepon Sekretariat</label>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={activeInst.phone}
                onChange={(e) => setInstForm({ ...activeInst, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Email Resmi</label>
              <input
                type="email"
                disabled={!isSuperAdmin}
                value={activeInst.email}
                onChange={(e) => setInstForm({ ...activeInst, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
          </div>

          {isSuperAdmin && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
              >
                <Save className="w-3.5 h-3.5" /> Simpan Identitas Lembaga
              </button>
            </div>
          )}
        </form>
      )}

      {tab === 'MEDIA' && isSuperAdmin && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#005F99]/10 text-[#005F99] flex items-center justify-center shrink-0">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#093F69]">Manajemen Gambar Website (Khusus Super Admin)</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Unggah foto asli berformat PNG, JPG, atau WEBP untuk mengganti Logo Resmi, Banner Beranda Utama, serta foto Gedung Ma’had Putra &amp; Ma’had Putri secara langsung tanpa mengubah kode. Gambar otomatis dioptimalkan saat diunggah.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Foto Banner Beranda Utama */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="relative aspect-[16/9] bg-[#093F69] overflow-hidden">
                {dataset.institution.heroBannerDataUrl ? (
                  <img
                    src={dataset.institution.heroBannerDataUrl}
                    alt="Pratinjau Foto Banner Beranda"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover block"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#073355] via-[#093F69] to-[#005F99] flex flex-col items-center justify-center p-6 text-center text-white">
                    <ImageIcon className="w-8 h-8 text-[#EDC72A] mb-2" />
                    <p className="text-xs font-semibold">Belum Ada Foto Beranda Diunggah</p>
                    <p className="text-[11px] text-sky-100/80 mt-0.5">Unggah foto resmi agar menjadi satu-satunya tampilan beranda.</p>
                  </div>
                )}
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-900/75 text-white">
                  {dataset.institution.heroBannerDataUrl ? 'Foto Unggahan Aktif' : 'Belum Diunggah'}
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#093F69]">Foto Banner Beranda Utama</h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Ditampilkan pada bagian utama (Hero Section) halaman publik SIMA’HAD. Disarankan rasio lanskap 16:9.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#005F99] rounded-lg cursor-pointer hover:bg-[#0075BA] whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{mediaBusyKey === 'HERO_BANNER' ? 'Mengunggah...' : 'Ganti Foto Beranda'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={mediaBusyKey !== null}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleUploadWebsiteMedia('HERO_BANNER', file, undefined, 'Foto Banner Beranda');
                      }}
                      className="hidden"
                    />
                  </label>
                  {dataset.institution.heroBannerDataUrl && (
                    <button
                      type="button"
                      disabled={mediaBusyKey !== null}
                      onClick={() => void handleResetWebsiteMedia('HERO_BANNER', undefined, 'Foto Banner Beranda')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#64748B] border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset ke Bawaan
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 2. Logo Resmi Institusi */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="relative aspect-[16/9] bg-gradient-to-br from-[#093F69] via-[#055A92] to-[#0075BA] flex flex-col items-center justify-center gap-3 p-6">
                <InstitutionLogo logoDataUrl={dataset.institution.logoDataUrl} size="lg" />
                <div className="text-center text-white">
                  <p className="text-sm font-bold">{dataset.institution.appName}</p>
                  <p className="text-[11px] text-[#EDC72A]">{dataset.institution.unitName}</p>
                </div>
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-900/75 text-white">
                  {dataset.institution.logoDataUrl ? 'Logo Resmi Aktif' : 'Monogram Default'}
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#093F69]">Logo Resmi Institusi</h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Ditampilkan di Header Beranda, Halaman Login, Sidebar Dashboard, Kop Surat Resmi, dan Kartu Hasil Evaluasi Akhir. Disarankan PNG transparan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#005F99] rounded-lg cursor-pointer hover:bg-[#0075BA] whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{mediaBusyKey === 'LOGO' ? 'Mengunggah...' : 'Ganti Logo Resmi'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={mediaBusyKey !== null}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleUploadWebsiteMedia('LOGO', file, undefined, 'Logo Resmi Institusi');
                      }}
                      className="hidden"
                    />
                  </label>
                  {dataset.institution.logoDataUrl && (
                    <button
                      type="button"
                      disabled={mediaBusyKey !== null}
                      onClick={() => void handleResetWebsiteMedia('LOGO', undefined, 'Logo Resmi Institusi')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#64748B] border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset ke Default
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 3 & 4. Foto Gedung Asrama (Ma’had Putra & Ma’had Putri) */}
            {dataset.dormitories.map((dorm) => {
              const isCustomDormImg = dorm.imageUrl.startsWith('data:image/');
              const busyKey = `DORM_${dorm.id}`;
              return (
                <div key={dorm.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                  <div className="relative aspect-[16/9] bg-slate-100 overflow-hidden">
                    <img
                      src={dorm.imageUrl}
                      alt={`Pratinjau Foto ${dorm.name}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-900/75 text-white">
                      {isCustomDormImg ? 'Foto Kustom Aktif' : 'Foto Bawaan'}
                    </div>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#093F69]">Foto Gedung {dorm.name}</h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Ditampilkan pada kartu gedung di menu Manajemen Asrama ({dorm.code} · {dorm.addressNote}).
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#005F99] rounded-lg cursor-pointer hover:bg-[#0075BA] whitespace-nowrap">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{mediaBusyKey === busyKey ? 'Mengunggah...' : `Ganti Foto ${dorm.name}`}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={mediaBusyKey !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleUploadWebsiteMedia('DORMITORY', file, dorm.id, `Foto Gedung ${dorm.name}`);
                          }}
                          className="hidden"
                        />
                      </label>
                      {isCustomDormImg && (
                        <button
                          type="button"
                          disabled={mediaBusyKey !== null}
                          onClick={() => void handleResetWebsiteMedia('DORMITORY', dorm.id, `Foto Gedung ${dorm.name}`)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#64748B] border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reset ke Bawaan
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'AKUN' && (
        <div className="space-y-4">
          {/* Protection Lock Banner */}
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-start gap-2.5 text-emerald-950">
              <ShieldCheck className="w-4 h-4 text-[#1A9343] shrink-0 mt-0.5" />
              <p>
                <strong>Proteksi Akun &amp; Data {protectionLocked ? 'Terkunci Aman' : 'Mode Pemeliharaan'}:</strong>{' '}
                Akun Super Admin Utama dan seluruh akun pengelola/mahasantri terdaftar tersimpan permanen bersama data pembinaan serta logo/gambar website meskipun ada pembaruan fitur.
              </p>
            </div>
          </div>

          {/* Quick-Create Pengurus Panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#093F69]">Buat Akun Pengurus UPT. Ma’had Al-Jami’ah</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Pilih jabatan pengurus untuk membuat akun dengan aturan login resmi: <strong>Mudir &amp; Sekretaris</strong> wajib menggunakan <strong>NIP</strong>, <strong>Pengasuh ASN</strong> menggunakan <strong>NIP</strong> sedangkan <strong>Pengasuh Non-ASN</strong> boleh menggunakan NIK/NIM/ID lain, serta <strong>Musyrif &amp; Musyrifah</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCreateStaffModal('MUDIR')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" /> Tambah Akun Pengelola Baru
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {QUICK_PENGURUS_CATEGORIES.map((cat) => {
                const preset = getStaffPreset(cat)!;
                const existingCount = uniqueUsers.filter((u) => inferStaffCategory(u) === cat && u.role !== 'MAHASANTRI').length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => openCreateStaffModal(cat)}
                    className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#005F99] hover:bg-sky-50/40 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-[#093F69]">+ {preset.shortLabel}</span>
                      <span className="text-[11px] font-mono text-[#64748B]">{existingCount} akun</span>
                    </div>
                    <p className="text-[11px] text-[#64748B] leading-snug">
                      {cat === 'MUDIR' || cat === 'SEKRETARIS'
                        ? 'Login NIP (Wajib ASN)'
                        : cat === 'PENGASUH'
                          ? 'ASN: NIP · Non-ASN: NIK/ID'
                          : cat === 'MUSYRIF'
                            ? 'Ma’had Putra · NIP/ID/Email'
                            : 'Ma’had Putri · NIP/ID/Email'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
              {([
                { id: 'PENGURUS' as const, label: `Pengurus & Pimpinan (${staffUsers.length})` },
                { id: 'MAHASANTRI' as const, label: `Mahasantri (${studentUsers.length})` },
                { id: 'ALUMNI' as const, label: `Alumni (${alumniUsers.length})` },
                { id: 'ALL' as const, label: `Semua (${uniqueUsers.length})` },
              ]).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAccountFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                    accountFilter === f.id ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                placeholder="Cari nama, NIP, ID, NIM, jabatan..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
          </div>

          {/* Users Table */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
            {filteredUsers.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#64748B] space-y-2">
                <Users className="w-7 h-7 text-slate-300 mx-auto" />
                <p>Belum ada akun yang sesuai dengan filter pencarian.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[820px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#64748B]">
                    <th className="py-2.5 px-3">Nama &amp; Jabatan</th>
                    <th className="py-2.5 px-3">Identitas Login (NIP / ID / Email)</th>
                    <th className="py-2.5 px-3">Peran &amp; Wilayah</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Kontrol Akun</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.slice(0, 100).map((u) => {
                    const dormName = dataset.dormitories.find((d) => d.id === u.scopeDormitoryId)?.name;
                    const floorName = dataset.floors.find((f) => f.id === u.scopeFloorId)?.name;
                    const hasRealEmail = u.email && !u.email.endsWith('@pengurus.simahad.internal');
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-[#1E293B]">{u.fullName}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {u.roleLabel}
                            {u.employmentStatus ? ` · ${u.employmentStatus === 'ASN' ? 'ASN' : 'Non-ASN'}` : ''}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[#1E293B] space-y-0.5">
                          {u.nip && (
                            <p>
                              <span className="text-[#64748B]">NIP:</span> <span className="font-semibold text-[#005F99]">{u.nip}</span>
                            </p>
                          )}
                          {u.identityNumber && (
                            <p>
                              <span className="text-[#64748B]">
                                {u.identityType === 'ID_PENGURUS'
                                  ? 'ID Pengurus'
                                  : u.identityType === 'NIDN'
                                    ? 'NIDN/NUPTK'
                                    : u.identityType || 'ID'}
                                :
                              </span>{' '}
                              <span className="font-semibold text-[#005F99]">{u.identityNumber}</span>
                            </p>
                          )}
                          {u.nim && (
                            <p>
                              <span className="text-[#64748B]">NIM:</span> {u.nim}
                            </p>
                          )}
                          {hasRealEmail ? (
                            <p className="text-[#64748B]">{u.email}</p>
                          ) : (
                            <p className="text-[#64748B] italic font-sans">Login menggunakan NIP / Nomor Identitas</p>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 font-medium text-[#005F99]">
                            <Shield className="w-3 h-3" /> {u.role}
                          </span>
                          {(dormName || floorName) && (
                            <p className="text-[11px] text-[#64748B]">
                              {[dormName, floorName].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusText status={u.status} />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-3">
                            {isProtectedPrimarySuperAdmin(u) && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1A9343]">
                                <Lock className="w-3 h-3" /> Terkunci
                              </span>
                            )}
                            {u.role !== 'MAHASANTRI' &&
                              u.role !== 'ALUMNI' &&
                              !isProtectedPrimarySuperAdmin(u) &&
                              (isSuperAdmin || (!protectionLocked && u.role !== 'SUPER_ADMIN')) && (
                                <button
                                  type="button"
                                  onClick={() => openEditStaffModal(u)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F99] hover:underline"
                                >
                                  <Pencil className="w-3 h-3" /> Edit
                                </button>
                              )}
                            {u.id !== user.id &&
                              !isProtectedPrimarySuperAdmin(u) &&
                              (isSuperAdmin || !protectionLocked) && (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleUserStatus(u.id, u.status)}
                                  className="text-xs font-semibold text-[#0075BA] hover:underline"
                                >
                                  {u.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                              )}
                            {u.id !== user.id &&
                              !isProtectedPrimarySuperAdmin(u) &&
                              (isSuperAdmin || u.role !== 'SUPER_ADMIN') && (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => setDeleteUserTarget(u)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] hover:underline disabled:opacity-50"
                                >
                                  <Trash2 className="w-3 h-3" /> Hapus
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'DATABASE' && (
        <div className="space-y-5 max-w-3xl text-xs">
          {isSuperAdmin && <MaintenanceModeCard />}
          {isSuperAdmin && (
            <PermanentStorageCard
              onDownloadManualBackup={() => void handleDownloadServerBackup()}
              manualBackupBusy={submitting}
            />
          )}
          {/* Card 1: Kunci Proteksi Akun, Data Pembinaan & Media Website */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    protectionLocked ? 'bg-emerald-50 text-[#1A9343]' : 'bg-amber-50 text-[#D97706]'
                  }`}
                >
                  {protectionLocked ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-[#093F69]">
                    Kunci Proteksi Akun, Data Pembinaan &amp; Media Website —{' '}
                    <span className={protectionLocked ? 'text-[#1A9343]' : 'text-[#D97706]'}>
                      {protectionLocked ? 'TERKUNCI AMAN' : 'TERBUKA SEMENTARA'}
                    </span>
                  </h2>
                  <p className="text-[#64748B] leading-relaxed">
                    Saat terkunci, <strong>Akun Super Admin Utama</strong>, seluruh akun terdaftar ({dataset.users.length} akun), seluruh data pembinaan ({dataset.students.length} mahasantri, {dataset.attendances.length} presensi, {dataset.coachingJournals.length} jurnal, {dataset.evaluationRecords.length} evaluasi), serta <strong>Logo Resmi, Banner Beranda, dan Foto Gedung</strong> dilindungi penuh dengan cadangan otomatis harian dan tidak dapat direset atau ditimpa saat pembaruan fitur.
                  </p>
                </div>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleToggleDataProtection(!protectionLocked)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                    protectionLocked
                      ? 'text-[#1E293B] border border-slate-300 hover:bg-slate-50'
                      : 'text-white bg-[#1A9343] hover:bg-emerald-700'
                  }`}
                >
                  {protectionLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  {protectionLocked ? 'Buka Kunci Sementara' : 'Aktifkan Kunci Proteksi'}
                </button>
              )}
            </div>

            {isSuperAdmin && (
              <div className="flex flex-wrap gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDownloadServerBackup()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh Backup JSON Lengkap
                </button>
                <label className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-[#1E293B] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Pulihkan dari Backup (.json / .json.gz)</span>
                  <input
                    type="file"
                    accept="application/json,.json,.gz,application/gzip"
                    disabled={submitting}
                    onChange={(e) => void handleRestoreBackupFile(e)}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Card 1B: Pencadangan Otomatis #1 — Firebase Cloud Firestore */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-sky-50 text-[#005F99] flex items-center justify-center shrink-0">
                  <Cloud className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#093F69]">
                      Pencadangan Otomatis #1: Firebase Cloud Firestore
                    </h2>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1A9343]">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Aktif Otomatis (Real-time)
                    </span>
                  </div>
                  <p className="text-[#64748B] leading-relaxed">
                    Setiap perubahan akun pengguna, foto profil, data mahasantri, laporan fasilitas, kegiatan, jurnal, evaluasi, serta logo/banner lembaga disalin per data ke Cloud Firestore selama pengguna masuk dengan akun Google, dan dipulihkan saat Super Admin masuk dengan Google. Salinan lengkap seluruh data ditangani oleh Penyimpanan Permanen di atas.
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-[#64748B]">
                    <span>
                      Koneksi Cloud:{' '}
                      <strong className={cloudStatus?.connection === 'connected' ? 'text-[#1A9343]' : 'text-[#D97706]'}>
                        {cloudStatus ? (cloudStatus.connection === 'connected' ? 'Terhubung' : 'Offline') : 'Memeriksa...'}
                      </strong>
                    </span>
                    <span>
                      Sesi Google Cloud:{' '}
                      <strong className={cloudStatus?.firebaseSignedIn ? 'text-[#1A9343]' : 'text-[#64748B]'}>
                        {cloudStatus?.firebaseSignedIn
                          ? cloudStatus.firebaseEmail
                          : 'Belum masuk via Google (Gunakan tombol Masuk dengan Google untuk sinkronisasi)'}
                      </strong>
                    </span>
                    {cloudStatus?.lastCloudUpdatedAt && (
                      <span className="tabular-nums">
                        Terakhir tersimpan di Cloud: <strong>{formatDateTimeWita(cloudStatus.lastCloudUpdatedAt)}</strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  disabled={cloudSyncing || submitting}
                  onClick={() => void handleSyncToFirebaseCloud()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  {cloudSyncing ? 'Menyinkronkan...' : 'Sinkronkan Penuh Sekarang'}
                </button>
              )}
            </div>
            {lastCloudSync && (
              <p className="text-[11px] text-[#1A9343] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Sinkronisasi berhasil ({formatDateTimeWita(lastCloudSync.syncedAt)}): Profil &amp; Media Lembaga, {lastCloudSync.syncedDormitories} gedung asrama, {lastCloudSync.syncedStudents} mahasantri, {lastCloudSync.syncedActivities} kegiatan, dan {lastCloudSync.syncedAnnouncements} pengumuman tersimpan di Firestore.
              </p>
            )}
          </div>

          {/* Card 1C: Pencadangan Otomatis #2 — Google Drive */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-[#1A9343] flex items-center justify-center shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#093F69]">
                      Pencadangan Otomatis #2: Google Drive
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        driveBackup.connected && driveBackup.autoEnabled ? 'text-[#1A9343]' : 'text-[#64748B]'
                      }`}
                    >
                      {driveBackup.connected && driveBackup.autoEnabled ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Aktif Otomatis
                        </>
                      ) : driveBackup.connected ? (
                        'Dijeda Sementara'
                      ) : (
                        'Menunggu Koneksi Google Drive'
                      )}
                    </span>
                  </div>
                  <p className="text-[#64748B] leading-relaxed">
                    Menyimpan salinan cadangan JSON lengkap (seluruh akun terdaftar, foto profil, data pembinaan, laporan kerusakan, dan media website) secara otomatis ke folder{' '}
                    <code className="font-mono text-[11px] text-[#093F69] bg-slate-100 px-1.5 py-0.5 rounded">
                      {DRIVE_BACKUP_FOLDER_NAME}
                    </code>{' '}
                    di Google Drive Anda setiap kali terjadi perubahan data.
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-[#64748B]">
                    <span>
                      Status Google Drive:{' '}
                      <strong className={driveBackup.connected ? 'text-[#1A9343]' : 'text-[#D97706]'}>
                        {driveBackup.connected
                          ? `Terhubung (${driveBackup.connectedEmail || 'Akun Google'})`
                          : 'Belum terhubung di sesi ini'}
                      </strong>
                    </span>
                    {driveBackup.lastBackupAt && (
                      <span className="tabular-nums">
                        Cadangan Drive terakhir: <strong>{formatDateTimeWita(driveBackup.lastBackupAt)}</strong>
                      </span>
                    )}
                  </div>
                  {driveBackup.lastError && (
                    <p className="text-[11px] text-[#DC2626] pt-1">{driveBackup.lastError}</p>
                  )}
                </div>
              </div>

              {isSuperAdmin && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!driveBackup.connected ? (
                    <button
                      type="button"
                      disabled={driveConnecting || submitting}
                      onClick={() => void handleConnectGoogleDrive()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#1F1F1F] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-sm disabled:opacity-50 whitespace-nowrap"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                      </svg>
                      <span>{driveConnecting ? 'Menghubungkan...' : 'Hubungkan Google Drive'}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={driveBackup.syncing || submitting}
                        onClick={() => void handleBackupToDriveNow()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        {driveBackup.syncing ? 'Mencadangkan...' : 'Cadangkan ke Drive Sekarang'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDriveAutoBackupEnabled(!driveBackup.autoEnabled)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-[#1E293B] border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      >
                        {driveBackup.autoEnabled ? 'Jeda Otomatis' : 'Aktifkan Otomatis'}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {isSuperAdmin && driveBackup.connected && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#093F69]">
                    Riwayat Cadangan Tersimpan di Google Drive ({driveFiles.length})
                  </p>
                  <button
                    type="button"
                    disabled={driveLoadingFiles}
                    onClick={() => void handleRefreshDriveFiles()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005F99] hover:underline disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${driveLoadingFiles ? 'animate-spin' : ''}`} />
                    {driveLoadingFiles ? 'Memuat...' : 'Segarkan Daftar'}
                  </button>
                </div>

                {driveFiles.length === 0 ? (
                  <p className="text-[11px] text-[#64748B] bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
                    {driveLoadingFiles
                      ? 'Memuat berkas cadangan dari folder Google Drive...'
                      : 'Belum ada berkas cadangan di folder Google Drive. Pencadangan otomatis pertama sedang disiapkan atau klik "Cadangkan ke Drive Sekarang".'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                    {driveFiles.slice(0, 8).map((file) => (
                      <div
                        key={file.id}
                        className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white hover:bg-slate-50/70"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-semibold text-[#1E293B] truncate">
                            {file.name}
                          </p>
                          <p className="text-[11px] text-[#64748B] tabular-nums">
                            {formatDateTimeWita(file.modifiedTime || file.createdTime)} ·{' '}
                            {formatFileSizeShort(file.sizeBytes)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#64748B] border border-slate-200 rounded-md hover:bg-slate-100"
                            >
                              <ExternalLink className="w-3 h-3" /> Lihat
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setRestoreDriveConfirmFile(file)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#005F99] border border-[#005F99]/30 rounded-md hover:bg-sky-50 disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" /> Pulihkan
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setDeleteDriveConfirmFile(file)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#DC2626] border border-red-200 rounded-md hover:bg-red-50 disabled:opacity-50"
                            aria-label={`Hapus cadangan ${file.name}`}
                          >
                            <Trash2 className="w-3 h-3" /> Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Card 2: Akun & Data Demonstrasi */}
          {isSuperAdmin && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-[#005F99] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-[#1E293B]">Akun &amp; Data Simulasi / Demonstrasi</h2>
                  {demoUserCount > 0 ? (
                    <p className="text-[#64748B] leading-relaxed">
                      Saat ini aktif <strong>{demoUserCount} akun demo/simulasi</strong> beserta data contohnya untuk pengujian
                      seluruh portal. Menghapusnya hanya membersihkan data contoh bawaan; akun yang terdaftar, data yang Anda
                      masukkan, identitas lembaga, logo, dan foto gedung tetap utuh.
                    </p>
                  ) : (
                    <p className="text-[#64748B] leading-relaxed">
                      Tidak ada akun demo atau simulasi yang aktif. Anda dapat mengaktifkannya kembali kapan saja di mode
                      pengembangan untuk menguji seluruh portal (Pimpinan hingga Mahasantri) tanpa menimpa data nyata.
                    </p>
                  )}
                </div>
              </div>
              {demoUserCount > 0 ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setResetConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-[#DC2626] border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-45"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus Semua Akun &amp; Data Demo
                </button>
              ) : !publicOverview?.isProduction ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSeedDemo()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-45"
                >
                  <Database className="w-3.5 h-3.5" /> Aktifkan Akun &amp; Data Simulasi
                </button>
              ) : null}
            </div>
          )}
        </div>
      )}

      <Modal
        open={staffModalOpen}
        title={editingUserId ? 'Edit Akun Pengelola' : 'Tambah Akun Pengelola Baru'}
        onClose={() => {
          setStaffModalOpen(false);
          setEditingUserId(null);
        }}
      >
        <form onSubmit={handleSaveStaffAccount} className="space-y-4 text-xs">
          {/* 1. Nama Lengkap */}
          <div>
            <label htmlFor="staff-fullname" className="block font-semibold text-[#1E293B] mb-1">
              Nama Lengkap <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="staff-fullname"
              type="text"
              required
              minLength={2}
              value={staffForm.fullName}
              onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
              placeholder="Contoh: Dr. H. Ahmad Syahrir, M.Ag"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
            />
          </div>

          {/* 2. Jabatan (Menggantikan Role Sistem & Label Jabatan) */}
          <div>
            <label htmlFor="staff-category" className="block font-semibold text-[#1E293B] mb-1">
              Jabatan <span className="text-[#DC2626]">*</span>
            </label>
            <select
              id="staff-category"
              value={staffForm.staffCategory}
              onChange={(e) => handleSelectStaffCategory(e.target.value as StaffCategory)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium focus:outline-none focus:border-[#005F99]"
            >
              {STAFF_PRESETS.filter((p) => p.category !== 'SUPER_ADMIN').map((p) => (
                <option key={p.category} value={p.category}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-[#005F99] bg-sky-50 border border-sky-200/80 rounded-lg px-3 py-2">
              {activePreset.loginHint}
            </p>
          </div>

          {/* 3. Status Kepegawaian (ASN vs Non-ASN untuk Pengasuh & Musyrif/Musyrifah) */}
          {!activePreset.requiresNip && (
            <div className="space-y-1.5">
              <span className="block font-semibold text-[#1E293B]">Status Kepegawaian</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setStaffForm((prev) => ({
                      ...prev,
                      employmentStatus: 'ASN',
                    }))
                  }
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                    staffForm.employmentStatus === 'ASN'
                      ? 'bg-[#005F99] text-white border-[#005F99]'
                      : 'bg-white text-[#64748B] border-slate-300 hover:border-[#005F99]'
                  }`}
                >
                  ASN (Login NIP)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStaffForm((prev) => ({
                      ...prev,
                      employmentStatus: 'NON_ASN',
                    }))
                  }
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                    staffForm.employmentStatus === 'NON_ASN'
                      ? 'bg-[#005F99] text-white border-[#005F99]'
                      : 'bg-white text-[#64748B] border-slate-300 hover:border-[#005F99]'
                  }`}
                >
                  Non-ASN (NIK / NIM / ID)
                </button>
              </div>
            </div>
          )}

          {/* 4. Kolom Tunggal NIP / NIM / NIK */}
          <div>
            <label htmlFor="staff-login-id" className="block font-semibold text-[#1E293B] mb-1">
              NIP / NIM / NIK{' '}
              {(activePreset.requiresNip || staffForm.staffCategory === 'PENGASUH') && (
                <span className="text-[#DC2626]">*</span>
              )}
            </label>
            <input
              id="staff-login-id"
              type="text"
              required={activePreset.requiresNip || staffForm.staffCategory === 'PENGASUH'}
              value={staffForm.loginId}
              onChange={(e) => setStaffForm({ ...staffForm, loginId: e.target.value })}
              placeholder={
                activePreset.requiresNip || staffForm.employmentStatus === 'ASN'
                  ? 'Masukkan NIP ASN (18 digit angka)'
                  : 'Masukkan NIK, NIM, atau Nomor Identitas lain'
              }
              className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
            />
          </div>

          {/* 5. Jenis Kelamin & No. HP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="staff-gender" className="block font-medium text-[#1E293B] mb-1">
                Jenis Kelamin
              </label>
              <select
                id="staff-gender"
                disabled={isGenderLocked}
                value={staffForm.gender}
                onChange={(e) => setStaffForm({ ...staffForm, gender: e.target.value as GenderType })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              >
                <option value="PUTRA">Laki-laki (Putra)</option>
                <option value="PUTRI">Perempuan (Putri)</option>
              </select>
            </div>
            <div>
              <label htmlFor="staff-phone" className="block font-medium text-[#1E293B] mb-1">
                No. HP / WhatsApp
              </label>
              <input
                id="staff-phone"
                type="text"
                value={staffForm.phone}
                onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                placeholder="Contoh: 085241009988"
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="staff-email" className="block font-medium text-[#1E293B] mb-1">
              Email (Opsional — untuk login Google / notifikasi)
            </label>
            <input
              id="staff-email"
              type="email"
              value={staffForm.email}
              onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
              placeholder="nama@uinkendari.ac.id (boleh dikosongkan)"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          {/* 5. Wilayah Penugasan (Untuk Pengasuh, Musyrif/ah, Mudabbir/ah) */}
          {showDormScope && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="staff-dorm" className="block font-medium text-[#1E293B] mb-1">
                  Wilayah Asrama
                </label>
                <select
                  id="staff-dorm"
                  value={staffForm.scopeDormitoryId}
                  onChange={(e) =>
                    setStaffForm({ ...staffForm, scopeDormitoryId: e.target.value, scopeFloorId: '' })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Seluruh Ma’had (Putra &amp; Putri)</option>
                  {dataset.dormitories.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              {showFloorScope && (
                <div>
                  <label htmlFor="staff-floor" className="block font-medium text-[#1E293B] mb-1">
                    Lantai Penugasan
                  </label>
                  <select
                    id="staff-floor"
                    value={staffForm.scopeFloorId}
                    onChange={(e) => setStaffForm({ ...staffForm, scopeFloorId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Pilih Lantai...</option>
                    {availableFloorsForScope.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* 6. Kata Sandi */}
          <div className="pt-2 border-t border-slate-200 space-y-3">
            <div className="flex items-center gap-1.5 text-[#093F69] font-semibold">
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {editingUserId
                  ? 'Ubah Kata Sandi (Opsional — kosongkan jika tidak berubah)'
                  : 'Kata Sandi Login Akun (Min. 8 Karakter)'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="staff-password" className="block font-medium text-[#1E293B] mb-1">
                  Kata Sandi {!editingUserId && <span className="text-[#DC2626]">*</span>}
                </label>
                <PasswordInput
                  id="staff-password"
                  required={!editingUserId}
                  minLength={editingUserId ? undefined : 8}
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  placeholder={editingUserId ? 'Isi jika ingin mengganti sandi' : 'Minimal 8 karakter'}
                  inputClassName="text-xs"
                />
              </div>
              <div>
                <label htmlFor="staff-password-confirm" className="block font-medium text-[#1E293B] mb-1">
                  Konfirmasi Kata Sandi {!editingUserId && <span className="text-[#DC2626]">*</span>}
                </label>
                <PasswordInput
                  id="staff-password-confirm"
                  required={!editingUserId || staffForm.password.length > 0}
                  minLength={!editingUserId || staffForm.password.length > 0 ? 8 : undefined}
                  value={staffForm.confirmPassword}
                  onChange={(e) => setStaffForm({ ...staffForm, confirmPassword: e.target.value })}
                  placeholder="Ulangi kata sandi"
                  inputClassName="text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setStaffModalOpen(false);
                setEditingUserId(null);
              }}
              className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : editingUserId ? 'Simpan Perubahan' : 'Buat Akun Pengurus'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Hapus semua akun & data demo?"
        message={`${demoUserCount} akun demo/simulasi beserta data contohnya (mahasantri contoh, presensi, perizinan, surat, dll.) akan dihapus. Akun terdaftar, data yang Anda masukkan, identitas lembaga, logo, dan foto gedung tetap utuh.`}
        confirmLabel="Ya, Hapus Data Demo"
        danger
        onConfirm={() => void handleResetDemo()}
        onCancel={() => setResetConfirmOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(restoreDriveConfirmFile)}
        title="Pulihkan Data dari Google Drive?"
        message={`Anda akan memulihkan seluruh data aplikasi dari berkas "${restoreDriveConfirmFile?.name || ''}". Data aktif saat ini akan digantikan oleh isi cadangan tersebut, lalu otomatis disinkronkan ke Firebase Cloud.`}
        confirmLabel="Ya, Pulihkan Data"
        onConfirm={() => void handleConfirmRestoreFromDrive()}
        onCancel={() => setRestoreDriveConfirmFile(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteDriveConfirmFile)}
        title="Hapus Berkas Cadangan di Google Drive?"
        message={`Berkas "${deleteDriveConfirmFile?.name || ''}" akan dihapus secara permanen dari folder ${DRIVE_BACKUP_FOLDER_NAME} di Google Drive Anda. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Ya, Hapus dari Drive"
        danger
        onConfirm={() => void handleConfirmDeleteFromDrive()}
        onCancel={() => setDeleteDriveConfirmFile(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteUserTarget)}
        title="Hapus Permanen Akun Pengguna?"
        message={
          deleteUserTarget
            ? `Akun "${deleteUserTarget.fullName}" (${deleteUserTarget.roleLabel || deleteUserTarget.role} · status ${deleteUserTarget.status} · ${deleteUserTarget.email}${deleteUserTarget.nim ? ` · NIM ${deleteUserTarget.nim}` : deleteUserTarget.nip ? ` · NIP ${deleteUserTarget.nip}` : ''}) akan dihapus secara permanen${deleteUserTarget.studentId ? ' beserta profil mahasantri yang tertaut' : ''}. Setelah dihapus, email/NIM/NIP yang sama dapat langsung digunakan untuk mendaftar ulang.`
            : ''
        }
        confirmLabel={submitting ? 'Menghapus...' : 'Ya, Hapus Akun'}
        danger
        onConfirm={() => void handleConfirmDeleteUser()}
        onCancel={() => {
          if (!submitting) setDeleteUserTarget(null);
        }}
      />
    </div>
  );
}
