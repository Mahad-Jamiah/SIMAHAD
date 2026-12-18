import React, { useState } from 'react';
import { CheckCircle2, Lock, MessageCircle, Plus } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { EmptyState, LoadingSkeleton, Modal } from '../components/UiPrimitives';
import { ParentWhatsAppNotifyModal } from '../components/ParentWhatsAppNotifyModal';
import { buildParentWaRecipientsFromStudent, type ParentCoachingWaPlan } from '../lib/whatsapp';
import { isSeniorPengasuh } from '../lib/staffRoles';
import { formatYmdWita } from '../lib/domainLogic';
import type { CoachingJournal } from '../types/simahad';

export default function JournalsPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [filterType, setFilterType] = useState<'ALL' | 'UMUM_KEGIATAN' | 'PENGASUHAN_INDIVIDUAL'>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [waPlan, setWaPlan] = useState<ParentCoachingWaPlan | null>(null);

  const [form, setForm] = useState({
    journalType: 'UMUM_KEGIATAN',
    coachingType: 'Tahsin Al-Qur’an',
    floorId: '',
    studentId: '',
    topic: '',
    observation: '',
    progressNote: '',
    obstacles: '',
    recommendation: '',
  });

  if (loading || !dataset || !user) return <LoadingSkeleton rows={5} />;

  const canWrite = ['PENGASUH', 'PIMPINAN', 'MUDABBIR'].includes(user.role);
  const canVerify = user.role === 'PIMPINAN' || isSeniorPengasuh(user);
  const canNotifyParents = user.role === 'PENGASUH' || user.role === 'PIMPINAN';

  const list = dataset.coachingJournals.filter((j) => filterType === 'ALL' || j.journalType === filterType);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ journal: CoachingJournal; parentWhatsapp?: ParentCoachingWaPlan | null }>('/api/journals', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      await refreshState();
      setCreateOpen(false);
      setForm({ ...form, topic: '', observation: '', progressNote: '', obstacles: '', recommendation: '' });
      pushToast('success', 'Jurnal pembinaan berhasil disimpan.');
      if (res.parentWhatsapp) {
        setWaPlan(res.parentWhatsapp);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan jurnal.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerify(id: string) {
    try {
      await apiFetch(`/api/journals/${id}/verify`, { method: 'POST' });
      await refreshState();
      pushToast('success', 'Jurnal berhasil diverifikasi.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memverifikasi jurnal.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">
            Jurnal Pembinaan &amp; Pengasuhan{' '}
            <span className="text-xs font-medium text-[#64748B]">(Opsional)</span>
          </h1>
          <p className="text-xs text-[#64748B]">
            Pengisian jurnal bersifat opsional (boleh diisi atau dilewati sesuai kebutuhan). Memisahkan jurnal umum kegiatan dengan catatan pengasuhan individual yang bersifat rahasia.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Tulis Jurnal
          </button>
        )}
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {([
          { id: 'ALL', label: `Semua (${dataset.coachingJournals.length})` },
          { id: 'UMUM_KEGIATAN', label: 'Jurnal Umum Kegiatan' },
          { id: 'PENGASUHAN_INDIVIDUAL', label: 'Catatan Pengasuhan Rahasia' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilterType(t.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
              filterType === t.id ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <EmptyState title="Belum ada jurnal tercatat" description="Tulis jurnal kegiatan atau catatan pengasuhan sesuai kewenangan Anda." />
      ) : (
        <div className="space-y-4">
          {list.map((j) => (
            <article key={j.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#64748B]">
                    {j.confidential && <Lock className="w-3.5 h-3.5 text-[#D97706]" />}
                    <span className="font-semibold text-[#0075BA]">
                      {j.confidential ? 'Catatan Pengasuhan Individual (Rahasia)' : 'Jurnal Umum Kegiatan'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{j.coachingType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatYmdWita(j.date)}</span>
                  </div>
                  <h2 className="text-base font-bold text-[#1E293B]">{j.topic}</h2>
                  <p className="text-xs text-[#64748B]">
                    Pembina: {j.authorName}
                    {j.studentName ? ` · Mahasantri: ${j.studentName}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {j.studentId && canNotifyParents && (
                    <button
                      type="button"
                      onClick={() => {
                        const stu = dataset.students.find((s) => s.id === j.studentId);
                        if (!stu) {
                          pushToast('error', 'Data kontak orang tua mahasantri tidak ditemukan.');
                          return;
                        }
                        setWaPlan({
                          category: 'JURNAL',
                          studentId: stu.id,
                          studentName: stu.fullName,
                          nim: stu.nim,
                          actorName: user.fullName,
                          actorRoleLabel: user.roleLabel,
                          title: `${j.coachingType}: ${j.topic}`,
                          note: [j.observation, j.progressNote ? `Perkembangan: ${j.progressNote}` : ''].filter(Boolean).join('\n'),
                          recommendation: j.recommendation,
                          dateLabel: j.date,
                          recipients: buildParentWaRecipientsFromStudent(stu),
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D] whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Kabari Orang Tua (WA)
                    </button>
                  )}
                  {j.verifiedBy ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A]">
                      <CheckCircle2 className="w-4 h-4" /> Diverifikasi oleh {j.verifiedBy}
                    </span>
                  ) : canVerify ? (
                    <button
                      type="button"
                      onClick={() => void handleVerify(j.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#005F99] border border-[#005F99]/30 rounded-lg hover:bg-[#005F99] hover:text-white transition-colors whitespace-nowrap"
                    >
                      Verifikasi Jurnal
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <p className="font-semibold text-[#1E293B] mb-0.5">Hasil Pengamatan</p>
                  <p className="text-[#64748B] leading-relaxed">{j.observation}</p>
                </div>
                <div>
                  <p className="font-semibold text-[#1E293B] mb-0.5">Perkembangan &amp; Rekomendasi</p>
                  <p className="text-[#64748B] leading-relaxed">
                    {j.progressNote} {j.recommendation ? `Rekomendasi: ${j.recommendation}` : ''}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={createOpen} title="Tulis Jurnal Pembinaan / Pengasuhan" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Jenis Jurnal</label>
              <select
                value={form.journalType}
                onChange={(e) => setForm({ ...form, journalType: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="UMUM_KEGIATAN">Jurnal Umum Kegiatan</option>
                <option value="PENGASUHAN_INDIVIDUAL">Catatan Pengasuhan Individual (Rahasia)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Bidang Pembinaan</label>
              <input
                type="text"
                required
                value={form.coachingType}
                onChange={(e) => setForm({ ...form, coachingType: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {form.journalType === 'PENGASUHAN_INDIVIDUAL' && (
            <div>
              <label className="block font-medium mb-1">Mahasantri Terkait</label>
              <select
                required
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Pilih Mahasantri --</option>
                {dataset.students.map((s) => (
                  <option key={s.id} value={s.id}>{s.nim} — {s.fullName}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block font-medium mb-1">Materi / Topik Pembinaan</label>
            <input
              type="text"
              required
              value={form.topic}
              onChange={(e) => setForm({ ...form, topic: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Hasil Pengamatan</label>
            <textarea
              required
              minLength={5}
              rows={2}
              value={form.observation}
              onChange={(e) => setForm({ ...form, observation: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Perkembangan Mahasantri</label>
              <textarea
                rows={2}
                value={form.progressNote}
                onChange={(e) => setForm({ ...form, progressNote: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Rekomendasi Tindak Lanjut</label>
              <textarea
                rows={2}
                value={form.recommendation}
                onChange={(e) => setForm({ ...form, recommendation: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Simpan Jurnal</button>
          </div>
        </form>
      </Modal>

      <ParentWhatsAppNotifyModal plan={waPlan} onClose={() => setWaPlan(null)} />
    </div>
  );
}
