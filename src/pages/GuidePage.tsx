import React, { useState } from 'react';
import { BookOpen, Info } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { AboutApplicationContent, ApplicationGuideContent } from '../components/GuideAndAboutSection';
import { getDefaultRoleGuideId } from '../lib/guideContent';
import { computeAutomaticAcademicTerm } from '../lib/landingShowcase';

export default function GuidePage() {
  const { user, dataset } = useSimahad();
  const [sectionTab, setSectionTab] = useState<'GUIDE' | 'ABOUT'>('GUIDE');

  const inst = dataset?.institution;
  const defaultRoleId = getDefaultRoleGuideId(user?.role);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-[#093F69]">Panduan Penggunaan Aplikasi</h1>
          <p className="text-xs text-[#64748B]">
            Petunjuk operasional lengkap seluruh fitur SIMA’HAD berdasarkan peran pengguna, dilengkapi pencarian topik cepat.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Bagian panduan dan informasi aplikasi"
          className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'GUIDE'}
            onClick={() => setSectionTab('GUIDE')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              sectionTab === 'GUIDE'
                ? 'bg-white text-[#005F99] shadow-sm'
                : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Panduan Operasional</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'ABOUT'}
            onClick={() => setSectionTab('ABOUT')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              sectionTab === 'ABOUT'
                ? 'bg-white text-[#005F99] shadow-sm'
                : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>Tentang Aplikasi</span>
          </button>
        </div>
      </div>

      {sectionTab === 'GUIDE' ? (
        <ApplicationGuideContent defaultRoleId={defaultRoleId} />
      ) : (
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
      )}
    </div>
  );
}
