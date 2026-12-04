import React, { useState } from 'react';
import { Bell, Megaphone, Plus, Trash2 } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { ConfirmDialog, LoadingSkeleton, Modal } from '../components/UiPrimitives';
import { formatDateTimeWita } from '../lib/domainLogic';

export default function AnnouncementsPage() {
  const { user, dataset, loading, apiFetch, refreshState, refreshPublicOverview, pushToast } = useSimahad();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    content: '',
    category: 'UMUM',
    targetAudience: 'SEMUA_PENGGUNA',
  });

  if (loading || !dataset || !user) return <LoadingSkeleton rows={5} />;

  const canPublish = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH', 'MUDABBIR'].includes(user.role);
  const canPublishPublic = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN'].includes(user.role);
  const canDelete = ['SUPER_ADMIN', 'ADMIN_OPERATOR'].includes(user.role);

  const publicCount = dataset.announcements.filter((a) => a.isPublic).length;
  const internalCount = dataset.announcements.length - publicCount;

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/announcements', { method: 'POST', body: JSON.stringify(form) });
      await refreshState();
      if (form.targetAudience === 'PUBLIK') {
        await refreshPublicOverview();
      }
      setCreateOpen(false);
      setForm({ title: '', content: '', category: 'UMUM', targetAudience: 'SEMUA_PENGGUNA' });
      pushToast('success', 'Pengumuman diterbitkan dan notifikasi internal telah dikirim.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menerbitkan pengumuman.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTargetId) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/announcements/${deleteTargetId}`, { method: 'DELETE' });
      await refreshState();
      await refreshPublicOverview();
      setDeleteTargetId(null);
      pushToast('info', 'Pengumuman berhasil dihapus.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus pengumuman.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Pengumuman &amp; Notifikasi Internal</h1>
          <p className="text-xs text-[#64748B]">
            Distribusi pengumuman resmi berdasarkan target penerima, mencakup beranda publik SIMA’HAD dan seluruh portal internal Ma’had.
          </p>
        </div>
        {canPublish && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Buat Pengumuman
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-4">
          {dataset.announcements.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-[#64748B]">
              Belum ada pengumuman yang diterbitkan.
            </div>
          ) : (
            dataset.announcements.map((a) => (
              <article key={a.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                    <Megaphone className="w-3.5 h-3.5 text-[#0075BA]" />
                    <span className="font-semibold text-[#0075BA]">{a.category}</span>
                    <span>·</span>
                    <span>Target: {a.targetAudience.replace(/_/g, ' ')}</span>
                    <span>·</span>
                    <span>{formatDateTimeWita(a.createdAt)}</span>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(a.id)}
                      title="Hapus Pengumuman"
                      aria-label={`Hapus pengumuman ${a.title}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-[#DC2626] hover:bg-red-50 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <h2 className="text-base font-bold text-[#1E293B]">{a.title}</h2>
                <p className="text-sm text-[#64748B] leading-relaxed">{a.content}</p>
                <p className="text-[11px] text-slate-400 pt-1">Diterbitkan oleh: {a.createdByName}</p>
              </article>
            ))
          )}
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#093F69] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0075BA]" /> Ringkasan Distribusi Informasi
            </h2>
            <ul className="space-y-2 text-xs">
              <li className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-[#64748B]">Pengumuman Beranda Publik</span>
                <span className="font-semibold text-[#093F69] tabular-nums">{publicCount}</span>
              </li>
              <li className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-[#64748B]">Pengumuman Internal Ma’had</span>
                <span className="font-semibold text-[#093F69] tabular-nums">{internalCount}</span>
              </li>
              <li className="flex justify-between py-1.5">
                <span className="text-[#64748B]">Notifikasi Portal Terintegrasi</span>
                <span className="font-semibold text-[#1A9343]">Aktif</span>
              </li>
            </ul>
            <p className="text-[11px] text-[#64748B] leading-relaxed pt-1">
              Setiap pengumuman bertarget <strong>Publik</strong> otomatis tampil di halaman beranda utama SIMA’HAD dan pusat notifikasi pengguna.
            </p>
          </div>
        </div>
      </div>

      <Modal open={createOpen} title="Terbitkan Pengumuman Baru" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handlePublish} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Judul Pengumuman</label>
            <input
              type="text"
              required
              minLength={3}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Kategori</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="UMUM">UMUM</option>
                <option value="KEGIATAN">KEGIATAN</option>
                <option value="ASRAMA">ASRAMA</option>
                <option value="EVALUASI">EVALUASI</option>
                <option value="DARURAT">DARURAT</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Target Penerima</label>
              <select
                value={form.targetAudience}
                onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {canPublishPublic && <option value="PUBLIK">Publik (Beranda Website)</option>}
                <option value="SEMUA_PENGGUNA">Seluruh Pengguna</option>
                <option value="MAHASANTRI">Seluruh Mahasantri</option>
                <option value="PUTRA">Mahasantri Putra</option>
                <option value="PUTRI">Mahasantri Putri</option>
                <option value="PENGASUH">Pengasuh</option>
                <option value="MUDABBIR">Mudabbir / Mudabbirah</option>
                <option value="LANTAI_TERTENTU">Lantai Binaan</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Isi Pengumuman</label>
            <textarea
              required
              minLength={5}
              rows={4}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Terbitkan</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Hapus Pengumuman?"
        message="Pengumuman yang dihapus tidak lagi tampil di beranda maupun portal internal. Lanjutkan?"
        confirmLabel="Ya, Hapus"
        danger
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
