import type {
  AchievementLevel,
  GenderType,
  FinalExamScoreRecord,
  FinalExamSubject,
  FinalExamTranscriptRequest,
  InstitutionSettings,
  SimahadDataset,
  Student,
  UserAccount,
} from '../types/simahad.ts';
import { addressRecipient, honorificFor } from './whatsappGreeting.ts';

export const FINAL_EXAM_PASSING_SCORE = 69.5;

export const DEFAULT_FINAL_EXAM_SUBJECTS: Omit<FinalExamSubject, 'createdAt' | 'updatedAt'>[] = [
  { id: 'exam_hadits', code: 'HADITS', name: 'Hadits', order: 1, passingScore: FINAL_EXAM_PASSING_SCORE, active: true },
  { id: 'exam_fiqih', code: 'FIQIH', name: 'Fiqih', order: 2, passingScore: FINAL_EXAM_PASSING_SCORE, active: true },
  { id: 'exam_tafsir', code: 'TAFSIR', name: 'Tafsir', order: 3, passingScore: FINAL_EXAM_PASSING_SCORE, active: true },
  {
    id: 'exam_moderasi',
    code: 'MODERASI',
    name: 'Moderasi Beragama',
    order: 4,
    passingScore: FINAL_EXAM_PASSING_SCORE,
    active: true,
  },
  {
    id: 'exam_btq',
    code: 'BTQ',
    name: 'Baca dan Tulis Al-Qur’an (BTQ)',
    order: 5,
    passingScore: FINAL_EXAM_PASSING_SCORE,
    active: true,
  },
];

export function buildDefaultFinalExamSubjects(nowIso = new Date().toISOString()): FinalExamSubject[] {
  return DEFAULT_FINAL_EXAM_SUBJECTS.map((s) => ({
    ...s,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export function ensureFinalExamCollections(
  dataset: Partial<Pick<SimahadDataset, 'finalExamSubjects' | 'finalExamScores' | 'finalExamTranscriptRequests'>>,
  nowIso = new Date().toISOString()
): void {
  if (!Array.isArray(dataset.finalExamSubjects) || dataset.finalExamSubjects.length === 0) {
    dataset.finalExamSubjects = buildDefaultFinalExamSubjects(nowIso);
  } else {
    dataset.finalExamSubjects = dataset.finalExamSubjects
      .map((s, idx) => ({
        ...s,
        order: typeof s.order === 'number' ? s.order : idx + 1,
        passingScore: typeof s.passingScore === 'number' ? s.passingScore : FINAL_EXAM_PASSING_SCORE,
        active: s.active !== false,
      }))
      .sort((a, b) => a.order - b.order);
  }
  if (!Array.isArray(dataset.finalExamScores)) {
    dataset.finalExamScores = [];
  }
  if (!Array.isArray(dataset.finalExamTranscriptRequests)) {
    dataset.finalExamTranscriptRequests = [];
  }
}

/**
 * Predikat kelulusan Ujian Akhir Ma'had sesuai rumus resmi:
 * >= 94.5  : Mumtaz
 * >= 89.5  : Jayyid Jiddan
 * >= 79.5  : Jayyid
 * >= 69.5  : Maqbul
 * >= 29.5  : Dhaif
 * < 29.5 (termasuk < 0.5, yaitu >= 0) : Mubtadi'
 * null / belum dinilai : ""
 */
export function computeExamPredicate(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) return '';
  if (score >= 94.5) return 'Mumtaz';
  if (score >= 89.5) return 'Jayyid Jiddan';
  if (score >= 79.5) return 'Jayyid';
  if (score >= 69.5) return 'Maqbul';
  if (score >= 29.5) return 'Dhaif';
  return "Mubtadi'";
}

export type SubjectPassStatus = 'LULUS' | 'TIDAK_LULUS' | 'BELUM_DINILAI';

/**
 * Standar kelulusan otomatis per mata ujian adalah 69,5.
 * Nilai >= 69,5 => LULUS; nilai < 69,5 => TIDAK_LULUS.
 */
export function getSubjectPassStatus(
  score: number | null | undefined,
  passingScore = FINAL_EXAM_PASSING_SCORE
): SubjectPassStatus {
  if (score === null || score === undefined || !Number.isFinite(score)) return 'BELUM_DINILAI';
  return score >= passingScore ? 'LULUS' : 'TIDAK_LULUS';
}

export function formatSubjectPassLabel(status: SubjectPassStatus): string {
  if (status === 'LULUS') return 'Lulus';
  if (status === 'TIDAK_LULUS') return 'Tidak Lulus';
  return 'Belum Dinilai';
}

export function parseExamScoreInput(
  raw: unknown
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined) return { ok: true, value: null };
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { ok: false, error: 'Nilai tidak valid.' };
    if (raw < 0 || raw > 100) return { ok: false, error: 'Nilai harus berada pada rentang 0 hingga 100.' };
    return { ok: true, value: Math.round(raw * 100) / 100 };
  }
  const str = String(raw).trim();
  if (!str || str === '-' || str === '—') return { ok: true, value: null };
  const normalized = str.replace(',', '.');
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) {
    return { ok: false, error: `Format nilai "${str}" bukan angka yang valid.` };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { ok: false, error: `Nilai "${str}" harus berada pada rentang 0 hingga 100.` };
  }
  return { ok: true, value: Math.round(num * 100) / 100 };
}

