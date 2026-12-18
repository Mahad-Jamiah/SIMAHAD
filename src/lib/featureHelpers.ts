import type {
  Activity,
  GenderType,
  SystemRole,
  Announcement,
  Dormitory,
  EvaluationRecord,
  InstitutionSettings,
  Student,
} from '../types/simahad';
import { addressRecipient } from './whatsappGreeting.ts';

// ============================================================================
// 1. WHATSAPP NOTIFICATION HELPERS (Account Approval & Password Reset)
// ============================================================================
export function normalizeIndonesianPhoneForWa(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const digits = raw.replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (!digits) return null;

  let normalized = digits;
  if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith('8')) {
    normalized = `62${normalized}`;
  }

  // Indonesian mobile/phone numbers after 62 typically 9–15 digits total
  if (!/^62\d{8,14}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function buildAccountApprovalWaUrl(params: {
  fullName: string;
  /** Peran & jenis kelamin akun, untuk sapaan Ustadz/Ustadzah. */
  role?: SystemRole | null;
  gender?: GenderType | null;
  phone?: string | null;
  identifier: string;
  roleLabel: string;
  portalUrl?: string;
}): { url: string | null; message: string } {
  const portalLine = params.portalUrl ? `\nAlamat Portal: ${params.portalUrl}` : '';
  const message =
    `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\n` +
    `Yth. ${addressRecipient({ name: params.fullName, role: params.role, gender: params.gender }, 'ADMIN_OPERATOR')},\n` +
    `Pendaftaran akun SIMA'HAD (UPT. Ma'had Al-Jami'ah UIN Kendari) Anda telah DISETUJUI dan AKTIF.\n\n` +
    `• Peran: ${params.roleLabel}\n` +
    `• ID Masuk (NIP/NIM/Email): ${params.identifier}` +
    `${portalLine}\n\n` +
    `Silakan masuk menggunakan kata sandi yang Anda daftarkan. Terima kasih.\n` +
    `— Administrator UPT. Ma'had Al-Jami'ah UIN Kendari`;

  const waPhone = normalizeIndonesianPhoneForWa(params.phone);
  return {
    url: waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}` : null,
    message,
  };
}

export function buildPasswordResetWaUrl(params: {
  fullName: string;
  role?: SystemRole | null;
  gender?: GenderType | null;
  phone?: string | null;
  ticketCode: string;
  identifier: string;
  temporaryPassword: string;
  portalUrl?: string;
}): { url: string | null; message: string } {
  const portalLine = params.portalUrl ? `\nAlamat Portal: ${params.portalUrl}` : '';
  const message =
    `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\n` +
    `Yth. ${addressRecipient({ name: params.fullName, role: params.role, gender: params.gender }, 'ADMIN_OPERATOR')},\n` +
    `Permohonan pemulihan kata sandi SIMA'HAD Anda (${params.ticketCode}) telah diproses oleh Administrator UPT. Ma'had Al-Jami'ah UIN Kendari.\n\n` +
    `• ID Masuk: ${params.identifier}\n` +
    `• Kata Sandi Sementara: ${params.temporaryPassword}` +
    `${portalLine}\n\n` +
    `Demi keamanan akun, segera ganti kata sandi Anda setelah berhasil masuk melalui menu Profil Pengguna.\n` +
    `— Administrator UPT. Ma'had Al-Jami'ah UIN Kendari`;

  const waPhone = normalizeIndonesianPhoneForWa(params.phone);
  return {
    url: waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}` : null,
    message,
  };
}

// ============================================================================
// 2. PERMISSION EVIDENCE ATTACHMENT VALIDATION (XSS-Safe MIME Allowlist)
// ============================================================================
export const MAX_ATTACHMENT_DATA_URL_LENGTH = 1_500_000;

const ALLOWED_ATTACHMENT_MIME_REGEX =
  /^data:(image\/(?:png|jpeg|jpg|webp)|application\/pdf);base64,[A-Za-z0-9+/=\s]+$/;

export function sanitizeAttachmentFileName(raw: unknown): string {
  const str = typeof raw === 'string' ? raw : 'bukti-izin';
  const base = str
    .replace(/[\\/]/g, '_')
    .replace(/[^a-zA-Z0-9._\-\s]/g, '')
    .trim()
    .slice(0, 100);
  return base || 'bukti-izin';
}

export function validatePermissionAttachment(
  dataUrl: unknown,
  fileName: unknown
):
  | { ok: true; dataUrl: string; fileName: string; mimeType: string }
  | { ok: false; error: string } {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
    return { ok: false, error: 'Berkas lampiran tidak boleh kosong.' };
  }
  const trimmed = dataUrl.trim();
  if (trimmed.length > MAX_ATTACHMENT_DATA_URL_LENGTH) {
    return { ok: false, error: 'Ukuran lampiran melebihi batas maksimal 1 MB.' };
  }
  const match = ALLOWED_ATTACHMENT_MIME_REGEX.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: 'Format lampiran tidak didukung. Unggah gambar (PNG, JPG, WEBP) atau dokumen PDF.',
    };
  }
  return {
    ok: true,
    dataUrl: trimmed,
    fileName: sanitizeAttachmentFileName(fileName),
    mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
  };
}

export function isSafeAttachmentPreviewUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return ALLOWED_ATTACHMENT_MIME_REGEX.test(url.trim());
}

const ALLOWED_FACILITY_IMAGE_MIME_REGEX =
  /^data:(image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=\s]+$/;

export function validateFacilityEvidenceImage(
  dataUrl: unknown,
  fileName: unknown
):
  | { ok: true; dataUrl: string; fileName: string; mimeType: string }
  | { ok: false; error: string } {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
    return { ok: false, error: 'Berkas foto bukti kerusakan tidak boleh kosong.' };
  }
  const trimmed = dataUrl.trim();
  if (trimmed.length > MAX_ATTACHMENT_DATA_URL_LENGTH) {
    return { ok: false, error: 'Ukuran foto bukti kerusakan melebihi batas maksimal 1 MB.' };
  }
  const match = ALLOWED_FACILITY_IMAGE_MIME_REGEX.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      error: 'Format bukti kerusakan harus berupa gambar PNG, JPG, atau WEBP.',
    };
  }
  return {
    ok: true,
    dataUrl: trimmed,
    fileName: sanitizeAttachmentFileName(fileName || 'bukti-kerusakan'),
    mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
  };
}

export function isSafeFacilityImagePreviewUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return ALLOWED_FACILITY_IMAGE_MIME_REGEX.test(url.trim());
}

// ============================================================================
// 3. FIRESTORE BLUEPRINT-CONFORMANT PAYLOAD MAPPERS (firestore.rules aligned)
// ============================================================================
function clampStr(value: string | null | undefined, maxLen: number, fallback = '', minLen = 0): string {
  const raw = typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
  const sliced = raw.slice(0, maxLen);
  if (minLen > 0 && sliced.length < minLen && fallback.length >= minLen) {
    return fallback.slice(0, maxLen);
  }
  return sliced;
}

export function buildFirestoreInstitutionPayload(inst: InstitutionSettings) {
  const payload: Record<string, unknown> = {
    appName: clampStr(inst.appName, 60, 'SIMA’HAD', 2),
    fullName: clampStr(inst.fullName, 200, 'Sistem Informasi Ma’had Al-Jami’ah UIN Kendari', 2),
    unitName: clampStr(inst.unitName, 150, 'UPT. Ma’had Al-Jami’ah', 2),
    parentInstitution: clampStr(inst.parentInstitution, 150, 'Universitas Islam Negeri Kendari', 2),
    tagline: clampStr(inst.tagline, 200),
    leaderName: clampStr(inst.leaderName, 150),
    leaderTitle: clampStr(inst.leaderTitle, 120),
    leaderNip: clampStr(inst.leaderNip, 40),
    address: clampStr(inst.address, 300),
    phone: clampStr(inst.phone, 40),
    email: clampStr(inst.email, 150),
    website: clampStr(inst.website, 200),
    activeCoachingYear: clampStr(inst.activeCoachingYear, 40),
    activePeriod: clampStr(inst.activePeriod, 60),
  };
  if (typeof inst.logoDataUrl === 'string' && inst.logoDataUrl.length <= 300000) {
    payload.logoDataUrl = inst.logoDataUrl;
  }
  if (typeof inst.heroBannerDataUrl === 'string' && inst.heroBannerDataUrl.length <= 750000) {
    payload.heroBannerDataUrl = inst.heroBannerDataUrl;
  }
  return payload;
}

export function buildFirestoreMahadProfilePayload(profile: NonNullable<InstitutionSettings['mahadProfile']>) {
  return {
    overviewHeading: clampStr(profile.overviewHeading, 180, 'Kedudukan & Peran Strategis Ma’had Al-Jami’ah', 1),
    overviewParagraphs: (Array.isArray(profile.overviewParagraphs) ? profile.overviewParagraphs : [])
      .slice(0, 6)
      .map((p) => clampStr(p, 1200))
      .filter((p) => p.length > 0),
    vision: clampStr(profile.vision, 800, 'Visi UPT. Ma’had Al-Jami’ah UIN Kendari', 1),
    missions: (Array.isArray(profile.missions) ? profile.missions : [])
      .slice(0, 12)
      .map((m) => clampStr(m, 500))
      .filter((m) => m.length > 0),
    coachingPillars: (Array.isArray(profile.coachingPillars) ? profile.coachingPillars : [])
      .slice(0, 12)
      .map((p, idx) => ({
        index: clampStr(p?.index, 10, `${String(idx + 1).padStart(2, '0')}.`, 1),
        title: clampStr(p?.title, 120),
        description: clampStr(p?.description, 450),
      }))
      .filter((p) => p.title.length > 0),
    dailySchedule: (Array.isArray(profile.dailySchedule) ? profile.dailySchedule : [])
      .slice(0, 16)
      .map((item) => ({
        timeWita: clampStr(item?.timeWita, 60),
        activity: clampStr(item?.activity, 200),
        location: clampStr(item?.location, 150),
      }))
      .filter((item) => item.timeWita.length > 0 && item.activity.length > 0),
    serviceHours: clampStr(profile.serviceHours, 160, 'Senin – Jumat · 08:00 – 16:00 WITA', 1),
    serviceHoursNote: clampStr(profile.serviceHoursNote, 320, 'Layanan pengasuhan asrama berjalan 24 jam.', 1),
    useCustomGovernance: Boolean(profile.useCustomGovernance),
    customGovernance: (Array.isArray(profile.customGovernance) ? profile.customGovernance : [])
      .slice(0, 80)
      .map((entry, idx) => ({
        id: clampStr(entry?.id, 64, `gov_${idx + 1}`, 1),
        fullName: clampStr(entry?.fullName, 150),
        positionLabel: clampStr(entry?.positionLabel, 120),
        scopeLabel: clampStr(entry?.scopeLabel, 150),
        tier: clampStr(entry?.tier, 40, 'KESEKRETARIATAN', 1),
      }))
      .filter((e) => e.fullName.length > 0),
    orgChartNodes: (Array.isArray(profile.orgChartNodes) ? profile.orgChartNodes : [])
      .slice(0, 60)
      .map((node, idx) => ({
        id: clampStr(node?.id, 64, `org_${idx + 1}`, 1),
        parentId: node?.parentId ? clampStr(node.parentId, 64) : null,
        title: clampStr(node?.title, 140),
        subtitle: clampStr(node?.subtitle, 220),
        nodeKind: clampStr(node?.nodeKind, 40, 'OFFICIAL_SK', 1),
        linkStyle: clampStr(node?.linkStyle, 40, 'COMMAND', 1),
        layout: clampStr(node?.layout, 40, 'STANDARD', 1),
        showHolderNames: Boolean(node?.showHolderNames),
        holders: (Array.isArray(node?.holders) ? node.holders : [])
          .slice(0, 40)
          .map((h) => clampStr(h, 150))
          .filter((h) => h.length > 0),
        members: (Array.isArray(node?.members) ? node.members : [])
          .slice(0, 40)
          .map((m, mIdx) => ({
            id: clampStr(m?.id, 64, `mem_${idx}_${mIdx + 1}`, 1),
            name: clampStr(m?.name, 150),
            roleTitle: clampStr(m?.roleTitle, 120),
            photoDataUrl:
              typeof m?.photoDataUrl === 'string' && m.photoDataUrl.length <= 160000
                ? m.photoDataUrl
                : null,
          }))
          .filter((m) => m.name.length > 0),
        order: typeof node?.order === 'number' && Number.isFinite(node.order) ? node.order : idx + 1,
      }))
      .filter((n) => n.title.length > 0),
    updatedBy: clampStr(profile.updatedBy, 150, 'Administrator', 0),
  };
}

export function buildFirestoreStudentPayload(stu: Student) {
  const cleanNim = clampStr(stu.nim, 30).replace(/[^0-9A-Za-z-]/g, '');
  return {
    id: clampStr(stu.id, 128),
    userId: clampStr(stu.userId, 128),
    nim: cleanNim.length >= 5 ? cleanNim : cleanNim.padEnd(5, '0'),
    fullName: clampStr(stu.fullName, 150, 'Mahasantri', 2),
    gender: stu.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA',
    facultyId: clampStr(stu.facultyId, 128, 'fac_default', 1),
    studyProgramId: clampStr(stu.studyProgramId, 128, 'prodi_default', 1),
    cohort: clampStr(stu.cohort, 10),
    kipStatus: ['AKTIF_KIP', 'NON_KIP', 'EVALUASI'].includes(stu.kipStatus) ? stu.kipStatus : 'AKTIF_KIP',
    coachingStatus: ['AKTIF', 'NONAKTIF', 'SELESAI', 'CUTI', 'MENGUNDURKAN_DIRI'].includes(stu.coachingStatus)
      ? stu.coachingStatus
      : 'AKTIF',
    dormitoryId: clampStr(stu.dormitoryId, 128),
    floorId: clampStr(stu.floorId, 128),
    roomId: clampStr(stu.roomId, 128),
    mentorId: clampStr(stu.mentorId, 128),
    floorLeaderId: clampStr(stu.floorLeaderId, 128),
  };
}

export function buildFirestoreDormitoryPayload(dorm: Dormitory) {
  const payload: Record<string, unknown> = {
    id: clampStr(dorm.id, 128),
    name: clampStr(dorm.name, 120, 'Asrama Ma’had', 2),
    code: clampStr(dorm.code, 20, 'ASR', 1),
    category: dorm.category === 'PUTRI' ? 'PUTRI' : 'PUTRA',
    status: dorm.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF',
  };
  if (typeof dorm.imageUrl === 'string' && dorm.imageUrl.length <= 750000) {
    payload.imageUrl = dorm.imageUrl;
  }
  return payload;
}

export function buildFirestoreActivityPayload(act: Activity) {
  return {
    id: clampStr(act.id, 128),
    title: clampStr(act.title, 180, 'Kegiatan Pembinaan', 3),
    categoryId: clampStr(act.categoryId, 128, 'cat_default', 1),
    date: clampStr(act.date, 20, '2025-01-01', 8),
    startTime: clampStr(act.startTime, 10, '05:00', 4),
    endTime: clampStr(act.endTime, 10, '06:00', 4),
    location: clampStr(act.location, 150),
    mandatory: Boolean(act.mandatory),
    status: ['TERJADWAL', 'BERLANGSUNG', 'SELESAI', 'DIBATALKAN'].includes(act.status)
      ? act.status
      : 'TERJADWAL',
  };
}

export function buildFirestoreAnnouncementPayload(ann: Announcement, actorUid: string) {
  const validAudiences = [
    'PUBLIK',
    'SEMUA_PENGGUNA',
    'MAHASANTRI',
    'PUTRA',
    'PUTRI',
    'PENGASUH',
    'MUDABBIR',
    'PIMPINAN',
    'LANTAI_TERTENTU',
  ];
  return {
    id: clampStr(ann.id, 128),
    title: clampStr(ann.title, 200, 'Pengumuman Ma’had', 3),
    content: clampStr(ann.content, 3000, 'Informasi resmi UPT. Ma’had Al-Jami’ah UIN Kendari.', 5),
    targetAudience: validAudiences.includes(ann.targetAudience) ? ann.targetAudience : 'SEMUA_PENGGUNA',
    isPublic: Boolean(ann.isPublic),
    createdBy: clampStr(actorUid, 128),
  };
}

// ============================================================================
// 4. CROSS-SEMESTER EVALUATION ARCHIVE HELPERS
// ============================================================================
export function extractDistinctEvaluationPeriods(
  records: Pick<EvaluationRecord, 'periodName'>[],
  activePeriod?: string
): string[] {
  const set = new Set<string>();
  if (activePeriod && activePeriod.trim()) {
    set.add(activePeriod.trim());
  }
  for (const r of records) {
    if (r.periodName && r.periodName.trim()) {
      set.add(r.periodName.trim());
    }
  }
  return Array.from(set);
}

export function filterEvaluationRecords<T extends Pick<EvaluationRecord, 'periodName' | 'status' | 'studentName' | 'nim' | 'dormitoryName'>>(
  records: T[],
  opts: { period: string; status: string; query: string }
): T[] {
  const q = opts.query.trim().toLowerCase();
  return records.filter((ev) => {
    if (opts.period !== 'ALL' && ev.periodName !== opts.period) return false;
    if (opts.status !== 'ALL' && ev.status !== opts.status) return false;
    if (q) {
      const hay = `${ev.studentName} ${ev.nim} ${ev.dormitoryName} ${ev.periodName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getStudentCrossSemesterHistory<T extends Pick<EvaluationRecord, 'studentId' | 'periodName' | 'updatedAt'>>(
  records: T[],
  studentId: string
): T[] {
  return records
    .filter((r) => r.studentId === studentId)
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

// ============================================================================
// 5. STUDENT ID CARD QR PAYLOAD (Zero Sensitive PII)
// ============================================================================
export function buildStudentCardQrPayload(student: Pick<Student, 'id' | 'nim' | 'gender'>): string {
  const safeNim = String(student.nim || '').replace(/[^0-9A-Za-z-]/g, '');
  const safeId = String(student.id || '').replace(/[^0-9A-Za-z_-]/g, '');
  const safeGender = student.gender === 'PUTRI' ? 'PUTRI' : 'PUTRA';
  return `SIMAHAD-CARD|v1|${safeNim}|${safeId}|${safeGender}`;
}
