import React, { useMemo, useState } from 'react';
import type { Floor, Student } from '../types/simahad';

/** Komponen bersama halaman Pembinaan Keagamaan (Tahfidz, Halaqah, Bahasa, Mutaba'ah). */

export const inputClass = 'w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs';
export const primaryButtonClass =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap disabled:opacity-60';
export const secondaryButtonClass =
  'inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#005F99] border border-[#005F99]/30 rounded-lg hover:bg-[#005F99] hover:text-white transition-colors whitespace-nowrap';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div>
        <h1 className="text-xl font-bold text-[#093F69]">{title}</h1>
        <p className="text-xs text-[#64748B] max-w-2xl leading-relaxed">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function TabBar<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit max-w-full overflow-x-auto" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
            value === t.id ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B]'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <p className="text-[11px] font-medium text-[#64748B]">{label}</p>
      <p className="text-xl font-bold text-[#093F69] tabular-nums mt-1">{value}</p>
      {hint && <p className="text-[11px] text-[#64748B] mt-0.5">{hint}</p>}
    </div>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label?: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  // Progres menuju target bersifat netral (biru); hijau saat target tercapai.
  const color = clamped >= 100 ? 'bg-[#16A34A]' : 'bg-[#0075BA]';
  return (
    <div className="flex items-center gap-2 min-w-[120px]">
      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden" role="progressbar" aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={`h-full ${color} rounded-full`} style={{ width: `${clamped}%` }} />
      </div>
      <span className="text-[11px] font-semibold text-[#1E293B] tabular-nums w-10 text-right">{Math.round(clamped)}%</span>
    </div>
  );
}

/** Nilai berwarna sesuai rentang (≥85 hijau, ≥70 biru, ≥60 kuning, <60 merah). */
export function ScoreText({ score }: { score: number | null | undefined }) {
  if (score === null || score === undefined) return <span className="text-[#94A3B8]">—</span>;
  const color = score >= 85 ? 'text-[#16A34A]' : score >= 70 ? 'text-[#0075BA]' : score >= 60 ? 'text-[#D97706]' : 'text-[#DC2626]';
  return <span className={`font-semibold tabular-nums ${color}`}>{score}</span>;
}

/** Pilihan mahasantri dengan kolom pencarian nama/NIM. */
export function StudentSelect({
  students,
  value,
  onChange,
  required = true,
}: {
  students: Student[];
  value: string;
  onChange: (id: string) => void;
  required?: boolean;
}) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? students.filter((s) => s.fullName.toLowerCase().includes(q) || s.nim.includes(q)) : students;
    // Pastikan pilihan aktif tetap tampil walau tersaring.
    const selected = students.find((s) => s.id === value);
    return selected && !list.includes(selected) ? [selected, ...list] : list;
  }, [students, query, value]);

  return (
    <div className="space-y-1.5">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Cari nama atau NIM…"
        aria-label="Cari mahasantri"
        className={inputClass}
      />
      <select required={required} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass} aria-label="Pilih mahasantri">
        <option value="">— Pilih Mahasantri ({filtered.length}) —</option>
        {filtered.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nim} — {s.fullName}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Filter lantai + pencarian untuk tabel rekap staf. */
export function StudentFilterBar({
  floors,
  floorId,
  onFloorChange,
  query,
  onQueryChange,
}: {
  floors: Floor[];
  floorId: string;
  onFloorChange: (id: string) => void;
  query: string;
  onQueryChange: (q: string) => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row gap-2">
      {floors.length > 1 && (
        <select value={floorId} onChange={(e) => onFloorChange(e.target.value)} className={`${inputClass} sm:w-56`} aria-label="Filter lantai">
          <option value="ALL">Semua lantai</option>
          {floors.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      )}
      <input
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Cari nama atau NIM…"
        aria-label="Cari mahasantri"
        className={`${inputClass} sm:w-64`}
      />
    </div>
  );
}

export function filterStudents(students: Student[], floorId: string, query: string): Student[] {
  const q = query.trim().toLowerCase();
  return students.filter(
    (s) =>
      (floorId === 'ALL' || s.floorId === floorId) &&
      (!q || s.fullName.toLowerCase().includes(q) || s.nim.includes(q))
  );
}

/** Lantai yang memiliki mahasantri dalam cakupan pengguna. */
export function floorsWithStudents(floors: Floor[], students: Student[]): Floor[] {
  const ids = new Set(students.map((s) => s.floorId));
  return floors.filter((f) => ids.has(f.id));
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <label className="block font-medium mb-1 text-xs text-[#1E293B]">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-[#64748B] mt-1">{hint}</p>}
    </div>
  );
}

export function TableShell({ children, minWidth = 'min-w-[720px]' }: { children: React.ReactNode; minWidth?: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
      <table className={`w-full text-left border-collapse ${minWidth} text-xs`}>{children}</table>
    </div>
  );
}

export function formatShortDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}
