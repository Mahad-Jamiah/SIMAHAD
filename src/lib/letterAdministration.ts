import type {
  PermissionRequest,
  PermitNumberingSettings,
  SimahadDataset,
  UserAccount,
} from '../types/simahad.ts';
import { deduplicateUsers } from './dataProtection.ts';

/**
 * Administrasi Surat & Surat Izin Elektronik.
 * - Surat resmi (peringatan, KIP, keterangan, dll.) bernomor manual dari Kampus.
 * - Surat Izin bernomor otomatis Ma'had sesuai format yang diatur pengelola.
 */

export type OfficialLetterLayout = 'DINAS' | 'KETERANGAN';

export interface OfficialLetterType {
  type: string;
  group: 'PERINGATAN' | 'KIP_EVALUASI' | 'KETERANGAN' | 'PEMBINAAN_LAINNYA';
  layout: OfficialLetterLayout;
  /** Surat ini menyangkut satu mahasantri tertentu. */
  requiresStudent: boolean;
  /** Setelah terbit, surat tampil di akun mahasantri yang bersangkutan. */
  visibleToStudent: boolean;
  /** Setelah terbit, semua pengurus mendapat pemberitahuan. */
  notifyAllStaff: boolean;
  /** Mahasantri boleh mengajukan sendiri. */
  studentCanRequest: boolean;
  defaultRecipient?: { to: string; institution: string; place: string };
  /** Kerangka isi surat; {NAMA} dan {NIM} diganti otomatis. */
  bodyTemplate: string;
}

const CAMPUS = 'Universitas Islam Negeri Kendari';

export const LETTER_GROUP_LABELS: Record<OfficialLetterType['group'], string> = {
  PERINGATAN: 'Surat Peringatan',
  KIP_EVALUASI: 'Evaluasi & Tindak Lanjut',
  KETERANGAN: 'Surat Keterangan',
  PEMBINAAN_LAINNYA: 'Surat Resmi Pembinaan Lainnya',
};

