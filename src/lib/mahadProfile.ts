import type {
  Dormitory,
  Floor,
  InstitutionSettings,
  MahadGovernanceEntry,
  MahadGovernanceTier,
  MahadOrgLayout,
  MahadOrgLinkStyle,
  MahadOrgMember,
  MahadOrgNode,
  MahadOrgNodeKind,
  MahadProfileContent,
  MahadProfilePillar,
  MahadProfileScheduleItem,
  UserAccount,
} from '../types/simahad.ts';

export interface GovernanceMember {
  id: string;
  fullName: string;
  positionLabel: string;
  scopeLabel: string;
  tier: MahadGovernanceTier;
  gender?: 'PUTRA' | 'PUTRI';
  photoDataUrl?: string | null;
  sortOrder: number;
}

export interface PublicGovernanceDirectory {
  leaders: GovernanceMember[];
  mentorsPutra: GovernanceMember[];
  mentorsPutri: GovernanceMember[];
  floorLeadersPutra: GovernanceMember[];
  floorLeadersPutri: GovernanceMember[];
  operators: GovernanceMember[];
  isCustom?: boolean;
}

export type InstitutionalPillar = MahadProfilePillar;
export type DailyScheduleItem = MahadProfileScheduleItem;

export const GOVERNANCE_TIER_LABELS: Record<MahadGovernanceTier, string> = {
  MUDIR: 'Mudir / Kepala UPT. Ma’had',
  SEKRETARIS: 'Sekretaris UPT. Ma’had',
  KESEKRETARIATAN: 'Kesekretariatan & Administrator',
  PENGASUH_PUTRA: 'Pengasuh & Musyrif Ma’had Putra',
  PENGASUH_PUTRI: 'Pengasuh & Musyrifah Ma’had Putri',
  MUDABBIR_PUTRA: 'Mudabbir Ma’had Putra',
  MUDABBIRAH_PUTRI: 'Mudabbirah Ma’had Putri',
};

export const VALID_GOVERNANCE_TIERS: readonly MahadGovernanceTier[] = [
  'MUDIR',
  'SEKRETARIS',
  'KESEKRETARIATAN',
  'PENGASUH_PUTRA',
  'PENGASUH_PUTRI',
  'MUDABBIR_PUTRA',
  'MUDABBIRAH_PUTRI',
];

export const DEFAULT_MAHAD_OVERVIEW_HEADING = 'Kedudukan & Peran Strategis Ma’had Al-Jami’ah';

export const DEFAULT_MAHAD_OVERVIEW_PARAGRAPHS: readonly string[] = [
  'UPT. Ma’had Al-Jami’ah Universitas Islam Negeri Kendari merupakan unit pelaksana teknis yang menyelenggarakan pembinaan keagamaan, penguatan bahasa Arab dan Inggris, pendampingan akhlak, serta tata kelola kehidupan berasrama bagi mahasantri baru dan penerima beasiswa di lingkungan kampus.',
  'Program pembinaan berasrama dirancang untuk menjembatani integrasi antara keilmuan akademik di fakultas dengan kematangan spiritual, kemandirian sosial, serta tradisi keislaman yang moderat dan berwawasan kebangsaan.',
];

export const DEFAULT_MAHAD_SERVICE_HOURS = 'Senin – Jumat · 08:00 – 16:00 WITA';
export const DEFAULT_MAHAD_SERVICE_HOURS_NOTE =
  'Layanan pengasuhan & pendampingan asrama berjalan 24 jam melalui Mudabbir/Mudabbirah dan Musyrif/Musyrifah.';

export const MAHAD_VISION =
  'Menjadi pusat pembinaan karakter Islami, keilmuan Al-Qur’an, penguasaan bahasa asing, dan keteladanan akhlak karimah bagi mahasantri Universitas Islam Negeri Kendari.';

export const MAHAD_MISSIONS: readonly string[] = [
  'Menyelenggarakan pembinaan keagamaan yang terstruktur meliputi tahsin, tahfidz Al-Qur’an, kajian kitab, serta pembiasaan ibadah berjamaah.',
  'Membangun lingkungan berasrama yang aman, tertib, inklusif, dan kondusif bagi pengembangan akademik maupun nonakademik mahasantri Ma’had Putra dan Ma’had Putri.',
  'Mengembangkan kompetensi bahasa Arab dan bahasa Inggris sebagai bekal komunikasi ilmiah dan daya saing lulusan UIN Kendari.',
  'Menjalankan tata kelola pengasuhan, perizinan, kedisiplinan, dan evaluasi akhir pembinaan secara transparan, akuntabel, dan terdokumentasi secara digital.',
];

export const MAHAD_COACHING_PILLARS: readonly InstitutionalPillar[] = [
  {
    index: '01.',
    title: 'Tahfidz & Tahsin Al-Qur’an',
    description:
      'Setoran hafalan terukur berbasis mushaf 30 juz, perbaikan bacaan (tahsin), dan evaluasi kefasihan bersama Musyrif/Musyrifah.',
  },
  {
    index: '02.',
    title: 'Halaqah & Kajian Kitab',
    description:
      'Pembinaan akhlak, fikih ibadah, serta pemahaman keislaman moderat melalui halaqah rutin dan kajian kitab bersama Pengasuh.',
  },
  {
    index: '03.',
    title: 'Program Bahasa Arab & Inggris',
    description:
      'Peningkatan penguasaan mufradat harian, muhadatsah, dan praktik kebahasaan terpadu di lingkungan asrama.',
  },
  {
    index: '04.',
    title: 'Ibadah Berjamaah & Mutaba’ah',
    description:
      'Pembiasaan salat wajib berjamaah, tilawah harian, kultum pagi, serta pendampingan kedisiplinan ibadah mahasantri.',
  },
  {
    index: '05.',
    title: 'Pengasuhan & Kehidupan Berasrama',
    description:
      'Pendampingan harian oleh Mudabbir/Mudabbirah pada tiap lantai dan Musyrif/Musyrifah untuk membentuk kemandirian dan ukhuwah.',
  },
  {
    index: '06.',
    title: 'Ujian Akhir & Kelulusan Ma’had',
    description:
      'Evaluasi akhir pembinaan terpadu sebagai tolok ukur kelulusan program pembinaan serta penerbitan Kartu Hasil Evaluasi Akhir resmi.',
  },
];

