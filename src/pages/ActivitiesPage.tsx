import React, { useEffect, useState } from 'react';
import { CalendarDays, Clock, Info, LocateFixed, MapPin, Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { ConfirmDialog, LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { todayWitaDate } from '../lib/religiousCoaching';
import { filterActivitiesForView } from '../lib/studentCoachingHelpers';
import { ACTIVITY_DAY_NAMES } from '../lib/activityWindow';
import {
  DEFAULT_CHECK_IN_RADIUS_M,
  MAX_CHECK_IN_RADIUS_M,
  MIN_CHECK_IN_RADIUS_M,
  activityRequiresCheckIn,
  googleMapsUrl,
  parseCoordinateText,
} from '../lib/mudabbirCheckIn';
import type { Activity } from '../types/simahad';
import { formatYmdWita, formatClockRange, formatClock } from '../lib/domainLogic';

interface ActivityFormState {
  title: string;
  categoryId: string;
  customCategoryName: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  targetScope: 'SEMUA' | 'PUTRA' | 'PUTRI' | 'LANTAI';
  targetFloorId: string;
  mandatory: boolean;
  recurrence: 'TUNGGAL' | 'HARIAN' | 'MINGGUAN' | 'HARI_TERTENTU';
  recurrenceDays: number[];
  attendanceMethod: 'QR_DINAMIS' | 'MANUAL';
  /** Titik ceklok Mudabbir, teks "lintang, bujur" (kosong = tidak wajib ceklok). */
  checkInPoint: string;
  checkInRadiusM: string;
}

/** Urutan pilihan hari pada formulir: Senin s.d. Ahad (indeks hari 0 = Ahad). */
const DAY_PICKER_ORDER = [1, 2, 3, 4, 5, 6, 0];

function formatRecurrenceLabel(act: Pick<Activity, 'recurrence' | 'recurrenceDays'>): string {
  if (act.recurrence === 'HARI_TERTENTU') {
    const days = DAY_PICKER_ORDER.filter((d) => act.recurrenceDays?.includes(d)).map((d) => ACTIVITY_DAY_NAMES[d]);
    return `Hari tertentu (${days.join(', ') || '-'})`;
  }
  return act.recurrence;
}

function createDefaultForm(today: string): ActivityFormState {
  return {
    title: '',
    categoryId: 'cat_tahsin',
    customCategoryName: '',
    description: '',
    date: today,
    startTime: '18:30',
    endTime: '20:00',
    location: 'Masjid Baitul Hikmah UIN Kendari',
    targetScope: 'SEMUA',
    targetFloorId: '',
    mandatory: true,
    recurrence: 'TUNGGAL',
    recurrenceDays: [],
    attendanceMethod: 'QR_DINAMIS',
    checkInPoint: '',
    checkInRadiusM: String(DEFAULT_CHECK_IN_RADIUS_M),
  };
}

export default function ActivitiesPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [viewMode, setViewMode] = useState<'SEMUA' | 'HARIAN' | 'MINGGUAN' | 'BULANAN'>('SEMUA');
  const [catFilter, setCatFilter] = useState('ALL');
  const [addOpen, setAddOpen] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const today = todayWitaDate();
  const [form, setForm] = useState<ActivityFormState>(() => createDefaultForm(today));

  // Auto-refresh every 30s so status transitions (TERJADWAL -> BERLANGSUNG -> SELESAI) appear live without manual reload
  useEffect(() => {
    if (loading || !user || addOpen || catModalOpen || Boolean(deleteTarget)) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshState();
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [loading, user, addOpen, catModalOpen, deleteTarget, refreshState]);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const canManage = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'].includes(user.role);
  const canDelete = ['SUPER_ADMIN', 'ADMIN_OPERATOR'].includes(user.role);
  const canAddCategory = ['SUPER_ADMIN', 'ADMIN_OPERATOR'].includes(user.role);
  const myStudent =
    user.role === 'MAHASANTRI'
      ? dataset.students.find((s) => s.id === user.studentId || s.userId === user.id) ?? dataset.students[0]
      : null;

  const filteredActivities = filterActivitiesForView(
    dataset.activities,
    viewMode,
    myStudent,
    today
  ).filter((a) => catFilter === 'ALL' || a.categoryId === catFilter);

  const [locating, setLocating] = useState(false);
  function fillCheckInFromDevice() {
    if (!('geolocation' in navigator)) {
      pushToast('error', 'Perangkat ini tidak mendukung pembacaan lokasi.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Math.round(pos.coords.latitude * 1e6) / 1e6;
        const lng = Math.round(pos.coords.longitude * 1e6) / 1e6;
        setForm((f) => ({ ...f, checkInPoint: `${lat}, ${lng}` }));
        pushToast('success', `Lokasi terbaca (akurasi ±${Math.round(pos.coords.accuracy)} m).`);
      },
      (err) => {
        setLocating(false);
        pushToast(
          'error',
          err.code === err.PERMISSION_DENIED
            ? 'Akses lokasi ditolak. Izinkan lokasi untuk situs ini di pengaturan browser.'
            : 'Lokasi tidak dapat dibaca. Pastikan GPS aktif lalu coba lagi.'
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  }

  function openCreateModal() {
    setEditingActivityId(null);
    setForm(createDefaultForm(todayWitaDate()));
    setAddOpen(true);
  }

  function openEditModal(act: Activity) {
    setEditingActivityId(act.id);
    setForm({
      title: act.title,
      categoryId: act.categoryId,
      customCategoryName: act.customCategoryName || '',
      description: act.description || '',
      date: act.date,
      startTime: act.startTime,
      endTime: act.endTime,
      location: act.location || '',
      targetScope: act.targetScope,
      targetFloorId: act.targetFloorId || '',
      mandatory: act.mandatory,
      recurrence: act.recurrence,
      recurrenceDays: act.recurrenceDays ?? [],
      attendanceMethod: act.attendanceMethod,
      checkInPoint: activityRequiresCheckIn(act) ? `${act.checkInLat}, ${act.checkInLng}` : '',
      checkInRadiusM: String(act.checkInRadiusM ?? DEFAULT_CHECK_IN_RADIUS_M),
    });
    setAddOpen(true);
  }

  function closeActivityModal() {
    if (submitting) return;
    setAddOpen(false);
    setEditingActivityId(null);
  }

  async function handleStatusChange(id: string, status: 'SELESAI' | 'DIBATALKAN') {
    try {
      await apiFetch(`/api/activities/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshState();
      pushToast('success', `Status kegiatan diperbarui menjadi ${status}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui status kegiatan.');
    }
  }

  async function handleSaveActivity(e: React.FormEvent) {
    e.preventDefault();
    if (form.categoryId === 'cat_lain' && form.customCategoryName.trim().length < 3) {
      pushToast('error', 'Mohon isi nama kategori kegiatan secara manual minimal 3 karakter.');
      return;
    }
    if (form.recurrence === 'HARI_TERTENTU' && form.recurrenceDays.length === 0) {
      pushToast('error', 'Pilih minimal satu hari pelaksanaan kegiatan.');
      return;
    }
    const checkInText = form.checkInPoint.trim();
    const checkInCoords = checkInText ? parseCoordinateText(checkInText) : null;
    if (checkInText && !checkInCoords) {
      pushToast('error', 'Titik lokasi ceklok tidak dikenali. Gunakan format "lintang, bujur", misalnya -3.98, 122.51.');
      return;
    }
    setSubmitting(true);
    try {
      const { checkInPoint: _checkInPoint, checkInRadiusM: _checkInRadius, ...formFields } = form;
      const payload = {
        ...formFields,
        checkInLat: checkInCoords ? checkInCoords.lat : '',
        checkInLng: checkInCoords ? checkInCoords.lng : '',
        checkInRadiusM: Number(form.checkInRadiusM) || DEFAULT_CHECK_IN_RADIUS_M,
        customCategoryName: form.categoryId === 'cat_lain' ? form.customCategoryName.trim() : undefined,
        targetFloorId: form.targetScope === 'LANTAI' ? form.targetFloorId : undefined,
        recurrenceDays: form.recurrence === 'HARI_TERTENTU' ? form.recurrenceDays : [],
      };
      if (editingActivityId) {
        await apiFetch(`/api/activities/${editingActivityId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        pushToast('success', 'Perubahan jadwal kegiatan berhasil disimpan.');
      } else {
        await apiFetch('/api/activities', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast('success', 'Jadwal kegiatan berhasil ditambahkan dan akan dimulai otomatis sesuai waktu WITA.');
      }
      await refreshState();
      setAddOpen(false);
      setEditingActivityId(null);
      setForm(createDefaultForm(todayWitaDate()));
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error
          ? err.message
          : editingActivityId
            ? 'Gagal memperbarui jadwal kegiatan.'
            : 'Gagal menambah kegiatan.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDeleteActivity() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setSubmitting(true);
    try {
      await apiFetch(`/api/activities/${target.id}`, { method: 'DELETE' });
      await refreshState();
      setDeleteTarget(null);
      pushToast('success', `Jadwal kegiatan "${target.title}" berhasil dihapus.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus jadwal kegiatan.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/activity-categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName, mandatoryDefault: true }),
      });
      await refreshState();
      setNewCatName('');
      setCatModalOpen(false);
      pushToast('success', 'Kategori kegiatan baru ditambahkan tanpa perubahan source code.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menambah kategori.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Jadwal &amp; Program Pembinaan</h1>
          <p className="text-xs text-[#64748B]">
            Pengelolaan seluruh kegiatan nonakademik, keagamaan, bahasa, dan keasramaan UPT. Ma’had Al-Jami’ah.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canAddCategory && (
            <button
              type="button"
              onClick={() => setCatModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E293B] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Tag className="w-3.5 h-3.5" />
              Tambah Kategori
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Jadwalkan Kegiatan
            </button>
          )}
        </div>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3 text-xs text-[#334155]">
        <Info className="w-4 h-4 text-[#005F99] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Mulai &amp; Selesai Otomatis Sesuai Jadwal (WITA):</strong> Kegiatan akan otomatis berubah menjadi{' '}
          <strong>Berlangsung</strong> tepat saat memasuki tanggal dan jam mulai (WITA) tanpa perlu menekan tombol mulai
          secara manual, sekaligus mengaktifkan sesi <em>QR Code Dinamis</em> otomatis dan menandai selesai saat jam berakhir.
        </p>
      </div>

      {/* Calendar View Toggle + Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {([
            { id: 'SEMUA', label: 'Semua Jadwal' },
            { id: 'HARIAN', label: 'Harian' },
            { id: 'MINGGUAN', label: 'Mingguan' },
            { id: 'BULANAN', label: 'Bulanan' },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === m.id ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          aria-label="Filter kategori kegiatan"
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Kategori ({dataset.activityCategories.length})</option>
          {dataset.activityCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Activity Cards Grid */}
      {filteredActivities.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <CalendarDays className="w-7 h-7 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-[#1E293B]">Belum ada jadwal kegiatan pada filter ini</p>
          <p className="text-xs text-[#64748B]">
            Ubah tampilan ke Mingguan/Bulanan atau jadwalkan kegiatan pembinaan baru.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredActivities.map((act) => {
            const cat = dataset.activityCategories.find((c) => c.id === act.categoryId);
            const scopeFloor = act.targetFloorId ? dataset.floors.find((f) => f.id === act.targetFloorId) : null;
            const scopeLabel =
              act.targetScope === 'PUTRA'
                ? 'Asrama Putra'
                : act.targetScope === 'PUTRI'
                ? 'Asrama Putri'
                : act.targetScope === 'LANTAI'
                ? scopeFloor?.name || 'Lantai Tertentu'
                : 'Seluruh Mahasantri';
            const hasOpenQr = dataset.attendanceSessions.some((s) => s.activityId === act.id && s.status === 'OPEN');
            const isActiveOrScheduled = act.status === 'TERJADWAL' || act.status === 'BERLANGSUNG';
            return (
              <div key={act.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs text-[#64748B]">
                      {act.customCategoryName
                        ? `${cat?.name || 'Kegiatan Lainnya'} (${act.customCategoryName})`
                        : cat?.name || 'Kegiatan'}{' '}
                      · {act.mandatory ? 'Wajib' : 'Pilihan'} · {formatRecurrenceLabel(act)} · Sasaran: {scopeLabel}
                    </p>
                    <h2 className="text-base font-semibold text-[#1E293B]">{act.title}</h2>
                  </div>
                  <StatusText status={act.status} />
                </div>
                <p className="text-xs text-[#64748B] leading-relaxed">{act.description}</p>
                <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs text-[#64748B] tabular-nums">
                  <p className="flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-[#0075BA]" />
                    {formatYmdWita(act.date)} · {formatClockRange(act.startTime, act.endTime)} WITA
                  </p>
                  <p className="truncate text-right">
                    {act.location}
                    {activityRequiresCheckIn(act) && (
                      <span className="ml-1 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0075BA]" title={`Wajib ceklok Mudabbir, radius ${act.checkInRadiusM ?? DEFAULT_CHECK_IN_RADIUS_M} m`}>
                        <MapPin className="w-3 h-3" />
                        Ceklok
                      </span>
                    )}
                  </p>
                  <p className="truncate">PJ: {act.picName}</p>
                  <p className="text-right">
                    Metode:{' '}
                    {act.attendanceMethod === 'QR_DINAMIS'
                      ? hasOpenQr
                        ? 'QR Aktif Otomatis / Dibuka'
                        : 'QR Dinamis (Aktif otomatis sesuai jadwal)'
                      : 'Manual'}
                  </p>
                </div>

                {(canManage || act.status === 'TERJADWAL') && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-[#64748B]">
                      {act.status === 'TERJADWAL' && (
                        <span className="inline-flex items-center gap-1 text-[#005F99] font-medium">
                          <Clock className="w-3 h-3" />
                          Otomatis mulai pukul {formatClock(act.startTime)} WITA
                        </span>
                      )}
                    </div>
                    {canManage && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(act)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#005F99] border border-[#005F99]/30 rounded-md hover:bg-sky-50"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        {isActiveOrScheduled && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleStatusChange(act.id, 'SELESAI')}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#1A9343] rounded-md hover:bg-emerald-700"
                            >
                              Tandai Selesai
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleStatusChange(act.id, 'DIBATALKAN')}
                              className="px-2.5 py-1 text-[11px] font-semibold text-[#B45309] border border-amber-200 rounded-md hover:bg-amber-50"
                            >
                              Batalkan
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(act)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#DC2626] border border-red-200 rounded-md hover:bg-red-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            Hapus
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Activity Modal */}
      <Modal
        open={addOpen}
        title={editingActivityId ? 'Edit Jadwal Kegiatan Pembinaan' : 'Jadwalkan Kegiatan Pembinaan'}
        subtitle={
          editingActivityId
            ? 'Perbaiki detail jadwal yang salah input; status kegiatan otomatis menyesuaikan waktu WITA terbaru.'
            : 'Kegiatan akan otomatis dimulai saat memasuki tanggal dan jam mulai (WITA).'
        }
        onClose={closeActivityModal}
      >
        <form onSubmit={handleSaveActivity} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Nama Kegiatan</label>
            <input
              type="text"
              required
              minLength={3}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Contoh: Kajian Fiqih Ibadah"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Kategori</label>
              <select
                value={form.categoryId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    categoryId: e.target.value,
                    customCategoryName: e.target.value === 'cat_lain' ? form.customCategoryName : '',
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {dataset.activityCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">
                {form.recurrence === 'TUNGGAL' ? 'Tanggal' : 'Tanggal Mulai Berlaku'}
              </label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Jam Mulai (WITA)</label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Jam Selesai (WITA)</label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Pola Pelaksanaan</label>
              <select
                value={form.recurrence}
                onChange={(e) =>
                  setForm({ ...form, recurrence: e.target.value as ActivityFormState['recurrence'] })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="TUNGGAL">Kegiatan Tunggal</option>
                <option value="HARIAN">Berulang Harian</option>
                <option value="MINGGUAN">Berulang Mingguan</option>
                <option value="HARI_TERTENTU">Hari Tertentu</option>
              </select>
            </div>
            {form.recurrence === 'HARI_TERTENTU' && (
              <fieldset className="col-span-2 p-3 rounded-lg border border-slate-200 bg-slate-50">
                <legend className="px-1 font-medium">Hari Pelaksanaan *</legend>
                <div className="flex flex-wrap gap-2">
                  {DAY_PICKER_ORDER.map((d) => {
                    const checked = form.recurrenceDays.includes(d);
                    return (
                      <label
                        key={d}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer select-none ${
                          checked ? 'border-[#005F99] bg-white text-[#093F69] font-semibold' : 'border-slate-300 bg-white text-[#475569]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForm({
                              ...form,
                              recurrenceDays: checked
                                ? form.recurrenceDays.filter((x) => x !== d)
                                : [...form.recurrenceDays, d].sort((a, b) => a - b),
                            })
                          }
                          className="accent-[#005F99]"
                        />
                        {ACTIVITY_DAY_NAMES[d]}
                      </label>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-[#64748B]">
                  Kegiatan hanya berlangsung pada hari yang dicentang, mulai dari tanggal mulai berlaku.
                </p>
              </fieldset>
            )}
            <div>
              <label className="block font-medium mb-1">Lokasi</label>
              <input
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <fieldset className="col-span-2 p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
              <legend className="px-1 font-medium flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#0075BA]" />
                Titik Ceklok Mudabbir/Mudabbirah
              </legend>
              <p className="text-[11px] text-[#64748B]">
                Bila diisi, Mudabbir/Mudabbirah wajib ceklok di titik ini sebelum menerbitkan QR presensi. Kosongkan bila tidak wajib ceklok.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-2">
                <div>
                  <label htmlFor="act-checkin-point" className="block text-[11px] font-medium mb-1">
                    Titik lokasi (lintang, bujur)
                  </label>
                  <input
                    id="act-checkin-point"
                    type="text"
                    inputMode="decimal"
                    value={form.checkInPoint}
                    onChange={(e) => setForm({ ...form, checkInPoint: e.target.value })}
                    onBlur={() => {
                      const c = parseCoordinateText(form.checkInPoint);
                      if (c) setForm((f) => ({ ...f, checkInPoint: `${c.lat}, ${c.lng}` }));
                    }}
                    placeholder="contoh: -3.98123, 122.51234"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="act-checkin-radius" className="block text-[11px] font-medium mb-1">
                    Radius (meter)
                  </label>
                  <input
                    id="act-checkin-radius"
                    type="number"
                    min={MIN_CHECK_IN_RADIUS_M}
                    max={MAX_CHECK_IN_RADIUS_M}
                    step={5}
                    value={form.checkInRadiusM}
                    onChange={(e) => setForm({ ...form, checkInRadiusM: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white tabular-nums"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={fillCheckInFromDevice}
                  disabled={locating}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[#005F99] bg-white border border-[#005F99] rounded-lg hover:bg-sky-50 disabled:opacity-60"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  {locating ? 'Membaca lokasi…' : 'Gunakan lokasi saya sekarang'}
                </button>
                {(() => {
                  const c = parseCoordinateText(form.checkInPoint);
                  return c ? (
                    <a
                      href={googleMapsUrl(c.lat, c.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-[#0075BA] underline"
                    >
                      Lihat di Google Maps
                    </a>
                  ) : form.checkInPoint.trim() ? (
                    <span className="text-[11px] text-red-600">Format koordinat belum dikenali.</span>
                  ) : null;
                })()}
              </div>
              <p className="text-[11px] text-[#64748B]">
                Tidak sedang di lokasi? Buka Google Maps, tekan lama titik lokasi kegiatan, salin angka koordinatnya, lalu tempel di sini.
                Radius {MIN_CHECK_IN_RADIUS_M}–{MAX_CHECK_IN_RADIUS_M} m (bawaan {DEFAULT_CHECK_IN_RADIUS_M} m).
              </p>
            </fieldset>
            <div>
              <label className="block font-medium mb-1">Sasaran Peserta</label>
              <select
                value={form.targetScope}
                onChange={(e) =>
                  setForm({
                    ...form,
                    targetScope: e.target.value as ActivityFormState['targetScope'],
                    targetFloorId: '',
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="SEMUA">Seluruh Mahasantri (Putra &amp; Putri)</option>
                <option value="PUTRA">Khusus Ma’had Putra</option>
                <option value="PUTRI">Khusus Ma’had Putri</option>
                <option value="LANTAI">Khusus Lantai Tertentu</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Metode Presensi</label>
              <select
                value={form.attendanceMethod}
                onChange={(e) =>
                  setForm({
                    ...form,
                    attendanceMethod: e.target.value as ActivityFormState['attendanceMethod'],
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="QR_DINAMIS">QR Code Dinamis</option>
                <option value="MANUAL">Presensi Manual Petugas</option>
              </select>
            </div>
          </div>
          {form.categoryId === 'cat_lain' && (
            <div>
              <label className="block font-medium mb-1 text-[#093F69]">
                Nama Kategori / Jenis Kegiatan <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={form.customCategoryName}
                onChange={(e) => setForm({ ...form, customCategoryName: e.target.value })}
                placeholder="Contoh: Peringatan Hari Besar Islam, Pelatihan Kepemimpinan, atau Kunjungan Edukatif"
                className="w-full px-3 py-2 border border-[#0075BA] rounded-lg bg-sky-50/30"
              />
            </div>
          )}
          {form.targetScope === 'LANTAI' && (
            <div>
              <label className="block font-medium mb-1">Pilih Lantai Sasaran</label>
              <select
                required
                value={form.targetFloorId}
                onChange={(e) => setForm({ ...form, targetFloorId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Pilih Lantai Asrama --</option>
                {dataset.floors.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block font-medium mb-1">Deskripsi Kegiatan</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.mandatory}
              onChange={(e) => setForm({ ...form, mandatory: e.target.checked })}
            />
            <span>Kegiatan Wajib (memengaruhi rekap kehadiran)</span>
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeActivityModal}
              className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : editingActivityId ? 'Simpan Perubahan' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Category Modal */}
      <Modal
        open={catModalOpen}
        title="Tambah Kategori Kegiatan Dinamis"
        subtitle="Kategori baru langsung tersedia pada penjadwalan tanpa perubahan source code."
        onClose={() => setCatModalOpen(false)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Nama Kategori</label>
            <input
              type="text"
              required
              minLength={3}
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Contoh: Pelatihan Khitabah"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCatModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">
              Simpan Kategori
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Activity Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Jadwal Kegiatan?"
        message={
          deleteTarget
            ? `Jadwal kegiatan "${deleteTarget.title}" (${formatYmdWita(deleteTarget.date)}, ${formatClockRange(deleteTarget.startTime, deleteTarget.endTime)} WITA) akan dihapus permanen beserta sesi QR otomatis yang belum memiliki data presensi. Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel={submitting ? 'Menghapus...' : 'Ya, Hapus Kegiatan'}
        danger
        onConfirm={() => void handleConfirmDeleteActivity()}
        onCancel={() => {
          if (!submitting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
