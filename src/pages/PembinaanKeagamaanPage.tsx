import React from 'react';
import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { BookMarked, BookOpenCheck, Languages } from 'lucide-react';

export const RELIGIOUS_BASE_PATH = '/app/pembinaan-keagamaan';

/** Program yang dimuat di dalam menu Pembinaan Keagamaan (urutan = urutan tab). */
export const RELIGIOUS_PROGRAM_TABS = [
  { slug: 'tahfidz', label: 'Tahfidz Al-Qur’an', icon: BookOpenCheck },
  { slug: 'halaqah', label: 'Halaqah Tahsin & Kitab', icon: BookMarked },
  { slug: 'program-bahasa', label: 'Program Bahasa', icon: Languages },
] as const;

export type ReligiousProgramSlug = (typeof RELIGIOUS_PROGRAM_TABS)[number]['slug'];

export function religiousPath(slug: ReligiousProgramSlug): string {
  return `${RELIGIOUS_BASE_PATH}/${slug}`;
}

/** Tab awal diarahkan langsung ke Tahfidz Al-Qur'an. */
export function ReligiousProgramIndex() {
  return <Navigate to="tahfidz" replace />;
}

export default function PembinaanKeagamaanPage() {
  return (
    <div className="space-y-6">
      <nav
        aria-label="Program pembinaan keagamaan"
        className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl sm:flex sm:items-center sm:w-fit max-w-full"
      >
        {RELIGIOUS_PROGRAM_TABS.map((tab) => (
          <NavLink
            key={tab.slug}
            to={religiousPath(tab.slug)}
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-lg leading-tight sm:whitespace-nowrap transition-colors ${
                isActive ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B] hover:text-[#1E293B]'
              }`
            }
          >
            <tab.icon className="w-4 h-4 shrink-0" />
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