export const MAHAD_DAILY_SCHEDULE: readonly DailyScheduleItem[] = [
  {
    timeWita: '04:30 – 05:45 WITA',
    activity: 'Salat Subuh Berjamaah, Kultum Pagi & Pemberian Mufradat',
    location: 'Masjid Baitul Hikmah & Aula Asrama',
  },
  {
    timeWita: '06:00 – 07:00 WITA',
    activity: 'Kebersihan Kamar, Lingkungan Asrama & Persiapan Perkuliahan',
    location: 'Ma’had Putra & Ma’had Putri',
  },
  {
    timeWita: '18:00 – 19:30 WITA',
    activity: 'Salat Maghrib Berjamaah, Halaqah Tahsin & Setoran Tahfidz',
    location: 'Masjid Baitul Hikmah & Ruang Halaqah',
  },
  {
    timeWita: '19:30 – 21:15 WITA',
    activity: 'Salat Isya Berjamaah, Kajian Kitab / Pembinaan Bahasa',
    location: 'Masjid & Ruang Pembinaan Lantai',
  },
  {
    timeWita: '22:00 WITA',
    activity: 'Batas Jam Malam Asrama & Pengecekan Kehadiran Kamar',
    location: 'Seluruh Lantai Ma’had Putra & Putri',
  },
];

export function resolveMahadProfileContent(
  institution?: Pick<InstitutionSettings, 'mahadProfile'> | null
): MahadProfileContent {
  const custom = institution?.mahadProfile;
  return {
    overviewHeading:
      custom?.overviewHeading && custom.overviewHeading.trim().length > 0
        ? custom.overviewHeading.trim()
        : DEFAULT_MAHAD_OVERVIEW_HEADING,
    overviewParagraphs:
      Array.isArray(custom?.overviewParagraphs) && custom.overviewParagraphs.length > 0
        ? custom.overviewParagraphs
        : [...DEFAULT_MAHAD_OVERVIEW_PARAGRAPHS],
    vision: custom?.vision && custom.vision.trim().length > 0 ? custom.vision.trim() : MAHAD_VISION,
    missions:
      Array.isArray(custom?.missions) && custom.missions.length > 0
        ? custom.missions
        : [...MAHAD_MISSIONS],
    coachingPillars:
      Array.isArray(custom?.coachingPillars) && custom.coachingPillars.length > 0
        ? custom.coachingPillars
        : MAHAD_COACHING_PILLARS.map((p) => ({ ...p })),
    dailySchedule:
      Array.isArray(custom?.dailySchedule) && custom.dailySchedule.length > 0
        ? custom.dailySchedule
        : MAHAD_DAILY_SCHEDULE.map((s) => ({ ...s })),
    serviceHours:
      custom?.serviceHours && custom.serviceHours.trim().length > 0
        ? custom.serviceHours.trim()
        : DEFAULT_MAHAD_SERVICE_HOURS,
    serviceHoursNote:
      custom?.serviceHoursNote && custom.serviceHoursNote.trim().length > 0
        ? custom.serviceHoursNote.trim()
        : DEFAULT_MAHAD_SERVICE_HOURS_NOTE,
    useCustomGovernance: Boolean(custom?.useCustomGovernance),
    customGovernance: Array.isArray(custom?.customGovernance) ? custom.customGovernance : [],
    orgChartNodes:
      Array.isArray(custom?.orgChartNodes) && custom.orgChartNodes.length > 0
        ? sanitizeOrgChartNodes(custom.orgChartNodes)
        : undefined,
    updatedAt: custom?.updatedAt,
    updatedBy: custom?.updatedBy,
  };
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

/**
 * Sanitizes and validates an Admin/Super Admin profile edit payload safely (zero raw HTML, bounded lengths).
 */
export function sanitizeMahadProfilePayload(
  raw: Partial<MahadProfileContent> | null | undefined,
  actorName: string,
  nowIso = new Date().toISOString()
): MahadProfileContent {
  const input = raw ?? {};
  const overviewHeading = cleanText(input.overviewHeading, 180) || DEFAULT_MAHAD_OVERVIEW_HEADING;
  const overviewParagraphs = Array.isArray(input.overviewParagraphs)
    ? input.overviewParagraphs
        .map((p) => cleanText(p, 1200))
        .filter((p) => p.length > 0)
        .slice(0, 6)
    : [...DEFAULT_MAHAD_OVERVIEW_PARAGRAPHS];
  const vision = cleanText(input.vision, 800) || MAHAD_VISION;
  const missions = Array.isArray(input.missions)
    ? input.missions
        .map((m) => cleanText(m, 500))
        .filter((m) => m.length > 0)
        .slice(0, 12)
    : [...MAHAD_MISSIONS];
  const coachingPillars: MahadProfilePillar[] = Array.isArray(input.coachingPillars)
    ? input.coachingPillars
        .map((p, idx) => ({
          index: cleanText(p?.index, 10) || `${String(idx + 1).padStart(2, '0')}.`,
          title: cleanText(p?.title, 120),
          description: cleanText(p?.description, 450),
        }))
        .filter((p) => p.title.length > 0)
        .slice(0, 12)
    : MAHAD_COACHING_PILLARS.map((p) => ({ ...p }));
  const dailySchedule: MahadProfileScheduleItem[] = Array.isArray(input.dailySchedule)
    ? input.dailySchedule
        .map((item) => ({
          timeWita: cleanText(item?.timeWita, 60),
          activity: cleanText(item?.activity, 200),
          location: cleanText(item?.location, 150),
        }))
        .filter((item) => item.timeWita.length > 0 && item.activity.length > 0)
        .slice(0, 16)
    : MAHAD_DAILY_SCHEDULE.map((s) => ({ ...s }));
  const serviceHours = cleanText(input.serviceHours, 160) || DEFAULT_MAHAD_SERVICE_HOURS;
  const serviceHoursNote = cleanText(input.serviceHoursNote, 320) || DEFAULT_MAHAD_SERVICE_HOURS_NOTE;
  const useCustomGovernance = Boolean(input.useCustomGovernance);
  const customGovernance: MahadGovernanceEntry[] = Array.isArray(input.customGovernance)
    ? input.customGovernance
        .map((entry, idx) => {
          const tier = VALID_GOVERNANCE_TIERS.includes(entry?.tier as MahadGovernanceTier)
            ? (entry.tier as MahadGovernanceTier)
            : 'KESEKRETARIATAN';
          return {
            id: cleanText(entry?.id, 64) || `gov_${idx + 1}`,
            fullName: cleanText(entry?.fullName, 150),
            positionLabel: cleanText(entry?.positionLabel, 120),
            scopeLabel: cleanText(entry?.scopeLabel, 150),
            tier,
          };
        })
        .filter((e) => e.fullName.length > 0)
        .slice(0, 80)
    : [];

  const orgChartNodes =
    Array.isArray(input.orgChartNodes) && input.orgChartNodes.length > 0
      ? sanitizeOrgChartNodes(input.orgChartNodes)
      : undefined;

  return {
    overviewHeading,
    overviewParagraphs: overviewParagraphs.length > 0 ? overviewParagraphs : [...DEFAULT_MAHAD_OVERVIEW_PARAGRAPHS],
    vision,
    missions: missions.length > 0 ? missions : [...MAHAD_MISSIONS],
    coachingPillars: coachingPillars.length > 0 ? coachingPillars : MAHAD_COACHING_PILLARS.map((p) => ({ ...p })),
    dailySchedule: dailySchedule.length > 0 ? dailySchedule : MAHAD_DAILY_SCHEDULE.map((s) => ({ ...s })),
    serviceHours,
    serviceHoursNote,
    useCustomGovernance,
    customGovernance,
    ...(orgChartNodes && orgChartNodes.length > 0 ? { orgChartNodes } : {}),
    updatedAt: nowIso,
    updatedBy: cleanText(actorName, 150) || 'Administrator',
  };
}

export function governanceDirectoryToEntries(dir: PublicGovernanceDirectory): MahadGovernanceEntry[] {
  const entries: MahadGovernanceEntry[] = [];
  for (const m of dir.leaders) {
    entries.push({
      id: m.id,
      fullName: m.fullName,
      positionLabel: m.positionLabel,
      scopeLabel: m.scopeLabel,
      tier: m.tier === 'SEKRETARIS' ? 'SEKRETARIS' : 'MUDIR',
    });
  }
  for (const m of dir.operators) {
    entries.push({
      id: m.id,
      fullName: m.fullName,
      positionLabel: m.positionLabel,
      scopeLabel: m.scopeLabel,
      tier: 'KESEKRETARIATAN',
    });
  }
  for (const m of dir.mentorsPutra) {
    entries.push({
      id: m.id,
      fullName: m.fullName,
      positionLabel: m.positionLabel,
      scopeLabel: m.scopeLabel,
      tier: 'PENGASUH_PUTRA',
    });
  }
  for (const m of dir.mentorsPutri) {
    entries.push({
      id: m.id,
      fullName: m.fullName,
      positionLabel: m.positionLabel,
      scopeLabel: m.scopeLabel,
      tier: 'PENGASUH_PUTRI',
    });
  }
  for (const m of dir.floorLeadersPutra) {
    entries.push({
      id: m.id,
      fullName: m.fullName,
      positionLabel: m.positionLabel,
      scopeLabel: m.scopeLabel,
      tier: 'MUDABBIR_PUTRA',
    });
  }
  for (const m of dir.floorLeadersPutri) {
    entries.push({
      id: m.id,
      fullName: m.fullName,
      positionLabel: m.positionLabel,
      scopeLabel: m.scopeLabel,
      tier: 'MUDABBIRAH_PUTRI',
    });
  }
  return entries;
}

function buildDirectoryFromCustomEntries(
  entries: MahadGovernanceEntry[],
  unitName: string
): PublicGovernanceDirectory {
  const leaders: GovernanceMember[] = [];
  const operators: GovernanceMember[] = [];
  const mentorsPutra: GovernanceMember[] = [];
  const mentorsPutri: GovernanceMember[] = [];
  const floorLeadersPutra: GovernanceMember[] = [];
  const floorLeadersPutri: GovernanceMember[] = [];

  entries.forEach((entry, idx) => {
    const base = {
      id: entry.id || `custom_gov_${idx + 1}`,
      fullName: entry.fullName,
      positionLabel: entry.positionLabel || GOVERNANCE_TIER_LABELS[entry.tier],
      scopeLabel: entry.scopeLabel || unitName || 'UPT. Ma’had Al-Jami’ah',
      tier: entry.tier,
      sortOrder: idx + 1,
    };
    switch (entry.tier) {
      case 'MUDIR':
        leaders.push({ ...base, sortOrder: idx + 1 });
        break;
      case 'SEKRETARIS':
        leaders.push({ ...base, sortOrder: 100 + idx });
        break;
      case 'KESEKRETARIATAN':
        operators.push(base);
        break;
      case 'PENGASUH_PUTRA':
        mentorsPutra.push({ ...base, gender: 'PUTRA' });
        break;
      case 'PENGASUH_PUTRI':
        mentorsPutri.push({ ...base, gender: 'PUTRI' });
        break;
      case 'MUDABBIR_PUTRA':
        floorLeadersPutra.push({ ...base, gender: 'PUTRA' });
        break;
      case 'MUDABBIRAH_PUTRI':
        floorLeadersPutri.push({ ...base, gender: 'PUTRI' });
        break;
    }
  });

  leaders.sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    leaders,
    operators,
    mentorsPutra,
    mentorsPutri,
    floorLeadersPutra,
    floorLeadersPutri,
    isCustom: true,
  };
}

