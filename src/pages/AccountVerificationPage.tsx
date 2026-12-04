import React, { useMemo, useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck, UserCheck, XCircle } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { formatDateTimeWita } from '../lib/domainLogic';

type StatusFilter = 'ALL' | 'PENDING' | 'PROCESSED';

export default function AccountVerificationPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [resetPwdModal, setResetPwdModal] = useState<{
    id: string;
    ticketCode: string;
    targetName: string;
  } | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [resetNote, setResetNote] = useState('');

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
  const processedCount = useMemo(
    () =>
      registrations.filter((r) => r.status !== 'MENUNGGU_VERIFIKASI').length +
      passwordResets.filter((r) => r.status !== 'MENUNGGU_VERIFIKASI').length,
    [registrations, passwordResets]
  );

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

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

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

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit shrink-0">
          {([
            { id: 'ALL' as const, label: 'Semua Antrean' },
            { id: 'PENDING' as const, label: `Menunggu (${pendingRegCount + pendingResetCount})` },
            { id: 'PROCESSED' as const, label: `Diproses (${processedCount})` },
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
      </div>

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

      {/* Pending Account Registrations */}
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
                    <tr key={reg.id}>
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
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#64748B]">{reg.reviewedBy || '-'}</span>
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

      {/* Pending Forgot Password Requests */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-4 h-4 text-[#005F99] shrink-0" />
          <div>
            <h2 className="text-sm font-bold text-[#093F69]">
              Permohonan Lupa Kata Sandi ({pendingResetCount} Menunggu)
            </h2>
            <p className="text-xs text-[#64748B]">
              Verifikasi identitas pemohon lalu tetapkan kata sandi sementara yang aman (di-hash scrypt di server).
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
                {filteredPasswordResets.map((rst) => (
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
    </div>
  );
}
