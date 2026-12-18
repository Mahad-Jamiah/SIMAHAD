import type {
  AttendanceRecord,
  AttendanceStatus,
  Dormitory,
  EvaluationIndicator,
  EvaluationStatus,
  PermissionRequest,
  Room,
  Student,
  SystemRole,
  UserAccount,
} from '../types/simahad';

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/**
 * Formats ISO date string into DD MMMM YYYY in Asia/Makassar (WITA) timezone.
 */
export function formatDateWita(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '-';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  const monthIdx = Number(parts.find((p) => p.type === 'month')?.value ?? '1') - 1;
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  return `${day} ${INDONESIAN_MONTHS[monthIdx] ?? ''} ${year}`.trim();
}

/**
 * Formats ISO date string into 24-hour HH:mm WITA format.
 */
export function formatTimeWita(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '-';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${formatted.replace(':', '.')} WITA`;
}

/** "2026-12-18" (tanggal kalender tanpa jam) → "18 Desember 2026". Teks lain dikembalikan apa adanya. */
export function formatYmdWita(ymd: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd ?? '').trim());
  if (!match) return String(ymd ?? '') || '-';
  const monthIdx = Number(match[2]) - 1;
  return `${Number(match[3])} ${INDONESIAN_MONTHS[monthIdx] ?? ''} ${match[1]}`.trim();
}

/** "18:30" → "18.30" (penulisan jam baku bahasa Indonesia). */
export function formatClock(hhmm: string | null | undefined): string {
  return String(hhmm ?? '').replace(/^(\d{1,2}):(\d{2})$/, '$1.$2');
}

/** "18:30", "20:00" → "18.30–20.00". */
export function formatClockRange(start: string | null | undefined, end: string | null | undefined): string {
  return `${formatClock(start)}–${formatClock(end)}`;
}

export function formatDateTimeWita(isoOrDate: string | Date): string {
  return `${formatDateWita(isoOrDate)}, ${formatTimeWita(isoOrDate)}`;
}

export function getOccupancyStatus(room: Pick<Room, 'capacity' | 'occupiedCount' | 'status'>): {
  code: 'TERSEDIA' | 'HAMPIR_PENUH' | 'PENUH' | 'TIDAK_AKTIF';
  label: string;
} {
  if (room.status !== 'AKTIF') {
    return { code: 'TIDAK_AKTIF', label: room.status === 'PERBAIKAN' ? 'Perbaikan' : 'Tidak Aktif' };
  }
  if (room.occupiedCount >= room.capacity) {
    return { code: 'PENUH', label: 'Penuh' };
  }
  const ratio = room.capacity > 0 ? room.occupiedCount / room.capacity : 1;
  if (ratio >= 0.8) {
    return { code: 'HAMPIR_PENUH', label: 'Hampir Penuh' };
  }
  return { code: 'TERSEDIA', label: 'Tersedia' };
}

export interface RoomTransferValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Prevents assigning a student to a full/inactive room or mismatched gender dormitory.
 */
export function validateRoomPlacement(
  student: Pick<Student, 'gender' | 'roomId'>,
  targetRoom: Room,
  targetDormitory: Dormitory
): RoomTransferValidationResult {
  if (targetDormitory.status !== 'AKTIF') {
    return { valid: false, error: 'Gedung asrama tujuan sedang tidak aktif.' };
  }
  if (targetDormitory.category !== student.gender) {
    return {
      valid: false,
      error: `Penempatan ditolak: mahasantri ${student.gender} tidak dapat ditempatkan di asrama ${targetDormitory.category}.`,
    };
  }
  if (targetRoom.status !== 'AKTIF') {
    return { valid: false, error: 'Kamar tujuan sedang tidak aktif atau dalam perbaikan.' };
  }
  if (student.roomId === targetRoom.id) {
    return { valid: false, error: 'Mahasantri sudah terdaftar di kamar tersebut.' };
  }
  if (targetRoom.occupiedCount >= targetRoom.capacity) {
    return {
      valid: false,
      error: `Kapasitas kamar ${targetRoom.roomNumber} telah penuh (${targetRoom.occupiedCount}/${targetRoom.capacity}).`,
    };
  }
  return { valid: true };
}

/**
 * Role-based + scope-based access control check for viewing a student record.
 */
export function canUserAccessStudent(user: UserAccount, student: Student): boolean {
  if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR' || user.role === 'PIMPINAN') {
    return true;
  }
  if (user.role === 'PENGASUH') {
    if (user.scopeDormitoryId && student.dormitoryId !== user.scopeDormitoryId) {
      return false;
    }
    return student.mentorId === user.id || student.dormitoryId === user.scopeDormitoryId;
  }
  if (user.role === 'MUDABBIR') {
    return Boolean(user.scopeFloorId && student.floorId === user.scopeFloorId);
  }
  if (user.role === 'MAHASANTRI' || user.role === 'ALUMNI') {
    return student.userId === user.id || student.id === user.studentId;
  }
  return false;
}

/**
 * Validates QR session authorization:
 * - Mudabbir / Mudabbirah: ONLY for their assigned floor (cannot open 'ALL' or another floor).
 * - Musyrif / Musyrifah / Pengasuh: Allowed for ALL Mahasantri ('ALL') as well as any specific floor.
 * - Pimpinan, Admin, Mahasantri: NOT permitted to open/provide QR Presensi sessions.
 */
export function canOpenQrSessionForFloor(user: UserAccount, floorId: string, _dormitoryId?: string): boolean {
  if (user.role === 'PENGASUH') {
    return true;
  }
  if (user.role === 'MUDABBIR') {
    return Boolean(user.scopeFloorId && floorId !== 'ALL' && user.scopeFloorId === floorId);
  }
  return false;
}

/**
 * Validates evaluation indicator weights sum strictly to 100%.
 */
export function validateIndicatorWeights(indicators: EvaluationIndicator[]): {
  valid: boolean;
  totalWeight: number;
  error?: string;
} {
  const active = indicators.filter((i) => i.active);
  const totalWeight = active.reduce((acc, item) => acc + item.weight, 0);
  if (active.length === 0) {
    return { valid: false, totalWeight: 0, error: 'Minimal satu indikator evaluasi aktif diperlukan.' };
  }
  if (totalWeight !== 100) {
    return {
      valid: false,
      totalWeight,
      error: `Total bobot indikator aktif saat ini ${totalWeight}%, wajib tepat 100%.`,
    };
  }
  return { valid: true, totalWeight };
}

/**
 * Computes weighted evaluation score distinguishing `null` (Belum Dinilai) from `0`.
 */
export function calculateWeightedEvaluation(
  indicators: EvaluationIndicator[],
  scores: Record<string, number | null>
): {
  finalScore: number | null;
  assessedCount: number;
  totalActiveCount: number;
  predicate: string;
} {
  const active = indicators.filter((i) => i.active);
  const totalActiveCount = active.length;
  let assessedCount = 0;
  let weightedSum = 0;
  let assessedWeight = 0;

  for (const ind of active) {
    const val = scores[ind.id];
    if (val !== null && val !== undefined && !Number.isNaN(val)) {
      const clamped = Math.max(0, Math.min(100, Number(val)));
      assessedCount += 1;
      weightedSum += (clamped * ind.weight) / 100;
      assessedWeight += ind.weight;
    }
  }

  if (assessedCount === 0) {
    return {
      finalScore: null,
      assessedCount: 0,
      totalActiveCount,
      predicate: 'Belum Dinilai',
    };
  }

  const normalized = assessedWeight === 100 ? weightedSum : (weightedSum / assessedWeight) * 100;
  const finalScore = Math.round(normalized * 10) / 10;

  let predicate = 'Perlu Pembinaan Intensif';
  if (finalScore >= 90) predicate = 'Mumtaz (Sangat Baik)';
  else if (finalScore >= 80) predicate = 'Jayyid Jiddan (Baik Sekali)';
  else if (finalScore >= 70) predicate = 'Jayyid (Baik)';
  else if (finalScore >= 60) predicate = 'Maqbul (Cukup)';

  return {
    finalScore,
    assessedCount,
    totalActiveCount,
    predicate,
  };
}

/**
 * Enforces evaluation scoring editability:
 * - Only Pimpinan (Mudir/Sekretaris) and Pengasuh/Musyrif(ah) can score while status is DRAFT.
 * - Super Admin & Admin Operator do NOT edit scores directly; they use Unlock back to DRAFT when revisions are needed.
 */
export function canEditEvaluationRecord(
  role: SystemRole,
  currentStatus: EvaluationStatus
): boolean {
  if (currentStatus !== 'DRAFT') {
    return false;
  }
  return role === 'PENGASUH' || role === 'PIMPINAN';
}

/**
 * Only Super Admin & Admin Operator may unlock a verified/finalized/published/archived evaluation back to DRAFT.
 */
export function canUnlockEvaluationRecord(
  role: SystemRole,
  currentStatus: EvaluationStatus
): boolean {
  if (role !== 'SUPER_ADMIN' && role !== 'ADMIN_OPERATOR') return false;
  return (
    currentStatus === 'TERVERIFIKASI' ||
    currentStatus === 'FINAL' ||
    currentStatus === 'DIPUBLIKASIKAN' ||
    currentStatus === 'ARSIP'
  );
}

export function canTransitionEvaluationStatus(
  user: Pick<UserAccount, 'role' | 'staffCategory'>,
  currentStatus: EvaluationStatus,
  nextStatus: EvaluationStatus
): boolean {
  if (nextStatus === 'DRAFT') {
    return canUnlockEvaluationRecord(user.role, currentStatus);
  }
  if (currentStatus === 'DRAFT' && nextStatus === 'TERVERIFIKASI') {
    if (user.role === 'PIMPINAN') return true;
    return user.role === 'PENGASUH' && user.staffCategory !== 'MUSYRIF' && user.staffCategory !== 'MUSYRIFAH';
  }
  if (
    (currentStatus === 'TERVERIFIKASI' && nextStatus === 'FINAL') ||
    (currentStatus === 'FINAL' && nextStatus === 'DIPUBLIKASIKAN') ||
    (currentStatus === 'DIPUBLIKASIKAN' && nextStatus === 'ARSIP')
  ) {
    return user.role === 'PIMPINAN';
  }
  return false;
}

/**
 * Izin yang disetujui hanya berlaku bila masa izinnya menutup SELURUH waktu presensi kegiatan,
 * dari jam mulai kegiatan sampai jam penutupan presensi. Bila mahasantri sudah kembali
 * (izin selesai) sebelum presensi ditutup, izin tidak lagi menutup kegiatan tersebut.
 */
export function doesPermissionCoverPresence(
  perm: Pick<PermissionRequest, 'status' | 'startTime' | 'endTime' | 'returnedAt'>,
  presence: { startMs: number; endMs: number }
): boolean {
  if (perm.status !== 'DISETUJUI' && perm.status !== 'SELESAI') return false;
  const startMs = Date.parse(perm.startTime);
  let endMs = Date.parse(perm.endTime);
  const returnedMs = perm.returnedAt ? Date.parse(perm.returnedAt) : NaN;
  if (Number.isFinite(returnedMs) && returnedMs < endMs) endMs = returnedMs;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  return startMs <= presence.startMs && endMs >= presence.endMs;
}

/**
 * Reconciles unmarked eligible students when a session closes:
 * - Approved permission covering the whole presence window -> IZIN (or SAKIT if type is Izin Sakit)
 * - Otherwise (no permission, unapproved, or only partly covering) -> ALPA
 * `existingRecords` berisi catatan mahasantri untuk kegiatan yang sama pada hari pelaksanaan yang sama.
 */
export function reconcileUnmarkedStudentStatus(
  studentId: string,
  activityId: string,
  presence: { startMs: number; endMs: number },
  existingRecords: AttendanceRecord[],
  permissions: PermissionRequest[]
): { alreadyMarked: boolean; reconciledStatus?: AttendanceStatus; method?: 'REKONSILIASI_IZIN' | 'REKONSILIASI_ALPA' } {
  const existing = existingRecords.find((r) => r.studentId === studentId && r.activityId === activityId);
  if (existing && existing.status !== 'BELUM_TERCATAT') {
    return { alreadyMarked: true };
  }

  const approvedPerm = permissions.find((p) => p.studentId === studentId && doesPermissionCoverPresence(p, presence));

  if (approvedPerm) {
    const isSick = approvedPerm.type.toLowerCase().includes('sakit');
    return {
      alreadyMarked: false,
      reconciledStatus: isSick ? 'SAKIT' : 'IZIN',
      method: 'REKONSILIASI_IZIN',
    };
  }

  return {
    alreadyMarked: false,
    reconciledStatus: 'ALPA',
    method: 'REKONSILIASI_ALPA',
  };
}

export interface StudentImportRow {
  nim: string;
  fullName: string;
  gender: string;
  facultyCode: string;
  studyProgramName: string;
  cohort: string;
  phone?: string;
  email?: string;
}

export interface ImportValidationResult {
  validRows: StudentImportRow[];
  errors: { rowNumber: number; nim: string; message: string }[];
}

/**
 * Validates bulk CSV/Excel student import rows and detects NIM duplicates (both existing and within batch).
 */
export function validateStudentImportRows(
  rows: StudentImportRow[],
  existingNims: Set<string>
): ImportValidationResult {
  const validRows: StudentImportRow[] = [];
  const errors: { rowNumber: number; nim: string; message: string }[] = [];
  const seenInBatch = new Set<string>();

  rows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // 1-based + header row
    const nim = (raw.nim ?? '').trim();
    const fullName = (raw.fullName ?? '').trim();
    const gender = (raw.gender ?? '').trim().toUpperCase();

    if (!nim || !/^[0-9A-Za-z\-]{5,30}$/.test(nim)) {
      errors.push({ rowNumber, nim, message: 'NIM wajib 5–30 karakter alfanumerik.' });
      return;
    }
    if (existingNims.has(nim)) {
      errors.push({ rowNumber, nim, message: `Duplikasi NIM: ${nim} sudah terdaftar di database.` });
      return;
    }
    if (seenInBatch.has(nim)) {
      errors.push({ rowNumber, nim, message: `Duplikasi NIM dalam berkas impor: ${nim}.` });
      return;
    }
    if (fullName.length < 2) {
      errors.push({ rowNumber, nim, message: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (gender !== 'PUTRA' && gender !== 'PUTRI') {
      errors.push({ rowNumber, nim, message: 'Jenis kelamin wajib PUTRA atau PUTRI.' });
      return;
    }

    seenInBatch.add(nim);
    validRows.push({
      ...raw,
      nim,
      fullName,
      gender,
    });
  });

  return { validRows, errors };
}

export function sanitizePlainText(input: string, maxLength = 500): string {
  return String(input ?? '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}