function isMudirAccount(user: UserAccount): boolean {
  if (user.staffCategory === 'MUDIR') return true;
  if (user.role !== 'PIMPINAN') return false;
  const label = (user.roleLabel || '').toLowerCase();
  return label.includes('mudir') || label.includes('kepala');
}

function isSekretarisAccount(user: UserAccount): boolean {
  if (user.staffCategory === 'SEKRETARIS') return true;
  if (user.role !== 'PIMPINAN') return false;
  const label = (user.roleLabel || '').toLowerCase();
  return label.includes('sekretaris');
}

function resolveDormitoryCategory(
  user: UserAccount,
  dormMap: Map<string, Dormitory>,
  floorMap: Map<string, Floor>
): 'PUTRA' | 'PUTRI' {
  if (user.scopeFloorId) {
    const fl = floorMap.get(user.scopeFloorId);
    if (fl) {
      const dm = dormMap.get(fl.dormitoryId);
      if (dm) return dm.category;
    }
  }
  if (user.scopeDormitoryId) {
    const dm = dormMap.get(user.scopeDormitoryId);
    if (dm) return dm.category;
  }
  if (user.staffCategory === 'MUSYRIFAH' || user.staffCategory === 'MUDABBIRAH') return 'PUTRI';
  if (user.staffCategory === 'MUSYRIF' || user.staffCategory === 'MUDABBIR') return 'PUTRA';
  return user.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA';
}

/**
 * Builds a public-safe organizational directory (zero PII: no email, phone, NIK, NIP, or credentials)
 * from Admin-customized org chart entries (when enabled) or automatically from live SIMA'HAD staff accounts.
 */
