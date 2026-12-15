import React from 'react';
import { useSimahad } from '../context/SimahadContext';
import { AboutApplicationContent } from '../components/GuideAndAboutSection';
import { computeAutomaticAcademicTerm } from '../lib/landingShowcase';

export default function AboutPage() {
  const { dataset, publicOverview } = useSimahad();
  const inst = dataset?.institution || publicOverview?.institution;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-[#093F69]">Tentang Aplikasi</h1>
        <p className="text-xs text-[#64748B]">
          Informasi sistem, cakupan pengelolaan SIMA’HAD, serta kredit tim perancang dan pengembang aplikasi.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <AboutApplicationContent
          appName={inst?.appName}
          fullName={inst?.fullName}
          unitName={inst?.unitName}
          parentInstitution={inst?.parentInstitution}
          website={inst?.website || 'mahad.uinkendari.ac.id'}
          activeCoachingYear={computeAutomaticAcademicTerm().coachingYear}
        />
      </div>
    </div>
  );
}
