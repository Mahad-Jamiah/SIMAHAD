import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Modal } from './UiPrimitives';
import { OrgChartStructureEditor } from './OrgChartStructureEditor';
import {
  buildDefaultOrgChartNodes,
  resolveMahadProfileContent,
  resolveOrgChartNodes,
  sanitizeOrgChartNodes,
  type PublicGovernanceDirectory,
} from '../lib/mahadProfile';
import type {
  InstitutionSettings,
  MahadOrgNode,
  MahadProfileContent,
  MahadProfilePillar,
  MahadProfileScheduleItem,
} from '../types/simahad';

export type MahadProfileEditorTab = 'PROFIL' | 'STRUKTUR' | 'KONTAK' | 'JADWAL';

interface MahadProfileEditorModalProps {
  open: boolean;
  onClose: () => void;
  institution: InstitutionSettings;
  liveAutoGovernance: PublicGovernanceDirectory;
  initialTab?: MahadProfileEditorTab;
  onSave: (payload: {
    institution: Partial<InstitutionSettings>;
    mahadProfile: MahadProfileContent;
  }) => Promise<void>;
}

export function MahadProfileEditorModal({
  open,
  onClose,
  institution,
  liveAutoGovernance,
  initialTab = 'PROFIL',
  onSave,
}: MahadProfileEditorModalProps) {
  const initialProfile = resolveMahadProfileContent(institution);

  const [activeTab, setActiveTab] = useState<MahadProfileEditorTab>(initialTab);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  // Institution & Contact fields
  const [unitName, setUnitName] = useState(institution.unitName);
  const [parentInstitution, setParentInstitution] = useState(institution.parentInstitution);
  const [tagline, setTagline] = useState(institution.tagline);
  const [leaderName, setLeaderName] = useState(institution.leaderName);
  const [leaderTitle, setLeaderTitle] = useState(institution.leaderTitle);
  const [leaderNip, setLeaderNip] = useState(institution.leaderNip);
  const [address, setAddress] = useState(institution.address);
  const [phone, setPhone] = useState(institution.phone);
  const [email, setEmail] = useState(institution.email);
  const [website, setWebsite] = useState(institution.website);

  // Profile Narrative, Vision, Mission & Pillars
  const [overviewHeading, setOverviewHeading] = useState(initialProfile.overviewHeading);
  const [overviewParagraphs, setOverviewParagraphs] = useState<string[]>(initialProfile.overviewParagraphs);
  const [vision, setVision] = useState(initialProfile.vision);
  const [missions, setMissions] = useState<string[]>(initialProfile.missions);
  const [coachingPillars, setCoachingPillars] = useState<MahadProfilePillar[]>(initialProfile.coachingPillars);

  // Dynamic Hierarchical Organizational Chart State
  const [orgChartNodes, setOrgChartNodes] = useState<MahadOrgNode[]>(
    () => resolveOrgChartNodes(institution, liveAutoGovernance).nodes
  );
  const [orgChartModified, setOrgChartModified] = useState<boolean>(
    () => Array.isArray(initialProfile.orgChartNodes) && initialProfile.orgChartNodes.length > 0
  );

  // General Info & Schedule
  const [serviceHours, setServiceHours] = useState(initialProfile.serviceHours);
  const [serviceHoursNote, setServiceHoursNote] = useState(initialProfile.serviceHoursNote);
  const [dailySchedule, setDailySchedule] = useState<MahadProfileScheduleItem[]>(initialProfile.dailySchedule);

  function handleOrgChartChange(nextNodes: MahadOrgNode[]) {
    setOrgChartNodes(nextNodes);
    setOrgChartModified(true);
  }

  function handleResetOrgFromLiveStaff() {
    setOrgChartNodes(
      buildDefaultOrgChartNodes(liveAutoGovernance, unitName.trim() || institution.unitName)
    );
    setOrgChartModified(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanedParagraphs = overviewParagraphs.map((p) => p.trim()).filter(Boolean);
      const cleanedMissions = missions.map((m) => m.trim()).filter(Boolean);
      const cleanedPillars = coachingPillars
        .map((p, idx) => ({
          index: `${String(idx + 1).padStart(2, '0')}.`,
          title: p.title.trim(),
          description: p.description.trim(),
        }))
        .filter((p) => p.title.length > 0);
      const cleanedSchedule = dailySchedule
        .map((row) => ({
          timeWita: row.timeWita.trim(),
          activity: row.activity.trim(),
          location: row.location.trim(),
        }))
        .filter((row) => row.timeWita.length > 0 && row.activity.length > 0);
      const cleanedOrgNodes = sanitizeOrgChartNodes(orgChartNodes);

      await onSave({
        institution: {
          unitName: unitName.trim(),
          parentInstitution: parentInstitution.trim(),
          tagline: tagline.trim(),
          leaderName: leaderName.trim(),
          leaderTitle: leaderTitle.trim(),
          leaderNip: leaderNip.trim(),
          address: address.trim(),
          phone: phone.trim(),
          email: email.trim(),
          website: website.trim(),
        },
        mahadProfile: {
          overviewHeading: overviewHeading.trim(),
          overviewParagraphs: cleanedParagraphs,
          vision: vision.trim(),
          missions: cleanedMissions,
          coachingPillars: cleanedPillars,
          dailySchedule: cleanedSchedule,
          serviceHours: serviceHours.trim(),
          serviceHoursNote: serviceHoursNote.trim(),
          useCustomGovernance: false,
          customGovernance: [],
          ...(orgChartModified && cleanedOrgNodes.length > 0
            ? { orgChartNodes: cleanedOrgNodes }
            : {}),
        },
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const tabs: { id: MahadProfileEditorTab; label: string }[] = [
    { id: 'PROFIL', label: 'Profil, Visi & Misi' },
    { id: 'STRUKTUR', label: 'Struktur Kepengurusan' },
    { id: 'KONTAK', label: 'Informasi Umum & Kontak' },
    { id: 'JADWAL', label: 'Jadwal Harian' },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit Profil UPT. Ma’had Al-Jami’ah"
      maxWidth="max-w-5xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div role="tablist" aria-label="Tab editor profil UPT. Ma’had" className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-[#005F99] shadow-sm'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: PROFIL, VISI, MISI & PILAR */}
        {activeTab === 'PROFIL' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
              <div>
                <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                  Nama Unit
                </label>
                <input
                  type="text"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                  Perguruan Tinggi
                </label>
                <input
                  type="text"
                  value={parentInstitution}
                  onChange={(e) => setParentInstitution(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                  Tagline Banner Profil
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                Judul Pengantar Lembaga
              </label>
              <input
                type="text"
                value={overviewHeading}
                onChange={(e) => setOverviewHeading(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1E293B]">Paragraf Profil Lembaga</label>
                <button
                  type="button"
                  onClick={() => setOverviewParagraphs((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F99] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Paragraf
                </button>
              </div>
              {overviewParagraphs.map((para, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <textarea
                    rows={3}
                    value={para}
                    onChange={(e) =>
                      setOverviewParagraphs((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                  />
                  {overviewParagraphs.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Hapus paragraf ${idx + 1}`}
                      onClick={() => setOverviewParagraphs((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                Visi UPT. Ma’had Al-Jami’ah
              </label>
              <textarea
                rows={3}
                value={vision}
                onChange={(e) => setVision(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1E293B]">Daftar Misi</label>
                <button
                  type="button"
                  onClick={() => setMissions((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F99] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Misi
                </button>
              </div>
              {missions.map((mission, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="font-mono text-xs font-bold text-[#005F99] pt-2.5 w-6 shrink-0">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <textarea
                    rows={2}
                    value={mission}
                    onChange={(e) =>
                      setMissions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                  />
                  {missions.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Hapus misi ${idx + 1}`}
                      onClick={() => setMissions((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1E293B]">Pilar Program Pembinaan</label>
                <button
                  type="button"
                  onClick={() =>
                    setCoachingPillars((prev) => [
                      ...prev,
                      { index: `${String(prev.length + 1).padStart(2, '0')}.`, title: '', description: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#005F99] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Pilar
                </button>
              </div>
              <div className="space-y-2.5">
                {coachingPillars.map((pillar, idx) => (
                  <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#005F99]">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <input
                        type="text"
                        placeholder="Judul Pilar Pembinaan"
                        value={pillar.title}
                        onChange={(e) =>
                          setCoachingPillars((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                          )
                        }
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#005F99]"
                      />
                      {coachingPillars.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Hapus pilar ${idx + 1}`}
                          onClick={() => setCoachingPillars((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-rose-600 hover:bg-rose-100 rounded-md"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Deskripsi singkat program pembinaan"
                      value={pillar.description}
                      onChange={(e) =>
                        setCoachingPillars((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, description: e.target.value } : item))
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#005F99]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BAGAN STRUKTUR KEPENGURUSAN DINAMIS */}
        {activeTab === 'STRUKTUR' && (
          <OrgChartStructureEditor
            nodes={orgChartNodes}
            onChange={handleOrgChartChange}
            onResetFromLiveStaff={handleResetOrgFromLiveStaff}
          />
        )}

        {/* TAB 3: PIMPINAN, KONTAK & INFORMASI UMUM */}
        {activeTab === 'KONTAK' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Nama Unit</label>
              <input
                type="text"
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Perguruan Tinggi</label>
              <input
                type="text"
                value={parentInstitution}
                onChange={(e) => setParentInstitution(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Tagline Lembaga</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Nama Pimpinan (Mudir)</label>
              <input
                type="text"
                value={leaderName}
                onChange={(e) => setLeaderName(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Jabatan Pimpinan</label>
              <input
                type="text"
                value={leaderTitle}
                onChange={(e) => setLeaderTitle(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">NIP Pimpinan</label>
              <input
                type="text"
                value={leaderNip}
                onChange={(e) => setLeaderNip(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">No. Kontak / Telepon Resmi</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Email Resmi</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Website Resmi</label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Alamat Sekretariat</label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Jam Layanan Administrasi</label>
              <input
                type="text"
                value={serviceHours}
                onChange={(e) => setServiceHours(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">Catatan Layanan Pengasuhan</label>
              <input
                type="text"
                value={serviceHoursNote}
                onChange={(e) => setServiceHoursNote(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
          </div>
        )}

        {/* TAB 4: JADWAL HARIAN MAHASANTRI */}
        {activeTab === 'JADWAL' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#1E293B]">Jadwal Pembinaan Harian (WITA)</p>
              <button
                type="button"
                onClick={() =>
                  setDailySchedule((prev) => [...prev, { timeWita: '', activity: '', location: '' }])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#005F99] rounded-md hover:bg-[#0075BA]"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Baris
              </button>
            </div>
            {dailySchedule.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-lg border border-slate-200"
              >
                <input
                  type="text"
                  placeholder="04:30 – 05:45 WITA"
                  value={row.timeWita}
                  onChange={(e) =>
                    setDailySchedule((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, timeWita: e.target.value } : item))
                    )
                  }
                  className="sm:col-span-3 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#005F99]"
                />
                <input
                  type="text"
                  placeholder="Agenda Pembinaan"
                  value={row.activity}
                  onChange={(e) =>
                    setDailySchedule((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, activity: e.target.value } : item))
                    )
                  }
                  className="sm:col-span-5 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#005F99]"
                />
                <input
                  type="text"
                  placeholder="Lokasi / Cakupan"
                  value={row.location}
                  onChange={(e) =>
                    setDailySchedule((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, location: e.target.value } : item))
                    )
                  }
                  className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#005F99]"
                />
                <div className="sm:col-span-1 flex justify-end">
                  {dailySchedule.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Hapus jadwal ${idx + 1}`}
                      onClick={() => setDailySchedule((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-rose-600 hover:bg-rose-100 rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold text-[#475569] bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#093F69] disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan Profil'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