export function buildPublicGovernanceDirectory(
  institution: Pick<InstitutionSettings, 'leaderName' | 'leaderTitle' | 'unitName' | 'mahadProfile'>,
  users: UserAccount[] = [],
  dormitories: Dormitory[] = [],
  floors: Floor[] = []
): PublicGovernanceDirectory {
  if (
    institution.mahadProfile?.useCustomGovernance &&
    Array.isArray(institution.mahadProfile.customGovernance) &&
    institution.mahadProfile.customGovernance.length > 0
  ) {
    return buildDirectoryFromCustomEntries(
      institution.mahadProfile.customGovernance,
      institution.unitName || 'UPT. Ma’had Al-Jami’ah'
    );
  }

  const dormMap = new Map(dormitories.map((d) => [d.id, d]));
  const floorMap = new Map(floors.map((f) => [f.id, f]));

  const activeStaff = users.filter(
    (u) =>
      u.status === 'ACTIVE' &&
      u.role !== 'MAHASANTRI' &&
      u.role !== 'ALUMNI' &&
      u.role !== 'SUPER_ADMIN'
  );

  // 1. Pimpinan (Mudir first, then Sekretaris, then other Pimpinan)
  const leaders: GovernanceMember[] = [];
  const leadershipUsers = activeStaff.filter((u) => u.role === 'PIMPINAN');
  const mudirUser = leadershipUsers.find(isMudirAccount);

  // If admin updated institution.leaderName away from demo seed while mudirUser is still synthetic demo usr_pimpinan_1,
  // prioritize the authoritative institution.leaderName so edits take effect immediately.
  const instLeaderName = (institution.leaderName || '').trim();
  const isSyntheticMudirOverridden =
    Boolean(mudirUser) &&
    mudirUser!.id === 'usr_pimpinan_1' &&
    instLeaderName.length > 0 &&
    instLeaderName !== mudirUser!.fullName;

  if (mudirUser && !isSyntheticMudirOverridden) {
    leaders.push({
      id: mudirUser.id,
      fullName: mudirUser.fullName,
      positionLabel: mudirUser.roleLabel || institution.leaderTitle || 'Kepala UPT. Ma’had Al-Jami’ah',
      scopeLabel: institution.unitName || 'UPT. Ma’had Al-Jami’ah',
      tier: 'MUDIR',
      gender: mudirUser.gender,
      photoDataUrl: sanitizeOrgPhotoDataUrl(mudirUser.photoDataUrl),
      sortOrder: 1,
    });
  } else if (instLeaderName) {
    leaders.push({
      id: 'inst_leader_primary',
      fullName: instLeaderName,
      positionLabel: institution.leaderTitle || 'Kepala UPT. Ma’had Al-Jami’ah',
      scopeLabel: institution.unitName || 'UPT. Ma’had Al-Jami’ah',
      tier: 'MUDIR',
      photoDataUrl: null,
      sortOrder: 1,
    });
  }

  for (const u of leadershipUsers) {
    if (mudirUser && u.id === mudirUser.id) continue;
    const isSek = isSekretarisAccount(u);
    leaders.push({
      id: u.id,
      fullName: u.fullName,
      positionLabel: u.roleLabel || (isSek ? 'Sekretaris' : 'Pimpinan UPT. Ma’had'),
      scopeLabel: institution.unitName || 'UPT. Ma’had Al-Jami’ah',
      tier: isSek ? 'SEKRETARIS' : 'MUDIR',
      gender: u.gender,
      photoDataUrl: sanitizeOrgPhotoDataUrl(u.photoDataUrl),
      sortOrder: isSek ? 2 : 3,
    });
  }
  leaders.sort((a, b) => a.sortOrder - b.sortOrder || a.fullName.localeCompare(b.fullName, 'id'));

  // 2. Pengasuh (Murabbi/Murabbiyah) & Musyrif/Musyrifah (split Putra / Putri)
  const mentorsPutra: GovernanceMember[] = [];
  const mentorsPutri: GovernanceMember[] = [];
  for (const u of activeStaff.filter((x) => x.role === 'PENGASUH')) {
    const category = resolveDormitoryCategory(u, dormMap, floorMap);
    const dorm = u.scopeDormitoryId ? dormMap.get(u.scopeDormitoryId) : undefined;
    const scopeLabel = dorm?.name || (category === 'PUTRI' ? 'Ma’had Putri' : 'Ma’had Putra');
    const roleLower = (u.roleLabel || '').toLowerCase();
    const isPengasuhUtama =
      u.staffCategory === 'PENGASUH' ||
      roleLower.includes('pengasuh') ||
      roleLower.includes('murabbi');
    const member: GovernanceMember = {
      id: u.id,
      fullName: u.fullName,
      positionLabel: u.roleLabel || (category === 'PUTRI' ? 'Musyrifah' : 'Musyrif'),
      scopeLabel,
      tier: category === 'PUTRI' ? 'PENGASUH_PUTRI' : 'PENGASUH_PUTRA',
      gender: category,
      photoDataUrl: sanitizeOrgPhotoDataUrl(u.photoDataUrl),
      sortOrder: isPengasuhUtama ? 1 : 2,
    };
    if (category === 'PUTRI') mentorsPutri.push(member);
    else mentorsPutra.push(member);
  }
  mentorsPutra.sort((a, b) => a.sortOrder - b.sortOrder || a.fullName.localeCompare(b.fullName, 'id'));
  mentorsPutri.sort((a, b) => a.sortOrder - b.sortOrder || a.fullName.localeCompare(b.fullName, 'id'));

  // 3. Mudabbir & Mudabbirah per Lantai
  const floorLeadersPutra: GovernanceMember[] = [];
  const floorLeadersPutri: GovernanceMember[] = [];
  for (const u of activeStaff.filter((x) => x.role === 'MUDABBIR')) {
    const category = resolveDormitoryCategory(u, dormMap, floorMap);
    const fl = u.scopeFloorId ? floorMap.get(u.scopeFloorId) : undefined;
    const dm = fl ? dormMap.get(fl.dormitoryId) : u.scopeDormitoryId ? dormMap.get(u.scopeDormitoryId) : undefined;
    const scopeLabel = fl
      ? `${fl.name}${dm ? ` · ${dm.name}` : ''}`
      : dm?.name || (category === 'PUTRI' ? 'Ma’had Putri' : 'Ma’had Putra');
    const member: GovernanceMember = {
      id: u.id,
      fullName: u.fullName,
      positionLabel: u.roleLabel || (category === 'PUTRI' ? 'Mudabbirah' : 'Mudabbir'),
      scopeLabel,
      tier: category === 'PUTRI' ? 'MUDABBIRAH_PUTRI' : 'MUDABBIR_PUTRA',
      gender: category,
      photoDataUrl: null,
      sortOrder: fl?.floorNumber ?? 99,
    };
    if (category === 'PUTRI') floorLeadersPutri.push(member);
    else floorLeadersPutra.push(member);
  }
  floorLeadersPutra.sort((a, b) => a.sortOrder - b.sortOrder || a.fullName.localeCompare(b.fullName, 'id'));
  floorLeadersPutri.sort((a, b) => a.sortOrder - b.sortOrder || a.fullName.localeCompare(b.fullName, 'id'));

  // 4. Kesekretariatan / Administrator Operator
  const operators: GovernanceMember[] = activeStaff
    .filter((x) => x.role === 'ADMIN_OPERATOR')
    .map((u) => ({
      id: u.id,
      fullName: u.fullName,
      positionLabel: u.roleLabel || 'Staf Administrasi & Operator Ma’had',
      scopeLabel: 'Sekretariat UPT. Ma’had Al-Jami’ah',
      tier: 'KESEKRETARIATAN' as const,
      gender: u.gender,
      photoDataUrl: sanitizeOrgPhotoDataUrl(u.photoDataUrl),
      sortOrder: 1,
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));

  return {
    leaders,
    mentorsPutra,
    mentorsPutri,
    floorLeadersPutra,
    floorLeadersPutri,
    operators,
    isCustom: false,
  };
}

// =============================================================================
// DYNAMIC HIERARCHICAL ORGANIZATIONAL CHART ENGINE
// =============================================================================

export const ORG_NODE_KIND_LABELS: Record<MahadOrgNodeKind, string> = {
  OFFICIAL_SK: 'Jabatan Resmi (SK Rektor)',
  SUPPORT_NON_SK: 'Unsur Pendukung (Non-SK Rektor)',
  COACHING_OBJECT: 'Objek Pembinaan (Dasar Bagan)',
};

export const ORG_LINK_STYLE_LABELS: Record<MahadOrgLinkStyle, string> = {
  COMMAND: 'Garis Komando (Tegas)',
  COORDINATION: 'Garis Koordinasi (Putus-Putus)',
};

export const ORG_LAYOUT_LABELS: Record<MahadOrgLayout, string> = {
  STANDARD: 'Kotak Tunggal',
  SIDE_ASSISTANT: 'Pendamping Samping (Sisi Kanan Atasan)',
  GROUP_ROW: 'Baris Sejajar (Contoh: Murabbi / Murabbiyah)',
  GROUP_GRID: 'Grid 3 Kolom (Contoh: Musyrif / Musyrifah)',
};

export interface OrgChartTreeNode {
  node: MahadOrgNode;
  depth: number;
  sideAssistants: OrgChartTreeNode[];
  children: OrgChartTreeNode[];
}

export interface BuiltOrgChart {
  roots: OrgChartTreeNode[];
  bottomObjects: MahadOrgNode[];
  flatHierarchy: Array<{ node: MahadOrgNode; depth: number }>;
}

const VALID_ORG_NODE_KINDS: readonly MahadOrgNodeKind[] = [
  'OFFICIAL_SK',
  'SUPPORT_NON_SK',
  'COACHING_OBJECT',
];

const VALID_ORG_LINK_STYLES: readonly MahadOrgLinkStyle[] = ['COMMAND', 'COORDINATION'];
const VALID_ORG_LAYOUTS: readonly MahadOrgLayout[] = [
  'STANDARD',
  'SIDE_ASSISTANT',
  'GROUP_ROW',
  'GROUP_GRID',
];

const SAFE_ORG_PHOTO_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

export function sanitizeOrgPhotoDataUrl(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 160000) return null;
  return SAFE_ORG_PHOTO_REGEX.test(trimmed) ? trimmed : null;
}