export const OFFICIAL_LETTER_TYPES: OfficialLetterType[] = [
  {
    type: 'Surat Peringatan Pertama (SP-1)',
    group: 'PERINGATAN',
    layout: 'DINAS',
    requiresStudent: true,
    visibleToStudent: true,
    notifyAllStaff: true,
    studentCanRequest: false,
    defaultRecipient: { to: 'Saudara/i {NAMA}', institution: 'Mahasantri Ma’had Al-Jami’ah', place: 'Tempat' },
    bodyTemplate:
      'Berdasarkan hasil pemantauan dan catatan pembinaan, Saudara/i {NAMA} (NIM {NIM}) telah melakukan pelanggaran tata tertib Ma’had Al-Jami’ah. Oleh karena itu, dengan ini diberikan Surat Peringatan Pertama (SP-1) agar Saudara/i memperbaiki sikap dan tidak mengulangi pelanggaran tersebut.\n\nApabila pelanggaran kembali terjadi, Ma’had akan memberikan tindak lanjut pembinaan sesuai ketentuan yang berlaku.',
  },
  {
    type: 'Surat Peringatan Kedua (SP-2)',
    group: 'PERINGATAN',
    layout: 'DINAS',
    requiresStudent: true,
    visibleToStudent: true,
    notifyAllStaff: true,
    studentCanRequest: false,
    defaultRecipient: { to: 'Saudara/i {NAMA}', institution: 'Mahasantri Ma’had Al-Jami’ah', place: 'Tempat' },
    bodyTemplate:
      'Menindaklanjuti Surat Peringatan Pertama yang telah diberikan sebelumnya, Saudara/i {NAMA} (NIM {NIM}) masih melakukan pelanggaran tata tertib Ma’had Al-Jami’ah. Dengan ini diberikan Surat Peringatan Kedua (SP-2).\n\nSaudara/i diwajibkan mengikuti pembinaan khusus bersama Pengasuh/Musyrif(ah). Apabila pelanggaran masih berulang, Ma’had akan menerbitkan Surat Peringatan Ketiga.',
  },
  {
    type: 'Surat Peringatan Ketiga (SP-3)',
    group: 'PERINGATAN',
    layout: 'DINAS',
    requiresStudent: true,
    visibleToStudent: true,
    notifyAllStaff: true,
    studentCanRequest: false,
    defaultRecipient: { to: 'Saudara/i {NAMA}', institution: 'Mahasantri Ma’had Al-Jami’ah', place: 'Tempat' },
    bodyTemplate:
      'Menindaklanjuti Surat Peringatan Pertama dan Kedua, Saudara/i {NAMA} (NIM {NIM}) belum menunjukkan perbaikan dalam menaati tata tertib Ma’had Al-Jami’ah. Dengan ini diberikan Surat Peringatan Ketiga (SP-3) sebagai peringatan terakhir.\n\nSelanjutnya Ma’had akan menyampaikan hasil pembinaan kepada pimpinan Universitas untuk ditindaklanjuti sesuai ketentuan yang berlaku.',
  },
  {
    type: 'Surat Permohonan Evaluasi dan Tindak Lanjut terhadap Mahasiswa Penerima KIP Kuliah',
    group: 'KIP_EVALUASI',
    layout: 'DINAS',
    requiresStudent: true,
    visibleToStudent: false,
    notifyAllStaff: false,
    studentCanRequest: false,
    defaultRecipient: {
      to: 'Wakil Rektor Bidang Kemahasiswaan dan Kerja Sama',
      institution: CAMPUS,
      place: 'Kendari',
    },
    bodyTemplate:
      'Berdasarkan hasil pembinaan dan evaluasi Ma’had Al-Jami’ah, mahasiswa penerima KIP Kuliah atas nama {NAMA} (NIM {NIM}) tidak memenuhi kewajiban pembinaan di Ma’had sebagaimana mestinya.\n\nSehubungan dengan hal tersebut, kami memohon kiranya Bapak/Ibu berkenan melakukan evaluasi dan tindak lanjut terhadap status penerima KIP Kuliah mahasiswa yang bersangkutan sesuai ketentuan yang berlaku. Data pendukung hasil pembinaan terlampir.',
  },
  {
    type: 'Surat Pemanggilan Orang Tua/Wali Mahasantri',
    group: 'PEMBINAAN_LAINNYA',
    layout: 'DINAS',
    requiresStudent: true,
    visibleToStudent: true,
    notifyAllStaff: false,
    studentCanRequest: false,
    defaultRecipient: { to: 'Orang Tua/Wali dari {NAMA}', institution: '', place: 'Tempat' },
    bodyTemplate:
      'Dalam rangka pembinaan mahasantri, kami mengundang Bapak/Ibu selaku orang tua/wali dari {NAMA} (NIM {NIM}) untuk hadir di Kantor Ma’had Al-Jami’ah guna membicarakan perkembangan pembinaan putra/putri Bapak/Ibu.\n\nHari/Tanggal : ...\nWaktu : ...\nTempat : Kantor UPT. Ma’had Al-Jami’ah',
  },
  {
    type: 'Surat Pemberitahuan Hasil Evaluasi Pembinaan',
    group: 'KIP_EVALUASI',
    layout: 'DINAS',
    requiresStudent: true,
    visibleToStudent: true,
    notifyAllStaff: false,
    studentCanRequest: false,
    defaultRecipient: { to: 'Ketua Program Studi', institution: CAMPUS, place: 'Kendari' },
    bodyTemplate:
      'Dengan hormat, bersama ini kami sampaikan hasil evaluasi pembinaan mahasantri atas nama {NAMA} (NIM {NIM}) selama mengikuti program pembinaan di Ma’had Al-Jami’ah, sebagaimana terlampir.\n\nKami berharap hasil evaluasi ini dapat menjadi bahan pertimbangan dalam pembinaan akademik dan non-akademik mahasiswa yang bersangkutan.',
  },
  {
    type: 'Surat Rekomendasi Pemberhentian Pembinaan Mahasantri',
    group: 'KIP_EVALUASI',
    layout: 'DINAS',
    requiresStudent: true,
    visibleToStudent: false,
    notifyAllStaff: false,
    studentCanRequest: false,
    defaultRecipient: { to: 'Rektor', institution: CAMPUS, place: 'Kendari' },
    bodyTemplate:
      'Berdasarkan rangkaian pembinaan, Surat Peringatan, dan evaluasi yang telah dilaksanakan, mahasantri atas nama {NAMA} (NIM {NIM}) tidak menunjukkan perbaikan sebagaimana diharapkan.\n\nSehubungan dengan hal tersebut, Ma’had Al-Jami’ah merekomendasikan pemberhentian pembinaan mahasiswa yang bersangkutan untuk ditindaklanjuti sesuai ketentuan yang berlaku.',
  },
  {
    type: 'Surat Keterangan Aktif Pembinaan',
    group: 'KETERANGAN',
    layout: 'KETERANGAN',
    requiresStudent: true,
    visibleToStudent: true,
    notifyAllStaff: false,
    studentCanRequest: true,
    bodyTemplate: 'Adalah benar mahasantri aktif yang sedang mengikuti program pembinaan di Ma’had Al-Jami’ah.',
  },
  {
    type: 'Surat Keterangan Selesai Pembinaan',
    group: 'KETERANGAN',
    layout: 'KETERANGAN',
    requiresStudent: true,
    visibleToStudent: true,
    notifyAllStaff: false,
    studentCanRequest: true,
    bodyTemplate: 'Adalah benar telah menyelesaikan program pembinaan di Ma’had Al-Jami’ah dengan baik.',
  },
  {
    type: 'Surat Keterangan Tinggal di Asrama',
    group: 'KETERANGAN',
    layout: 'KETERANGAN',
    requiresStudent: true,
    visibleToStudent: true,
    notifyAllStaff: false,
    studentCanRequest: true,
    bodyTemplate: 'Adalah benar bertempat tinggal di asrama Ma’had Al-Jami’ah.',
  },
  {
    type: 'Surat Pengantar Pembinaan',
    group: 'PEMBINAAN_LAINNYA',
    layout: 'DINAS',
    requiresStudent: false,
    visibleToStudent: false,
    notifyAllStaff: false,
    studentCanRequest: false,
    bodyTemplate: 'Bersama ini kami sampaikan ...',
  },
  {
    type: 'Surat Undangan Kegiatan Pembinaan',
    group: 'PEMBINAAN_LAINNYA',
    layout: 'DINAS',
    requiresStudent: false,
    visibleToStudent: false,
    notifyAllStaff: false,
    studentCanRequest: false,
    bodyTemplate:
      'Dalam rangka pelaksanaan kegiatan pembinaan Ma’had Al-Jami’ah, kami mengundang Bapak/Ibu untuk hadir pada:\n\nHari/Tanggal : ...\nWaktu : ...\nTempat : ...\nAcara : ...',
  },
  {
    type: 'Surat Tugas Pembina',
    group: 'PEMBINAAN_LAINNYA',
    layout: 'DINAS',
    requiresStudent: false,
    visibleToStudent: false,
    notifyAllStaff: false,
    studentCanRequest: false,
    bodyTemplate: 'Dengan ini menugaskan kepada nama-nama berikut untuk melaksanakan kegiatan pembinaan ...',
  },
  {
    type: 'Laporan Pelaksanaan Pembinaan',
    group: 'PEMBINAAN_LAINNYA',
    layout: 'DINAS',
    requiresStudent: false,
    visibleToStudent: false,
    notifyAllStaff: false,
    studentCanRequest: false,
    defaultRecipient: { to: 'Rektor', institution: CAMPUS, place: 'Kendari' },
    bodyTemplate: 'Bersama ini kami sampaikan laporan pelaksanaan program pembinaan Ma’had Al-Jami’ah periode ... sebagaimana terlampir.',
  },
  {
    type: 'Surat Resmi Pembinaan Lainnya',
    group: 'PEMBINAAN_LAINNYA',
    layout: 'DINAS',
    requiresStudent: false,
    visibleToStudent: false,
    notifyAllStaff: false,
    studentCanRequest: false,
    bodyTemplate: '',
  },
];

