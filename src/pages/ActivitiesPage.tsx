import React, { useState } from 'react';
import { CalendarDays, Info, Plus, Tag } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { todayWitaDate } from '../lib/religiousCoaching';
import { filterActivitiesForView } from '../lib/studentCoachingHelpers';

export default function ActivitiesPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [viewMode, setViewMode] = useState<'SEMUA' | 'HARIAN' | 'MINGGUAN' | 'BULANAN'>('SEMUA');
  const [catFilter, setCatFilter] = useState('ALL');
  const [addOpen, setAddOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const today = todayWitaDate();
  const [form, setForm] = useState({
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
    attendanceMethod: 'QR_DINAMIS',
  });

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const canCreate = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'].includes(user.role);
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

  async function handleStatusChange(id: string, status: 'BERLANGSUNG' | 'SELESAI' | 'DIBATALKAN') {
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

  async function handleCreateActivity(e: React.FormEvent) {
    e.preventDefault();
    if (form.categoryId === 'cat_lain' && form.customCategoryName.trim().length < 3) {
      pushToast('error', 'Mohon isi nama kategori kegiatan secara manual minimal 3 karakter.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/activities', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          customCategoryName: form.categoryId === 'cat_lain' ? form.customCategoryName.trim() : undefined,
          targetFloorId: form.targetScope === 'LANTAI' ? form.targetFloorId : undefined,
        }),
      });
      await refreshState();
      setAddOpen(false);
      setForm({ ...form, title: '', customCategoryName: '', description: '', targetFloorId: '' });
      pushToast('success', 'Jadwal kegiatan pembinaan berhasil ditambahkan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menambah kegiatan.');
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
          {canCreate && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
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
          <strong>Aktivasi Presensi Otomatis Sesuai Jadwal:</strong> Item kegiatan yang dijadwalkan menjadi <strong>dasar presensi</strong>. Untuk metode <em>QR Code Dinamis</em>, sistem otomatis mengaktifkan sesi presensi begitu memasuki tanggal dan jam WITA yang ditentukan (atau dapat dibuka langsung oleh <strong>Mudabbir/Mudabbirah</strong> lantai maupun <strong>Musyrif/Musyrifah &amp; Pengasuh</strong> di menu <strong>Presensi QR Digital</strong>).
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
            return (
              <div key={act.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs text-[#64748B]">
                      {act.customCategoryName
                        ? `${cat?.name || 'Kegiatan Lainnya'} (${act.customCategoryName})`
                        : cat?.name || 'Kegiatan'}{' '}
                      · {act.mandatory ? 'Wajib' : 'Pilihan'} · {act.recurrence} · Sasaran: {scopeLabel}
                    </p>
                    <h2 className="text-base font-semibold text-[#1E293B]">{act.title}</h2>
                  </div>
                  <StatusText status={act.status} />
                </div>
                <p className="text-xs text-[#64748B] leading-relaxed">{act.description}</p>
                <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs text-[#64748B] tabular-nums">
                  <p className="flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-[#0075BA]" />
                    {act.date} · {act.startTime}–{act.endTime} WITA
                  </p>
                  <p className="truncate text-right">{act.location}</p>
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
                {canCreate && act.status !== 'SELESAI' && act.status !== 'DIBATALKAN' && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-1.5">
                    {act.status === 'TERJADWAL' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(act.id, 'BERLANGSUNG')}
                        className="px-2.5 py-1 text-[11px] font-semibold text-[#005F99] border border-[#005F99]/30 rounded-md hover:bg-sky-50"
                      >
                        Mulai Kegiatan
                      </button>
                    )}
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
                      className="px-2.5 py-1 text-[11px] font-semibold text-[#DC2626] border border-red-200 rounded-md hover:bg-red-50"
                    >
                      Batalkan
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Activity Modal */}
      <Modal open={addOpen} title="Jadwalkan Kegiatan Pembinaan" onClose={() => setAddOpen(false)}>
        <form onSubmit={handleCreateActivity} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Nama Kegiatan</label>
            <input
              type="text"
              required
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
              <label className="block font-medium mb-1">Tanggal</label>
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
                onChange={(e) => setForm({ ...form, recurrence: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="TUNGGAL">Kegiatan Tunggal</option>
                <option value="HARIAN">Berulang Harian</option>
                <option value="MINGGUAN">Berulang Mingguan</option>
              </select>
            </div>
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
            <div>
              <label className="block font-medium mb-1">Sasaran Peserta</label>
              <select
                value={form.targetScope}
                onChange={(e) => setForm({ ...form, targetScope: e.target.value, targetFloorId: '' })}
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
                onChange={(e) => setForm({ ...form, attendanceMethod: e.target.value })}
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
                Nama Kategori / Jenis Kegiatan (Isian Manual) <span className="text-red-600">*</span>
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
            <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
            >
              Simpan Jadwal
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
    </div>
  );
}