function parseLegacyHolder(entry: string, fallbackRole: string, idx: number): MahadOrgMember {
  const dashIdx = entry.indexOf('—');
  if (dashIdx === -1) {
    return {
      id: `mem_${idx + 1}`,
      name: entry.trim(),
      roleTitle: fallbackRole,
      photoDataUrl: null,
    };
  }
  return {
    id: `mem_${idx + 1}`,
    name: entry.slice(0, dashIdx).trim(),
    roleTitle: entry.slice(dashIdx + 1).trim() || fallbackRole,
    photoDataUrl: null,
  };
}

export function resolveNodeMembers(node: MahadOrgNode): MahadOrgMember[] {
  if (Array.isArray(node.members) && node.members.length > 0) {
    return node.members;
  }
  if (Array.isArray(node.holders) && node.holders.length > 0) {
    return node.holders.map((h, idx) => parseLegacyHolder(h, node.title, idx));
  }
  return [];
}

export function sanitizeOrgChartNodes(rawNodes: unknown): MahadOrgNode[] {
  if (!Array.isArray(rawNodes)) return [];
  const seenIds = new Set<string>();
  const cleaned: MahadOrgNode[] = [];

  rawNodes.slice(0, 60).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const raw = item as Partial<MahadOrgNode>;
    const title = cleanText(raw.title, 140);
    if (!title) return;

    let id = cleanText(raw.id, 64) || `org_node_${idx + 1}`;
    while (seenIds.has(id)) {
      id = `${id}_${idx + 1}`;
    }
    seenIds.add(id);

    const nodeKind: MahadOrgNodeKind = VALID_ORG_NODE_KINDS.includes(raw.nodeKind as MahadOrgNodeKind)
      ? (raw.nodeKind as MahadOrgNodeKind)
      : 'OFFICIAL_SK';

    const defaultLink: MahadOrgLinkStyle = nodeKind === 'OFFICIAL_SK' ? 'COMMAND' : 'COORDINATION';
    const linkStyle: MahadOrgLinkStyle = VALID_ORG_LINK_STYLES.includes(raw.linkStyle as MahadOrgLinkStyle)
      ? (raw.linkStyle as MahadOrgLinkStyle)
      : defaultLink;

    const layout: MahadOrgLayout = VALID_ORG_LAYOUTS.includes(raw.layout as MahadOrgLayout)
      ? (raw.layout as MahadOrgLayout)
      : 'STANDARD';

    const showHolderNames =
      nodeKind === 'COACHING_OBJECT'
        ? false
        : typeof raw.showHolderNames === 'boolean'
          ? raw.showHolderNames
          : nodeKind === 'OFFICIAL_SK';

    let members: MahadOrgMember[] = [];
    if (showHolderNames) {
      if (Array.isArray(raw.members) && raw.members.length > 0) {
        members = raw.members
          .map((m, mIdx) => ({
            id: cleanText(m?.id, 64) || `${id}_m${mIdx + 1}`,
            name: cleanText(m?.name, 150),
            roleTitle: cleanText(m?.roleTitle, 120) || title,
            photoDataUrl: sanitizeOrgPhotoDataUrl(m?.photoDataUrl),
          }))
          .filter((m) => m.name.length > 0)
          .slice(0, 40);
      } else if (Array.isArray(raw.holders) && raw.holders.length > 0) {
        members = raw.holders
          .map((h) => cleanText(h, 150))
          .filter((h) => h.length > 0)
          .slice(0, 40)
          .map((h, mIdx) => parseLegacyHolder(h, title, mIdx));
      }
    }

    const holders = members.map((m) =>
      m.roleTitle && m.roleTitle !== title ? `${m.name} — ${m.roleTitle}` : m.name
    );

    const parentIdRaw = raw.parentId === null || raw.parentId === '' ? null : cleanText(raw.parentId, 64) || null;
    const parentId = nodeKind === 'COACHING_OBJECT' || parentIdRaw === id ? null : parentIdRaw;

    cleaned.push({
      id,
      parentId,
      title,
      subtitle: cleanText(raw.subtitle, 220),
      nodeKind,
      linkStyle,
      layout: nodeKind === 'COACHING_OBJECT' ? 'STANDARD' : layout,
      showHolderNames,
      holders,
      members,
      order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : idx + 1,
    });
  });

  // Clear parentIds referencing non-existent nodes or COACHING_OBJECT nodes
  const validParents = new Set(cleaned.filter((n) => n.nodeKind !== 'COACHING_OBJECT').map((n) => n.id));
  return cleaned.map((node) => ({
    ...node,
    parentId: node.parentId && validParents.has(node.parentId) ? node.parentId : null,
  }));
}