export interface EvaluatedFinalExam {
  averageScore: number | null;
  predicate: string;
  passedAll: boolean;
  passedCount: number;
  failedCount: number;
  gradedCount: number;
  subjectResults: Record<string, { score: number | null; status: SubjectPassStatus; label: string }>;
}

export function evaluateStudentFinalExam(
  subjects: FinalExamSubject[],
  scoresMap: Record<string, number | null | undefined>
): EvaluatedFinalExam {
  const activeSubjects = subjects.filter((s) => s.active).sort((a, b) => a.order - b.order);
  const subjectResults: EvaluatedFinalExam['subjectResults'] = {};
  let sum = 0;
  let gradedCount = 0;
  let passedCount = 0;
  let failedCount = 0;

  for (const subj of activeSubjects) {
    const rawVal = scoresMap[subj.id];
    const score = typeof rawVal === 'number' && Number.isFinite(rawVal) ? Math.round(rawVal * 100) / 100 : null;
    const status = getSubjectPassStatus(score, subj.passingScore || FINAL_EXAM_PASSING_SCORE);
    subjectResults[subj.id] = {
      score,
      status,
      label: formatSubjectPassLabel(status),
    };
    if (score !== null) {
      sum += score;
      gradedCount += 1;
      if (status === 'LULUS') passedCount += 1;
      else if (status === 'TIDAK_LULUS') failedCount += 1;
    }
  }

  const averageScore = gradedCount > 0 ? Math.round((sum / gradedCount) * 100) / 100 : null;
  const predicate = computeExamPredicate(averageScore);
  const passedAll = activeSubjects.length > 0 && gradedCount === activeSubjects.length && failedCount === 0;

  return {
    averageScore,
    predicate,
    passedAll,
    passedCount,
    failedCount,
    gradedCount,
    subjectResults,
  };
}

export function buildFinalExamScoreRecord(params: {
  id: string;
  student: Pick<Student, 'id' | 'nim' | 'fullName'>;
  subjects: FinalExamSubject[];
  scores: Record<string, number | null>;
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: string;
}): FinalExamScoreRecord {
  const evalRes = evaluateStudentFinalExam(params.subjects, params.scores);
  return {
    id: params.id,
    studentId: params.student.id,
    nim: params.student.nim,
    studentName: params.student.fullName,
    scores: { ...params.scores },
    averageScore: evalRes.averageScore,
    predicate: evalRes.predicate,
    passedAll: evalRes.passedAll,
    passedCount: evalRes.passedCount,
    failedCount: evalRes.failedCount,
    gradedCount: evalRes.gradedCount,
    updatedAt: params.updatedAt || new Date().toISOString(),
    updatedBy: params.updatedBy,
    updatedByName: params.updatedByName,
  };
}

