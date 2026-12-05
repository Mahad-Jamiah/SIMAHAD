import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpenCheck } from 'lucide-react';
import type { SimahadDataset } from '../types/simahad';
import { getSurah } from '../lib/quranCatalog';
import { buildReligiousStudentSummary, todayWitaDate } from '../lib/religiousCoaching';
import { ProgressBar } from './ReligiousUi';

/**
 * Ringkasan capaian Pembinaan Keagamaan satu mahasantri.
 * Dipakai di Dashboard mahasantri dan sebagai acuan saat pembina mengisi nilai Evaluasi/LHPM.
 */
export function ReligiousSummaryPanel({
  dataset,
  studentId,
  variant = 'card',
}: {
  dataset: SimahadDataset;
  studentId: string;
  variant?: 'card' | 'compact';
}) {
  const s = buildReligiousStudentSummary(dataset, studentId, todayWitaDate());
  const targetPct = s.tahfidzTargetJuz > 0 ? (s.tahfidz.juzEquivalent / s.tahfidzTargetJuz) * 100 : 0;
  const last = s.tahfidzLastDeposit;
  const items: Array<{ label: string; value: string; to: string }> = [
    {
      label: 'Halaqah tahsin/kitab',
      value:
        s.halaqah.meetings > 0
          ? `Hadir ${s.halaqah.attendanceRate}% · rata-rata nilai ${s.halaqah.averageScore ?? '—'}`
          : 'Belum ada pertemuan',
      to: '/app/pembinaan-keagamaan/halaqah',
    },
    {
      label: 'Mutaba’ah 7 hari',
      value:
        s.mutabaah7d.daysFilled > 0
          ? `${s.mutabaah7d.daysFilled}/7 hari · skor ${s.mutabaah7d.averageScore}% · berjamaah ${s.mutabaah7d.jamaahRate ?? '—'}%`
          : 'Belum diisi',
      to: '/app/pembinaan-keagamaan/mutabaah',
    },
    {
      label: 'Mufradat pekan ini',
      value: `${s.mufradatThisWeek}/${s.mufradatWeeklyTarget} kosakata${s.languageViolations30d > 0 ? ` · ${s.languageViolations30d} pelanggaran zona (30 hari)` : ''}`,
      to: '/app/pembinaan-keagamaan/program-bahasa',
    },
  ];

  if (variant === 'compact') {
    return (
      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-[11px]">
        <p className="font-semibold text-[#093F69]">Acuan capaian pembinaan keagamaan</p>
        <div className="space-y-1">
          <p className="text-[#1E293B]">
            Hafalan: <strong>{s.tahfidz.juzEquivalent.toLocaleString('id-ID')} juz</strong> dari target {s.tahfidzTargetJuz.toLocaleString('id-ID')} juz
            {last ? ` · setoran terakhir ${getSurah(last.surahNumber)?.name ?? ''} (${last.grade})` : ''}
          </p>
          <ProgressBar percent={targetPct} label="Capaian target hafalan" />
        </div>
        <ul className="space-y-0.5 text-[#1E293B]">
          {items.map((i) => (
            <li key={i.label}>
              <span className="text-[#64748B]">{i.label}:</span> {i.value}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-2">
        <BookOpenCheck className="w-4 h-4 text-[#005F99]" />
        <h2 className="text-sm font-bold text-[#1E293B]">Capaian Pembinaan Keagamaan</h2>
      </div>
      <Link to="/app/pembinaan-keagamaan/tahfidz" className="block space-y-1.5 group">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <span className="text-[#64748B] group-hover:text-[#005F99]">Hafalan Al-Qur’an</span>
          <span className="font-semibold text-[#1E293B] tabular-nums">
            {s.tahfidz.juzEquivalent.toLocaleString('id-ID')} / {s.tahfidzTargetJuz.toLocaleString('id-ID')} juz
          </span>
        </div>
        <ProgressBar percent={targetPct} label="Capaian target hafalan" />
        {last && (
          <p className="text-[11px] text-[#64748B]">
            Setoran terakhir: {getSurah(last.surahNumber)?.name} {last.ayahFrom}–{last.ayahTo} · {last.finalScore} ({last.grade})
          </p>
        )}
      </Link>
      <ul className="divide-y divide-slate-100 text-xs">
        {items.map((i) => (
          <li key={i.label}>
            <Link to={i.to} className="flex flex-wrap justify-between gap-2 py-2 hover:text-[#005F99]">
              <span className="text-[#64748B]">{i.label}</span>
              <span className="font-medium text-[#1E293B] text-right">{i.value}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
