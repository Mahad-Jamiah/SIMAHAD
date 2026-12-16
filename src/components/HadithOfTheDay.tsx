import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HADITH_COLLECTION, hadithIndexForDate } from '../lib/hadithCollection';

/** Hadits pilihan di beranda: berganti setiap hari, dapat dijelajahi dengan tombol panah. */
export default function HadithOfTheDay() {
  const [index, setIndex] = useState(() => hadithIndexForDate());
  const total = HADITH_COLLECTION.length;
  const hadith = HADITH_COLLECTION[index];

  return (
    <section aria-label="Hadits pilihan hari ini" className="relative overflow-hidden bg-[#093F69] text-white">
      <svg className="absolute inset-0 w-full h-full opacity-[0.08] pointer-events-none" aria-hidden="true">
        <defs>
          <pattern id="simahad-star8" width="64" height="64" patternUnits="userSpaceOnUse">
            <g fill="none" stroke="#EDC72A" strokeWidth="1">
              <rect x="16" y="16" width="32" height="32" />
              <rect x="16" y="16" width="32" height="32" transform="rotate(45 32 32)" />
              <circle cx="32" cy="32" r="7" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#simahad-star8)" />
      </svg>
      <div className="relative max-w-4xl mx-auto px-6 py-12 lg:py-14 text-center space-y-4">
        <p className="text-xs font-semibold text-[#F4D654] tracking-wide">Hadits Pilihan Hari Ini</p>
        <p dir="rtl" lang="ar" className="font-arabic text-2xl sm:text-3xl leading-[1.9] text-white">
          {hadith.arabic}
        </p>
        <p className="font-display italic text-base sm:text-lg leading-relaxed text-sky-100">“{hadith.translation}”</p>
        <p className="text-xs font-semibold text-[#F4D654]">{hadith.source}</p>
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setIndex((i) => (i + total - 1) % total)}
            aria-label="Hadits sebelumnya"
            className="p-1.5 rounded-full border border-white/30 hover:bg-white/10"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs text-sky-100/80 tabular-nums min-w-[3rem]">
            {index + 1} / {total}
          </span>
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % total)}
            aria-label="Hadits berikutnya"
            className="p-1.5 rounded-full border border-white/30 hover:bg-white/10"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
