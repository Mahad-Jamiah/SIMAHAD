import React from 'react';
import { useSimahad } from '../context/SimahadContext';
import { PersonalGuideContent } from '../components/GuideAndAboutSection';

export default function GuidePage() {
  const { user } = useSimahad();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-[#093F69]">Panduan Penggunaan Aplikasi</h1>
        <p className="text-xs text-[#64748B]">
          Petunjuk penggunaan SIMA’HAD sesuai peran akun Anda, dilengkapi pencarian topik cepat.
        </p>
      </div>

      <PersonalGuideContent key={user?.role ?? 'none'} role={user?.role} />
    </div>
  );
}
