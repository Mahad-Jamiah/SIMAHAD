import React, { useState } from 'react';
import { ArrowLeftRight, Building2, Camera, Download, Eye, FileSpreadsheet, FileText, Image as ImageIcon, Package, Pencil, Plus, Trash2, Upload, Wrench } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { formatDateTimeWita, getOccupancyStatus } from '../lib/domainLogic';
import { isSafeFacilityImagePreviewUrl, validateFacilityEvidenceImage } from '../lib/featureHelpers';
import { exportStyledExcelWorkbook } from '../lib/excelExport';
import {
  INVENTORY_CONDITION_LABEL,
  INVENTORY_CONDITIONS,
  INVENTORY_NAME_SUGGESTIONS,
  buildInventorySheets,
  getRoomInventory,
} from '../lib/roomInventory';
import type { FacilityReport, RoomInventoryCondition } from '../types/simahad';

type InventoryRow = { key: string; name: string; quantity: string; condition: RoomInventoryCondition; note: string };

function compressDamageEvidenceImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      reject(new Error('Format bukti kerusakan harus berupa gambar PNG, JPG, atau WEBP.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Ukuran berkas foto maksimal 10 MB sebelum dikompresi.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Berkas bukan gambar yang valid.'));
      img.onload = () => {
        const renderAt = (maxW: number, quality: number): string => {
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas browser tidak tersedia.');
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', quality);
        };
        try {
          const MAX_CHARS = 1_250_000;
          let out = renderAt(1280, 0.84);
          if (out.length > MAX_CHARS) out = renderAt(1024, 0.74);
          if (out.length > MAX_CHARS) out = renderAt(860, 0.65);
          resolve(out);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Gagal memproses foto bukti kerusakan.'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function DormitoryPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [activeDormId, setActiveDormId] = useState<string>('ALL');
  const [tab, setTab] = useState<'OKUPANSI' | 'MUTASI' | 'FASILITAS'>('OKUPANSI');

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({ studentId: '', toRoomId: '', reason: '' });

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportModalTab, setReportModalTab] = useState<'DETAIL' | 'FOTO'>('DETAIL');
  const [reportForm, setReportForm] = useState({
    roomId: '',
    itemName: '',
    description: '',
    severity: 'RINGAN',
    evidenceImageDataUrl: '' as string,
    evidenceImageName: '' as string,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [previewReport, setPreviewReport] = useState<FacilityReport | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit sebaran nomor kamar per lantai (khusus Admin/Super Admin)
  const [roomEditFloorId, setRoomEditFloorId] = useState<string | null>(null);
  const [roomEditRows, setRoomEditRows] = useState<{ key: string; id: string | null; roomNumber: string }[]>([]);
  const [roomEditSaving, setRoomEditSaving] = useState(false);

  // Edit inventaris barang per kamar (khusus Admin/Super Admin)
  const [invRoomId, setInvRoomId] = useState<string | null>(null);
  const [invRows, setInvRows] = useState<InventoryRow[]>([]);
  const [invApplyFloor, setInvApplyFloor] = useState(false);
  const [invSaving, setInvSaving] = useState(false);
  const [invExporting, setInvExporting] = useState(false);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const canTransfer = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR';
  const canEditRooms = canTransfer;
  const roomEditFloor = roomEditFloorId ? dataset.floors.find((f) => f.id === roomEditFloorId) : undefined;
  const canDownloadInventory = canTransfer || user.role === 'PIMPINAN';
  const invRoom = invRoomId ? dataset.rooms.find((r) => r.id === invRoomId) : undefined;
  const invRoomFloor = invRoom ? dataset.floors.find((f) => f.id === invRoom.floorId) : undefined;

  function openInventoryEditor(roomId: string) {
    const room = dataset!.rooms.find((r) => r.id === roomId);
    if (!room) return;
    setInvRows(
      getRoomInventory(room).map((item, idx) => ({
        key: `${roomId}_${idx}`,
        name: item.name,
        quantity: String(item.quantity),
        condition: item.condition,
        note: item.note ?? '',
      }))
    );
    setInvApplyFloor(false);
    setInvRoomId(roomId);
  }

  function closeInventoryEditor() {
    if (invSaving) return;
    setInvRoomId(null);
    setInvRows([]);
  }

  async function handleSaveInventory(e: React.FormEvent) {
    e.preventDefault();
    if (!invRoomId) return;
    if (invRows.some((r) => r.name.trim().length < 2)) {
      pushToast('error', 'Nama barang minimal 2 huruf.');
      return;
    }
    setInvSaving(true);
    try {
      await apiFetch(`/api/dormitories/rooms/${encodeURIComponent(invRoomId)}/inventory`, {
        method: 'PUT',
        body: JSON.stringify({
          applyToFloor: invApplyFloor,
          items: invRows.map((r) => ({
            name: r.name.trim(),
            quantity: Number(r.quantity),
            condition: r.condition,
            note: r.note.trim(),
          })),
        }),
      });
      await refreshState();
      setInvRoomId(null);
      setInvRows([]);
      pushToast('success', invApplyFloor ? 'Inventaris seluruh kamar di lantai ini diperbarui.' : 'Inventaris kamar diperbarui.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan inventaris.');
    } finally {
      setInvSaving(false);
    }
  }

  async function handleDownloadInventory() {
    setInvExporting(true);
    try {
      const now = new Date();
      const label = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' });
      const stamp = now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Makassar' });
      await exportStyledExcelWorkbook({
        fileName: `Inventaris_Kamar_Asrama_${stamp}.xlsx`,
        sheets: buildInventorySheets(dataset!, label),
      });
      void apiFetch('/api/audit/export', {
        method: 'POST',
        body: JSON.stringify({ reportName: 'Inventaris Kamar Asrama', format: 'XLSX' }),
      }).catch(() => {});
      pushToast('success', 'Data inventaris kamar berhasil diunduh.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membuat file Excel inventaris.');
    } finally {
      setInvExporting(false);
    }
  }

  function openRoomEditor(floorId: string) {
    const rows = dataset!.rooms
      .filter((r) => r.floorId === floorId)
      .map((r) => ({ key: r.id, id: r.id as string | null, roomNumber: r.roomNumber }));
    setRoomEditRows(rows);
    setRoomEditFloorId(floorId);
  }

  function closeRoomEditor() {
    if (roomEditSaving) return;
    setRoomEditFloorId(null);
    setRoomEditRows([]);
  }

  function roomOccupantCount(roomId: string | null): number {
    if (!roomId) return 0;
    return dataset!.students.filter((s) => s.roomId === roomId).length;
  }

  async function handleSaveRoomEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!roomEditFloorId) return;
    if (roomEditRows.length === 0) {
      pushToast('error', 'Setiap lantai minimal memiliki satu kamar.');
      return;
    }
    if (roomEditRows.some((r) => !r.roomNumber.trim())) {
      pushToast('error', 'Nomor kamar tidak boleh kosong.');
      return;
    }
    setRoomEditSaving(true);
    try {
      await apiFetch(`/api/dormitories/floors/${encodeURIComponent(roomEditFloorId)}/rooms`, {
        method: 'PUT',
        body: JSON.stringify({ rooms: roomEditRows.map((r) => ({ id: r.id, roomNumber: r.roomNumber.trim() })) }),
      });
      await refreshState();
      setRoomEditFloorId(null);
      setRoomEditRows([]);
      pushToast('success', 'Sebaran kamar berhasil diperbarui.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan sebaran kamar.');
    } finally {
      setRoomEditSaving(false);
    }
  }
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

  async function handleEvidenceImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressDamageEvidenceImage(file);
      const checked = validateFacilityEvidenceImage(compressed, file.name);
      if (!checked.ok) {
        pushToast('error', checked.error);
        return;
      }
      setReportForm((prev) => ({
        ...prev,
        evidenceImageDataUrl: checked.dataUrl,
        evidenceImageName: checked.fileName,
      }));
      pushToast('success', 'Foto bukti kerusakan siap dilampirkan pada laporan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses foto bukti kerusakan.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  function closeReportModal() {
    setReportModalOpen(false);
    setReportModalTab('DETAIL');
  }

  async function handleFacilityReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reportForm.roomId || reportForm.itemName.trim().length < 2 || reportForm.description.trim().length < 5) {
      setReportModalTab('DETAIL');
      pushToast('error', 'Lengkapi kamar, nama fasilitas, dan deskripsi kerusakan minimal 5 karakter pada tab Data Kerusakan.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/dormitories/facility-reports', {
        method: 'POST',
        body: JSON.stringify({
          roomId: reportForm.roomId,
          itemName: reportForm.itemName,
          description: reportForm.description,
          severity: reportForm.severity,
          evidenceImageDataUrl: reportForm.evidenceImageDataUrl || null,
          evidenceImageName: reportForm.evidenceImageName || null,
        }),
      });
      await refreshState();
      closeReportModal();
      setReportForm({
        roomId: '',
        itemName: '',
        description: '',
        severity: 'RINGAN',
        evidenceImageDataUrl: '',
        evidenceImageName: '',
      });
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
          <h1 className="text-xl font-bold text-[#093F69]">Manajemen Asrama</h1>
          <p className="text-xs text-[#64748B]">
            Penempatan mahasantri per gedung, lantai, dan kamar, beserta inventaris dan laporan kerusakan.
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
              <div className="sm:w-44 h-40 sm:h-auto bg-slate-100 shrink-0 overflow-hidden">
                {dorm.imageUrl ? (
                  <img
                    key={dorm.imageUrl.slice(0, 64)}
                    src={dorm.imageUrl}
                    alt={dorm.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover block"
                  />
                ) : (
                  <div className="w-full h-full bg-[#093F69]/10 flex flex-col items-center justify-center p-4 text-center text-[#093F69]">
                    <Building2 className="w-7 h-7 mb-1.5 text-[#005F99]" />
                    <span className="text-[11px] font-semibold">{dorm.name}</span>
                  </div>
                )}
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
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <div className="text-xs text-[#64748B]">
                      Mudabbir/ah: <span className="font-medium text-[#1E293B]">{leader?.fullName || '-'}</span> · Pengasuh:{' '}
                      <span className="font-medium text-[#1E293B]">{mentor?.fullName || '-'}</span>
                    </div>
                    {canEditRooms && (
                      <button
                        type="button"
                        onClick={() => openRoomEditor(floor.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#005F99] bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 whitespace-nowrap"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit Kamar
                      </button>
                    )}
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
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[10px] font-semibold text-[#64748B]">Inventaris</p>
                            {canEditRooms && (
                              <button
                                type="button"
                                onClick={() => openInventoryEditor(room.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005F99] hover:underline"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                            )}
                          </div>
                          {(() => {
                            const items = getRoomInventory(room);
                            if (items.length === 0) {
                              return <p className="text-[11px] text-[#94A3B8]">Belum ada data barang.</p>;
                            }
                            return (
                              <div className="flex flex-wrap gap-1">
                                {items.map((item, idx) => (
                                  <span
                                    key={`${item.name}_${idx}`}
                                    title={item.note || undefined}
                                    className={`px-1.5 py-0.5 text-[11px] rounded border tabular-nums ${
                                      item.condition === 'BAIK'
                                        ? 'bg-white border-slate-200 text-[#334155]'
                                        : item.condition === 'RUSAK_RINGAN'
                                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                                          : 'bg-red-50 border-red-200 text-[#B91C1C]'
                                    }`}
                                  >
                                    {item.quantity} {item.name}
                                    {item.condition !== 'BAIK' && ` · ${INVENTORY_CONDITION_LABEL[item.condition]}`}
                                  </span>
                                ))}
                              </div>
                            );
                          })()}
                        </div>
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

      {tab === 'FASILITAS' && canDownloadInventory && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Package className="w-4 h-4 mt-0.5 text-[#005F99] shrink-0" />
            <div>
              <p className="text-sm font-bold text-[#093F69]">Data Inventaris Kamar</p>
              <p className="text-xs text-[#64748B]">
                Unduh daftar barang seluruh kamar: rekap per gedung, rincian per kamar, dan barang yang perlu diperbaiki.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleDownloadInventory()}
            disabled={invExporting}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {invExporting ? 'Menyiapkan...' : 'Unduh Inventaris (Excel)'}
          </button>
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
                <th className="py-2.5 px-3">Bukti Foto</th>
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
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {isSafeFacilityImagePreviewUrl(rep.evidenceImageDataUrl) ? (
                      <button
                        type="button"
                        onClick={() => setPreviewReport(rep)}
                        className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-[#005F99] bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Lihat Foto
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">Tanpa foto</span>
                    )}
                  </td>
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
        subtitle="Isi rincian kerusakan dan lampirkan foto bukti kondisi fasilitas pada tab Upload Bukti Foto."
        onClose={closeReportModal}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleFacilityReport} className="space-y-4 text-xs">
          {/* Segmented Tabs inside Facility Damage Report Modal */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80" role="tablist" aria-label="Tab formulir laporan kerusakan fasilitas">
            <button
              type="button"
              role="tab"
              aria-selected={reportModalTab === 'DETAIL'}
              onClick={() => setReportModalTab('DETAIL')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                reportModalTab === 'DETAIL'
                  ? 'bg-white text-[#005F99] shadow-sm'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Data Kerusakan</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={reportModalTab === 'FOTO'}
              onClick={() => setReportModalTab('FOTO')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                reportModalTab === 'FOTO'
                  ? 'bg-white text-[#005F99] shadow-sm'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Upload Bukti Foto</span>
              {reportForm.evidenceImageDataUrl && (
                <span className="w-2 h-2 rounded-full bg-[#1A9343]" aria-label="Foto sudah terlampir" />
              )}
            </button>
          </div>

          {reportModalTab === 'DETAIL' && (
            <div className="space-y-4">
              <div>
                <label className="block font-medium mb-1 text-[#1E293B]">Kamar Asrama</label>
                <select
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1 text-[#1E293B]">Nama Fasilitas / Inventaris</label>
                  <input
                    type="text"
                    value={reportForm.itemName}
                    onChange={(e) => setReportForm({ ...reportForm, itemName: e.target.value })}
                    placeholder="Contoh: Kipas Angin / Kran Air"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1 text-[#1E293B]">Tingkat Kerusakan</label>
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
                <label className="block font-medium mb-1 text-[#1E293B]">Deskripsi Kondisi</label>
                <textarea
                  rows={3}
                  value={reportForm.description}
                  onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })}
                  placeholder="Jelaskan bagian yang rusak, sejak kapan terjadi, dan dampaknya bagi penghuni kamar..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <span className="text-[11px] text-[#64748B]">
                  {reportForm.evidenceImageDataUrl
                    ? `Foto bukti terlampir: ${reportForm.evidenceImageName || 'bukti-kerusakan.jpg'}`
                    : 'Belum ada foto bukti kerusakan yang diunggah (opsional).'}
                </span>
                <button
                  type="button"
                  onClick={() => setReportModalTab('FOTO')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005F99] hover:text-[#0075BA] whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{reportForm.evidenceImageDataUrl ? 'Lihat / Ganti Foto' : 'Unggah Foto'}</span>
                </button>
              </div>
            </div>
          )}

          {reportModalTab === 'FOTO' && (
            <div className="space-y-3">
              {!reportForm.evidenceImageDataUrl ? (
                <label className="flex flex-col items-center justify-center gap-2.5 p-6 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/70 hover:bg-sky-50/40 hover:border-[#0075BA] transition-colors cursor-pointer text-center">
                  <div className="w-11 h-11 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#005F99] shadow-sm">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#093F69]">
                      {uploadingPhoto ? 'Memproses & mengompresi foto...' : 'Pilih Foto Bukti Kerusakan dari Perangkat'}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Format gambar PNG, JPG, atau WEBP. Foto berukuran besar dari kamera HP akan dikompresi otomatis.
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handleEvidenceImageSelect(e)}
                    className="sr-only"
                  />
                </label>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                  <div className="bg-slate-900/5 flex items-center justify-center max-h-60 overflow-hidden">
                    <img
                      src={reportForm.evidenceImageDataUrl}
                      alt="Pratinjau bukti kerusakan fasilitas"
                      className="w-full max-h-60 object-contain"
                    />
                  </div>
                  <div className="px-3.5 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ImageIcon className="w-4 h-4 text-[#1A9343] shrink-0" />
                      <span className="text-[11px] font-medium text-[#1E293B] truncate">
                        {reportForm.evidenceImageName || 'bukti-kerusakan.jpg'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#005F99] bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100 cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>Ganti Foto</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingPhoto}
                          onChange={(e) => void handleEvidenceImageSelect(e)}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setReportForm((prev) => ({
                            ...prev,
                            evidenceImageDataUrl: '',
                            evidenceImageName: '',
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#DC2626] bg-red-50 border border-red-200 rounded-md hover:bg-red-100"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
              <p className="text-[11px] text-[#64748B]">
                Foto yang diunggah akan tampil pada daftar <strong>Inventaris &amp; Kerusakan</strong> untuk membantu verifikasi teknisi dan pengelola asrama.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={closeReportModal} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingPhoto}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              {submitting ? 'Mengirim...' : 'Kirim Laporan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Sebaran Kamar per Lantai Modal (Admin/Super Admin) */}
      <Modal
        open={Boolean(roomEditFloor) && canEditRooms}
        title={`Edit Sebaran Kamar — ${roomEditFloor?.name ?? ''}`}
        subtitle="Ubah nomor kamar, tambah kamar baru, atau hapus kamar kosong. Penghuni tetap berada di kamarnya meskipun nomornya diubah."
        onClose={closeRoomEditor}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveRoomEdit} className="space-y-4 text-xs">
          <div className="space-y-2">
            {roomEditRows.map((row, idx) => {
              const occupants = roomOccupantCount(row.id);
              return (
                <div key={row.key} className="flex items-center gap-2">
                  <span className="w-6 text-right text-[11px] text-[#64748B] tabular-nums">{idx + 1}.</span>
                  <input
                    type="text"
                    value={row.roomNumber}
                    maxLength={10}
                    onChange={(e) =>
                      setRoomEditRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, roomNumber: e.target.value } : r)))
                    }
                    aria-label={`Nomor kamar baris ${idx + 1}`}
                    placeholder="Nomor kamar"
                    className="w-28 px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                  <span className="flex-1 text-[11px] text-[#64748B]">
                    {row.id ? (occupants > 0 ? `${occupants} penghuni` : 'Kosong') : 'Kamar baru'}
                  </span>
                  <button
                    type="button"
                    disabled={occupants > 0}
                    title={occupants > 0 ? 'Kamar berpenghuni tidak dapat dihapus. Pindahkan penghuninya lewat Mutasi Kamar.' : 'Hapus kamar'}
                    onClick={() => setRoomEditRows((prev) => prev.filter((r) => r.key !== row.key))}
                    aria-label={`Hapus kamar ${row.roomNumber || `baris ${idx + 1}`}`}
                    className="inline-flex items-center justify-center w-7 h-7 text-[#DC2626] bg-red-50 border border-red-200 rounded-md hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() =>
              setRoomEditRows((prev) => [
                ...prev,
                { key: `new_${Date.now()}_${prev.length}`, id: null, roomNumber: '' },
              ])
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[#005F99] bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Kamar
          </button>
          <p className="text-[11px] text-[#64748B]">
            Nomor kamar harus berbeda dalam satu gedung. Kamar baru berkapasitas 4 tempat. Perubahan dicatat di log audit.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={closeRoomEditor} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={roomEditSaving}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              {roomEditSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Inventaris Kamar Modal (Admin/Super Admin) */}
      <Modal
        open={Boolean(invRoom) && canEditRooms}
        title={`Inventaris Kamar ${invRoom?.roomNumber ?? ''}`}
        subtitle={invRoomFloor ? `${invRoomFloor.name} · Catat jumlah dan kondisi setiap barang di kamar ini.` : undefined}
        onClose={closeInventoryEditor}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveInventory} className="space-y-4 text-xs">
          <datalist id="inventory-name-suggestions">
            {INVENTORY_NAME_SUGGESTIONS.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          {invRows.length === 0 ? (
            <p className="py-4 text-center text-[#64748B] border border-dashed border-slate-200 rounded-lg">
              Belum ada barang. Klik Tambah Barang untuk mulai mencatat.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="hidden sm:grid grid-cols-[1fr_70px_130px_1fr_28px] gap-2 text-[11px] font-semibold text-[#64748B]">
                <span>Nama Barang</span>
                <span>Jumlah</span>
                <span>Kondisi</span>
                <span>Catatan</span>
                <span />
              </div>
              {invRows.map((row, idx) => (
                <div key={row.key} className="grid grid-cols-2 sm:grid-cols-[1fr_70px_130px_1fr_28px] gap-2 items-center">
                  <input
                    type="text"
                    list="inventory-name-suggestions"
                    value={row.name}
                    maxLength={60}
                    onChange={(e) => setInvRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, name: e.target.value } : r)))}
                    aria-label={`Nama barang baris ${idx + 1}`}
                    placeholder="Nama barang"
                    className="col-span-2 sm:col-span-1 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={row.quantity}
                    onChange={(e) => setInvRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, quantity: e.target.value } : r)))}
                    aria-label={`Jumlah barang baris ${idx + 1}`}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                  />
                  <select
                    value={row.condition}
                    onChange={(e) =>
                      setInvRows((prev) =>
                        prev.map((r) => (r.key === row.key ? { ...r, condition: e.target.value as RoomInventoryCondition } : r))
                      )
                    }
                    aria-label={`Kondisi barang baris ${idx + 1}`}
                    className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {INVENTORY_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {INVENTORY_CONDITION_LABEL[c]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={row.note}
                    maxLength={120}
                    onChange={(e) => setInvRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, note: e.target.value } : r)))}
                    aria-label={`Catatan barang baris ${idx + 1}`}
                    placeholder="Catatan (opsional)"
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setInvRows((prev) => prev.filter((r) => r.key !== row.key))}
                    aria-label={`Hapus barang ${row.name || `baris ${idx + 1}`}`}
                    className="inline-flex items-center justify-center w-7 h-7 text-[#DC2626] bg-red-50 border border-red-200 rounded-md hover:bg-red-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() =>
              setInvRows((prev) => [
                ...prev,
                { key: `new_${Date.now()}_${prev.length}`, name: '', quantity: '1', condition: 'BAIK', note: '' },
              ])
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[#005F99] bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Barang
          </button>
          <p className="text-[11px] text-[#64748B]">
            Bila satu jenis barang kondisinya berbeda, tulis dalam dua baris (mis. Lemari 3 Baik dan Lemari 1 Rusak Ringan).
          </p>
          <label className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer">
            <input
              type="checkbox"
              checked={invApplyFloor}
              onChange={(e) => setInvApplyFloor(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-[#78350F]">
              Terapkan daftar yang sama ke <strong>semua kamar di {invRoomFloor?.name ?? 'lantai ini'}</strong>. Inventaris kamar lain di
              lantai tersebut akan diganti.
            </span>
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={closeInventoryEditor} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={invSaving}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              {invSaving ? 'Menyimpan...' : 'Simpan Inventaris'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Facility Damage Evidence Photo Viewer Modal */}
      <Modal
        open={Boolean(previewReport)}
        title="Bukti Foto Kerusakan Fasilitas"
        subtitle={
          previewReport
            ? `Kamar ${previewReport.roomNumber} · ${previewReport.itemName} · Dilaporkan oleh ${previewReport.reportedBy}`
            : undefined
        }
        onClose={() => setPreviewReport(null)}
        maxWidth="max-w-xl"
      >
        {previewReport && isSafeFacilityImagePreviewUrl(previewReport.evidenceImageDataUrl) && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex items-center justify-center">
              <img
                src={previewReport.evidenceImageDataUrl!}
                alt={`Bukti kerusakan ${previewReport.itemName} Kamar ${previewReport.roomNumber}`}
                className="w-full max-h-[420px] object-contain"
              />
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#093F69]">
                  Kamar {previewReport.roomNumber} — {previewReport.itemName}
                </span>
                <div className="flex items-center gap-2">
                  <StatusText status={previewReport.severity} />
                  <StatusText status={previewReport.status} />
                </div>
              </div>
              <p className="text-[#475569] leading-relaxed">{previewReport.description}</p>
              <p className="text-[11px] text-[#64748B]">
                Dilaporkan pada {formatDateTimeWita(previewReport.createdAt)} oleh {previewReport.reportedBy}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <a
                href={previewReport.evidenceImageDataUrl!}
                download={previewReport.evidenceImageName || `bukti-kerusakan-kamar-${previewReport.roomNumber}.jpg`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#005F99] bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Foto</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewReport(null)}
                className="px-4 py-2 border border-slate-200 rounded-lg font-medium"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
