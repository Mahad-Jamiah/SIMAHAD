/**
 * Koreksi identitas mahasantri oleh Admin/Super Admin (mis. salah ketik NIM saat mendaftar).
 *
 * NIM adalah username login: NIM pada akun pengguna ikut diganti sehingga NIM baru langsung
 * dipakai untuk masuk (kata sandi tidak berubah). Salinan NIM pada catatan lain milik mahasantri
 * yang sama (presensi, perizinan, riwayat mutasi, dll.) ikut diperbarui agar laporan konsisten.
 */
import type { SimahadDataset, Student } from '../types/simahad';

export const NIM_PATTERN = /^[0-9A-Za-z-]{6,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type IdentityDataset = Pick<SimahadDataset, 'users' | 'students' | 'registrationRequests'>;

export interface IdentityExclusions {
  userId?: string;
  studentId?: string;
  registrationId?: string;
}

export type CheckResult = { ok: true } | { ok: false; error: string };

export function normalizeNimInput(raw: unknown): string {
  return String(raw ?? '').replace(/\s+/g, '').trim();
}

export function normalizeEmailInput(raw: unknown): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function checkNimAvailable(dataset: IdentityDataset, nim: string, exclude: IdentityExclusions = {}): CheckResult {
  if (!NIM_PATTERN.test(nim)) {
    return { ok: false, error: 'NIM harus 6–30 karakter berupa angka/huruf (tanpa spasi).' };
  }
  const key = nim.toLowerCase();
  const takenByUser = dataset.users.some((u) => u.id !== exclude.userId && (u.nim || '').toLowerCase() === key);
  const takenByStudent = dataset.students.some((s) => s.id !== exclude.studentId && (s.nim || '').toLowerCase() === key);
  if (takenByUser || takenByStudent) return { ok: false, error: `NIM ${nim} sudah dipakai oleh akun lain.` };
  const takenByRegistration = dataset.registrationRequests.some(
    (r) => r.id !== exclude.registrationId && r.status === 'MENUNGGU_VERIFIKASI' && (r.nim || '').toLowerCase() === key
  );
  if (takenByRegistration) return { ok: false, error: `NIM ${nim} sedang dipakai pendaftar lain yang menunggu verifikasi.` };
  return { ok: true };
}

export function checkEmailAvailable(dataset: IdentityDataset, email: string, exclude: IdentityExclusions = {}): CheckResult {
  if (!EMAIL_PATTERN.test(email)) return { ok: false, error: 'Alamat email tidak valid.' };
  const takenByUser = dataset.users.some((u) => u.id !== exclude.userId && (u.email || '').toLowerCase() === email);
  const takenByStudent = dataset.students.some((s) => s.id !== exclude.studentId && (s.email || '').toLowerCase() === email);
  if (takenByUser || takenByStudent) return { ok: false, error: `Email ${email} sudah dipakai oleh akun lain.` };
  const takenByRegistration = dataset.registrationRequests.some(
    (r) => r.id !== exclude.registrationId && r.status === 'MENUNGGU_VERIFIKASI' && (r.email || '').toLowerCase() === email
  );
  if (takenByRegistration) return { ok: false, error: `Email ${email} sedang dipakai pendaftar lain yang menunggu verifikasi.` };
  return { ok: true };
}

export interface StudentIdentityInput {
  nim?: unknown;
  fullName?: unknown;
  email?: unknown;
  phone?: unknown;
  facultyId?: unknown;
  studyProgramId?: unknown;
}

export type StudentIdentityResult =
  | { ok: true; changes: string[]; nimChanged: boolean; oldNim: string; updatedRecords: number }
  | { ok: false; error: string };

function cleanText(raw: unknown, max: number): string {
  return String(raw ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Memperbarui salinan NIM di semua koleksi yang mencatat studentId mahasantri ini. */
function propagateNim(dataset: SimahadDataset, student: Student, newNim: string): number {
  let count = 0;
  for (const value of Object.values(dataset as unknown as Record<string, unknown>)) {
    if (!Array.isArray(value) || value === (dataset.students as unknown)) continue;
    for (const rec of value as Record<string, unknown>[]) {
      if (rec && typeof rec === 'object' && rec.studentId === student.id && typeof rec.nim === 'string' && rec.nim !== newNim) {
        rec.nim = newNim;
        count += 1;
      }
    }
  }
  const out = student.graduationOutput as unknown as Record<string, unknown> | undefined;
  if (out && typeof out.nim === 'string') out.nim = newNim;
  return count;
}

export function applyStudentIdentityUpdate(
  dataset: SimahadDataset,
  studentId: string,
  input: StudentIdentityInput,
  nowIso: string
): StudentIdentityResult {
  const student = dataset.students.find((s) => s.id === studentId);
  if (!student) return { ok: false, error: 'Data mahasantri tidak ditemukan.' };
  const user = dataset.users.find((u) => u.id === student.userId || u.studentId === student.id);
  const exclude: IdentityExclusions = { userId: user?.id, studentId: student.id };
  const changes: string[] = [];
  const oldNim = student.nim;

  // Validasi semua isian dulu; data baru diubah setelah semuanya lolos.
  let nextNim: string | undefined;
  if (input.nim !== undefined) {
    const nim = normalizeNimInput(input.nim);
    if (nim !== student.nim) {
      const check = checkNimAvailable(dataset, nim, exclude);
      if (!check.ok) return check;
      nextNim = nim;
    }
  }
  let nextEmail: string | undefined;
  if (input.email !== undefined) {
    const email = normalizeEmailInput(input.email);
    if (email !== (student.email || '').toLowerCase()) {
      const check = checkEmailAvailable(dataset, email, exclude);
      if (!check.ok) return check;
      nextEmail = email;
    }
  }
  let nextName: string | undefined;
  if (input.fullName !== undefined) {
    const name = cleanText(input.fullName, 140);
    if (name.length < 3) return { ok: false, error: 'Nama lengkap minimal 3 karakter.' };
    if (name !== student.fullName) nextName = name;
  }
  let nextPhone: string | undefined;
  if (input.phone !== undefined) {
    const phone = cleanText(input.phone, 30);
    if (phone.replace(/\D/g, '').length < 8) return { ok: false, error: 'Nomor HP / WhatsApp minimal 8 digit.' };
    if (phone !== student.phone) nextPhone = phone;
  }
  let nextFaculty: string | undefined;
  let nextProdi: string | undefined;
  if (input.studyProgramId !== undefined || input.facultyId !== undefined) {
    const prodiId = String(input.studyProgramId ?? student.studyProgramId);
    const prodi = dataset.studyPrograms.find((p) => p.id === prodiId);
    if (!prodi) return { ok: false, error: 'Program studi tidak ditemukan.' };
    const facultyId = String(input.facultyId ?? prodi.facultyId);
    if (prodi.facultyId && facultyId !== prodi.facultyId) {
      return { ok: false, error: 'Program studi tidak sesuai dengan fakultas yang dipilih.' };
    }
    if (prodiId !== student.studyProgramId) nextProdi = prodiId;
    if (facultyId !== student.facultyId) nextFaculty = facultyId;
  }

  let updatedRecords = 0;
  if (nextNim !== undefined) {
    changes.push(`NIM ${oldNim} → ${nextNim}`);
    student.nim = nextNim;
    if (user) user.nim = nextNim;
    updatedRecords = propagateNim(dataset, student, nextNim);
  }
  if (nextEmail !== undefined) {
    changes.push(`email ${student.email || '-'} → ${nextEmail}`);
    student.email = nextEmail;
    if (user) user.email = nextEmail;
  }
  if (nextName !== undefined) {
    changes.push(`nama ${student.fullName} → ${nextName}`);
    student.fullName = nextName;
    if (user) user.fullName = nextName;
  }
  if (nextPhone !== undefined) {
    changes.push(`no. HP ${student.phone || '-'} → ${nextPhone}`);
    student.phone = nextPhone;
    if (user) user.phone = nextPhone;
  }
  if (nextProdi !== undefined || nextFaculty !== undefined) {
    changes.push('fakultas/prodi');
    if (nextFaculty !== undefined) student.facultyId = nextFaculty;
    if (nextProdi !== undefined) student.studyProgramId = nextProdi;
  }
  if (changes.length > 0) {
    student.updatedAt = nowIso;
    if (user) user.updatedAt = nowIso;
  }
  return { ok: true, changes, nimChanged: nextNim !== undefined, oldNim, updatedRecords };
}
