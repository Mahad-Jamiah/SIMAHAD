import React from 'react';
import { useSimahad } from '../context/SimahadContext';
import { ApplicationGuideContent } from '../components/GuideAndAboutSection';
import { getDefaultRoleGuideId } from '../lib/guideContent';

export default function GuidePage() {
  const { user } = useSimahad();
  const defaultRoleId = getDefaultRoleGuideId(user?.role);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-[#093F69]">Panduan Penggunaan Aplikasi</h1>
        <p className="text-xs text-[#64748B]">
          Petunjuk operasional lengkap seluruh fitur SIMA’HAD berdasarkan peran pengguna, dilengkapi pencarian topik cepat.
        </p>
      </div>

      <ApplicationGuideContent defaultRoleId={defaultRoleId} />
    </div>
  );
}
