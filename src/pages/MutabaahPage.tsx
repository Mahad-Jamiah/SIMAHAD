import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { EmptyState, LoadingSkeleton, Modal, PaginationBar } from '../components/UiPrimitives';
import {
  Field,
  filterStudents,
  floorsWithStudents,
  formatShortDate,
  inputClass,
  PageHeader,
  primaryButtonClass,
  ScoreText,
  StatCard,
  StudentFilterBar,
  TableShell,
} from '../components/ReligiousUi';
import {
  computeMutabaahScore,
  MUTABAAH_EDIT_WINDOW_DAYS,
  PRAYER_KEYS,
  PRAYER_LABELS,
  PRAYER_STATUS_LABELS,
  shiftDate,
  summarizeMutabaah,
  todayWitaDate,
} from '../lib/religiousCoaching';
import type { MutabaahEntry, MutabaahPrayerKey, MutabaahPrayerStatus, Student } from '../types/simahad';

const PAGE_SIZE = 25;
const PRAYER_OPTIONS: MutabaahPrayerStatus[] = ['JAMAAH', 'MUNFARID', 'TIDAK', 'UDZUR'];
const SUNNAH_ITEMS = [
  { key: 'qiyamulLail', label: 'Qiyamul lail / tahajud' },
  { key: 'dhuha', label: 'Salat dhuha' },
  { key: 'dzikirPagi', label: 'Dzikir pagi (al-ma’tsurat)' },
  { key: 'dzikirPetang', label: 'Dzikir petang' },
  { key: 'puasaSunnah', label: 'Puasa sunnah (bonus)' },
] as const;

type SunnahKey = (typeof SUNNAH_ITEMS)[number]['key'];

interface MutabaahForm {
  prayers: Record<MutabaahPrayerKey, MutabaahPrayerStatus>;
  tilawahPages: number;
  qiyamulLail: boolean;
  dhuha: boolean;
  puasaSunnah: boolean;
  dzikirPagi: boolean;
  dzikirPetang: boolean;
  note: string;
}

const blankForm = (): MutabaahForm => ({
  prayers: { subuh: 'JAMAAH', dzuhur: 'JAMAAH', ashar: 'JAMAAH', maghrib: 'JAMAAH', isya: 'JAMAAH' },
  tilawahPages: 0,
  qiyamulLail: false,
  dhuha: false,
  puasaSunnah: false,
  dzikirPagi: false,
  dzikirPetang: false,
  note: '',
});

function prayerTone(status: MutabaahPrayerStatus): string {
  if (status === 'JAMAAH') return 'bg-[#16A34A] text-white border-[#16A34A]';
  if (status === 'MUNFARID') return 'bg-[#E0F2FE] text-[#005F99] border-[#7DD3FC]';
  if (status === 'UDZUR') return 'bg-slate-100 text-[#64748B] border-slate-300';
  return 'bg-[#FEE2E2] text-[#DC2626] border-[#FCA5A5]';
}

/** Ringkas: J = berjamaah, S = sendiri, × = terlewat, U = udzur. */
function PrayerDots({ entry }: { entry: MutabaahEntry }) {
  const short: Record<MutabaahPrayerStatus, string> = { JAMAAH: 'J', MUNFARID: 'S', TIDAK: '×', UDZUR: 'U' };
  return (
    <div className="flex gap-1">
      {PRAYER_KEYS.map((k) => (
        <span
          key={k}
          title={`${PRAYER_LABELS[k]}: ${PRAYER_STATUS_LABELS[entry.prayers[k]]}`}
          className={`w-5 h-5 inline-flex items-center justify-center text-[10px] font-bold rounded border ${prayerTone(entry.prayers[k])}`}
        >
          {short[entry.prayers[k]]}
        </span>
      ))}
    </div>
  );
}

