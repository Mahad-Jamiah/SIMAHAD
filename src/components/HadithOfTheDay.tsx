import React, { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { HADITH_COLLECTION, hadithIndexForDate } from '../lib/hadithCollection';

/** Lama satu hadits tampil sebelum berganti otomatis. */
export const HADITH_ROTATE_MS = 20_000;

/**
 * Hadits pilihan di beranda: berganti otomatis setiap 20 detik.
 * Pengunjung dapat menjeda agar bisa membaca sampai selesai; pergantian juga berhenti
 * sementara selama tab browser tidak sedang dibuka.
 */
export default function HadithOfTheDay() {
  const [index, setIndex] = useState(() => hadithIndexForDate());
  const [paused, setPaused] = useState(false);
  const [pageHidden, setPageHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  const total = HADITH_COLLECTION.length;
  const hadith = HADITH_COLLECTION[index];
  const running = !paused && !pageHidden && total > 1;

  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % total), HADITH_ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [running, index, total]);

  return (
    <section aria-label="Hadits pilihan" className="bg-[#EEF4EC]">
      <style>{`@keyframes hadith-progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes hadith-fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .hadith-fade { animation: none !important; } }`}</style>
      <div className="max-w-4xl mx-auto px-6 py-12 lg:py-14 text-center space-y-4">
        <div className="max-w-2xl mx-auto border-y border-[#EDC72A] py-6 space-y-4" aria-live={running ? 'off' : 'polite'}>
          <p className="text-xs font-semibold text-[#3E7B3A] tracking-wide">Hadits Pilihan</p>
          <div key={index} className="hadith-fade space-y-4" style={{ animation: 'hadith-fade 0.6s ease-out' }}>
            <p dir="rtl" lang="ar" className="font-arabic text-2xl sm:text-3xl leading-[1.9] text-[#1F4D2B]">
              {hadith.arabic}
            </p>
            <p className="font-display italic text-base sm:text-lg leading-relaxed text-[#334155]">“{hadith.translation}”</p>
            <p className="text-xs font-semibold text-[#3E7B3A]">{hadith.source}</p>
          </div>
        </div>
        <div className="max-w-2xl mx-auto flex items-center justify-center gap-3 pt-1">
          <div className="h-0.5 w-32 bg-[#3E7B3A]/15 rounded-full overflow-hidden" aria-hidden="true">
            <div
              key={`${index}-${running}`}
              className="h-full bg-[#3E7B3A]/60 origin-left"
              style={
                running
                  ? { animation: `hadith-progress ${HADITH_ROTATE_MS}ms linear forwards` }
                  : { transform: 'scaleX(0)' }
              }
            />
          </div>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            aria-label={paused ? 'Lanjutkan pergantian hadits' : 'Jeda pergantian hadits'}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#3E7B3A]/40 text-xs font-semibold text-[#3E7B3A] hover:bg-[#3E7B3A]/10"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {paused ? 'Lanjutkan' : 'Jeda'}
          </button>
        </div>
      </div>
    </section>
  );
}
