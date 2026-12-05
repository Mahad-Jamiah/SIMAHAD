import React, { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { ConfirmDialog, EmptyState, LoadingSkeleton, Modal, PaginationBar } from '../components/UiPrimitives';
import {
  Field,
  filterStudents,
  floorsWithStudents,
  formatShortDate,
  inputClass,
  PageHeader,
  primaryButtonClass,
  ProgressBar,
  ScoreText,
  secondaryButtonClass,
  StatCard,
  StudentFilterBar,
  StudentSelect,
  TabBar,
  TableShell,
} from '../components/ReligiousUi';
import {
  countWeeklyMufradat,
  LANGUAGE_LABELS,
  LANGUAGE_LEVEL_LABELS,
  shiftDate,
  todayWitaDate,
} from '../lib/religiousCoaching';
import type { LanguageCode, LanguageLevel, LanguageRecord, Student } from '../types/simahad';

const PAGE_SIZE = 20;

function RecordList({
  records,
  canRetract,
  onRetract,
}: {
  records: LanguageRecord[];
  canRetract?: (r: LanguageRecord) => boolean;
  onRetract?: (r: LanguageRecord) => void;
}) {
  const [page, setPage] = useState(1);
  const sorted = useMemo(
    () => [...records].sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date))),
    [records]
  );
  if (records.length === 0) {
    return <EmptyState title="Belum ada catatan" description="Setoran mufradat dan catatan zona berbahasa akan tampil di sini." />;
  }
  const totalPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
  const visible = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const showStudent = new Set(records.map((r) => r.studentId)).size > 1;
  return (
    <div>
      <TableShell>
        <thead>
          <tr className="border-b border-slate-200 text-[#64748B]">
            <th className="py-2.5 px-3">Tanggal</th>
            {showStudent && <th className="py-2.5 px-3">Mahasantri</th>}
            <th className="py-2.5 px-3">Bahasa</th>
            <th className="py-2.5 px-3">Jenis</th>
            <th className="py-2.5 px-3">Kosakata / Uraian</th>
            <th className="py-2.5 px-3 text-right">Nilai</th>
            <th className="py-2.5 px-3">Pencatat</th>
            {onRetract && <th className="py-2.5 px-3" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {visible.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{formatShortDate(r.date)}</td>
              {showStudent && (
                <td className="py-2.5 px-3">
                  <p className="font-semibold text-[#1E293B]">{r.studentName}</p>
                  <p className="text-[#64748B] tabular-nums">{r.nim}</p>
                </td>
              )}
              <td className="py-2.5 px-3 whitespace-nowrap">{LANGUAGE_LABELS[r.language]}</td>
              <td className="py-2.5 px-3 whitespace-nowrap">
                {r.recordType === 'SETORAN_MUFRADAT' ? (
                  <span className="text-[#16A34A] font-semibold">Setoran {r.wordCount} kata</span>
                ) : (
                  <span className="text-[#DC2626] font-semibold">Pelanggaran zona</span>
                )}
              </td>
              <td className="py-2.5 px-3 text-[#1E293B] max-w-[280px]">
                <p dir="auto">{r.vocabulary || '—'}</p>
                {r.note && <p className="text-[#64748B] italic">{r.note}</p>}
              </td>
              <td className="py-2.5 px-3 text-right"><ScoreText score={r.score} /></td>
              <td className="py-2.5 px-3 text-[#64748B]">{r.recordedByName}</td>
              {onRetract && (
                <td className="py-2.5 px-3 text-right">
                  {canRetract?.(r) && (
                    <button type="button" onClick={() => onRetract(r)} className="p-1.5 text-slate-400 hover:text-[#DC2626] rounded" aria-label="Batalkan catatan">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </TableShell>
      <PaginationBar page={page} totalPages={totalPages} totalItems={records.length} onPageChange={setPage} />
    </div>
  );
}

export default function LanguageProgramPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const today = todayWitaDate();
  const [tab, setTab] = useState<'REKAP' | 'RIWAYAT'>('REKAP');
  const [floorId, setFloorId] = useState('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [recordOpen, setRecordOpen] = useState(false);
  const [retractTarget, setRetractTarget] = useState<LanguageRecord | null>(null);
  const [levelStudent, setLevelStudent] = useState<Student | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    studentId: '',
    recordType: 'SETORAN_MUFRADAT' as LanguageRecord['recordType'],
    language: 'ARAB' as LanguageCode,
    date: today,
    wordCount: '5',
    vocabulary: '',
    score: '',
    note: '',
  });
  const [levelForm, setLevelForm] = useState({ language: 'ARAB' as LanguageCode, level: 'MUBTADI' as LanguageLevel, note: '' });

  const levelMap = useMemo(() => {
    const map = new Map<string, LanguageLevel>();
    for (const l of dataset?.languageLevels ?? []) map.set(`${l.studentId}|${l.language}`, l.level);
    return map;
  }, [dataset?.languageLevels]);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const isStudent = user.role === 'MAHASANTRI';
  const canRecord = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'MUDABBIR'].includes(user.role);
  const canSetLevel = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'].includes(user.role);
  const isAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR';
  const canRetract = (r: LanguageRecord) =>
    isAdmin || (r.recordedById === user.id && Date.now() - new Date(r.createdAt).getTime() <= 24 * 60 * 60 * 1000);
  const weeklyTarget = dataset.religiousSettings.mufradatWeeklyTarget;
  const monthStart = shiftDate(today, -29);

  const activeStudents = dataset.students.filter((s) => s.coachingStatus === 'AKTIF');
  const floors = floorsWithStudents(dataset.floors, activeStudents);
  const filtered = filterStudents(activeStudents, floorId, query);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const violationsCount = (studentId: string) =>
    dataset.languageRecords.filter((r) => r.studentId === studentId && r.recordType === 'PELANGGARAN_ZONA' && r.date >= monthStart).length;
  const reachedTarget = activeStudents.filter((s) => countWeeklyMufradat(dataset.languageRecords, s.id, today) >= weeklyTarget).length;
  const totalWordsWeek = activeStudents.reduce((sum, s) => sum + countWeeklyMufradat(dataset.languageRecords, s.id, today), 0);

  function openRecord(recordType: LanguageRecord['recordType']) {
    setForm({ ...form, recordType, date: today, vocabulary: '', score: '', note: '', wordCount: '5' });
    setRecordOpen(true);
  }

  async function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/language/records', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          wordCount: Number(form.wordCount),
          score: form.score === '' ? null : Number(form.score),
        }),
      });
      await refreshState();
      setRecordOpen(false);
      pushToast('success', form.recordType === 'SETORAN_MUFRADAT' ? 'Setoran mufradat tercatat.' : 'Pelanggaran zona berbahasa tercatat.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan catatan.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetract() {
    if (!retractTarget) return;
    try {
      await apiFetch(`/api/language/records/${retractTarget.id}`, { method: 'DELETE' });
      await refreshState();
      pushToast('success', 'Catatan dibatalkan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membatalkan catatan.');
    } finally {
      setRetractTarget(null);
    }
  }

  async function handleSetLevel(e: React.FormEvent) {
    e.preventDefault();
    if (!levelStudent) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/language/levels', { method: 'POST', body: JSON.stringify({ ...levelForm, studentId: levelStudent.id }) });
      await refreshState();
      setLevelStudent(null);
      pushToast('success', 'Level bahasa diperbarui.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan level.');
    } finally {
      setSubmitting(false);
    }
  }

  const ownStudent = isStudent ? dataset.students.find((s) => s.id === user.studentId || s.userId === user.id) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Program Bahasa Arab & Inggris"
        description={
          isStudent
            ? `Pantau level bahasa, setoran mufradat/vocabulary, dan catatan zona berbahasa Anda. Target pekan ini: ${weeklyTarget} kosakata.`
            : `Catat setoran mufradat/vocabulary harian dan pelanggaran zona wajib berbahasa, serta tetapkan level kemampuan mahasantri. Target: ${weeklyTarget} kosakata per pekan.`
        }
        actions={
          canRecord ? (
            <>
              <button type="button" className={secondaryButtonClass} onClick={() => openRecord('PELANGGARAN_ZONA')}>
                <AlertTriangle className="w-3.5 h-3.5" /> Catat Pelanggaran Zona
              </button>
              <button type="button" className={primaryButtonClass} onClick={() => openRecord('SETORAN_MUFRADAT')}>
                <Plus className="w-3.5 h-3.5" /> Catat Setoran Mufradat
              </button>
            </>
          ) : undefined
        }
      />

      {isStudent ? (
        ownStudent ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard label="Level Bahasa Arab" value={levelMap.get(`${ownStudent.id}|ARAB`) ? LANGUAGE_LEVEL_LABELS[levelMap.get(`${ownStudent.id}|ARAB`)!].split(' ')[0] : '—'} hint={levelMap.get(`${ownStudent.id}|ARAB`) ? LANGUAGE_LEVEL_LABELS[levelMap.get(`${ownStudent.id}|ARAB`)!] : 'Belum dites'} />
              <StatCard label="Level Bahasa Inggris" value={levelMap.get(`${ownStudent.id}|INGGRIS`) ? LANGUAGE_LEVEL_LABELS[levelMap.get(`${ownStudent.id}|INGGRIS`)!].split(' ')[0] : '—'} hint={levelMap.get(`${ownStudent.id}|INGGRIS`) ? LANGUAGE_LEVEL_LABELS[levelMap.get(`${ownStudent.id}|INGGRIS`)!] : 'Belum dites'} />
              <StatCard label="Mufradat 7 hari" value={`${countWeeklyMufradat(dataset.languageRecords, ownStudent.id, today)}/${weeklyTarget}`} hint="Arab + Inggris" />
              <StatCard label="Pelanggaran zona (30 hari)" value={violationsCount(ownStudent.id)} />
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-semibold text-[#1E293B] mb-2">Capaian target mufradat pekan ini</p>
              <ProgressBar percent={(countWeeklyMufradat(dataset.languageRecords, ownStudent.id, today) / weeklyTarget) * 100} label="Capaian mufradat pekan ini" />
            </div>
            <RecordList records={dataset.languageRecords} />
          </>
        ) : (
          <EmptyState title="Data mahasantri belum terhubung" description="Hubungi admin untuk menautkan akun Anda dengan data mahasantri." />
        )
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Mahasantri aktif" value={activeStudents.length} />
            <StatCard label="Capai target pekan ini" value={reachedTarget} hint={`${weeklyTarget} kosakata/pekan`} />
            <StatCard label="Kosakata disetor (7 hari)" value={totalWordsWeek.toLocaleString('id-ID')} />
            <StatCard
              label="Pelanggaran zona (30 hari)"
              value={dataset.languageRecords.filter((r) => r.recordType === 'PELANGGARAN_ZONA' && r.date >= monthStart).length}
            />
          </div>

          <TabBar
            tabs={[
              { id: 'REKAP', label: 'Rekap Mahasantri' },
              { id: 'RIWAYAT', label: `Riwayat Catatan (${dataset.languageRecords.length})` },
            ] as const}
            value={tab}
            onChange={setTab}
          />

          {tab === 'REKAP' ? (
            <div className="space-y-3">
              <StudentFilterBar
                floors={floors}
                floorId={floorId}
                onFloorChange={(v) => { setFloorId(v); setPage(1); }}
                query={query}
                onQueryChange={(v) => { setQuery(v); setPage(1); }}
              />
              {pageItems.length === 0 ? (
                <EmptyState title="Tidak ada mahasantri" description="Tidak ada mahasantri aktif yang cocok dengan filter." />
              ) : (
                <>
                  <TableShell minWidth="min-w-[760px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-[#64748B]">
                        <th className="py-2.5 px-3">Mahasantri</th>
                        <th className="py-2.5 px-3">Level Arab</th>
                        <th className="py-2.5 px-3">Level Inggris</th>
                        <th className="py-2.5 px-3 w-56">Mufradat Pekan Ini</th>
                        <th className="py-2.5 px-3 text-right">Pelanggaran 30 Hari</th>
                        {canSetLevel && <th className="py-2.5 px-3" />}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pageItems.map((s) => {
                        const words = countWeeklyMufradat(dataset.languageRecords, s.id, today);
                        const ar = levelMap.get(`${s.id}|ARAB`);
                        const en = levelMap.get(`${s.id}|INGGRIS`);
                        const v = violationsCount(s.id);
                        return (
                          <tr key={s.id}>
                            <td className="py-2.5 px-3">
                              <p className="font-semibold text-[#1E293B]">{s.fullName}</p>
                              <p className="text-[#64748B] tabular-nums">{s.nim}</p>
                            </td>
                            <td className="py-2.5 px-3">{ar ? LANGUAGE_LEVEL_LABELS[ar] : <span className="text-[#94A3B8]">Belum dites</span>}</td>
                            <td className="py-2.5 px-3">{en ? LANGUAGE_LEVEL_LABELS[en] : <span className="text-[#94A3B8]">Belum dites</span>}</td>
                            <td className="py-2.5 px-3">
                              <p className="text-[11px] text-[#64748B] tabular-nums mb-1">{words}/{weeklyTarget} kata</p>
                              <ProgressBar percent={(words / weeklyTarget) * 100} label={`Mufradat ${s.fullName}`} />
                            </td>
                            <td className={`py-2.5 px-3 text-right tabular-nums font-semibold ${v > 0 ? 'text-[#DC2626]' : 'text-[#64748B]'}`}>{v}</td>
                            {canSetLevel && (
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  className="text-[#005F99] font-semibold hover:underline whitespace-nowrap"
                                  onClick={() => {
                                    setLevelForm({ language: 'ARAB', level: ar ?? 'MUBTADI', note: '' });
                                    setLevelStudent(s);
                                  }}
                                >
                                  Atur Level
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </TableShell>
                  <PaginationBar page={page} totalPages={totalPages} totalItems={filtered.length} onPageChange={setPage} />
                </>
              )}
            </div>
          ) : (
            <RecordList records={dataset.languageRecords} canRetract={canRetract} onRetract={setRetractTarget} />
          )}
        </>
      )}

      <Modal
        open={recordOpen}
        title={form.recordType === 'SETORAN_MUFRADAT' ? 'Catat Setoran Mufradat / Vocabulary' : 'Catat Pelanggaran Zona Berbahasa'}
        subtitle={form.recordType === 'PELANGGARAN_ZONA' ? 'Catatan bersifat edukatif dan tampil di rekap bahasa mahasantri.' : undefined}
        onClose={() => setRecordOpen(false)}
      >
        <form onSubmit={handleRecord} className="space-y-4 text-xs">
          <Field label="Mahasantri">
            <StudentSelect students={activeStudents} value={form.studentId} onChange={(id) => setForm({ ...form, studentId: id })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bahasa">
              <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value as LanguageCode })} className={inputClass}>
                <option value="ARAB">{LANGUAGE_LABELS.ARAB}</option>
                <option value="INGGRIS">{LANGUAGE_LABELS.INGGRIS}</option>
              </select>
            </Field>
            <Field label="Tanggal">
              <input type="date" required max={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} />
            </Field>
          </div>
          {form.recordType === 'SETORAN_MUFRADAT' ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Jumlah kosakata">
                  <input type="number" required min={1} max={200} value={form.wordCount} onChange={(e) => setForm({ ...form, wordCount: e.target.value })} className={inputClass} />
                </Field>
                <Field label="Nilai (opsional, 0–100)">
                  <input type="number" min={0} max={100} value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} className={inputClass} />
                </Field>
              </div>
              <Field label="Daftar kosakata (opsional)" hint="Contoh: كِتَابٌ (buku), قَلَمٌ (pena)">
                <textarea rows={2} dir="auto" maxLength={800} value={form.vocabulary} onChange={(e) => setForm({ ...form, vocabulary: e.target.value })} className={inputClass} />
              </Field>
            </>
          ) : (
            <Field label="Uraian pelanggaran">
              <textarea rows={2} required minLength={3} maxLength={800} value={form.vocabulary} onChange={(e) => setForm({ ...form, vocabulary: e.target.value })} className={inputClass} placeholder="Menggunakan bahasa daerah di zona wajib berbahasa Arab (asrama lantai 2)." />
            </Field>
          )}
          <Field label="Catatan (opsional)">
            <input maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRecordOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className={primaryButtonClass}>Simpan</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(levelStudent)} title={`Atur Level Bahasa — ${levelStudent?.fullName ?? ''}`} onClose={() => setLevelStudent(null)}>
        <form onSubmit={handleSetLevel} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bahasa">
              <select
                value={levelForm.language}
                onChange={(e) => {
                  const language = e.target.value as LanguageCode;
                  setLevelForm({ ...levelForm, language, level: levelMap.get(`${levelStudent?.id}|${language}`) ?? 'MUBTADI' });
                }}
                className={inputClass}
              >
                <option value="ARAB">{LANGUAGE_LABELS.ARAB}</option>
                <option value="INGGRIS">{LANGUAGE_LABELS.INGGRIS}</option>
              </select>
            </Field>
            <Field label="Level">
              <select value={levelForm.level} onChange={(e) => setLevelForm({ ...levelForm, level: e.target.value as LanguageLevel })} className={inputClass}>
                {(Object.keys(LANGUAGE_LEVEL_LABELS) as LanguageLevel[]).map((l) => (
                  <option key={l} value={l}>{LANGUAGE_LEVEL_LABELS[l]}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Dasar penilaian (opsional)">
            <input maxLength={300} value={levelForm.note} onChange={(e) => setLevelForm({ ...levelForm, note: e.target.value })} className={inputClass} placeholder="Tes penempatan, ujian akhir pekan, dsb." />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLevelStudent(null)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className={primaryButtonClass}>Simpan Level</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(retractTarget)}
        title="Batalkan catatan ini?"
        message={retractTarget ? `Catatan ${retractTarget.studentName} tanggal ${formatShortDate(retractTarget.date)} akan dihapus.` : ''}
        confirmLabel="Batalkan Catatan"
        danger
        onConfirm={() => void handleRetract()}
        onCancel={() => setRetractTarget(null)}
      />
    </div>
  );
}