function normalizeHeaderKey(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[’'`"]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface ImportedExamPreviewItem {
  rowNumber: number;
  studentId: string;
  nim: string;
  studentName: string;
  scores: Record<string, number | null>;
  averageScore: number | null;
  predicate: string;
  passedAll: boolean;
  failedCount: number;
}

export interface ImportedExamParseResult {
  headerRowIndex: number;
  matchedSubjectIds: string[];
  items: ImportedExamPreviewItem[];
  errors: string[];
}

/**
 * Mem-parse matriks 2D dari sheet Excel (baik header di baris 1 maupun setelah kop di baris 5).
 * Mencocokkan kolom NIM dan setiap mata ujian aktif secara fleksibel berdasarkan nama/kode.
 */
export function parseImportedExamMatrix(
  matrix: unknown[][],
  students: Pick<Student, 'id' | 'nim' | 'fullName'>[],
  subjects: FinalExamSubject[]
): ImportedExamParseResult {
  const activeSubjects = subjects.filter((s) => s.active).sort((a, b) => a.order - b.order);
  const errors: string[] = [];

  // Cari baris header yang memuat kolom NIM
  let headerRowIndex = -1;
  let nimColIdx = -1;
  for (let r = 0; r < Math.min(matrix.length, 15); r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const idx = row.findIndex((cell) => normalizeHeaderKey(cell) === 'nim');
    if (idx >= 0) {
      headerRowIndex = r;
      nimColIdx = idx;
      break;
    }
  }

  if (headerRowIndex < 0 || nimColIdx < 0) {
    return {
      headerRowIndex: -1,
      matchedSubjectIds: [],
      items: [],
      errors: ['Kolom "NIM" tidak ditemukan pada file Excel. Gunakan template Excel nilai dari aplikasi.'],
    };
  }

  const headerRow = matrix[headerRowIndex] || [];
  const subjectColMap = new Map<string, number>();

  for (const subj of activeSubjects) {
    const normName = normalizeHeaderKey(subj.name);
    const normCode = normalizeHeaderKey(subj.code);
    const colIdx = headerRow.findIndex((cell) => {
      const h = normalizeHeaderKey(cell);
      if (!h) return false;
      // Jangan cocokkan kolom keterangan lulus ("ket hadits" / "keterangan hadits")
      if (h.startsWith('ket ') || h.startsWith('keterangan ') || h.startsWith('status ')) return false;
      const strippedNilai = h.replace(/^nilai\s+/, '').trim();
      return (
        h === normName ||
        h === normCode ||
        strippedNilai === normName ||
        strippedNilai === normCode ||
        (normCode.length >= 3 && strippedNilai.includes(normCode))
      );
    });
    if (colIdx >= 0) {
      subjectColMap.set(subj.id, colIdx);
    }
  }

  if (subjectColMap.size === 0) {
    return {
      headerRowIndex,
      matchedSubjectIds: [],
      items: [],
      errors: ['Tidak ada kolom komponen evaluasi aktif yang cocok dengan header file Excel.'],
    };
  }

  const studentByNim = new Map(
    students.map((s) => [s.nim.replace(/\s+/g, '').trim(), s])
  );

  const items: ImportedExamPreviewItem[] = [];
  const seenStudentIds = new Set<string>();

  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const rawNim = String(row[nimColIdx] ?? '').replace(/\s+/g, '').trim();
    if (!rawNim || rawNim.toUpperCase() === 'TOTAL' || rawNim === '-') continue;

    const student = studentByNim.get(rawNim);
    if (!student) {
      errors.push(`Baris ${r + 1}: NIM "${rawNim}" tidak ditemukan di database mahasantri.`);
      continue;
    }
    if (seenStudentIds.has(student.id)) {
      errors.push(`Baris ${r + 1}: NIM "${rawNim}" (${student.fullName}) muncul ganda, baris kedua dilewati.`);
      continue;
    }

    const rowScores: Record<string, number | null> = {};
    let rowHasError = false;
    let hasAnyScore = false;

    for (const [subjId, colIdx] of subjectColMap.entries()) {
      const parsed = parseExamScoreInput(row[colIdx]);
      if (!parsed.ok) {
        const subjName = activeSubjects.find((s) => s.id === subjId)?.name || subjId;
        errors.push(`Baris ${r + 1} (${student.fullName} · ${subjName}): ${parsed.error}`);
        rowHasError = true;
      } else {
        rowScores[subjId] = parsed.value;
        if (parsed.value !== null) hasAnyScore = true;
      }
    }

    if (rowHasError || !hasAnyScore) continue;

    seenStudentIds.add(student.id);
    const evaluated = evaluateStudentFinalExam(activeSubjects, rowScores);
    items.push({
      rowNumber: r + 1,
      studentId: student.id,
      nim: student.nim,
      studentName: student.fullName,
      scores: rowScores,
      averageScore: evaluated.averageScore,
      predicate: evaluated.predicate,
      passedAll: evaluated.passedAll,
      failedCount: evaluated.failedCount,
    });
  }

  return {
    headerRowIndex,
    matchedSubjectIds: Array.from(subjectColMap.keys()),
    items,
    errors,
  };
}

