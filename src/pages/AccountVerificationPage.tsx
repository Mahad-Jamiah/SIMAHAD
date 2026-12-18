import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Copy, KeyRound, MessageCircle, Pencil, ShieldCheck, Trash2, UserCheck, XCircle } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { ConfirmDialog, LoadingSkeleton, Modal, PasswordInput, StatusText } from '../components/UiPrimitives';
import { formatDateTimeWita } from '../lib/domainLogic';
import { buildAccountApprovalWaUrl, buildPasswordResetWaUrl } from '../lib/featureHelpers';
import { isProtectedPrimarySuperAdmin } from '../lib/dataProtection';
import { isGraduationPending } from '../lib/graduationVerification';
import { GraduationVerificationPanel } from '../components/GraduationVerificationPanel';
import type { UserAccount } from '../types/simahad';

type StatusFilter = 'ALL' | 'PENDING' | 'PROCESSED';

export default function AccountVerificationPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();

  const [searchParams] = useSearchParams();
  const [mainTab, setMainTab] = useState<'PENDAFTARAN' | 'SANDI' | 'ALUMNI'>(() => {
    const fromLink = searchParams.get('tab');
    return fromLink === 'sandi' ? 'SANDI' : fromLink === 'alumni' ? 'ALUMNI' : 'PENDAFTARAN';
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [resetPwdModal, setResetPwdModal] = useState<{
    id: string;
    ticketCode: string;
    targetName: string;
    identifier: string;
    contactPhone?: string;
    targetUserId?: string;
  } | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [waDispatch, setWaDispatch] = useState<{
    title: string;
    recipientName: string;
    phone?: string;
    waUrl: string | null;
    message: string;
  } | null>(null);
  const [deleteUserTarget, setDeleteUserTarget] = useState<UserAccount | null>(null);
  // Verifikasi kolektif pendaftaran
  const [selectedRegIds, setSelectedRegIds] = useState<string[]>([]);
  const [bulkRegAction, setBulkRegAction] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [bulkRegFailures, setBulkRegFailures] = useState<{ id: string; name: string; error: string }[]>([]);
  // Koreksi NIM/email pendaftar sebelum disetujui
  const [correctReg, setCorrectReg] = useState<{ id: string; fullName: string; nim: string; email: string; hasNim: boolean } | null>(null);

  const registrations = dataset?.registrationRequests ?? [];
  const passwordResets = dataset?.passwordResetRequests ?? [];

  const pendingRegCount = useMemo(
    () => registrations.filter((r) => r.status === 'MENUNGGU_VERIFIKASI').length,
    [registrations]
  );
  const pendingResetCount = useMemo(
    () => passwordResets.filter((r) => r.status === 'MENUNGGU_VERIFIKASI').length,
    [passwordResets]
  );
  const processedRegCount = useMemo(
    () => registrations.filter((r) => r.status !== 'MENUNGGU_VERIFIKASI').length,
    [registrations]
  );
  const processedResetCount = useMemo(
    () => passwordResets.filter((r) => r.status !== 'MENUNGGU_VERIFIKASI').length,
    [passwordResets]
  );
  const processedCount = processedRegCount + processedResetCount;
  // Penghitung filter mengikuti tab yang sedang dibuka.
  const tabPendingCount = mainTab === 'SANDI' ? pendingResetCount : pendingRegCount;
  const tabProcessedCount = mainTab === 'SANDI' ? processedResetCount : processedRegCount;

  const filteredRegistrations = useMemo(() => {
    if (statusFilter === 'PENDING') return registrations.filter((r) => r.status === 'MENUNGGU_VERIFIKASI');
    if (statusFilter === 'PROCESSED') return registrations.filter((r) => r.status !== 'MENUNGGU_VERIFIKASI');
    return registrations;
  }, [registrations, statusFilter]);

  const filteredPasswordResets = useMemo(() => {
    if (statusFilter === 'PENDING') return passwordResets.filter((r) => r.status === 'MENUNGGU_VERIFIKASI');
    if (statusFilter === 'PROCESSED') return passwordResets.filter((r) => r.status !== 'MENUNGGU_VERIFIKASI');
    return passwordResets;
  }, [passwordResets, statusFilter]);

  const pendingAlumniCount = useMemo(
    () => (dataset ? dataset.students.filter((s) => isGraduationPending(s)).length : 0),
    [dataset]
  );

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  async function handleConfirmDeleteApprovedUser() {
    if (!deleteUserTarget) return;
    const target = deleteUserTarget;
    setSubmitting(true);
    try {
      await apiFetch(`/api/users/${target.id}`, { method: 'DELETE' });
      await refreshState();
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

  async function handleResolveRegistration(id: string, approve: boolean) {
    const reg = registrations.find((r) => r.id === id);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/registrations/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ approve }),
      });
      await refreshState();
      if (approve && reg) {
        const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : '';
        const wa = buildAccountApprovalWaUrl({
          fullName: reg.fullName,
          role: reg.requestedRole,
          gender: reg.gender,
          phone: reg.phone,
          identifier: reg.nim || reg.nip || reg.email,
          roleLabel: reg.requestedRole,
          portalUrl,
        });
        setWaDispatch({
          title: `Akun ${reg.fullName} Disetujui`,
          recipientName: reg.fullName,
          phone: reg.phone,
          waUrl: wa.url,
          message: wa.message,
        });
      }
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

  const pendingVisibleRegIds = filteredRegistrations.filter((r) => r.status === 'MENUNGGU_VERIFIKASI').map((r) => r.id);
  const activeSelectedRegIds = selectedRegIds.filter((id) => pendingVisibleRegIds.includes(id));
  const allPendingSelected =
    pendingVisibleRegIds.length > 0 && pendingVisibleRegIds.every((id) => selectedRegIds.includes(id));

  function toggleRegSelection(id: string) {
    setSelectedRegIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAllPendingRegs() {
    setSelectedRegIds(allPendingSelected ? [] : pendingVisibleRegIds);
  }

  async function handleBulkResolveRegistrations() {
    if (!bulkRegAction || activeSelectedRegIds.length === 0) return;
    const approve = bulkRegAction === 'APPROVE';
    setSubmitting(true);
    try {
      const result = await apiFetch<{ succeeded: string[]; failed: { id: string; name: string; error: string }[] }>(
        '/api/admin/registrations/bulk-resolve',
        { method: 'POST', body: JSON.stringify({ ids: activeSelectedRegIds, approve }) }
      );
      await refreshState();
      setBulkRegAction(null);
      setSelectedRegIds(result.failed.map((f) => f.id));
      setBulkRegFailures(result.failed);
      const verb = approve ? 'disetujui & diaktifkan' : 'ditolak';
      if (result.failed.length === 0) {
        pushToast('success', `${result.succeeded.length} pendaftaran berhasil ${verb}.`);
      } else {
        pushToast(
          result.succeeded.length > 0 ? 'info' : 'error',
          `${result.succeeded.length} pendaftaran ${verb}, ${result.failed.length} gagal (lihat keterangan di atas tabel).`
        );
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses verifikasi kolektif.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitRegistrationCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!correctReg) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/registrations/${correctReg.id}`, {
        method: 'PATCH',
        body: JSON.stringify(correctReg.hasNim ? { nim: correctReg.nim, email: correctReg.email } : { email: correctReg.email }),
      });
      await refreshState();
      setCorrectReg(null);
      pushToast('success', `Data pendaftaran ${correctReg.fullName} berhasil dikoreksi.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan koreksi pendaftaran.');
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
    const target = resetPwdModal;
    const chosenPassword = tempPassword;
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/password-resets/${target.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          approve: true,
          temporaryPassword: chosenPassword,
          resolutionNote: resetNote || undefined,
        }),
      });
      await refreshState();
      const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : '';
      const targetAccount = target.targetUserId ? dataset?.users.find((u) => u.id === target.targetUserId) : undefined;
      const wa = buildPasswordResetWaUrl({
        fullName: target.targetName,
        role: targetAccount?.role ?? null,
        gender: targetAccount?.gender ?? null,
        phone: target.contactPhone,
        ticketCode: target.ticketCode,
        identifier: target.identifier,
        temporaryPassword: chosenPassword,
        portalUrl,
      });
      setWaDispatch({
        title: `Sandi Sementara Siap Dikirim (${target.ticketCode})`,
        recipientName: target.targetName,
        phone: target.contactPhone,
        waUrl: wa.url,
        message: wa.message,
      });
      setResetPwdModal(null);
      setTempPassword('');
      setResetNote('');
      pushToast('success', 'Kata sandi baru berhasil ditetapkan dan disimpan dengan aman. Anda dapat langsung mengirimnya via WhatsApp.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses reset kata sandi.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyWaMessage(message: string) {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(message).then(() => {
        pushToast('success', 'Pesan konfirmasi berhasil disalin ke clipboard.');
      });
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0075BA]">
            <ShieldCheck className="w-4 h-4" />
            <span>Antrean Verifikasi Administrator</span>
          </div>
          <h1 className="text-xl font-bold text-[#093F69]">Verifikasi Akun &amp; Reset Sandi</h1>
          <p className="text-xs text-[#64748B]">
            Pusat verifikasi pendaftaran akun baru dan permohonan pemulihan kata sandi dari Portal Login SIMA’HAD.
          </p>
        </div>

        {(mainTab === 'PENDAFTARAN' || mainTab === 'SANDI') && (
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit shrink-0">
          {([
            { id: 'ALL' as const, label: 'Semua Antrean' },
            { id: 'PENDING' as const, label: `Menunggu (${tabPendingCount})` },
            { id: 'PROCESSED' as const, label: `Diproses (${tabProcessedCount})` },
          ]).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                statusFilter === f.id ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        )}
      </div>

      {/* Tab utama: Verifikasi Pendaftaran / Verifikasi Lupa Sandi / Verifikasi Alumni */}
      <div role="tablist" aria-label="Jenis verifikasi" className="flex flex-wrap gap-2 border-b border-slate-200">
        {([
          { id: 'PENDAFTARAN' as const, label: 'Verifikasi Pendaftaran', count: pendingRegCount },
          { id: 'SANDI' as const, label: 'Verifikasi Lupa Sandi', count: pendingResetCount },
          { id: 'ALUMNI' as const, label: 'Verifikasi Alumni', count: pendingAlumniCount },
        ]).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={mainTab === t.id}
            onClick={() => setMainTab(t.id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 -mb-px text-sm font-semibold border-b-2 transition-colors ${
              mainTab === t.id
                ? 'border-[#005F99] text-[#005F99]'
                : 'border-transparent text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            {t.label}
            {t.count > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-800 tabular-nums">
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {(mainTab === 'PENDAFTARAN' || mainTab === 'SANDI') && (
      <>
      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#64748B]">Pendaftaran Akun Menunggu</p>
          <p className="text-2xl font-bold text-[#093F69] tabular-nums">{pendingRegCount}</p>
          <p className="text-[11px] text-[#64748B]">Total {registrations.length} pengajuan masuk</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#64748B]">Permohonan Lupa Sandi Menunggu</p>
          <p className="text-2xl font-bold text-[#093F69] tabular-nums">{pendingResetCount}</p>
          <p className="text-[11px] text-[#64748B]">Total {passwordResets.length} tiket pemulihan</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#64748B]">Riwayat Selesai Diproses</p>
          <p className="text-2xl font-bold text-[#1A9343] tabular-nums">{processedCount}</p>
          <p className="text-[11px] text-[#64748B]">Tercatat otomatis pada Audit Log</p>
        </div>
      </div>

      {/* WhatsApp Instant Dispatch Banner after Approval or Password Reset */}
      {waDispatch && (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#14532D] inline-flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4 text-[#16A34A]" />
              {waDispatch.title}
            </p>
            <p className="text-xs text-[#1E293B]">
              Kirim informasi aktivasi/sandi sementara langsung kepada <strong>{waDispatch.recipientName}</strong>
              {waDispatch.phone ? ` (${waDispatch.phone})` : ' (nomor HP belum tercatat — gunakan Salin Pesan)'}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {waDispatch.waUrl && (
              <a
                href={waDispatch.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-emerald-700 whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Kirim Info via WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={() => handleCopyWaMessage(waDispatch.message)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1E293B] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Salin Pesan
            </button>
            <button
              type="button"
              onClick={() => setWaDispatch(null)}
              className="px-2.5 py-2 text-xs text-[#64748B] hover:text-[#1E293B]"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Pending Account Registrations */}
      {mainTab === 'PENDAFTARAN' && (
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <UserCheck className="w-4 h-4 text-[#005F99] shrink-0" />
          <div>
            <h2 className="text-sm font-bold text-[#093F69]">
              Verifikasi Pendaftaran Akun Baru ({pendingRegCount} Menunggu)
            </h2>
            <p className="text-xs text-[#64748B]">
              Setiap pendaftaran dari halaman Login otomatis masuk ke daftar ini untuk diverifikasi sebelum aktif.
            </p>
          </div>
        </div>

        {bulkRegFailures.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#B91C1C]">{bulkRegFailures.length} pendaftaran belum dapat diproses:</p>
              <button type="button" onClick={() => setBulkRegFailures([])} className="text-[11px] text-[#64748B] hover:text-[#1E293B]">
                Tutup
              </button>
            </div>
            <ul className="list-disc pl-5 text-[#7F1D1D] space-y-0.5">
              {bulkRegFailures.map((f) => (
                <li key={f.id}>
                  <strong>{f.name}</strong>: {f.error}
                </li>
              ))}
            </ul>
          </div>
        )}

        {activeSelectedRegIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-sky-50 border border-sky-200 rounded-lg text-xs">
            <span className="font-semibold text-[#093F69]">{activeSelectedRegIds.length} pendaftaran dipilih</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setBulkRegAction('APPROVE')}
                className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#1A9343] rounded-md hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Setujui Terpilih ({activeSelectedRegIds.length})
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setBulkRegAction('REJECT')}
                className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#DC2626] rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                <XCircle className="w-3.5 h-3.5" />
                Tolak Terpilih ({activeSelectedRegIds.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedRegIds([])}
                className="px-2.5 py-1.5 text-[#64748B] hover:text-[#1E293B]"
              >
                Batal Pilih
              </button>
            </div>
          </div>
        )}

        {filteredRegistrations.length === 0 ? (
          <p className="text-xs text-[#64748B] py-6 text-center border border-dashed border-slate-200 rounded-lg">
            {statusFilter === 'PENDING'
              ? 'Tidak ada pendaftaran akun baru yang menunggu verifikasi.'
              : 'Belum ada data permohonan pendaftaran akun pada filter ini.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[#64748B]">
                  <th className="py-2.5 px-3 w-8">
                    {pendingVisibleRegIds.length > 0 && (
                      <input
                        type="checkbox"
                        checked={allPendingSelected}
                        onChange={toggleSelectAllPendingRegs}
                        aria-label="Pilih semua pendaftaran yang menunggu verifikasi"
                      />
                    )}
                  </th>
                  <th className="py-2.5 px-3">Tiket &amp; Waktu</th>
                  <th className="py-2.5 px-3">Nama &amp; Identitas</th>
                  <th className="py-2.5 px-3">Peran, Ma’had &amp; Prodi</th>
                  <th className="py-2.5 px-3">Kontak HP</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Tindak Lanjut Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRegistrations.map((reg) => {
                  const fac = dataset.faculties.find((f) => f.id === reg.facultyId);
                  const prodi = dataset.studyPrograms.find((p) => p.id === reg.studyProgramId);
                  return (
                    <tr key={reg.id} className={selectedRegIds.includes(reg.id) ? 'bg-sky-50/60' : undefined}>
                      <td className="py-2.5 px-3">
                        {reg.status === 'MENUNGGU_VERIFIKASI' && (
                          <input
                            type="checkbox"
                            checked={selectedRegIds.includes(reg.id)}
                            onChange={() => toggleRegSelection(reg.id)}
                            aria-label={`Pilih pendaftaran ${reg.fullName}`}
                          />
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-mono font-semibold text-[#005F99]">{reg.ticketCode}</p>
                        <p className="text-[11px] text-[#64748B] tabular-nums">{formatDateTimeWita(reg.createdAt)}</p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-[#1E293B]">{reg.fullName}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {reg.email} {reg.nim ? `· NIM ${reg.nim}` : reg.nip ? `· NIP ${reg.nip}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-[#093F69]">
                          {reg.requestedRole} · {reg.gender === 'PUTRA' ? 'Ma’had Putra' : 'Ma’had Putri'}
                        </p>
                        {(fac || prodi) && (
                          <p className="text-[11px] text-[#64748B]">
                            {fac?.code || '-'} — {prodi?.name || '-'}
                          </p>
                        )}
                        {reg.requestedRole === 'MAHASANTRI' && reg.kipStatus && (
                          <p className="text-[11px] font-semibold text-[#005F99]">
                            {reg.kipStatus === 'AKTIF_KIP' ? 'Penerima KIP Kuliah' : 'Non KIP'}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#1E293B] tabular-nums">{reg.phone}</td>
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
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                setCorrectReg({
                                  id: reg.id,
                                  fullName: reg.fullName,
                                  nim: reg.nim || '',
                                  email: reg.email,
                                  hasNim: Boolean(reg.nim),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#005F99] bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 disabled:opacity-50 whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5 shrink-0" />
                              Koreksi
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2 whitespace-nowrap">
                            {reg.status === 'DISETUJUI' && (() => {
                              const wasDeleted = Boolean(reg.reviewNote?.includes('[Akun dihapus'));
                              const matchedUser = wasDeleted
                                ? undefined
                                : dataset.users.find(
                                    (u) =>
                                      u.email.toLowerCase() === reg.email.toLowerCase() ||
                                      (Boolean(reg.nim) && u.nim?.toLowerCase() === reg.nim?.toLowerCase()) ||
                                      (Boolean(reg.nip) && u.nip?.toLowerCase() === reg.nip?.toLowerCase())
                                  );
                              if (!matchedUser) {
                                return (
                                  <span className="text-[11px] font-medium text-[#DC2626]">
                                    Akun dihapus
                                  </span>
                                );
                              }
                              const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : '';
                              const wa = buildAccountApprovalWaUrl({
                                fullName: reg.fullName,
                                role: reg.requestedRole,
                                gender: reg.gender,
                                phone: reg.phone,
                                identifier: reg.nim || reg.nip || reg.email,
                                roleLabel: reg.requestedRole,
                                portalUrl,
                              });
                              const canDeleteMatched =
                                matchedUser.id !== user.id &&
                                !isProtectedPrimarySuperAdmin(matchedUser) &&
                                (user.role === 'SUPER_ADMIN' || matchedUser.role !== 'SUPER_ADMIN');
                              return (
                                <>
                                  {wa.url && (
                                    <a
                                      href={wa.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#16A34A] border border-emerald-200 rounded-md hover:bg-emerald-50"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      Kirim WA
                                    </a>
                                  )}
                                  {canDeleteMatched && (
                                    <button
                                      type="button"
                                      disabled={submitting}
                                      onClick={() => setDeleteUserTarget(matchedUser)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#DC2626] border border-red-200 rounded-md hover:bg-red-50 disabled:opacity-50"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Hapus Akun
                                    </button>
                                  )}
                                </>
                              );
                            })()}
                            <span className="text-[11px] text-[#64748B]">{reg.reviewedBy || '-'}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      )}

      {/* Pending Forgot Password Requests */}
      {mainTab === 'SANDI' && (
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-4 h-4 text-[#005F99] shrink-0" />
          <div>
            <h2 className="text-sm font-bold text-[#093F69]">
              Permohonan Lupa Kata Sandi ({pendingResetCount} Menunggu)
            </h2>
            <p className="text-xs text-[#64748B]">
              Periksa identitas pemohon, lalu tetapkan kata sandi sementara untuknya.
            </p>
          </div>
        </div>

        {filteredPasswordResets.length === 0 ? (
          <p className="text-xs text-[#64748B] py-6 text-center border border-dashed border-slate-200 rounded-lg">
            {statusFilter === 'PENDING'
              ? 'Tidak ada permohonan lupa kata sandi yang menunggu verifikasi.'
              : 'Belum ada data permohonan reset kata sandi pada filter ini.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px] text-xs">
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
                {filteredPasswordResets.map((rst) => {
                  // Sandi akun Super Admin hanya boleh ditetapkan ulang oleh Super Admin.
                  const targetIsSuperAdmin =
                    dataset?.users.find((u) => u.id === rst.matchedUserId)?.role === 'SUPER_ADMIN';
                  const canSetPassword = !targetIsSuperAdmin || user?.role === 'SUPER_ADMIN';
                  return (
                  <tr key={rst.id}>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <p className="font-mono font-semibold text-[#005F99]">{rst.ticketCode}</p>
                      <p className="text-[11px] text-[#64748B] tabular-nums">{formatDateTimeWita(rst.createdAt)}</p>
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
                      <p className="font-mono text-[#1E293B] tabular-nums">{rst.contactPhone || '-'}</p>
                      <p className="text-[11px] text-[#64748B]">{rst.reason || '-'}</p>
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusText status={rst.status} />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {rst.status === 'MENUNGGU_VERIFIKASI' ? (
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          {rst.matchedUserId && !canSetPassword && (
                            <span className="text-[11px] text-[#D97706] whitespace-nowrap">
                              Akun Super Admin — hanya Super Admin yang dapat mengatur sandi
                            </span>
                          )}
                          {rst.matchedUserId && canSetPassword && (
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
                                  identifier: rst.identifier,
                                  contactPhone: rst.contactPhone,
                                  targetUserId: rst.matchedUserId,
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}
      </>
      )}

      {mainTab === 'ALUMNI' && <GraduationVerificationPanel />}

      <Modal
        open={Boolean(resetPwdModal)}
        title={`Tetapkan Kata Sandi Baru (${resetPwdModal?.ticketCode || ''})`}
        subtitle={`Target akun: ${resetPwdModal?.targetName || ''}. Kata sandi disimpan dengan aman.`}
        onClose={() => setResetPwdModal(null)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleSubmitPasswordReset} className="space-y-4 text-xs">
          <div>
            <label htmlFor="admin-temp-pwd" className="block font-medium mb-1">
              Kata Sandi Sementara (Min. 8 Karakter)
            </label>
            <PasswordInput
              id="admin-temp-pwd"
              required
              minLength={8}
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              placeholder="Masukkan sandi baru minimal 8 karakter"
              inputClassName="text-xs"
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
        open={Boolean(bulkRegAction)}
        title={bulkRegAction === 'APPROVE' ? 'Setujui Pendaftaran Terpilih?' : 'Tolak Pendaftaran Terpilih?'}
        message={
          bulkRegAction === 'APPROVE'
            ? `${activeSelectedRegIds.length} pendaftaran akan disetujui dan akunnya langsung aktif. Pendaftar yang NIM/email-nya bentrok dengan akun lain akan dilewati dan ditampilkan keterangannya.`
            : `${activeSelectedRegIds.length} pendaftaran akan ditolak. Pendaftar dapat mendaftar ulang bila diperlukan.`
        }
        confirmLabel={submitting ? 'Memproses...' : bulkRegAction === 'APPROVE' ? 'Ya, Setujui Semua' : 'Ya, Tolak Semua'}
        danger={bulkRegAction === 'REJECT'}
        onConfirm={() => void handleBulkResolveRegistrations()}
        onCancel={() => {
          if (!submitting) setBulkRegAction(null);
        }}
      />

      <Modal
        open={Boolean(correctReg)}
        title="Koreksi Data Pendaftar"
        subtitle={correctReg ? `${correctReg.fullName} — perbaiki salah ketik sebelum pendaftaran disetujui.` : undefined}
        onClose={() => {
          if (!submitting) setCorrectReg(null);
        }}
        maxWidth="max-w-sm"
      >
        {correctReg && (
          <form onSubmit={handleSubmitRegistrationCorrection} className="space-y-4 text-xs">
            {correctReg.hasNim && (
              <div>
                <label htmlFor="correct-reg-nim" className="block font-medium mb-1">
                  NIM (dipakai sebagai username login)
                </label>
                <input
                  id="correct-reg-nim"
                  type="text"
                  required
                  value={correctReg.nim}
                  onChange={(e) => setCorrectReg({ ...correctReg, nim: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            )}
            <div>
              <label htmlFor="correct-reg-email" className="block font-medium mb-1">
                Email (juga dipakai untuk Masuk dengan Google)
              </label>
              <input
                id="correct-reg-email"
                type="email"
                required
                value={correctReg.email}
                onChange={(e) => setCorrectReg({ ...correctReg, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCorrectReg(null)} className="px-4 py-2 border border-slate-200 rounded-lg">
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Koreksi'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteUserTarget)}
        title="Hapus Permanen Akun Pengguna?"
        message={
          deleteUserTarget
            ? `Akun "${deleteUserTarget.fullName}" (${deleteUserTarget.roleLabel || deleteUserTarget.role} · status ${deleteUserTarget.status} · ${deleteUserTarget.email}${deleteUserTarget.nim ? ` · NIM ${deleteUserTarget.nim}` : deleteUserTarget.nip ? ` · NIP ${deleteUserTarget.nip}` : ''}) akan dihapus secara permanen${deleteUserTarget.studentId ? ' beserta data mahasantri terkait' : ''}. Setelah dihapus, email/NIM/NIP yang sama dapat langsung didaftarkan ulang.`
            : ''
        }
        confirmLabel={submitting ? 'Menghapus...' : 'Ya, Hapus Akun'}
        danger
        onConfirm={() => void handleConfirmDeleteApprovedUser()}
        onCancel={() => {
          if (!submitting) setDeleteUserTarget(null);
        }}
      />
    </div>
  );
}
