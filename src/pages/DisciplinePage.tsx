import React, { useState } from 'react';
import { Award, MessageCircle, Plus } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { ParentWhatsAppNotifyModal } from '../components/ParentWhatsAppNotifyModal';
import { formatDateTimeWita, formatDateWita } from '../lib/domainLogic';
import { buildParentWaRecipientsFromStudent, type ParentCoachingWaPlan } from '../lib/whatsapp';
import type { Achievement, ViolationRecord } from '../types/simahad';

export default function DisciplinePage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [tab, setTab] = useState<'PELANGGARAN' | 'PRESTASI' | 'TATIB'>('PELANGGARAN');
  const [addVioOpen, setAddVioOpen] = useState(false);
  const [addAchOpen, setAddAchOpen] = useState(false);
  const [followUpVio, setFollowUpVio] = useState<ViolationRecord | null>(null);

  const [vioForm, setVioForm] = useState({ studentId: '', ruleId: '', chronology: '' });
  const [achForm, setAchForm] = useState({ studentId: '', title: '', category: 'Tahfiz Al-Qur’an', level: 'MAHAD', description: '' });
  const [followForm, setFollowForm] = useState({ studentClarification: '', followUpDecision: '', status: 'PEMBINAAN' });
  const [submitting, setSubmitting] = useState(false);
  const [waPlan, setWaPlan] = useState<ParentCoachingWaPlan | null>(null);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const canRecord = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'PIMPINAN', 'MUDABBIR'].includes(user.role);
  const canDecide = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'].includes(user.role);
  const canNotifyParents = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'].includes(user.role);

  function openWaForViolation(v: ViolationRecord) {
    const stu = dataset!.students.find((s) => s.id === v.studentId);
    if (!stu) {
      pushToast('error', 'Data kontak orang tua mahasantri tidak ditemukan.');
      return;
    }
    const rule = dataset!.disciplineRules.find((r) => r.id === v.ruleId);
    setWaPlan({
      category: 'KEDISIPLINAN',
      studentId: stu.id,
      studentName: stu.fullName,
      nim: stu.nim,
      actorName: user!.fullName,
      actorRoleLabel: user!.roleLabel,
      title: `Catatan Kedisiplinan (${v.ruleTitle}) — ${v.status}`,
      note: v.chronology,
      recommendation: v.followUpDecision || rule?.guidanceNote || '',
      dateLabel: formatDateTimeWita(v.createdAt),
      recipients: buildParentWaRecipientsFromStudent(stu),
    });
  }

  function openWaForAchievement(a: Achievement) {
    const stu = dataset!.students.find((s) => s.id === a.studentId);
    if (!stu) {
      pushToast('error', 'Data kontak orang tua mahasantri tidak ditemukan.');
      return;
    }
    setWaPlan({
      category: 'PRESTASI',
      studentId: stu.id,
      studentName: stu.fullName,
      nim: stu.nim,
      actorName: user!.fullName,
      actorRoleLabel: user!.roleLabel,
      title: `${a.title} (${a.category} — Tingkat ${a.level})`,
      note: a.description || `Ananda meraih prestasi ${a.title}.`,
      dateLabel: a.date,
      recipients: buildParentWaRecipientsFromStudent(stu),
    });
  }

  async function handleRecordViolation(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ violation: ViolationRecord; parentWhatsapp?: ParentCoachingWaPlan | null }>(
        '/api/discipline/violations',
        { method: 'POST', body: JSON.stringify(vioForm) }
      );
      await refreshState();
      setAddVioOpen(false);
      setVioForm({ studentId: '', ruleId: '', chronology: '' });
      pushToast('success', 'Catatan kedisiplinan berhasil direkam untuk proses klarifikasi & pembinaan.');
      if (res.parentWhatsapp) {
        setWaPlan(res.parentWhatsapp);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan catatan.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!followUpVio) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ violation: ViolationRecord; parentWhatsapp?: ParentCoachingWaPlan | null }>(
        `/api/discipline/violations/${followUpVio.id}/followup`,
        {
          method: 'POST',
          body: JSON.stringify(followForm),
        }
      );
      await refreshState();
      setFollowUpVio(null);
      pushToast('success', 'Keputusan tindak lanjut pembinaan resmi ditetapkan.');
      if (res.parentWhatsapp) {
        setWaPlan(res.parentWhatsapp);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menetapkan tindak lanjut.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRecordAchievement(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ achievement: Achievement; parentWhatsapp?: ParentCoachingWaPlan | null }>(
        '/api/discipline/achievements',
        { method: 'POST', body: JSON.stringify(achForm) }
      );
      await refreshState();
      setAddAchOpen(false);
      setAchForm({ studentId: '', title: '', category: 'Tahfiz Al-Qur’an', level: 'MAHAD', description: '' });
      pushToast('success', 'Catatan prestasi mahasantri berhasil ditambahkan.');
      if (res.parentWhatsapp) {
        setWaPlan(res.parentWhatsapp);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mencatat prestasi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Kedisiplinan Edukatif &amp; Prestasi</h1>
          <p className="text-xs text-[#64748B]">
            Sanksi tidak pernah dijatuhkan otomatis oleh algoritma; seluruh tindak lanjut ditetapkan petugas berwenang melalui klarifikasi dan pembinaan.
          </p>
        </div>
        {canRecord && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAddAchOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <Award className="w-3.5 h-3.5" /> Catat Prestasi
            </button>
            <button
              type="button"
              onClick={() => setAddVioOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Catat Kejadian
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {([
          { id: 'PELANGGARAN', label: `Catatan Kedisiplinan (${dataset.violationRecords.length})` },
          { id: 'PRESTASI', label: `Prestasi & Penghargaan (${dataset.achievements.length})` },
          { id: 'TATIB', label: `Master Tata Tertib (${dataset.disciplineRules.length})` },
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

      {tab === 'PELANGGARAN' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">Mahasantri</th>
                <th className="py-2.5 px-3">Pelanggaran &amp; Bobot</th>
                <th className="py-2.5 px-3">Kronologi &amp; Tindak Lanjut</th>
                <th className="py-2.5 px-3">Status</th>
                {canDecide && <th className="py-2.5 px-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.violationRecords.map((v) => (
                <tr key={v.id}>
                  <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">{formatDateWita(v.createdAt)}</td>
                  <td className="py-2.5 px-3">
                    <p className="font-semibold text-[#1E293B]">{v.studentName}</p>
                    <p className="font-mono text-[11px] text-[#64748B]">{v.nim}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="font-medium text-[#1E293B]">{v.ruleTitle}</p>
                    <p className="text-[11px] text-[#64748B] tabular-nums">
                      Kategori {v.category} · Indikator {v.points} poin
                    </p>
                  </td>
                  <td className="py-2.5 px-3 max-w-xs">
                    <p className="text-[#1E293B]">{v.chronology}</p>
                    {v.followUpDecision && (
                      <p className="text-[11px] text-[#0075BA] mt-1">
                        Keputusan ({v.decidedBy}): {v.followUpDecision}
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 px-3"><StatusText status={v.status} /></td>
                  {canDecide && (
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canNotifyParents && (
                          <button
                            type="button"
                            onClick={() => openWaForViolation(v)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D] whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WA Ortu
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setFollowUpVio(v);
                            setFollowForm({
                              studentClarification: v.studentClarification || '',
                              followUpDecision: v.followUpDecision || '',
                              status: v.status === 'DILAPORKAN' ? 'PEMBINAAN' : v.status,
                            });
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-[#005F99] border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                        >
                          Tindak Lanjut
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'PRESTASI' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {dataset.achievements.map((a) => (
            <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#64748B]">
                <span>{a.category} · Tingkat {a.level}</span>
                <span className="tabular-nums">{a.date}</span>
              </div>
              <h3 className="text-sm font-bold text-[#093F69]">{a.title}</h3>
              <p className="text-xs font-semibold text-[#0075BA]">
                {a.studentName} <span className="font-mono text-[#64748B]">({a.nim})</span>
              </p>
              <p className="text-xs text-[#64748B] leading-relaxed">{a.description}</p>
              {canNotifyParents && (
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => openWaForAchievement(a)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D]"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Kabari Orang Tua (WA)
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'TATIB' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Kode</th>
                <th className="py-2.5 px-3">Kategori</th>
                <th className="py-2.5 px-3">Butir Tata Tertib</th>
                <th className="py-2.5 px-3">Bobot Indikator</th>
                <th className="py-2.5 px-3">Pedoman Pembinaan Edukatif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.disciplineRules.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-3 font-mono font-semibold">{r.code}</td>
                  <td className="py-2.5 px-3"><StatusText status={r.category} /></td>
                  <td className="py-2.5 px-3 font-medium text-[#1E293B]">{r.title}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums">{r.points} poin</td>
                  <td className="py-2.5 px-3 text-[#64748B]">{r.guidanceNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      <Modal open={addVioOpen} title="Catat Kejadian Kedisiplinan" onClose={() => setAddVioOpen(false)}>
        <form onSubmit={handleRecordViolation} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Mahasantri</label>
            <select
              required
              value={vioForm.studentId}
              onChange={(e) => setVioForm({ ...vioForm, studentId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Mahasantri --</option>
              {dataset.students.map((s) => (
                <option key={s.id} value={s.id}>{s.nim} — {s.fullName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Butir Tata Tertib</label>
            <select
              required
              value={vioForm.ruleId}
              onChange={(e) => setVioForm({ ...vioForm, ruleId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Tata Tertib --</option>
              {dataset.disciplineRules.map((r) => (
                <option key={r.id} value={r.id}>{r.code} — {r.title} ({r.points} poin)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Kronologi Kejadian</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={vioForm.chronology}
              onChange={(e) => setVioForm({ ...vioForm, chronology: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddVioOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Simpan Catatan</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(followUpVio)} title="Klarifikasi & Keputusan Pembinaan" onClose={() => setFollowUpVio(null)}>
        <form onSubmit={handleFollowUp} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Klarifikasi Mahasantri</label>
            <textarea
              rows={2}
              value={followForm.studentClarification}
              onChange={(e) => setFollowForm({ ...followForm, studentClarification: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Keputusan Tindak Lanjut Pembinaan (Oleh Petugas Berwenang)</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={followForm.followUpDecision}
              onChange={(e) => setFollowForm({ ...followForm, followUpDecision: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Status Penyelesaian</label>
            <select
              value={followForm.status}
              onChange={(e) => setFollowForm({ ...followForm, status: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="KLARIFIKASI">KLARIFIKASI</option>
              <option value="PEMBINAAN">PEMBINAAN</option>
              <option value="SELESAI">SELESAI</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFollowUpVio(null)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Tetapkan Keputusan</button>
          </div>
        </form>
      </Modal>

      <Modal open={addAchOpen} title="Catat Penghargaan & Prestasi Mahasantri" onClose={() => setAddAchOpen(false)}>
        <form onSubmit={handleRecordAchievement} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Mahasantri</label>
            <select
              required
              value={achForm.studentId}
              onChange={(e) => setAchForm({ ...achForm, studentId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Mahasantri --</option>
              {dataset.students.map((s) => (
                <option key={s.id} value={s.id}>{s.nim} — {s.fullName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Judul Prestasi / Penghargaan</label>
            <input
              type="text"
              required
              value={achForm.title}
              onChange={(e) => setAchForm({ ...achForm, title: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Bidang</label>
              <input
                type="text"
                value={achForm.category}
                onChange={(e) => setAchForm({ ...achForm, category: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Tingkat</label>
              <select
                value={achForm.level}
                onChange={(e) => setAchForm({ ...achForm, level: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="MAHAD">Ma’had</option>
                <option value="KAMPUS">Kampus / Universitas</option>
                <option value="REGIONAL">Regional</option>
                <option value="NASIONAL">Nasional</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Keterangan</label>
            <textarea
              rows={2}
              value={achForm.description}
              onChange={(e) => setAchForm({ ...achForm, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddAchOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Simpan Prestasi</button>
          </div>
        </form>
      </Modal>

      <ParentWhatsAppNotifyModal plan={waPlan} onClose={() => setWaPlan(null)} />
    </div>
  );
}
