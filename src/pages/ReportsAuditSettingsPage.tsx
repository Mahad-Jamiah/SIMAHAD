import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CheckCircle2,
  Database,
  Download,
  Image as ImageIcon,
  KeyRound,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  XCircle,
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
import { ConfirmDialog, InstitutionLogo, LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { formatDateTimeWita, formatDateWita } from '../lib/domainLogic';
import type { SystemRole } from '../types/simahad';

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
    const stuIds = new Set(students.map((s) => s.id));
    const atts = dataset.attendances.filter((a) => stuIds.has(a.studentId));
    const hadir = atts.filter((a) => a.status === 'HADIR').length;
    const terlambat = atts.filter((a) => a.status === 'TERLAMBAT').length;
    const izin = atts.filter((a) => a.status === 'IZIN').length;
    const sakit = atts.filter((a) => a.status === 'SAKIT').length;
    const alpa = atts.filter((a) => a.status === 'ALPA').length;
    const rate = atts.length > 0 ? Math.round(((hadir + terlambat) / atts.length) * 1000) / 10 : 0;

    const byFaculty = dataset.faculties.map((f) => ({
      name: f.code,
      Mahasantri: students.filter((s) => s.facultyId === f.id).length,
    }));

    return { students, atts, hadir, terlambat, izin, sakit, alpa, rate, byFaculty };
  }, [dataset, dormFilter, facultyFilter]);

  if (loading || !dataset || !summary) return <LoadingSkeleton rows={6} />;

  function exportReportExcel(format: 'xlsx' | 'csv') {
    const rows = summary!.students.map((s) => {
      const sAtt = summary!.atts.filter((a) => a.studentId === s.id);
      const h = sAtt.filter((a) => a.status === 'HADIR' || a.status === 'TERLAMBAT').length;
      const pct = sAtt.length > 0 ? Math.round((h / sAtt.length) * 100) : 0;
      return {
        NIM: s.nim,
        Nama: s.fullName,
        Gender: s.gender,
        Status: s.coachingStatus,
        KIP: s.kipStatus,
        'Total Sesi': sAtt.length,
        'Kehadiran (%)': pct,
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Pembinaan');
    XLSX.writeFile(wb, `Laporan_SIMAHAD_${new Date().toISOString().slice(0, 10)}.${format}`);
    void apiFetch('/api/audit/export', {
      method: 'POST',
      body: JSON.stringify({ reportName: 'Laporan Monitoring Pembinaan', format: format.toUpperCase() }),
    }).catch(() => {});
    pushToast('success', `Laporan berhasil diekspor ke ${format.toUpperCase()}.`);
  }

  function exportReportPdf() {
    const inst = dataset!.institution;
    const pdf = new jsPDF();
    pdf.setFontSize(12);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${inst.unitName} — ${inst.parentInstitution}`, 14, 16);
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Laporan Rekapitulasi Pembinaan · Periode ${inst.activePeriod} · Dicetak ${formatDateWita(new Date())}`, 14, 22);

    autoTable(pdf, {
      startY: 28,
      head: [['Metrik', 'Nilai Aktual']],
      body: [
        ['Total Mahasantri (Filter)', String(summary!.students.length)],
        ['Total Rekaman Presensi', String(summary!.atts.length)],
        ['Persentase Kehadiran', `${summary!.rate}%`],
        ['Rincian Status', `Hadir: ${summary!.hadir}, Terlambat: ${summary!.terlambat}, Izin: ${summary!.izin}, Sakit: ${summary!.sakit}, Alpa: ${summary!.alpa}`],
      ],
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
          <h1 className="text-xl font-bold text-[#093F69]">Monitoring &amp; Pelaporan Terpadu</h1>
          <p className="text-xs text-[#64748B]">
            Seluruh total dan persentase dihitung langsung dari rekaman database aktual. Aktivitas ekspor tercatat pada Audit Log.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 bg-white rounded-lg hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" /> Print Preview
          </button>
          <button
            type="button"
            onClick={() => exportReportExcel('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-200 bg-white rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => exportReportExcel('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#005F99]/30 text-[#005F99] bg-white rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={exportReportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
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
const DEFAULT_HERO_BANNER = '/assets/images/hero_campus_mahad_1796254993656.jpg';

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
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas browser tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime = isLogo && file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        let dataUrl = canvas.toDataURL(mime, isLogo ? 0.9 : 0.84);
        if (!isLogo && dataUrl.length > 1300000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        }
        if (isLogo && dataUrl.length > 380000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SettingsPage() {
  const { user, dataset, loading, apiFetch, refreshState, refreshPublicOverview, syncInstitutionToFirestore, pushToast } =
    useSimahad();

  const [tab, setTab] = useState<'LEMBAGA' | 'MEDIA' | 'VERIFIKASI' | 'AKUN' | 'DATABASE'>('LEMBAGA');
  const [mediaBusyKey, setMediaBusyKey] = useState<string | null>(null);
  const [instForm, setInstForm] = useState(() => dataset?.institution || null);
  const [newUserOpen, setNewUserOpen] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    email: '',
    fullName: '',
    role: 'PENGASUH' as SystemRole,
    roleLabel: 'Musyrif (Pengasuh)',
    gender: 'PUTRA',
    phone: '',
  });
  const [resetPwdModal, setResetPwdModal] = useState<{ id: string; ticketCode: string; targetName: string } | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const activeInst = instForm || dataset.institution;
  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const pendingRegCount = (dataset.registrationRequests ?? []).filter((r) => r.status === 'MENUNGGU_VERIFIKASI').length;
  const pendingResetCount = (dataset.passwordResetRequests ?? []).filter((r) => r.status === 'MENUNGGU_VERIFIKASI').length;
  const totalPendingVerif = pendingRegCount + pendingResetCount;

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 240 * 1024) {
      pushToast('error', 'Ukuran logo resmi maksimal 240KB (PNG/JPG/WEBP/SVG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setInstForm({ ...activeInst, logoDataUrl: String(reader.result) });
      pushToast('info', 'Pratinjau logo resmi dimuat. Klik "Simpan Identitas Lembaga" untuk menerapkan.');
    };
    reader.readAsDataURL(file);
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
      const maxWidth = target === 'LOGO' ? 480 : 1280;
      const dataUrl = await compressImageToDataUrl(file, maxWidth, target === 'LOGO');
      const res = await apiFetch<{ ok: boolean; institution?: typeof activeInst }>('/api/admin/media', {
        method: 'PUT',
        body: JSON.stringify({ target, dormitoryId, imageDataUrl: dataUrl }),
      });
      if (res.institution) {
        setInstForm(res.institution);
        await syncInstitutionToFirestore(res.institution).catch(() => {});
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
      const res = await apiFetch<{ ok: boolean; institution?: typeof activeInst }>('/api/admin/media', {
        method: 'PUT',
        body: JSON.stringify({ target, dormitoryId, imageDataUrl: null }),
      });
      if (res.institution) {
        setInstForm(res.institution);
        await syncInstitutionToFirestore(res.institution).catch(() => {});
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

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/users', { method: 'POST', body: JSON.stringify(newUserForm) });
      await refreshState();
      setNewUserOpen(false);
      setNewUserForm({ email: '', fullName: '', role: 'PENGASUH', roleLabel: 'Musyrif (Pengasuh)', gender: 'PUTRA', phone: '' });
      pushToast('success', 'Akun pengguna baru berhasil dibuat dan diaktifkan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membuat akun.');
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

  async function handleSeedDemo() {
    setSubmitting(true);
    try {
      await apiFetch('/api/admin/seed-demo', { method: 'POST' });
      await refreshState();
      await refreshPublicOverview();
      pushToast('success', 'Data demonstrasi sintetis (2 gedung, 6 lantai, 24 kamar, 120 mahasantri) berhasil di-seed.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal seed data demonstrasi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetDemo() {
    setSubmitting(true);
    try {
      await apiFetch('/api/admin/reset-demo', { method: 'POST' });
      await refreshState();
      await refreshPublicOverview();
      setResetConfirmOpen(false);
      pushToast('info', 'Data demonstrasi sintetis berhasil dibersihkan secara aman.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membersihkan data demo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResolveRegistration(id: string, approve: boolean) {
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/registrations/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ approve }),
      });
      await refreshState();
      pushToast(
        approve ? 'success' : 'info',
        approve
          ? 'Pendaftaran akun disetujui dan langsung diaktifkan pada SIMA’HAD.'
          : 'Permohonan pendaftaran akun telah ditolak.'
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses pendaftaran akun.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitPasswordReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetPwdModal) return;
    if (tempPassword.length < 8) {
      pushToast('error', 'Kata sandi sementara minimal 8 karakter.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/password-resets/${resetPwdModal.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          approve: true,
          temporaryPassword: tempPassword,
          resolutionNote: resetNote || undefined,
        }),
      });
      await refreshState();
      setResetPwdModal(null);
      setTempPassword('');
      setResetNote('');
      pushToast('success', 'Kata sandi baru berhasil ditetapkan (hash scrypt) dan tiket diselesaikan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses reset kata sandi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRejectPasswordReset(id: string) {
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/password-resets/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ approve: false }),
      });
      await refreshState();
      pushToast('info', 'Permohonan reset kata sandi ditolak.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menolak permohonan reset sandi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#093F69]">Pengaturan Kelembagaan, Akun &amp; Sistem</h1>
        <p className="text-xs text-[#64748B]">
          Konfigurasi identitas UPT. Ma’had Al-Jami’ah UIN Kendari, verifikasi pendaftaran akun &amp; lupa sandi, manajemen RBAC, dan data sistem.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {([
          { id: 'LEMBAGA' as const, label: 'Identitas & Logo Resmi' },
          ...(isSuperAdmin ? [{ id: 'MEDIA' as const, label: 'Gambar Website' }] : []),
          {
            id: 'VERIFIKASI' as const,
            label: `Verifikasi Akun & Reset Sandi (${totalPendingVerif})`,
          },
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
                <img
                  src={dataset.institution.heroBannerDataUrl || DEFAULT_HERO_BANNER}
                  alt="Pratinjau Foto Banner Beranda"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-900/75 text-white">
                  {dataset.institution.heroBannerDataUrl ? 'Foto Kustom Aktif' : 'Foto Bawaan'}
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
                    Ditampilkan di Header Beranda, Halaman Login, Sidebar Dashboard, dan Kop Cetak LHPM. Disarankan PNG transparan.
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

      {tab === 'VERIFIKASI' && (
        <div className="space-y-6">
          {/* Pending Account Registrations */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#005F99]" />
                <div>
                  <h2 className="text-sm font-bold text-[#093F69]">
                    Verifikasi Pendaftaran Akun Baru ({pendingRegCount} Menunggu)
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Setiap pendaftaran dari halaman Login otomatis masuk ke daftar ini untuk diverifikasi sebelum aktif.
                  </p>
                </div>
              </div>
            </div>

            {(dataset.registrationRequests ?? []).length === 0 ? (
              <p className="text-xs text-[#64748B] py-4 text-center border border-dashed border-slate-200 rounded-lg">
                Belum ada permohonan pendaftaran akun baru.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px] text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[#64748B]">
                      <th className="py-2.5 px-3">Tiket &amp; Waktu</th>
                      <th className="py-2.5 px-3">Nama &amp; Identitas</th>
                      <th className="py-2.5 px-3">Peran &amp; Ma’had</th>
                      <th className="py-2.5 px-3">Kontak HP</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Tindak Lanjut Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(dataset.registrationRequests ?? []).map((reg) => (
                      <tr key={reg.id}>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#005F99]">{reg.ticketCode}</p>
                          <p className="text-[11px] text-[#64748B]">{formatDateTimeWita(reg.createdAt)}</p>
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-[#1E293B]">{reg.fullName}</p>
                          <p className="font-mono text-[11px] text-[#64748B]">
                            {reg.email} {reg.nim ? `· NIM ${reg.nim}` : reg.nip ? `· NIP ${reg.nip}` : ''}
                          </p>
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-[#093F69]">{reg.requestedRole}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {reg.gender === 'PUTRA' ? 'Ma’had Putra' : 'Ma’had Putri'}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#1E293B]">{reg.phone}</td>
                        <td className="py-2.5 px-3">
                          <StatusText status={reg.status} />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {reg.status === 'MENUNGGU_VERIFIKASI' ? (
                            <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleResolveRegistration(reg.id, true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1A9343] rounded-md hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Setujui &amp; Aktifkan
                              </button>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleResolveRegistration(reg.id, false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-md hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
                              >
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                                Tolak
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#64748B]">
                              {reg.reviewedBy || '-'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pending Forgot Password Requests */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#005F99]" />
              <div>
                <h2 className="text-sm font-bold text-[#093F69]">
                  Permohonan Lupa Kata Sandi ({pendingResetCount} Menunggu)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Verifikasi identitas pemohon lalu tetapkan kata sandi sementara yang aman (di-hash scrypt di server).
                </p>
              </div>
            </div>

            {(dataset.passwordResetRequests ?? []).length === 0 ? (
              <p className="text-xs text-[#64748B] py-4 text-center border border-dashed border-slate-200 rounded-lg">
                Belum ada permohonan reset kata sandi.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px] text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[#64748B]">
                      <th className="py-2.5 px-3">Tiket &amp; Waktu</th>
                      <th className="py-2.5 px-3">NIM / Email Diajukan</th>
                      <th className="py-2.5 px-3">Akun Cocok di Sistem</th>
                      <th className="py-2.5 px-3">Kontak &amp; Keterangan</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Tindak Lanjut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(dataset.passwordResetRequests ?? []).map((rst) => (
                      <tr key={rst.id}>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#005F99]">{rst.ticketCode}</p>
                          <p className="text-[11px] text-[#64748B]">{formatDateTimeWita(rst.createdAt)}</p>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#1E293B]">{rst.identifier}</td>
                        <td className="py-2.5 px-3">
                          {rst.matchedUserName ? (
                            <>
                              <p className="font-semibold text-[#1E293B]">{rst.matchedUserName}</p>
                              <p className="text-[11px] text-[#0075BA]">{rst.matchedUserRole}</p>
                            </>
                          ) : (
                            <span className="text-[#DC2626]">Tidak cocok dengan akun terdaftar</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-mono text-[#1E293B]">{rst.contactPhone || '-'}</p>
                          <p className="text-[11px] text-[#64748B]">{rst.reason || '-'}</p>
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusText status={rst.status} />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {rst.status === 'MENUNGGU_VERIFIKASI' ? (
                            <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                              {rst.matchedUserId && (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => {
                                    setTempPassword('');
                                    setResetNote('');
                                    setResetPwdModal({
                                      id: rst.id,
                                      ticketCode: rst.ticketCode,
                                      targetName: rst.matchedUserName || rst.identifier,
                                    });
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#005F99] rounded-md hover:bg-[#0075BA] whitespace-nowrap"
                                >
                                  Atur Sandi Baru
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleRejectPasswordReset(rst.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-md hover:bg-red-50 whitespace-nowrap"
                              >
                                Tolak
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#64748B]">{rst.resolvedBy || '-'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'AKUN' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setNewUserOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
            >
              <UserPlus className="w-3.5 h-3.5" /> Tambah Akun Pengelola
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[740px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[#64748B]">
                  <th className="py-2.5 px-3">Nama Lengkap</th>
                  <th className="py-2.5 px-3">Email / NIM</th>
                  <th className="py-2.5 px-3">Peran RBAC</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Kontrol Akun</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.users.slice(0, 30).map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-3 font-semibold text-[#1E293B]">{u.fullName}</td>
                    <td className="py-2.5 px-3 font-mono text-[#64748B]">{u.email} {u.nim ? `· ${u.nim}` : ''}</td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-1 font-medium text-[#005F99]">
                        <Shield className="w-3 h-3" /> {u.roleLabel} ({u.role})
                      </span>
                    </td>
                    <td className="py-2.5 px-3"><StatusText status={u.status} /></td>
                    <td className="py-2.5 px-3 text-right">
                      {u.id !== user.id && (
                        <button
                          type="button"
                          onClick={() => void handleToggleUserStatus(u.id, u.status)}
                          className="text-xs font-semibold text-[#0075BA] hover:underline"
                        >
                          {u.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'DATABASE' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-2xl text-xs">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-[#005F99] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[#1E293B]">Dataset Demonstrasi Sintetis (Development)</h2>
              <p className="text-[#64748B] leading-relaxed">
                Berisi 2 gedung asrama, 6 lantai, 24 kamar, 120 mahasantri, 6 Mudabbir/Mudabbirah, 4 Pengasuh, 2 Pimpinan, 1 Admin/Operator, dan 1 Super Admin. Data ini sepenuhnya sintetis dan bukan data aktual UPT. Ma’had Al-Jami’ah UIN Kendari.
              </p>
            </div>
          </div>

          {isSuperAdmin ? (
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSeedDemo()}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Seed Ulang Data Demonstrasi
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setResetConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-[#DC2626] border border-red-200 rounded-lg hover:bg-red-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> Bersihkan Data Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `SIMAHAD_Backup_${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  pushToast('success', 'Cadangan JSON administratif berhasil diunduh.');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> Unduh Backup JSON
              </button>
            </div>
          ) : (
            <p className="text-[#64748B]">Hanya Super Admin yang memiliki akses ke operasi seed, reset, dan backup sistem.</p>
          )}
        </div>
      )}

      <Modal open={newUserOpen} title="Tambah Akun Pengelola Baru" onClose={() => setNewUserOpen(false)}>
        <form onSubmit={handleCreateUser} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Nama Lengkap</label>
            <input
              type="text"
              required
              value={newUserForm.fullName}
              onChange={(e) => setNewUserForm({ ...newUserForm, fullName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Email Institusi</label>
            <input
              type="email"
              required
              value={newUserForm.email}
              onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Role Sistem</label>
              <select
                value={newUserForm.role}
                onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value as SystemRole })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {isSuperAdmin && <option value="SUPER_ADMIN">SUPER_ADMIN</option>}
                <option value="ADMIN_OPERATOR">ADMIN_OPERATOR</option>
                <option value="PIMPINAN">PIMPINAN</option>
                <option value="PENGASUH">PENGASUH</option>
                <option value="MUDABBIR">MUDABBIR</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Label Jabatan</label>
              <input
                type="text"
                required
                value={newUserForm.roleLabel}
                onChange={(e) => setNewUserForm({ ...newUserForm, roleLabel: e.target.value })}
                placeholder="Misal: Musyrifah / Mudabbirah"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewUserOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Buat Akun</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(resetPwdModal)}
        title={`Tetapkan Kata Sandi Baru (${resetPwdModal?.ticketCode || ''})`}
        subtitle={`Target akun: ${resetPwdModal?.targetName || ''}. Sandi disimpan terenkripsi hash scrypt.`}
        onClose={() => setResetPwdModal(null)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleSubmitPasswordReset} className="space-y-4 text-xs">
          <div>
            <label htmlFor="admin-temp-pwd" className="block font-medium mb-1">
              Kata Sandi Sementara (Min. 8 Karakter)
            </label>
            <input
              id="admin-temp-pwd"
              type="password"
              required
              minLength={8}
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              placeholder="Masukkan sandi baru minimal 8 karakter"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="admin-reset-note" className="block font-medium mb-1">
              Catatan Penyelesaian (Opsional)
            </label>
            <input
              id="admin-reset-note"
              type="text"
              value={resetNote}
              onChange={(e) => setResetNote(e.target.value)}
              placeholder="contoh: Sandi sementara dikirim via WhatsApp resmi"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetPwdModal(null)}
              className="px-4 py-2 border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
            >
              Simpan &amp; Selesaikan
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Bersihkan Data Demonstrasi?"
        message="Seluruh data sintetis (mahasantri, kamar, kegiatan, presensi, perizinan) akan dikosongkan. Akun Super Admin dan identitas lembaga tetap dipertahankan."
        confirmLabel="Ya, Bersihkan"
        danger
        onConfirm={() => void handleResetDemo()}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