function EntryDetail({ entry }: { entry: MutabaahEntry }) {
  return (
    <div className="space-y-3 text-xs">
      <div className="grid grid-cols-5 gap-2">
        {PRAYER_KEYS.map((k) => (
          <div key={k} className={`border rounded-lg px-2 py-2 text-center ${prayerTone(entry.prayers[k])}`}>
            <p className="font-semibold">{PRAYER_LABELS[k]}</p>
            <p className="text-[10px] mt-0.5">{PRAYER_STATUS_LABELS[entry.prayers[k]]}</p>
          </div>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[#1E293B]">
        <li>Tilawah: <strong className="tabular-nums">{entry.tilawahPages} halaman</strong></li>
        {SUNNAH_ITEMS.map((item) => (
          <li key={item.key}>
            {entry[item.key] ? '✓' : '–'} {item.label}
          </li>
        ))}
      </ul>
      {entry.note && <p className="text-[#64748B] italic">Catatan mahasantri: “{entry.note}”</p>}
      {entry.reviewedByName && (
        <p className="text-[#16A34A]">
          Ditinjau {entry.reviewedByName}
          {entry.reviewNote ? ` — “${entry.reviewNote}”` : ''}
        </p>
      )}
    </div>
  );
}

function StudentMutabaahView() {
  const { user, dataset, apiFetch, refreshState, pushToast } = useSimahad();
  const today = todayWitaDate();
  const [date, setDate] = useState(today);
  const [form, setForm] = useState<MutabaahForm>(blankForm);
  const [saving, setSaving] = useState(false);
  const entries = useMemo(
    () => [...(dataset?.mutabaahEntries ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [dataset?.mutabaahEntries]
  );
  const existing = entries.find((e) => e.date === date);

  useEffect(() => {
    if (existing) {
      const { prayers, tilawahPages, qiyamulLail, dhuha, puasaSunnah, dzikirPagi, dzikirPetang, note } = existing;
      setForm({ prayers: { ...prayers }, tilawahPages, qiyamulLail, dhuha, puasaSunnah, dzikirPagi, dzikirPetang, note });
    } else {
      setForm(blankForm());
    }
  }, [date, existing]);

  if (!dataset || !user) return null;
  const target = dataset.religiousSettings.tilawahTargetPages;
  const liveScore = computeMutabaahScore(form, target);
  const recap7 = summarizeMutabaah(entries.filter((e) => e.date >= shiftDate(today, -6)));
  const editableDates = Array.from({ length: MUTABAAH_EDIT_WINDOW_DAYS }, (_, i) => shiftDate(today, -i));

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/mutabaah', { method: 'PUT', body: JSON.stringify({ ...form, date }) });
      await refreshState();
      pushToast('success', `Mutaba’ah ${formatShortDate(date)} tersimpan (skor ${liveScore}%).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan mutaba’ah.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Hari terisi (7 hari)" value={`${recap7.daysFilled}/7`} />
        <StatCard label="Rata-rata skor (7 hari)" value={recap7.averageScore !== null ? `${recap7.averageScore}%` : '—'} />
        <StatCard label="Salat berjamaah" value={recap7.jamaahRate !== null ? `${recap7.jamaahRate}%` : '—'} hint="Dari salat wajib (tanpa udzur)" />
        <StatCard label="Tilawah (7 hari)" value={`${recap7.totalTilawahPages} hlm`} hint={`Target ${target} hlm/hari`} />
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#1E293B]">Lembar Mutaba’ah</h2>
            <p className="text-[11px] text-[#64748B]">Dapat diisi atau diperbaiki untuk hari ini dan {MUTABAAH_EDIT_WINDOW_DAYS - 1} hari sebelumnya.</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg" role="tablist" aria-label="Pilih tanggal">
            {editableDates.map((d, i) => (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={date === d}
                onClick={() => setDate(d)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${date === d ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B]'}`}
              >
                {i === 0 ? 'Hari ini' : i === 1 ? 'Kemarin' : formatShortDate(d)}
                {entries.some((e) => e.date === d) && <CheckCircle2 className="inline w-3 h-3 ml-1 text-[#16A34A]" aria-label="sudah diisi" />}
              </button>
            ))}
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-[#1E293B] mb-1">Salat wajib</legend>
          {PRAYER_KEYS.map((k) => (
            <div key={k} className="flex flex-col sm:flex-row sm:items-center gap-2">
              <span className="w-20 text-xs font-medium text-[#1E293B]">{PRAYER_LABELS[k]}</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Salat ${PRAYER_LABELS[k]}`}>
                {PRAYER_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={form.prayers[k] === opt}
                    onClick={() => setForm({ ...form, prayers: { ...form.prayers, [k]: opt } })}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                      form.prayers[k] === opt ? prayerTone(opt) : 'bg-white text-[#64748B] border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {PRAYER_STATUS_LABELS[opt]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Tilawah Al-Qur’an (halaman)" hint={`Target harian ${target} halaman.`}>
            <input
              type="number"
              min={0}
              max={604}
              value={form.tilawahPages}
              onChange={(e) => setForm({ ...form, tilawahPages: Math.max(0, Number(e.target.value) || 0) })}
              className={inputClass}
            />
          </Field>
          <fieldset>
            <legend className="text-xs font-medium text-[#1E293B] mb-1">Amalan sunnah</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {SUNNAH_ITEMS.map((item) => (
                <label key={item.key} className="flex items-center gap-2 text-xs text-[#1E293B]">
                  <input
                    type="checkbox"
                    checked={form[item.key as SunnahKey]}
                    onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                    className="accent-[#005F99]"
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <Field label="Catatan (opsional)">
          <input type="text" maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={inputClass} placeholder="Misal: berhalangan karena sakit, kajian tambahan, dll." />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <p className="text-xs text-[#64748B]">
            Skor hari ini: <ScoreText score={liveScore} />%
            {existing?.reviewedByName && <span className="ml-2 text-[#D97706]">Menyimpan ulang akan membatalkan paraf peninjau.</span>}
          </p>
          <button type="submit" disabled={saving} className={primaryButtonClass}>
            <Save className="w-3.5 h-3.5" /> {existing ? 'Perbarui Mutaba’ah' : 'Simpan Mutaba’ah'}
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#1E293B]">Riwayat Mutaba’ah</h2>
        {entries.length === 0 ? (
          <EmptyState title="Belum ada mutaba’ah" description="Isi lembar mutaba’ah setiap hari untuk memantau konsistensi ibadah Anda." />
        ) : (
          <TableShell minWidth="min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">Salat (S·D·A·M·I)</th>
                <th className="py-2.5 px-3 text-right">Tilawah</th>
                <th className="py-2.5 px-3 text-right">Skor</th>
                <th className="py-2.5 px-3">Catatan Pembina</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.slice(0, 30).map((e) => (
                <tr key={e.id}>
                  <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{formatShortDate(e.date)}</td>
                  <td className="py-2.5 px-3"><PrayerDots entry={e} /></td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{e.tilawahPages} hlm</td>
                  <td className="py-2.5 px-3 text-right"><ScoreText score={e.scorePercent} /></td>
                  <td className="py-2.5 px-3 text-[#64748B]">
                    {e.reviewedByName ? `${e.reviewedByName}${e.reviewNote ? `: “${e.reviewNote}”` : ' (diparaf)'}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </section>
    </div>
  );
}

function StaffMutabaahView() {
  const { dataset, apiFetch, refreshState, pushToast } = useSimahad();
  const today = todayWitaDate();
  const [date, setDate] = useState(today);
  const [floorId, setFloorId] = useState('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [reviewEntry, setReviewEntry] = useState<{ entry: MutabaahEntry; student: Student } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [saving, setSaving] = useState(false);

  if (!dataset) return null;
  const activeStudents = dataset.students.filter((s) => s.coachingStatus === 'AKTIF');
  const floors = floorsWithStudents(dataset.floors, activeStudents);
  const filtered = filterStudents(activeStudents, floorId, query);
  const byKey = new Map(dataset.mutabaahEntries.map((e) => [`${e.studentId}|${e.date}`, e]));
  const weekStart = shiftDate(date, -6);
  const filledToday = filtered.filter((s) => byKey.has(`${s.id}|${date}`));
  const dayRecap = summarizeMutabaah(filledToday.map((s) => byKey.get(`${s.id}|${date}`)!));
  const sorted = [...filtered].sort((a, b) => {
    const ea = byKey.get(`${a.id}|${date}`);
    const eb = byKey.get(`${b.id}|${date}`);
    if (!ea !== !eb) return ea ? 1 : -1; // Yang belum mengisi tampil lebih dulu
    return (ea?.scorePercent ?? 0) - (eb?.scorePercent ?? 0);
  });
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const pageItems = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  async function handleReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewEntry) return;
    setSaving(true);
    try {
      await apiFetch(`/api/mutabaah/${reviewEntry.entry.id}/review`, { method: 'POST', body: JSON.stringify({ reviewNote }) });
      await refreshState();
      setReviewEntry(null);
      pushToast('success', 'Mutaba’ah ditinjau dan diparaf.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal meninjau mutaba’ah.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Sudah mengisi" value={`${filledToday.length}/${filtered.length}`} hint={formatShortDate(date)} />
        <StatCard label="Rata-rata skor" value={dayRecap.averageScore !== null ? `${dayRecap.averageScore}%` : '—'} />
        <StatCard label="Salat berjamaah" value={dayRecap.jamaahRate !== null ? `${dayRecap.jamaahRate}%` : '—'} />
        <StatCard label="Total tilawah" value={`${dayRecap.totalTilawahPages} hlm`} />
      </div>

      <div className="flex flex-col lg:flex-row gap-2">
        <input
          type="date"
          max={today}
          value={date}
          onChange={(e) => { setDate(e.target.value || today); setPage(1); }}
          className={`${inputClass} lg:w-44`}
          aria-label="Tanggal mutaba’ah"
        />
        <StudentFilterBar
          floors={floors}
          floorId={floorId}
          onFloorChange={(v) => { setFloorId(v); setPage(1); }}
          query={query}
          onQueryChange={(v) => { setQuery(v); setPage(1); }}
        />
      </div>

      {pageItems.length === 0 ? (
        <EmptyState title="Tidak ada mahasantri" description="Tidak ada mahasantri aktif yang cocok dengan filter." />
      ) : (
        <>
          <TableShell minWidth="min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Mahasantri</th>
                <th className="py-2.5 px-3">Salat (S·D·A·M·I)</th>
                <th className="py-2.5 px-3 text-right">Tilawah</th>
                <th className="py-2.5 px-3 text-right">Skor Hari Ini</th>
                <th className="py-2.5 px-3 text-right">Rata-rata 7 Hari</th>
                <th className="py-2.5 px-3">Tinjauan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.map((s) => {
                const entry = byKey.get(`${s.id}|${date}`);
                const week = summarizeMutabaah(
                  dataset.mutabaahEntries.filter((e) => e.studentId === s.id && e.date >= weekStart && e.date <= date)
                );
                return (
                  <tr key={s.id}>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#1E293B]">{s.fullName}</p>
                      <p className="text-[#64748B] tabular-nums">{s.nim}</p>
                    </td>
                    <td className="py-2.5 px-3">{entry ? <PrayerDots entry={entry} /> : <span className="text-[#D97706] font-medium">Belum mengisi</span>}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{entry ? `${entry.tilawahPages} hlm` : '—'}</td>
                    <td className="py-2.5 px-3 text-right"><ScoreText score={entry?.scorePercent} /></td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      <ScoreText score={week.averageScore} /> <span className="text-[#64748B]">({week.daysFilled}/7 hari)</span>
                    </td>
                    <td className="py-2.5 px-3">
                      {entry ? (
                        entry.reviewedByName ? (
                          <button type="button" className="text-[#16A34A] font-semibold hover:underline" onClick={() => { setReviewEntry({ entry, student: s }); setReviewNote(entry.reviewNote ?? ''); }}>
                            ✓ {entry.reviewedByName.split(' ')[0]}
                          </button>
                        ) : (
                          <button type="button" className="text-[#005F99] font-semibold hover:underline" onClick={() => { setReviewEntry({ entry, student: s }); setReviewNote(''); }}>
                            Tinjau
                          </button>
                        )
                      ) : (
                        <span className="text-[#94A3B8]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableShell>
          <PaginationBar page={page} totalPages={totalPages} totalItems={sorted.length} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={Boolean(reviewEntry)}
        title={reviewEntry ? `Mutaba’ah ${reviewEntry.student.fullName}` : ''}
        subtitle={reviewEntry ? `${formatShortDate(reviewEntry.entry.date)} · Skor ${reviewEntry.entry.scorePercent}%` : undefined}
        onClose={() => setReviewEntry(null)}
      >
        {reviewEntry && (
          <form onSubmit={handleReview} className="space-y-4">
            <EntryDetail entry={reviewEntry.entry} />
            <Field label="Catatan untuk mahasantri (opsional)" hint="Catatan akan dikirim sebagai notifikasi kepada mahasantri.">
              <textarea rows={2} maxLength={300} value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} className={inputClass} />
            </Field>
            <div className="flex justify-end gap-2 text-xs">
              <button type="button" onClick={() => setReviewEntry(null)} className="px-4 py-2 border border-slate-200 rounded-lg">Tutup</button>
              <button type="submit" disabled={saving} className={primaryButtonClass}>Paraf &amp; Simpan</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export default function MutabaahPage() {
  const { user, dataset, loading } = useSimahad();
  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;
  const isStudent = user.role === 'MAHASANTRI';
  return (
    <div className="space-y-6">
      <PageHeader
        title="Mutaba’ah Yaumiyah"
        description={
          isStudent
            ? 'Catat amalan harian Anda: salat wajib, tilawah, dan amalan sunnah. Isi dengan jujur — lembar ini adalah sarana muhasabah, bukan penilaian semata.'
            : 'Pantau kepatuhan pengisian dan konsistensi ibadah harian mahasantri dalam cakupan Anda, lalu beri paraf dan catatan pembinaan.'
        }
      />
      {isStudent ? <StudentMutabaahView /> : <StaffMutabaahView />}
    </div>
  );
}
