import React, { useState } from 'react';
import { ArrowLeftRight, Building2, Wrench } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { formatDateTimeWita, getOccupancyStatus } from '../lib/domainLogic';

export default function DormitoryPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [activeDormId, setActiveDormId] = useState<string>('ALL');
  const [tab, setTab] = useState<'OKUPANSI' | 'MUTASI' | 'FASILITAS'>('OKUPANSI');

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({ studentId: '', toRoomId: '', reason: '' });

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportForm, setReportForm] = useState({ roomId: '', itemName: '', description: '', severity: 'RINGAN' });
  const [submitting, setSubmitting] = useState(false);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const canTransfer = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR';
  const canReportFacility = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'MUDABBIR'].includes(user.role);

  const visibleFloors = dataset.floors.filter((f) => activeDormId === 'ALL' || f.dormitoryId === activeDormId);

  const selectedTransferStudent = dataset.students.find((s) => s.id === transferForm.studentId);
  const eligibleTargetRooms = selectedTransferStudent
    ? dataset.rooms.filter((r) => {
        const d = dataset.dormitories.find((dm) => dm.id === r.dormitoryId);
        return (
          d?.category === selectedTransferStudent.gender &&
          r.id !== selectedTransferStudent.roomId &&
          r.status === 'AKTIF' &&
          r.occupiedCount < r.capacity
        );
      })
    : [];

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/dormitories/transfer', {
        method: 'POST',
        body: JSON.stringify(transferForm),
      });
      await refreshState();
      setTransferModalOpen(false);
      setTransferForm({ studentId: '', toRoomId: '', reason: '' });
      pushToast('success', 'Mutasi kamar berhasil diproses dan riwayat penempatan lama tetap tersimpan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses mutasi kamar.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFacilityReport(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/dormitories/facility-reports', {
        method: 'POST',
        body: JSON.stringify(reportForm),
      });
      await refreshState();
      setReportModalOpen(false);
      setReportForm({ roomId: '', itemName: '', description: '', severity: 'RINGAN' });
      pushToast('success', 'Laporan kerusakan fasilitas kamar berhasil dicatat.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan laporan fasilitas.');
    } finally {
      setSubmitting(false);
    }
  }

  const canResolveFacility = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'].includes(user.role);

  async function handleUpdateFacilityStatus(id: string, status: 'DIPROSES' | 'SELESAI') {
    try {
      await apiFetch(`/api/dormitories/facility-reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshState();
      pushToast('success', `Status laporan fasilitas diperbarui menjadi ${status}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui status laporan fasilitas.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Manajemen Asrama Hierarkis</h1>
          <p className="text-xs text-[#64748B]">
            Struktur Gedung Asrama → Lantai → Kamar → Mahasantri dengan validasi kapasitas dan kategori Putra/Putri.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canReportFacility && (
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E293B] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" />
              Lapor Fasilitas
            </button>
          )}
          {canTransfer && (
            <button
              type="button"
              onClick={() => setTransferModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Mutasi Kamar
            </button>
          )}
        </div>
      </div>

      {/* Dormitory Building Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {dataset.dormitories.map((dorm) => {
          const dRooms = dataset.rooms.filter((r) => r.dormitoryId === dorm.id);
          const cap = dRooms.reduce((a, r) => a + r.capacity, 0);
          const occ = dRooms.reduce((a, r) => a + r.occupiedCount, 0);
          const pct = cap > 0 ? Math.round((occ / cap) * 100) : 0;
          return (
            <div key={dorm.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col sm:flex-row">
              <div className="sm:w-44 h-40 sm:h-auto bg-slate-100 shrink-0">
                <img
                  src={dorm.imageUrl}
                  alt={dorm.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-[#64748B]">{dorm.code} · {dorm.category}</span>
                    <StatusText status={dorm.status} />
                  </div>
                  <h2 className="text-base font-bold text-[#1E293B] mt-1">{dorm.name}</h2>
                  <p className="text-xs text-[#64748B] mt-0.5">{dorm.addressNote}</p>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[#64748B]">Hunian: {occ}/{cap} mahasantri</span>
                    <span className="font-semibold text-[#005F99]">{pct}%</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#005F99] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Segmented Tabs + Dorm Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {([
            { id: 'OKUPANSI', label: 'Peta Okupansi Kamar' },
            { id: 'MUTASI', label: `Riwayat Mutasi (${dataset.roomTransfers.length})` },
            { id: 'FASILITAS', label: `Inventaris & Kerusakan (${dataset.facilityReports.length})` },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === t.id ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'OKUPANSI' && (
          <select
            value={activeDormId}
            onChange={(e) => setActiveDormId(e.target.value)}
            aria-label="Filter gedung pada peta okupansi"
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Tampilkan Semua Gedung</option>
            {dataset.dormitories.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {tab === 'OKUPANSI' && (
        <div className="space-y-6">
          {visibleFloors.map((floor) => {
            const flRooms = dataset.rooms.filter((r) => r.floorId === floor.id);
            const leader = dataset.users.find((u) => u.id === floor.floorLeaderId);
            const mentor = dataset.users.find((u) => u.id === floor.mentorId);
            return (
              <div key={floor.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#005F99]" />
                    <h3 className="text-sm font-bold text-[#1E293B]">{floor.name}</h3>
                  </div>
                  <div className="text-xs text-[#64748B]">
                    Mudabbir/ah: <span className="font-medium text-[#1E293B]">{leader?.fullName || '-'}</span> · Pengasuh:{' '}
                    <span className="font-medium text-[#1E293B]">{mentor?.fullName || '-'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {flRooms.map((room) => {
                    const occ = getOccupancyStatus(room);
                    const occupants = dataset.students.filter((s) => s.roomId === room.id);
                    return (
                      <div key={room.id} className="border border-slate-200 rounded-lg p-4 space-y-3 bg-[#F8FAFC]/60">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold font-mono text-[#093F69]">Kamar {room.roomNumber}</span>
                          <StatusText status={occ.label} tone={occ.code === 'TERSEDIA' ? 'success' : occ.code === 'HAMPIR_PENUH' ? 'warning' : 'danger'} />
                        </div>
                        <div className="text-xs text-[#64748B] tabular-nums">
                          Terisi <strong className="text-[#1E293B]">{room.occupiedCount}</strong> dari {room.capacity} tempat · Sisa {Math.max(0, room.capacity - room.occupiedCount)}
                        </div>
                        <p className="text-[11px] text-[#64748B]">{room.inventorySummary}</p>
                        {occupants.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/80 space-y-0.5">
                            <p className="text-[10px] font-semibold text-[#64748B]">Penghuni ({occupants.length})</p>
                            {occupants.slice(0, 3).map((o) => (
                              <p key={o.id} className="text-[11px] text-[#1E293B] truncate">
                                {o.fullName}
                              </p>
                            ))}
                            {occupants.length > 3 && (
                              <p className="text-[11px] text-[#0075BA]">+{occupants.length - 3} lainnya</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'MUTASI' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Waktu</th>
                <th className="py-2.5 px-3">Mahasantri</th>
                <th className="py-2.5 px-3">Kamar Asal</th>
                <th className="py-2.5 px-3">Kamar Tujuan</th>
                <th className="py-2.5 px-3">Alasan Mutasi</th>
                <th className="py-2.5 px-3">Disetujui Oleh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.roomTransfers.map((tr) => (
                <tr key={tr.id}>
                  <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">{formatDateTimeWita(tr.createdAt)}</td>
                  <td className="py-2.5 px-3">
                    <p className="font-semibold text-[#1E293B]">{tr.studentName}</p>
                    <p className="font-mono text-[11px] text-[#64748B]">{tr.nim}</p>
                  </td>
                  <td className="py-2.5 px-3 font-mono">{tr.fromRoomNumber}</td>
                  <td className="py-2.5 px-3 font-mono font-semibold text-[#0075BA]">{tr.toRoomNumber}</td>
                  <td className="py-2.5 px-3 text-[#1E293B]">{tr.reason}</td>
                  <td className="py-2.5 px-3 text-[#64748B]">{tr.approvedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'FASILITAS' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">Kamar</th>
                <th className="py-2.5 px-3">Fasilitas</th>
                <th className="py-2.5 px-3">Deskripsi Kerusakan</th>
                <th className="py-2.5 px-3">Prioritas</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Pelapor</th>
                {canResolveFacility && <th className="py-2.5 px-3 text-right">Tindak Lanjut</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.facilityReports.map((rep) => (
                <tr key={rep.id}>
                  <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">{formatDateTimeWita(rep.createdAt)}</td>
                  <td className="py-2.5 px-3 font-mono font-semibold">{rep.roomNumber}</td>
                  <td className="py-2.5 px-3 font-medium text-[#1E293B]">{rep.itemName}</td>
                  <td className="py-2.5 px-3 text-[#64748B]">{rep.description}</td>
                  <td className="py-2.5 px-3"><StatusText status={rep.severity} /></td>
                  <td className="py-2.5 px-3"><StatusText status={rep.status} /></td>
                  <td className="py-2.5 px-3 text-[#64748B]">{rep.reportedBy}</td>
                  {canResolveFacility && (
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {rep.status === 'DILAPORKAN' && (
                          <button
                            type="button"
                            onClick={() => void handleUpdateFacilityStatus(rep.id, 'DIPROSES')}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#0075BA] rounded-md hover:bg-[#005F99]"
                          >
                            Proses
                          </button>
                        )}
                        {rep.status !== 'SELESAI' && (
                          <button
                            type="button"
                            onClick={() => void handleUpdateFacilityStatus(rep.id, 'SELESAI')}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#1A9343] rounded-md hover:bg-emerald-700"
                          >
                            Selesai
                          </button>
                        )}
                        {rep.status === 'SELESAI' && (
                          <span className="text-[11px] text-[#64748B]">Tuntas</span>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Room Transfer Modal */}
      <Modal
        open={transferModalOpen}
        title="Mutasi Kamar / Lantai Mahasantri"
        subtitle="Sistem secara otomatis mencegah perpindahan melebihi kapasitas atau lintas kategori Putra/Putri."
        onClose={() => setTransferModalOpen(false)}
      >
        <form onSubmit={handleTransfer} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Pilih Mahasantri</label>
            <select
              required
              value={transferForm.studentId}
              onChange={(e) => setTransferForm({ ...transferForm, studentId: e.target.value, toRoomId: '' })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Mahasantri --</option>
              {dataset.students.map((s) => {
                const rm = dataset.rooms.find((r) => r.id === s.roomId);
                return (
                  <option key={s.id} value={s.id}>
                    {s.nim} — {s.fullName} ({s.gender} · Kamar {rm?.roomNumber})
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Kamar Tujuan (Sesuai Kategori &amp; Masih Tersedia)</label>
            <select
              required
              disabled={!selectedTransferStudent}
              value={transferForm.toRoomId}
              onChange={(e) => setTransferForm({ ...transferForm, toRoomId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            >
              <option value="">-- Pilih Kamar Tujuan --</option>
              {eligibleTargetRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Kamar {r.roomNumber} ({r.occupiedCount}/{r.capacity} terisi)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Alasan Mutasi</label>
            <textarea
              required
              minLength={4}
              rows={3}
              value={transferForm.reason}
              onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
              placeholder="Tuliskan alasan resmi perpindahan kamar..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTransferModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              {submitting ? 'Memproses...' : 'Proses Mutasi Kamar'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Facility Damage Report Modal */}
      <Modal
        open={reportModalOpen}
        title="Laporan Kerusakan Fasilitas Kamar"
        onClose={() => setReportModalOpen(false)}
      >
        <form onSubmit={handleFacilityReport} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Kamar Asrama</label>
            <select
              required
              value={reportForm.roomId}
              onChange={(e) => setReportForm({ ...reportForm, roomId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Kamar --</option>
              {dataset.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Kamar {r.roomNumber}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Nama Fasilitas / Inventaris</label>
              <input
                type="text"
                required
                value={reportForm.itemName}
                onChange={(e) => setReportForm({ ...reportForm, itemName: e.target.value })}
                placeholder="Contoh: Kipas Angin / Kran Air"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Tingkat Kerusakan</label>
              <select
                value={reportForm.severity}
                onChange={(e) => setReportForm({ ...reportForm, severity: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="RINGAN">RINGAN</option>
                <option value="SEDANG">SEDANG</option>
                <option value="BERAT">BERAT</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Deskripsi Kondisi</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={reportForm.description}
              onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReportModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              Kirim Laporan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