// ============================================================================
// PRESTASI MAHASANTRI HELPERS (TINGKAT, BIDANG & VALIDASI BUKTI DOKUMEN)
// ============================================================================
export const ACHIEVEMENT_LEVEL_OPTIONS: { value: AchievementLevel; label: string }[] = [
  { value: 'MAHAD', label: 'Ma’had' },
  { value: 'KAMPUS', label: 'Kampus / Universitas' },
  { value: 'KAB_KOTA', label: 'Kab. / Kota' },
  { value: 'PROVINSI', label: 'Provinsi' },
  { value: 'NASIONAL', label: 'Nasional' },
  { value: 'INTERNASIONAL', label: 'Internasional' },
  { value: 'LAINNYA', label: 'Lainnya' },
];

export const ACHIEVEMENT_FIELD_OPTIONS = [
  'Tahfidz Al-Qur’an',
  'Tilawah / MTQ',
  'Karya Tulis Ilmiah',
  'Bahasa Arab / Inggris',
  'Pidato / Khitobah / Debat',
  'Kaligrafi & Seni Islami',
  'Olahraga',
  'Akademik & Riset',
  'Kepemimpinan & Organisasi',
  'Lainnya',
] as const;

export function formatAchievementLevel(level?: AchievementLevel | string, customLevel?: string): string {
  if (!level) return '-';
  if (level === 'LAINNYA') {
    return customLevel?.trim() ? customLevel.trim() : 'Lainnya';
  }
  const map: Record<string, string> = {
    MAHAD: 'Ma’had',
    KAMPUS: 'Kampus / Universitas',
    KAB_KOTA: 'Kab. / Kota',
    PROVINSI: 'Provinsi',
    REGIONAL: 'Regional / Provinsi',
    NASIONAL: 'Nasional',
    INTERNASIONAL: 'Internasional',
  };
  return map[level] || level;
}

const ALLOWED_EVIDENCE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
const MAX_EVIDENCE_DATA_URL_CHARS = 2_800_000; // ~2 MB file base64

export function validateAchievementEvidenceAttachment(params: {
  fileName?: string | null;
  mimeType?: string | null;
  dataUrl?: string | null;
}): { ok: true; fileName: string; mimeType: string; dataUrl: string } | { ok: false; error: string } {
  const dataUrl = String(params.dataUrl ?? '').trim();
  if (!dataUrl) {
    return { ok: false, error: 'Dokumen bukti prestasi wajib diunggah.' };
  }
  const match = dataUrl.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,[A-Za-z0-9+/=\s]+$/i);
  if (!match) {
    return { ok: false, error: 'Format dokumen bukti tidak valid. Gunakan PDF, JPG, PNG, atau WEBP.' };
  }
  const detectedMime = match[1].toLowerCase();
  if (!ALLOWED_EVIDENCE_MIMES.has(detectedMime)) {
    return {
      ok: false,
      error: 'Jenis file bukti tidak diizinkan. Hanya menerima PDF, PNG, JPG, atau WEBP.',
    };
  }
  if (dataUrl.length > MAX_EVIDENCE_DATA_URL_CHARS) {
    return { ok: false, error: 'Ukuran dokumen bukti terlalu besar (maksimal ±2 MB).' };
  }
  const cleanName = String(params.fileName ?? 'bukti-prestasi')
    .replace(/[^\w.\-\s()]/g, '_')
    .trim()
    .slice(0, 120);
  return {
    ok: true,
    fileName: cleanName || 'bukti-prestasi',
    mimeType: detectedMime,
    dataUrl,
  };
}

// ============================================================================
// PENGESAHAN DOKUMEN RESMI HASIL EVALUASI AKHIR (KHUSUS MUDIR MA'HAD)
// ============================================================================

/**
 * Mengidentifikasi apakah akun pengguna merupakan Mudir Ma'had (Kepala UPT. Ma'had Al-Jami'ah)
 * yang berwenang membubuhkan tanda tangan resmi pada Kartu Hasil Evaluasi Akhir Mahasantri.
 */