export const INCOMING_LETTER_TYPE = 'Surat Masuk';

export function getOfficialLetterType(type: string): OfficialLetterType | undefined {
  return OFFICIAL_LETTER_TYPES.find((t) => t.type === type);
}

export function fillLetterTemplate(template: string, student?: { fullName: string; nim: string } | null): string {
  return template.replace(/\{NAMA\}/g, student?.fullName ?? '...').replace(/\{NIM\}/g, student?.nim ?? '...');
}

/** Nomor surat resmi dari Kampus: diisi manual, minimal 3 karakter, tidak boleh nomor draf sistem. */
export function isValidManualLetterNumber(value: string): boolean {
  const v = value.trim();
  return v.length >= 3 && v.length <= 120 && !/^DRAFT-/i.test(v);
}

// ---------------------------------------------------------------------------
// Penomoran Surat Izin Ma'had
// ---------------------------------------------------------------------------

export const DEFAULT_PERMIT_NUMBER_FORMAT = '{NOMOR}/IZN/MA-UINKDI/{BULAN_ROMAWI}/{TAHUN}';
const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function buildDefaultPermitNumbering(nowIso: string): PermitNumberingSettings {
  return {
    format: DEFAULT_PERMIT_NUMBER_FORMAT,
    nextNumber: 1,
    padding: 3,
    resetYearly: true,
    currentYear: witaYearMonth(nowIso).year,
    updatedAt: nowIso,
    updatedBy: 'Sistem',
  };
}

