import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HADITH_COLLECTION, hadithIndexForDate } from '../lib/hadithCollection';

/** Hadits pilihan di beranda: berganti setiap hari, dapat dijelajahi dengan tombol panah. */
export default function HadithOfTheDay() {
  const [index, setIndex] = useState(() => hadithIndexForDate());
  const total = HADITH_COLLECTION.length;
  const hadith = HADITH_COLLECTION[index];

  return (
    <section aria-label="Hadits pilihan hari ini" className="bg-[#EEF4EC]">
      <div className="max-w-4xl mx-auto px-6 py-12 lg:py-14 text-center space-y-4">
        <div className="max-w-2xl mx-auto border-y border-[#EDC72A] py-6 space-y-4">
        <p className="text-xs font-semibold text-[#3E7B3A] tracking-wide">Hadits Pilihan Hari Ini</p>
        <p dir="rtl" lang="ar" className="font-arabic text-2xl sm:text-3xl leading-[1.9] text-[#1F4D2B]">
          {hadith.arabic}
        </p>
        <p className="font-display italic text-base sm:text-lg leading-relaxed text-[#334155]">“{hadith.translation}”</p>
        <p className="text-xs font-semibold text-[#3E7B3A]">{hadith.source}</p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setIndex((i) => (i + total - 1) % total)}
            aria-label="Hadits sebelumnya"
            className="p-1.5 rounded-full border border-[#3E7B3A]/40 text-[#3E7B3A] hover:bg-[#3E7B3A]/10"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs text-[#64748B] tabular-nums min-w-[3rem]">
            {index + 1} / {total}
          </span>
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % total)}
            aria-label="Hadits berikutnya"
            className="p-1.5 rounded-full border border-[#3E7B3A]/40 text-[#3E7B3A] hover:bg-[#3E7B3A]/10"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
