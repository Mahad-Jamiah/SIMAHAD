import React, { useMemo, useState } from 'react';
import { Plus, Settings2, Trash2 } from 'lucide-react';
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
import { getSurah, SURAHS, TOTAL_AYAH } from '../lib/quranCatalog';
import {
  computeStudentTahfidzProgress,
  computeTahfidzFinalScore,
  gradeTahfidzScore,
  todayWitaDate,
} from '../lib/religiousCoaching';
import type { Student, TahfidzRecord } from '../types/simahad';

const PAGE_SIZE = 20;

function surahLabel(r: Pick<TahfidzRecord, 'surahNumber' | 'ayahFrom' | 'ayahTo'>): string {
  const surah = getSurah(r.surahNumber);
  const whole = surah && r.ayahFrom === 1 && r.ayahTo === surah.ayahCount;
  return `${surah?.name ?? `Surah ${r.surahNumber}`} ${whole ? '(1 surah)' : `${r.ayahFrom}–${r.ayahTo}`}`;
}

/** Peta 30 juz: setiap kotak menunjukkan persentase hafalan juz tersebut. */
function JuzGrid({ perJuzPercent }: { perJuzPercent: number[] }) {
  return (
    <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5" aria-label="Peta hafalan 30 juz">
      {perJuzPercent.map((pct, i) => {
        const tone =
          pct >= 100
            ? 'bg-[#16A34A] text-white border-[#16A34A]'
            : pct > 0
              ? 'bg-[#E0F2FE] text-[#005F99] border-[#7DD3FC]'
              : 'bg-white text-[#94A3B8] border-slate-200';
        return (
          <div key={i} className={`border rounded-md px-1 py-1.5 text-center ${tone}`} title={`Juz ${i + 1}: ${pct}%`}>
            <p className="text-[10px] font-semibold leading-none">Juz {i + 1}</p>
            <p className="text-[10px] tabular-nums leading-none mt-1">{pct > 0 ? `${Math.round(pct)}%` : '—'}</p>
          </div>
        );
      })}
    </div>
  );
}