function isMurabbiMember(member: GovernanceMember): boolean {
  const lower = (member.positionLabel || '').toLowerCase();
  if (lower.includes('murabbi') || lower.includes('pengasuh')) return true;
  if (lower.includes('musyrif')) return false;
  return member.sortOrder === 1;
}

export function buildOfficialLockedOrgChartNodes(
  unitName = 'UPT. Ma’had Al-Jami’ah'
): MahadOrgNode[] {
  const mudirTitle = `Kepala ${unitName}`;
  const murabbiMembers: MahadOrgMember[] = [
    { id: 'murabbi_usr_pengasuh_1', name: "Masyhuri Rifa'i, M.Ag.", roleTitle: 'Murabbi', photoDataUrl: null },
    { id: 'murabbi_usr_pengasuh_3', name: 'Nina Ayunia Salbiyah, M.Pd.', roleTitle: 'Murabbiyah', photoDataUrl: null },
    { id: 'murabbi_locked_3', name: 'Hastuti Hardiana Putri, M.Ag.', roleTitle: 'Murabbiyah', photoDataUrl: null },
  ];
  const musyrifMembers: MahadOrgMember[] = [
    { id: 'musyrif_usr_pengasuh_2', name: 'Abid Muhaimin, M.Ag.', roleTitle: 'Musyrif', photoDataUrl: null },
    { id: 'musyrif_locked_2', name: 'Muhammad Susen Latujajuli, S.Pd.', roleTitle: 'Musyrif', photoDataUrl: null },
    { id: 'musyrif_locked_3', name: 'Rafli Rahman, S.Ag.', roleTitle: 'Musyrif', photoDataUrl: null },
    { id: 'musyrif_usr_pengasuh_4', name: 'Rizka Khusnul Khotimah, S.Pd.', roleTitle: 'Musyrifah', photoDataUrl: null },
    { id: 'musyrif_locked_5', name: 'Bariya Zuhratum Marasa, S.E.', roleTitle: 'Musyrifah', photoDataUrl: null },
    { id: 'musyrif_locked_6', name: 'Zunnuraini, S.Pd.', roleTitle: 'Musyrifah', photoDataUrl: null },
    { id: 'musyrif_locked_7', name: 'Nur Ilmi Amaliah Putri Utami, S.Pd.', roleTitle: 'Musyrifah', photoDataUrl: null },
    { id: 'musyrif_locked_8', name: 'Nurul Qalby, S.Pd.', roleTitle: 'Musyrifah', photoDataUrl: null },
  ];

  return [
    {
      id: 'node_rektor',
      parentId: null,
      title: 'Rektor UIN Kendari',
      subtitle: '',
      nodeKind: 'OFFICIAL_SK',
      linkStyle: 'COMMAND',
      layout: 'STANDARD',
      showHolderNames: true,
      holders: ['Prof. Dr. Husain Insawan, M.Ag.'],
      members: [
        {
          id: 'm_rektor_1',
          name: 'Prof. Dr. Husain Insawan, M.Ag.',
          roleTitle: 'Rektor UIN Kendari',
          photoDataUrl: null,
        },
      ],
      order: 1,
    },
    {
      id: 'node_warek3',
      parentId: 'node_rektor',
      title: 'Wakil Rektor III',
      subtitle: '',
      nodeKind: 'OFFICIAL_SK',
      linkStyle: 'COMMAND',
      layout: 'STANDARD',
      showHolderNames: true,
      holders: ['Dr. Sitti Fauziah M, S.Pd.I., M.Pd.'],
      members: [
        {
          id: 'm_warek3_1',
          name: 'Dr. Sitti Fauziah M, S.Pd.I., M.Pd.',
          roleTitle: 'Wakil Rektor III',
          photoDataUrl: null,
        },
      ],
      order: 1,
    },
    {
      id: 'node_mudir',
      parentId: 'node_warek3',
      title: mudirTitle,
      subtitle: '',
      nodeKind: 'OFFICIAL_SK',
      linkStyle: 'COMMAND',
      layout: 'STANDARD',
      showHolderNames: true,
      holders: ['Dr. H. Danial, Lc., M.Th.I.'],
      members: [
        {
          id: 'mudir_inst_leader_primary',
          name: 'Dr. H. Danial, Lc., M.Th.I.',
          roleTitle: mudirTitle,
          photoDataUrl: null,
        },
      ],
      order: 1,
    },
    {
      id: 'node_sekretaris',
      parentId: 'node_mudir',
      title: 'Sekretaris',
      subtitle: '',
      nodeKind: 'OFFICIAL_SK',
      linkStyle: 'COMMAND',
      layout: 'SIDE_ASSISTANT',
      showHolderNames: true,
      holders: ['Dr. Abdul Gaffar, M.Th.I.'],
      members: [
        {
          id: 'sek_usr_pimpinan_2',
          name: 'Dr. Abdul Gaffar, M.Th.I.',
          roleTitle: 'Sekretaris',
          photoDataUrl: null,
        },
      ],
      order: 1,
    },
    {
      id: 'node_murabbi',
      parentId: 'node_mudir',
      title: 'Murabbi & Murabbiyah',
      subtitle: '',
      nodeKind: 'OFFICIAL_SK',
      linkStyle: 'COMMAND',
      layout: 'GROUP_ROW',
      showHolderNames: true,
      holders: murabbiMembers.map((m) => `${m.name} — ${m.roleTitle}`),
      members: murabbiMembers,
      order: 2,
    },
    {
      id: 'node_musyrif',
      parentId: 'node_murabbi',
      title: 'Musyrif & Musyrifah',
      subtitle: '',
      nodeKind: 'OFFICIAL_SK',
      linkStyle: 'COMMAND',
      layout: 'GROUP_GRID',
      showHolderNames: true,
      holders: musyrifMembers.map((m) => `${m.name} — ${m.roleTitle}`),
      members: musyrifMembers,
      order: 1,
    },
    {
      id: 'node_mudabbir',
      parentId: 'node_musyrif',
      title: 'Mudabbir / Mudabbirah',
      subtitle: '',
      nodeKind: 'SUPPORT_NON_SK',
      linkStyle: 'COORDINATION',
      layout: 'STANDARD',
      showHolderNames: false,
      holders: [],
      members: [],
      order: 1,
    },
    {
      id: 'node_mahasantri',
      parentId: null,
      title: 'Mahasantri / Mahasantriwati',
      subtitle: 'Objek Pembinaan',
      nodeKind: 'COACHING_OBJECT',
      linkStyle: 'COORDINATION',
      layout: 'STANDARD',
      showHolderNames: false,
      holders: [],
      members: [],
      order: 99,
    },
  ];
}