export function isMudirAccount(
  user: Pick<UserAccount, 'role' | 'staffCategory' | 'roleLabel'> | null | undefined
): boolean {
  if (!user || user.role !== 'PIMPINAN') return false;
  if (user.staffCategory === 'MUDIR') return true;
  if (user.staffCategory === 'SEKRETARIS') return false;
  const label = String(user.roleLabel ?? '').toLowerCase();
  if (label.includes('sekretaris')) return false;
  return label.includes('mudir') || label.includes('kepala') || !user.staffCategory;
}

export function findPrimaryMudir(users: UserAccount[]): UserAccount | null {
  const active = users.filter((u) => u.status === 'ACTIVE');
  const exactMudir = active.find((u) => u.role === 'PIMPINAN' && u.staffCategory === 'MUDIR');
  if (exactMudir) return exactMudir;
  const fallbackMudir = active.find((u) => isMudirAccount(u));
  if (fallbackMudir) return fallbackMudir;
  return active.find((u) => u.role === 'PIMPINAN') ?? null;
}

/**
 * Menghasilkan nomor dokumen resmi Kartu Hasil Evaluasi Akhir Ma'had secara berurutan,
 * misalnya: KHE-MH/2025-2026/0001
 */
export function generateTranscriptDocumentNumber(
  existingRequests: Pick<FinalExamTranscriptRequest, 'documentNumber'>[],
  activeCoachingYear?: string
): string {
  const cleanYear = String(activeCoachingYear || new Date().getFullYear())
    .replace(/\s+/g, '')
    .replace(/\//g, '-')
    .replace(/[^0-9-]/g, '') || String(new Date().getFullYear());
  const prefix = `KHE-MH/${cleanYear}/`;
  let maxSeq = 0;
  for (const req of existingRequests) {
    const num = req.documentNumber || '';
    if (num.startsWith(prefix)) {
      const tail = Number.parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(tail) && tail > maxSeq) maxSeq = tail;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function isTranscriptOutdated(
  request: Pick<FinalExamTranscriptRequest, 'status' | 'signedAt' | 'scoreUpdatedAt'> | null | undefined,
  record: Pick<FinalExamScoreRecord, 'updatedAt'> | null | undefined
): boolean {
  if (!request || request.status !== 'DISAHKAN' || !record?.updatedAt) return false;
  const baseline = request.scoreUpdatedAt || request.signedAt;
  if (!baseline) return false;
  return record.updatedAt > baseline;
}

export function buildTranscriptWaMessage(params: {
  mudirName: string;
  mudirGender?: GenderType | null;
  studentName: string;
  nim: string;
  studyProgramName?: string;
  averageScore: number | null;
  predicate: string;
  institution?: Pick<InstitutionSettings, 'unitName'>;
  appOrigin: string;
}): string {
  const avgText =
    params.averageScore === null || params.averageScore === undefined
      ? '-'
      : Number.isInteger(params.averageScore)
        ? String(params.averageScore)
        : params.averageScore.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  const lines = [
    `Assalamu’alaikum Warahmatullahi Wabarakatuh,`,
    `Yth. ${addressRecipient({ name: params.mudirName, role: 'PIMPINAN', gender: params.mudirGender })} (Mudir ${params.institution?.unitName || 'UPT. Ma’had Al-Jami’ah UIN Kendari'}),`,
    '',
    `Dengan hormat, saya mengajukan permohonan pengesahan dan tanda tangan resmi untuk Dokumen Kartu Hasil Evaluasi Akhir Pembinaan Mahasantri melalui SIMA’HAD:`,
    `• Nama Mahasantri: ${params.studentName}`,
    `• NIM: ${params.nim}`,
    params.studyProgramName ? `• Program Studi: ${params.studyProgramName}` : null,
    `• Nilai Rata-Rata: ${avgText}${params.predicate ? ` (${params.predicate})` : ''}`,
    '',
    `Mohon kiranya berkenan meninjau dan mengesahkan dokumen tersebut melalui tautan berikut:`,
    `${params.appOrigin}/app/ujian-wisuda`,
    '',
    `Atas perhatian dan perkenan ${honorificFor({ role: 'PIMPINAN', gender: params.mudirGender })}, saya ucapkan terima kasih.`,
    `Wassalamu’alaikum Warahmatullahi Wabarakatuh.`,
  ];
  return lines.filter((l): l is string => l !== null).join('\n');
}