export function ensureLetterCollections(dataset: SimahadDataset, nowIso: string): void {
  if (!dataset.permitNumbering || typeof dataset.permitNumbering.format !== 'string') {
    dataset.permitNumbering = buildDefaultPermitNumbering(nowIso);
  }
}

/** Tahun & bulan dalam zona WITA (UTC+8). */
export function witaYearMonth(iso: string): { year: number; month: number } {
  const d = new Date(Date.parse(iso) + 8 * 3600_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

export function validatePermitNumberFormat(format: string): string | null {
  const f = format.trim();
  if (f.length < 5 || f.length > 120) return 'Format nomor harus 5–120 karakter.';
  if ((f.match(/\{NOMOR\}/g) ?? []).length !== 1) return 'Format nomor wajib memuat penanda {NOMOR} tepat satu kali.';
  const unknown = (f.match(/\{[^}]*\}/g) ?? []).filter((t) => !['{NOMOR}', '{BULAN}', '{BULAN_ROMAWI}', '{TAHUN}'].includes(t));
  if (unknown.length) return `Penanda tidak dikenal: ${unknown.join(', ')}. Gunakan {NOMOR}, {BULAN}, {BULAN_ROMAWI}, {TAHUN}.`;
  return null;
}

export function formatPermitNumber(settings: Pick<PermitNumberingSettings, 'format' | 'padding'>, sequence: number, iso: string): string {
  const { year, month } = witaYearMonth(iso);
  return settings.format
    .replace('{NOMOR}', String(sequence).padStart(Math.max(1, settings.padding), '0'))
    .replace(/\{BULAN_ROMAWI\}/g, ROMAN_MONTHS[month - 1])
    .replace(/\{BULAN\}/g, String(month).padStart(2, '0'))
    .replace(/\{TAHUN\}/g, String(year));
}

/** Nomor urut yang akan dipakai bila surat izin terbit pada waktu `iso` (memperhitungkan reset tahunan). */
export function peekPermitSequence(settings: PermitNumberingSettings, iso: string): number {
  const { year } = witaYearMonth(iso);
  if (settings.resetYearly && year !== settings.currentYear) return 1;
  return Math.max(1, Math.floor(settings.nextNumber));
}

/**
 * Mengambil nomor surat izin berikutnya dan memajukan urutan.
 * Nomor yang sudah pernah dipakai dilewati agar tidak ganda.
 */
export function allocatePermitNumber(
  settings: PermitNumberingSettings,
  iso: string,
  usedNumbers: Set<string>
): { number: string; sequence: number } {
  const { year } = witaYearMonth(iso);
  let seq = peekPermitSequence(settings, iso);
  let number = formatPermitNumber(settings, seq, iso);
  while (usedNumbers.has(number)) {
    seq += 1;
    number = formatPermitNumber(settings, seq, iso);
  }
  settings.nextNumber = seq + 1;
  settings.currentYear = year;
  return { number, sequence: seq };
}

// ---------------------------------------------------------------------------
// Alur Surat Izin
// ---------------------------------------------------------------------------

/** Izin lebih dari 24 jam atau yang mengharuskan menginap/pulang wajib melalui alur Surat Izin. */
export function requiresPermitLetter(type: string, startIso: string, endIso: string): boolean {
  const hours = (Date.parse(endIso) - Date.parse(startIso)) / 3600_000;
  return (Number.isFinite(hours) && hours > 24) || /menginap|pulang/i.test(type);
}

/** Pengasuh/Musyrif(ah) yang boleh dipilih mahasantri: aktif dan sejenis kelamin. */
export function eligiblePermitReviewers(users: UserAccount[], gender: UserAccount['gender']): UserAccount[] {
  return deduplicateUsers(users).filter((u) => u.role === 'PENGASUH' && u.status === 'ACTIVE' && u.gender === gender);
}

export type PermitAction = 'DISETUJUI' | 'DITOLAK' | 'REKOMENDASI' | 'SELESAI';

/**
 * Menentukan aksi yang boleh dilakukan pengguna terhadap pengajuan izin.
 * Mudabbir/Mudabbirah tidak lagi memverifikasi; mereka hanya boleh mengonfirmasi kepulangan.
 */
export function allowedPermitActions(
  actor: Pick<UserAccount, 'id' | 'role' | 'scopeDormitoryId' | 'scopeFloorId'>,
  perm: Pick<PermissionRequest, 'status' | 'requiresLeaderApproval' | 'reviewerId' | 'dormitoryId' | 'floorId'>
): PermitAction[] {
  if (perm.status === 'DISETUJUI') {
    if (actor.role === 'MUDABBIR') return actor.scopeFloorId === perm.floorId ? ['SELESAI'] : [];
    if (actor.role === 'PENGASUH' && actor.scopeDormitoryId && actor.scopeDormitoryId !== perm.dormitoryId) return [];
    return ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'].includes(actor.role) ? ['SELESAI'] : [];
  }
  const pending = perm.status === 'MENUNGGU_VERIFIKASI' || perm.status === 'DIAJUKAN';
  const recommended = perm.status === 'MENUNGGU_PERSETUJUAN';
  if (!pending && !recommended) return [];

  if (actor.role === 'PIMPINAN') return ['DISETUJUI', 'DITOLAK'];

  if (!perm.requiresLeaderApproval) {
    // Izin singkat (≤ 24 jam): diputuskan Pengasuh/Musyrif asrama terkait atau admin.
    if (actor.role === 'PENGASUH') {
      return !actor.scopeDormitoryId || actor.scopeDormitoryId === perm.dormitoryId ? ['DISETUJUI', 'DITOLAK'] : [];
    }
    if (actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN_OPERATOR') return ['DISETUJUI', 'DITOLAK'];
    return [];
  }

  // Izin > 24 jam: hanya Pengasuh/Musyrif yang dituju (atau pengasuh asrama bila data lama tanpa tujuan).
  if (actor.role === 'PENGASUH' && pending) {
    const isReviewer = perm.reviewerId
      ? perm.reviewerId === actor.id
      : !actor.scopeDormitoryId || actor.scopeDormitoryId === perm.dormitoryId;
    return isReviewer ? ['DISETUJUI', 'DITOLAK', 'REKOMENDASI'] : [];
  }
  if ((actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN_OPERATOR') && pending) return ['DITOLAK'];
  return [];
}

export const PERMISSION_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  DIAJUKAN: 'Diajukan',
  MENUNGGU_VERIFIKASI: 'Menunggu Pertimbangan',
  MENUNGGU_PERSETUJUAN: 'Direkomendasikan ke Pimpinan',
  PERLU_REVISI: 'Perlu Revisi',
  DISETUJUI: 'Disetujui',
  DITOLAK: 'Ditolak',
  DIBATALKAN: 'Dibatalkan',
  SELESAI: 'Selesai (Sudah Kembali)',
};

/** Jabatan penanda tangan untuk dicetak di surat. */
export function signerTitleFor(user: Pick<UserAccount, 'staffCategory' | 'gender' | 'roleLabel'>, unitName = 'Ma’had Al-Jami’ah'): string {
  const asrama = user.gender === 'PUTRI' ? 'Asrama Putri' : 'Asrama Putra';
  switch (user.staffCategory) {
    case 'MUDIR':
      return `Mudir ${unitName}`;
    case 'SEKRETARIS':
      return `Sekretaris ${unitName}`;
    case 'PENGASUH':
      return `Pengasuh ${asrama}`;
    case 'MUSYRIF':
      return `Musyrif ${asrama}`;
    case 'MUSYRIFAH':
      return `Musyrifah ${asrama}`;
    default:
      return user.roleLabel;
  }
}

/** Siapa yang boleh menerbitkan (dan menandatangani) surat resmi. */
export function canSignLetters(role: UserAccount['role']): boolean {
  return role === 'PIMPINAN' || role === 'PENGASUH';
}

export function isValidSignatureImage(value: string): boolean {
  return /^data:image\/(png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/.test(value) && value.length <= 400_000;
}

/** Label status izin; izin singkat lama berstatus MENUNGGU_PERSETUJUAN bukan rekomendasi ke pimpinan. */
export function permissionStatusLabel(perm: Pick<PermissionRequest, 'status' | 'requiresLeaderApproval'>): string {
  if (perm.status === 'MENUNGGU_PERSETUJUAN' && !perm.requiresLeaderApproval) return 'Menunggu Persetujuan';
  return PERMISSION_STATUS_LABELS[perm.status] ?? perm.status;
}