export function createDefaultLockedMahadProfile(
  unitName = 'UPT. Ma’had Al-Jami’ah'
): MahadProfileContent {
  return {
    overviewHeading: DEFAULT_MAHAD_OVERVIEW_HEADING,
    overviewParagraphs: [...DEFAULT_MAHAD_OVERVIEW_PARAGRAPHS],
    vision: MAHAD_VISION,
    missions: [...MAHAD_MISSIONS],
    coachingPillars: MAHAD_COACHING_PILLARS.map((p) => ({ ...p })),
    dailySchedule: MAHAD_DAILY_SCHEDULE.map((s) => ({ ...s })),
    serviceHours: DEFAULT_MAHAD_SERVICE_HOURS,
    serviceHoursNote: DEFAULT_MAHAD_SERVICE_HOURS_NOTE,
    useCustomGovernance: false,
    customGovernance: [],
    orgChartNodes: buildOfficialLockedOrgChartNodes(unitName),
    updatedAt: '1970-01-01T00:00:00.000Z',
    updatedBy: 'Struktur Resmi UPT. Ma’had Al-Jami’ah UIN Kendari',
  };
}

/**
 * Builds the default UPT. Ma'had Al-Jami'ah UIN Kendari organizational chart matching the official hierarchy:
 * Rektor UIN Kendari -> Wakil Rektor III -> Kepala UPT. Ma'had Al-Jami'ah (+ side Sekretaris)
 * -> Murabbi / Murabbiyah row -> Musyrif / Musyrifah 3-column grid
 * -> Mudabbir / Mudabbirah (Non-SK Rektor, no individual names)
 * -> Mahasantri / Mahasantriwati (Objek Pembinaan at the bottom)
 * Any tier missing from live accounts automatically inherits the locked official UIN Kendari roster.
 */
export function buildDefaultOrgChartNodes(
  governance: PublicGovernanceDirectory,
  unitName = 'UPT. Ma’had Al-Jami’ah'
): MahadOrgNode[] {
  const locked = buildOfficialLockedOrgChartNodes(unitName);
  const lockedById = new Map(locked.map((n) => [n.id, n]));

  const mudirMembers = governance.leaders.filter(
    (m, idx) => m.tier === 'MUDIR' || (m.tier !== 'SEKRETARIS' && idx === 0)
  );
  const mudirIds = new Set(mudirMembers.map((m) => m.id));
  const sekretarisMembers = governance.leaders.filter((m) => !mudirIds.has(m.id));

  const allMentors = [...governance.mentorsPutra, ...governance.mentorsPutri];
  const murabbiAccounts = allMentors.filter(isMurabbiMember);
  const musyrifAccounts = allMentors.filter((m) => !isMurabbiMember(m));

  const liveMurabbi: MahadOrgMember[] = murabbiAccounts.map((m, idx) => ({
    id: `murabbi_${m.id || idx + 1}`,
    name: m.fullName,
    roleTitle: m.gender === 'PUTRI' ? 'Murabbiyah' : 'Murabbi',
    photoDataUrl: m.photoDataUrl ?? null,
  }));

  const sortedMusyrif = [
    ...musyrifAccounts.filter((m) => m.gender !== 'PUTRI'),
    ...musyrifAccounts.filter((m) => m.gender === 'PUTRI'),
  ];
  const liveMusyrif: MahadOrgMember[] = sortedMusyrif.map((m, idx) => ({
    id: `musyrif_${m.id || idx + 1}`,
    name: m.fullName,
    roleTitle: m.gender === 'PUTRI' ? 'Musyrifah' : 'Musyrif',
    photoDataUrl: m.photoDataUrl ?? null,
  }));

  const liveMudir: MahadOrgMember[] = mudirMembers.map((m, idx) => ({
    id: `mudir_${m.id || idx + 1}`,
    name: m.fullName,
    roleTitle: `Kepala ${unitName}`,
    photoDataUrl: m.photoDataUrl ?? null,
  }));

  const liveSekretaris: MahadOrgMember[] = sekretarisMembers.map((m, idx) => ({
    id: `sek_${m.id || idx + 1}`,
    name: m.fullName,
    roleTitle: 'Sekretaris',
    photoDataUrl: m.photoDataUrl ?? null,
  }));

  const mudirMemberList =
    liveMudir.length > 0 ? liveMudir : (lockedById.get('node_mudir')?.members ?? []);
  const sekretarisMemberList =
    liveSekretaris.length > 0 ? liveSekretaris : (lockedById.get('node_sekretaris')?.members ?? []);
  const murabbiMembers =
    liveMurabbi.length > 0 ? liveMurabbi : (lockedById.get('node_murabbi')?.members ?? []);
  const musyrifMembers =
    liveMusyrif.length > 0 ? liveMusyrif : (lockedById.get('node_musyrif')?.members ?? []);

  return [
    lockedById.get('node_rektor')!,
    lockedById.get('node_warek3')!,
    {
      ...lockedById.get('node_mudir')!,
      holders: mudirMemberList.map((m) => m.name),
      members: mudirMemberList,
    },
    {
      ...lockedById.get('node_sekretaris')!,
      holders: sekretarisMemberList.map((m) => m.name),
      members: sekretarisMemberList,
    },
    {
      ...lockedById.get('node_murabbi')!,
      holders: murabbiMembers.map((m) => `${m.name} — ${m.roleTitle}`),
      members: murabbiMembers,
    },
    {
      ...lockedById.get('node_musyrif')!,
      holders: musyrifMembers.map((m) => `${m.name} — ${m.roleTitle}`),
      members: musyrifMembers,
    },
    lockedById.get('node_mudabbir')!,
    lockedById.get('node_mahasantri')!,
  ];
}

