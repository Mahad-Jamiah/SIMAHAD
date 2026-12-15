import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton } from '../components/UiPrimitives';
import {
  MahadProfileSection,
  type ProfileSectionFilter,
} from '../components/MahadProfileSection';
import {
  MahadProfileEditorModal,
  type MahadProfileEditorTab,
} from '../components/MahadProfileEditorModal';
import { buildPublicGovernanceDirectory } from '../lib/mahadProfile';
import {
  buildPublicDormitoryShowcase,
  getDefaultPublicDormitoryShowcase,
} from '../lib/landingShowcase';
import type { InstitutionSettings, MahadProfileContent } from '../types/simahad';

export default function MahadProfilePage() {
  const navigate = useNavigate();
  const {
    user,
    dataset,
    publicOverview,
    loading,
    apiFetch,
    refreshState,
    refreshPublicOverview,
    syncInstitutionToFirestore,
    pushToast,
  } = useSimahad();

  const [activeSection, setActiveSection] = useState<ProfileSectionFilter>('SEMUA');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorInitialTab, setEditorInitialTab] = useState<MahadProfileEditorTab>('PROFIL');

  const canEditProfile = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_OPERATOR';

  function openEditorAt(tab: MahadProfileEditorTab) {
    setEditorInitialTab(tab);
    setEditorOpen(true);
  }

  function resolveEditorTabForSection(section: ProfileSectionFilter): MahadProfileEditorTab {
    switch (section) {
      case 'STRUKTUR':
        return 'STRUKTUR';
      case 'INFORMASI':
        return 'KONTAK';
      default:
        return 'PROFIL';
    }
  }

  function primaryEditLabelForSection(section: ProfileSectionFilter): string {
    switch (section) {
      case 'PROFIL':
        return 'Edit Profil UPT. Ma’had';
      case 'STRUKTUR':
        return 'Edit Struktur Kepengurusan';
      case 'INFORMASI':
        return 'Edit Informasi Umum';
      default:
        return 'Edit Profil Ma’had';
    }
  }

  const liveAutoGovernance = useMemo(() => {
    if (!dataset) return null;
    // Build strictly from live staff accounts (without custom override) for 1-click sync in editor
    return buildPublicGovernanceDirectory(
      {
        leaderName: dataset.institution.leaderName,
        leaderTitle: dataset.institution.leaderTitle,
        unitName: dataset.institution.unitName,
      },
      dataset.users,
      dataset.dormitories,
      dataset.floors
    );
  }, [dataset]);

  const governance = useMemo(() => {
    if (!dataset) return null;
    const fromDataset = buildPublicGovernanceDirectory(
      dataset.institution,
      dataset.users,
      dataset.dormitories,
      dataset.floors
    );
    if (fromDataset.isCustom) {
      return fromDataset;
    }
    // For roles whose scoped /api/state hides some non-leadership roles, fall back to zero-PII publicGovernance if richer
    if (publicOverview?.publicGovernance) {
      const pub = publicOverview.publicGovernance;
      if (pub.isCustom) return pub;
      return {
        leaders: fromDataset.leaders.length >= pub.leaders.length ? fromDataset.leaders : pub.leaders,
        mentorsPutra: fromDataset.mentorsPutra.length >= pub.mentorsPutra.length ? fromDataset.mentorsPutra : pub.mentorsPutra,
        mentorsPutri: fromDataset.mentorsPutri.length >= pub.mentorsPutri.length ? fromDataset.mentorsPutri : pub.mentorsPutri,
        floorLeadersPutra:
          fromDataset.floorLeadersPutra.length >= pub.floorLeadersPutra.length
            ? fromDataset.floorLeadersPutra
            : pub.floorLeadersPutra,
        floorLeadersPutri:
          fromDataset.floorLeadersPutri.length >= pub.floorLeadersPutri.length
            ? fromDataset.floorLeadersPutri
            : pub.floorLeadersPutri,
        operators: fromDataset.operators.length >= pub.operators.length ? fromDataset.operators : pub.operators,
        isCustom: false,
      };
    }
    return fromDataset;
  }, [dataset, publicOverview?.publicGovernance]);

  const dormitories = useMemo(() => {
    if (dataset && dataset.dormitories.length > 0) {
      return buildPublicDormitoryShowcase(dataset.dormitories, dataset.floors, dataset.rooms);
    }
    if (publicOverview?.publicDormitories && publicOverview.publicDormitories.length > 0) {
      return publicOverview.publicDormitories;
    }
    return getDefaultPublicDormitoryShowcase();
  }, [dataset, publicOverview?.publicDormitories]);

  async function handleSaveMahadProfile(payload: {
    institution: Partial<InstitutionSettings>;
    mahadProfile: MahadProfileContent;
  }) {
    try {
      const res = await apiFetch<{ ok: boolean; institution: InstitutionSettings }>('/api/mahad-profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res.institution) {
        await syncInstitutionToFirestore(res.institution).catch(() => {});
      }
      await refreshState();
      await refreshPublicOverview();
      pushToast('success', 'Profil UPT. Ma’had, struktur kepengurusan, dan informasi umum berhasil diperbarui.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan perubahan profil UPT. Ma’had.');
      throw err;
    }
  }

  if (loading || !dataset || !governance || !liveAutoGovernance) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-[#093F69]">
            Profil {dataset.institution.unitName} {dataset.institution.parentInstitution}
          </h1>
          <p className="text-xs text-[#64748B]">
            Profil kelembagaan, visi &amp; misi, struktur kepengurusan, serta informasi umum layanan dan asrama Ma’had.
          </p>
        </div>

        {canEditProfile && (
          <button
            type="button"
            onClick={() => openEditorAt(resolveEditorTabForSection(activeSection))}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#093F69] transition-colors whitespace-nowrap shrink-0"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{primaryEditLabelForSection(activeSection)}</span>
          </button>
        )}
      </div>

      <MahadProfileSection
        institution={dataset.institution}
        governance={governance}
        dormitories={dormitories}
        activeSection={activeSection}
        onSectionChange={setActiveSection}
        onEditSection={canEditProfile ? openEditorAt : undefined}
        onManageDormitories={canEditProfile ? () => navigate('/app/asrama') : undefined}
      />

      {canEditProfile && editorOpen && (
        <MahadProfileEditorModal
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          institution={dataset.institution}
          liveAutoGovernance={liveAutoGovernance}
          initialTab={editorInitialTab}
          onSave={handleSaveMahadProfile}
        />
      )}
    </div>
  );
}