function DepositHistory({
  records,
  canRetract,
  onRetract,
}: {
  records: TahfidzRecord[];
  canRetract?: (r: TahfidzRecord) => boolean;
  onRetract?: (r: TahfidzRecord) => void;
}) {
  const [page, setPage] = useState(1);
  const sorted = useMemo(
    () => [...records].sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date))),
    [records]
  );
  if (records.length === 0) {
    return <EmptyState title="Belum ada setoran" description="Setoran hafalan yang disimak musyrif/mudabbir akan tampil di sini." />;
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
            <th className="py-2.5 px-3">Jenis</th>
            <th className="py-2.5 px-3">Surah &amp; Ayat</th>
            <th className="py-2.5 px-3 text-right">Kelancaran</th>
            <th className="py-2.5 px-3 text-right">Tajwid</th>
            <th className="py-2.5 px-3 text-right">Nilai</th>
            <th className="py-2.5 px-3">Predikat</th>
            <th className="py-2.5 px-3">Penyimak &amp; Catatan</th>
            {onRetract && <th className="py-2.5 px-3" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {visible.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">{formatShortDate(r.date)}</td>
              {showStudent && (
                <td className="py-2.5 px-3">
                  <p className="font-semibold text-[#1E293B]">{r.studentName}</p>
                  <p className="text-[#64748B] tabular-nums">{r.nim}</p>
                </td>
              )}
              <td className="py-2.5 px-3">{r.depositType === 'ZIYADAH' ? 'Ziyadah' : 'Murajaah'}</td>
              <td className="py-2.5 px-3 font-medium text-[#1E293B]">{surahLabel(r)}</td>
              <td className="py-2.5 px-3 text-right tabular-nums">{r.fluencyScore}</td>
              <td className="py-2.5 px-3 text-right tabular-nums">{r.tajwidScore}</td>
              <td className="py-2.5 px-3 text-right"><ScoreText score={r.finalScore} /></td>
              <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${r.passed ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>{r.grade}</td>
              <td className="py-2.5 px-3 text-[#64748B] max-w-[220px]">
                <p>{r.examinerName}</p>
                {r.note && <p className="italic">“{r.note}”</p>}
              </td>
              {onRetract && (
                <td className="py-2.5 px-3 text-right">
                  {canRetract?.(r) && (
                    <button type="button" onClick={() => onRetract(r)} className="p-1.5 text-slate-400 hover:text-[#DC2626] rounded" aria-label="Batalkan setoran">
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

function StudentProgressPanel({ student, records, targetJuz }: { student: Student; records: TahfidzRecord[]; targetJuz: number }) {
  const progress = useMemo(() => computeStudentTahfidzProgress(records, student.id), [records, student.id]);
  const own = records.filter((r) => r.studentId === student.id);
  const target = targetJuz > 0 ? (progress.juzEquivalent / targetJuz) * 100 : 0;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total hafalan" value={`${progress.juzEquivalent.toLocaleString('id-ID')} juz`} hint={`${progress.memorizedAyah} dari ${TOTAL_AYAH} ayat`} />
        <StatCard label="Juz tuntas" value={progress.completedJuz.length} hint={progress.completedJuz.length ? `Juz ${progress.completedJuz.join(', ')}` : 'Belum ada juz tuntas'} />
        <StatCard label="Surah tuntas" value={progress.completedSurahs.length} />
        <StatCard label="Total setoran" value={own.length} hint={`${own.filter((r) => r.depositType === 'MURAJAAH').length} murajaah`} />
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#1E293B]">Capaian target periode ini ({targetJuz.toLocaleString('id-ID')} juz)</p>
          <div className="w-full sm:w-72"><ProgressBar percent={target} label="Capaian target hafalan" /></div>
        </div>
        <JuzGrid perJuzPercent={progress.perJuzPercent} />
      </div>
    </div>
  );
}

export default function TahfidzPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [tab, setTab] = useState<'REKAP' | 'RIWAYAT'>('REKAP');
  const [floorId, setFloorId] = useState('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [retractTarget, setRetractTarget] = useState<TahfidzRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emptyForm = {
    studentId: '',
    date: todayWitaDate(),
    depositType: 'ZIYADAH',
    surahNumber: 78,
    ayahFrom: 1,
    ayahTo: 40,
    fluencyScore: '',
    tajwidScore: '',
    note: '',
  };
  const [form, setForm] = useState(emptyForm);
  const [settingsForm, setSettingsForm] = useState({ tahfidzTargetJuz: '2', tilawahTargetPages: '2', mufradatWeeklyTarget: '35' });

  const progressByStudent = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeStudentTahfidzProgress>>();
    if (!dataset) return map;
    for (const s of dataset.students) map.set(s.id, computeStudentTahfidzProgress(dataset.tahfidzRecords, s.id));
    return map;
  }, [dataset]);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const settings = dataset.religiousSettings;
  const isStudent = user.role === 'MAHASANTRI';
  const canRecord = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'MUDABBIR'].includes(user.role);
  const canSetTargets = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR';
  const isAdmin = canSetTargets;
  const canRetract = (r: TahfidzRecord) =>
    isAdmin || (r.examinerId === user.id && Date.now() - new Date(r.createdAt).getTime() <= 24 * 60 * 60 * 1000);

  const lastDepositByStudent = new Map<string, TahfidzRecord>();
  for (const r of dataset.tahfidzRecords) {
    const prev = lastDepositByStudent.get(r.studentId);
    if (!prev || r.date > prev.date) lastDepositByStudent.set(r.studentId, r);
  }

  const activeStudents = dataset.students.filter((s) => s.coachingStatus === 'AKTIF');
  const floors = floorsWithStudents(dataset.floors, activeStudents);
  const filtered = filterStudents(activeStudents, floorId, query).sort(
    (a, b) => (progressByStudent.get(b.id)?.memorizedAyah ?? 0) - (progressByStudent.get(a.id)?.memorizedAyah ?? 0)
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const reachedTarget = activeStudents.filter((s) => (progressByStudent.get(s.id)?.juzEquivalent ?? 0) >= settings.tahfidzTargetJuz).length;
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const depositsThisWeek = dataset.tahfidzRecords.filter((r) => r.date >= weekAgo).length;

  const selectedSurah = getSurah(Number(form.surahNumber));
  const previewScore =
    form.fluencyScore !== '' && form.tajwidScore !== ''
      ? computeTahfidzFinalScore(Number(form.fluencyScore), Number(form.tajwidScore))
      : null;
  const previewGrade = previewScore !== null ? gradeTahfidzScore(previewScore) : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/tahfidz', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          surahNumber: Number(form.surahNumber),
          ayahFrom: Number(form.ayahFrom),
          ayahTo: Number(form.ayahTo),
          fluencyScore: Number(form.fluencyScore),
          tajwidScore: Number(form.tajwidScore),
        }),
      });
      await refreshState();
      setFormOpen(false);
      setForm({ ...emptyForm, studentId: form.studentId });
      pushToast('success', 'Setoran hafalan berhasil dicatat.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mencatat setoran.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetract() {
    if (!retractTarget) return;
    try {
      await apiFetch(`/api/tahfidz/${retractTarget.id}`, { method: 'DELETE' });
      await refreshState();
      pushToast('success', 'Setoran dibatalkan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membatalkan setoran.');
    } finally {
      setRetractTarget(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/religious/settings', {
        method: 'PUT',
        body: JSON.stringify({
          tahfidzTargetJuz: Number(settingsForm.tahfidzTargetJuz),
          tilawahTargetPages: Number(settingsForm.tilawahTargetPages),
          mufradatWeeklyTarget: Number(settingsForm.mufradatWeeklyTarget),
        }),
      });
      await refreshState();
      setSettingsOpen(false);
      pushToast('success', 'Target pembinaan keagamaan diperbarui.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan target.');
    } finally {
      setSubmitting(false);
    }
  }

  const ownStudent = isStudent ? dataset.students.find((s) => s.id === user.studentId || s.userId === user.id) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tahfidz Al-Qur’an"
        description={
          isStudent
            ? 'Pantau progres hafalan Anda per juz beserta riwayat setoran yang telah disimak musyrif/mudabbir.'
            : `Catat setoran ziyadah (hafalan baru) dan murajaah, lalu pantau progres hafalan setiap mahasantri terhadap target ${settings.tahfidzTargetJuz.toLocaleString('id-ID')} juz per periode.`
        }
        actions={
          <>
            {canSetTargets && (
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => {
                  setSettingsForm({
                    tahfidzTargetJuz: String(settings.tahfidzTargetJuz),
                    tilawahTargetPages: String(settings.tilawahTargetPages),
                    mufradatWeeklyTarget: String(settings.mufradatWeeklyTarget),
                  });
                  setSettingsOpen(true);
                }}
              >
                <Settings2 className="w-3.5 h-3.5" /> Atur Target
              </button>
            )}
            {canRecord && (
              <button type="button" className={primaryButtonClass} onClick={() => setFormOpen(true)}>
                <Plus className="w-3.5 h-3.5" /> Catat Setoran
              </button>
            )}
          </>
        }
      />

      {isStudent ? (
        ownStudent ? (
          <>
            <StudentProgressPanel student={ownStudent} records={dataset.tahfidzRecords} targetJuz={settings.tahfidzTargetJuz} />
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-[#1E293B]">Riwayat Setoran</h2>
              <DepositHistory records={dataset.tahfidzRecords} />
            </section>
          </>
        ) : (
          <EmptyState title="Data mahasantri belum terhubung" description="Hubungi admin untuk menautkan akun Anda dengan data mahasantri." />
        )
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Mahasantri aktif" value={activeStudents.length} />
            <StatCard label="Mencapai target" value={reachedTarget} hint={`Target ${settings.tahfidzTargetJuz.toLocaleString('id-ID')} juz`} />
            <StatCard label="Setoran 7 hari terakhir" value={depositsThisWeek} />
            <StatCard
              label="Belum pernah setor"
              value={activeStudents.filter((s) => !lastDepositByStudent.has(s.id)).length}
              hint="Perlu dijadwalkan"
            />
          </div>

          <TabBar
            tabs={[
              { id: 'REKAP', label: 'Rekap Progres Mahasantri' },
              { id: 'RIWAYAT', label: `Riwayat Setoran (${dataset.tahfidzRecords.length})` },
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
                  <TableShell>
                    <thead>
                      <tr className="border-b border-slate-200 text-[#64748B]">
                        <th className="py-2.5 px-3">Mahasantri</th>
                        <th className="py-2.5 px-3">Lantai</th>
                        <th className="py-2.5 px-3 text-right">Hafalan</th>
                        <th className="py-2.5 px-3 w-56">Capaian Target</th>
                        <th className="py-2.5 px-3">Setoran Terakhir</th>
                        <th className="py-2.5 px-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pageItems.map((s) => {
                        const p = progressByStudent.get(s.id);
                        const last = lastDepositByStudent.get(s.id);
                        return (
                          <tr key={s.id}>
                            <td className="py-2.5 px-3">
                              <p className="font-semibold text-[#1E293B]">{s.fullName}</p>
                              <p className="text-[#64748B] tabular-nums">{s.nim}</p>
                            </td>
                            <td className="py-2.5 px-3 text-[#64748B]">{dataset.floors.find((f) => f.id === s.floorId)?.name ?? '-'}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              <p className="font-semibold text-[#1E293B]">{(p?.juzEquivalent ?? 0).toLocaleString('id-ID')} juz</p>
                              <p className="text-[#64748B]">{p?.memorizedAyah ?? 0} ayat</p>
                            </td>
                            <td className="py-2.5 px-3">
                              <ProgressBar percent={settings.tahfidzTargetJuz > 0 ? ((p?.juzEquivalent ?? 0) / settings.tahfidzTargetJuz) * 100 : 0} label={`Capaian ${s.fullName}`} />
                            </td>
                            <td className="py-2.5 px-3 text-[#64748B]">
                              {last ? (
                                <>
                                  <p className="text-[#1E293B]">{surahLabel(last)}</p>
                                  <p>{formatShortDate(last.date)} · {last.grade}</p>
                                </>
                              ) : (
                                <span className="text-[#D97706] font-medium">Belum ada setoran</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button type="button" className="text-[#005F99] font-semibold hover:underline" onClick={() => setDetailStudent(s)}>
                                Detail
                              </button>
                            </td>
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
            <DepositHistory records={dataset.tahfidzRecords} canRetract={canRetract} onRetract={setRetractTarget} />
          )}
        </>
      )}

      <Modal
        open={Boolean(detailStudent)}
        title={detailStudent ? `Progres Hafalan — ${detailStudent.fullName}` : ''}
        subtitle={detailStudent ? `NIM ${detailStudent.nim}` : undefined}
        onClose={() => setDetailStudent(null)}
        maxWidth="max-w-4xl"
      >
        {detailStudent && (
          <div className="space-y-4">
            <StudentProgressPanel student={detailStudent} records={dataset.tahfidzRecords} targetJuz={settings.tahfidzTargetJuz} />
            <DepositHistory records={dataset.tahfidzRecords.filter((r) => r.studentId === detailStudent.id)} canRetract={canRetract} onRetract={setRetractTarget} />
          </div>
        )}
      </Modal>

      <Modal open={formOpen} title="Catat Setoran Hafalan" subtitle="Nilai akhir = 60% kelancaran + 40% tajwid. Ziyadah dengan nilai ≥ 60 dihitung sebagai hafalan baru." onClose={() => setFormOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <Field label="Mahasantri">
            <StudentSelect students={activeStudents} value={form.studentId} onChange={(id) => setForm({ ...form, studentId: id })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tanggal setoran">
              <input type="date" required max={todayWitaDate()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} />
            </Field>
            <Field label="Jenis setoran">
              <select value={form.depositType} onChange={(e) => setForm({ ...form, depositType: e.target.value })} className={inputClass}>
                <option value="ZIYADAH">Ziyadah (hafalan baru)</option>
                <option value="MURAJAAH">Murajaah (mengulang)</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr] gap-3">
            <Field label="Surah">
              <select
                value={form.surahNumber}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setForm({ ...form, surahNumber: n, ayahFrom: 1, ayahTo: getSurah(n)?.ayahCount ?? 1 });
                }}
                className={inputClass}
              >
                {SURAHS.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.name} ({s.ayahCount} ayat)
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Dari ayat">
              <input type="number" required min={1} max={selectedSurah?.ayahCount} value={form.ayahFrom} onChange={(e) => setForm({ ...form, ayahFrom: Number(e.target.value) })} className={inputClass} />
            </Field>
            <Field label="Sampai ayat">
              <input type="number" required min={1} max={selectedSurah?.ayahCount} value={form.ayahTo} onChange={(e) => setForm({ ...form, ayahTo: Number(e.target.value) })} className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nilai kelancaran (0–100)">
              <input type="number" required min={0} max={100} value={form.fluencyScore} onChange={(e) => setForm({ ...form, fluencyScore: e.target.value })} className={inputClass} />
            </Field>
            <Field label="Nilai tajwid & makhraj (0–100)">
              <input type="number" required min={0} max={100} value={form.tajwidScore} onChange={(e) => setForm({ ...form, tajwidScore: e.target.value })} className={inputClass} />
            </Field>
          </div>
          {previewGrade && (
            <p className={`text-xs font-semibold ${previewGrade.passed ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
              Nilai akhir {previewScore} — {previewGrade.grade}
            </p>
          )}
          <Field label="Catatan untuk mahasantri (opsional)">
            <textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className={primaryButtonClass}>Simpan Setoran</button>
          </div>
        </form>
      </Modal>

      <Modal open={settingsOpen} title="Target Pembinaan Keagamaan" subtitle="Berlaku untuk seluruh mahasantri pada periode pembinaan berjalan." onClose={() => setSettingsOpen(false)}>
        <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
          <Field label="Target hafalan per periode (juz)" hint="Kelipatan 0,5 juz, maksimal 30.">
            <input type="number" required min={0.5} max={30} step={0.5} value={settingsForm.tahfidzTargetJuz} onChange={(e) => setSettingsForm({ ...settingsForm, tahfidzTargetJuz: e.target.value })} className={inputClass} />
          </Field>
          <Field label="Target tilawah harian (halaman)" hint="Acuan target pembiasaan tilawah harian mahasantri.">
            <input type="number" required min={1} max={30} value={settingsForm.tilawahTargetPages} onChange={(e) => setSettingsForm({ ...settingsForm, tilawahTargetPages: e.target.value })} className={inputClass} />
          </Field>
          <Field label="Target mufradat per pekan (kosakata)">
            <input type="number" required min={1} max={500} value={settingsForm.mufradatWeeklyTarget} onChange={(e) => setSettingsForm({ ...settingsForm, mufradatWeeklyTarget: e.target.value })} className={inputClass} />
          </Field>
          <p className="text-[11px] text-[#64748B]">Terakhir diubah oleh {settings.updatedBy}.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSettingsOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className={primaryButtonClass}>Simpan Target</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(retractTarget)}
        title="Batalkan setoran ini?"
        danger
        message={retractTarget ? `Setoran ${retractTarget.studentName} — ${surahLabel(retractTarget)} akan dihapus dan progres hafalan dihitung ulang.` : ''}
        confirmLabel="Batalkan Setoran"
        onConfirm={() => void handleRetract()}
        onCancel={() => setRetractTarget(null)}
      />
    </div>
  );
}