export function resolveOrgChartNodes(
  institution: Pick<InstitutionSettings, 'unitName' | 'mahadProfile'>,
  governance: PublicGovernanceDirectory
): { nodes: MahadOrgNode[]; isCustomTree: boolean } {
  const customNodes = institution.mahadProfile?.orgChartNodes;
  if (Array.isArray(customNodes) && customNodes.length > 0) {
    const sanitized = sanitizeOrgChartNodes(customNodes);
    if (sanitized.length > 0) {
      return { nodes: sanitized, isCustomTree: true };
    }
  }
  return {
    nodes: buildDefaultOrgChartNodes(governance, institution.unitName || 'UPT. Ma’had Al-Jami’ah'),
    isCustomTree: false,
  };
}

/**
 * Returns all descendant IDs of a node (used to prevent circular parent assignments in the editor).
 */
export function getDescendantIds(nodes: MahadOrgNode[], targetId: string): Set<string> {
  const result = new Set<string>();
  const childrenByParent = new Map<string, string[]>();
  for (const n of nodes) {
    if (n.parentId) {
      const list = childrenByParent.get(n.parentId) ?? [];
      list.push(n.id);
      childrenByParent.set(n.parentId, list);
    }
  }
  const stack = [...(childrenByParent.get(targetId) ?? [])];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (result.has(current)) continue;
    result.add(current);
    const next = childrenByParent.get(current);
    if (next) stack.push(...next);
  }
  return result;
}

/**
 * Safely deletes a position node from the org chart and promotes its direct children to the deleted node's parent.
 */
export function deleteOrgChartNode(nodes: MahadOrgNode[], targetId: string): MahadOrgNode[] {
  const target = nodes.find((n) => n.id === targetId);
  if (!target) return nodes;
  return nodes
    .filter((n) => n.id !== targetId)
    .map((n) => (n.parentId === targetId ? { ...n, parentId: target.parentId } : n));
}

/**
 * Reorders a sibling node UP (left) or DOWN (right) within its parent group.
 */
export function reorderOrgChartSibling(
  nodes: MahadOrgNode[],
  targetId: string,
  direction: 'UP' | 'DOWN'
): MahadOrgNode[] {
  const target = nodes.find((n) => n.id === targetId);
  if (!target) return nodes;

  const isBottom = target.nodeKind === 'COACHING_OBJECT';
  const siblings = nodes
    .filter((n) =>
      isBottom
        ? n.nodeKind === 'COACHING_OBJECT'
        : n.nodeKind !== 'COACHING_OBJECT' && (n.parentId ?? null) === (target.parentId ?? null)
    )
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'id'));

  const currentIndex = siblings.findIndex((s) => s.id === targetId);
  const swapIndex = direction === 'UP' ? currentIndex - 1 : currentIndex + 1;
  if (currentIndex < 0 || swapIndex < 0 || swapIndex >= siblings.length) return nodes;

  const reordered = [...siblings];
  const [moved] = reordered.splice(currentIndex, 1);
  reordered.splice(swapIndex, 0, moved);

  const newOrderMap = new Map<string, number>();
  reordered.forEach((s, idx) => newOrderMap.set(s.id, idx + 1));

  return nodes.map((n) => (newOrderMap.has(n.id) ? { ...n, order: newOrderMap.get(n.id)! } : n));
}

/**
 * Builds a deterministic, cycle-free hierarchical tree from flat org chart nodes,
 * separating SIDE_ASSISTANT children (rendered horizontally beside parent) and bottom COACHING_OBJECT nodes cleanly.
 * Pass `{ preserveDrafts: true }` inside interactive editors so newly added blank entries remain visible while typing.
 */
export function buildOrgChartTree(
  rawNodes: MahadOrgNode[],
  options?: { preserveDrafts?: boolean }
): BuiltOrgChart {
  const nodes = options?.preserveDrafts ? rawNodes : sanitizeOrgChartNodes(rawNodes);
  const bottomObjects = nodes
    .filter((n) => n.nodeKind === 'COACHING_OBJECT')
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'id'));

  const structuralNodes = nodes.filter((n) => n.nodeKind !== 'COACHING_OBJECT');
  const byId = new Map(structuralNodes.map((n) => [n.id, n]));
  const childrenMap = new Map<string | null, MahadOrgNode[]>();

  for (const node of structuralNodes) {
    const parentKey = node.parentId && byId.has(node.parentId) ? node.parentId : null;
    const list = childrenMap.get(parentKey) ?? [];
    list.push(node);
    childrenMap.set(parentKey, list);
  }

  for (const list of childrenMap.values()) {
    list.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'id'));
  }

  const visited = new Set<string>();
  const flatHierarchy: Array<{ node: MahadOrgNode; depth: number }> = [];

  function buildSubtree(node: MahadOrgNode, depth: number): OrgChartTreeNode {
    visited.add(node.id);
    flatHierarchy.push({ node, depth });
    const rawChildren = childrenMap.get(node.id) ?? [];
    const sideAssistants: OrgChartTreeNode[] = [];
    const children: OrgChartTreeNode[] = [];
    for (const child of rawChildren) {
      if (visited.has(child.id)) continue;
      if (child.layout === 'SIDE_ASSISTANT') {
        sideAssistants.push(buildSubtree(child, depth + 1));
      } else {
        children.push(buildSubtree(child, depth + 1));
      }
    }
    return { node, depth, sideAssistants, children };
  }

  const rootCandidates = childrenMap.get(null) ?? [];
  const roots: OrgChartTreeNode[] = [];
  for (const root of rootCandidates) {
    if (visited.has(root.id)) continue;
    roots.push(buildSubtree(root, 0));
  }

  // Cycle recovery: any unvisited node (part of an isolated cycle) becomes a root safely
  for (const node of structuralNodes) {
    if (!visited.has(node.id)) {
      roots.push(buildSubtree({ ...node, parentId: null }, 0));
    }
  }

  return { roots, bottomObjects, flatHierarchy };
}
