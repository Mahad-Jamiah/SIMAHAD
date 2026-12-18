/**
 * Verifikasi Formulir Output Pembinaan & Kelulusan oleh Admin/Super Admin.
 *
 * Alur:
 * 1. Mahasantri mengirim formulir → tersimpan di `graduationSubmission` (status "Menunggu Verifikasi").
 *    Mahasantri tetap aktif, tetap di kamarnya, dan masih boleh mengubah isian.
 * 2. Admin menyetujui → isian dipindah ke `graduationOutput`, akun menjadi Alumni, kamar dilepas.
 * 3. Admin menolak → isian dibuang dan akses formulir dikunci kembali.
 * Tambahan: alumni yang terlanjur dikonversi dapat dikembalikan menjadi mahasantri aktif.
 */
import type { GraduationOutputRecord, SimahadDataset, Student, UserAccount } from '../types/simahad';

type GraduationDataset = Pick<SimahadDataset, 'students' | 'users' | 'rooms' | 'floors' | 'dormitories'>;

function findAccount(dataset: GraduationDataset, stu: Student): UserAccount | undefined {
  return dataset.users.find((u) => u.id === stu.userId || u.studentId === stu.id);
}

function recountRoom(dataset: GraduationDataset, roomId: string) {
  const room = dataset.rooms.find((r) => r.id === roomId);
  if (room) {
    room.occupiedCount = dataset.students.filter((s) => s.roomId === roomId && s.coachingStatus === 'AKTIF').length;
  }
}

export function isGraduationPending(stu: Pick<Student, 'graduationSubmission' | 'graduationOutput' | 'coachingStatus'>): boolean {
  return Boolean(stu.graduationSubmission) && !stu.graduationOutput && stu.coachingStatus !== 'SELESAI';
}

/** Menyimpan (atau memperbarui) kiriman formulir yang menunggu verifikasi. */
export function storeGraduationSubmission(stu: Student, record: GraduationOutputRecord, nowIso: string): 'CREATED' | 'UPDATED' {
  const existed = Boolean(stu.graduationSubmission);
  stu.graduationSubmission = {
    ...record,
    // Waktu kirim pertama dipertahankan agar urutan antrean verifikasi tidak berubah saat diedit.
    submittedAt: stu.graduationSubmission?.submittedAt || record.submittedAt,
    lastEditedAt: existed ? nowIso : undefined,
  };
  stu.updatedAt = nowIso;
  return existed ? 'UPDATED' : 'CREATED';
}

export type ApproveResult = { ok: true; record: GraduationOutputRecord; account?: UserAccount } | { ok: false; error: string };

/** Menyetujui kiriman: mahasantri resmi menjadi Alumni dan kamarnya dilepas. */
export function approveGraduationSubmission(dataset: GraduationDataset, stu: Student, nowIso: string): ApproveResult {
  if (!isGraduationPending(stu) || !stu.graduationSubmission) {
    return { ok: false, error: 'Tidak ada formulir kelulusan yang menunggu verifikasi.' };
  }
  const { lastEditedAt: _ignored, ...submission } = stu.graduationSubmission;
  const prevDorm = dataset.dormitories.find((d) => d.id === stu.dormitoryId);
  const prevFloor = dataset.floors.find((f) => f.id === stu.floorId);
  const prevRoom = dataset.rooms.find((r) => r.id === stu.roomId);
  const record: GraduationOutputRecord = {
    ...submission,
    releasedDormitoryName: prevDorm?.name ?? submission.releasedDormitoryName,
    releasedFloorName: prevFloor?.name ?? submission.releasedFloorName,
    releasedRoomNumber: prevRoom?.roomNumber ?? submission.releasedRoomNumber,
  };

  stu.graduationOutput = record;
  stu.graduationSubmission = undefined;
  stu.graduationFormUnlocked = false;
  stu.coachingStatus = 'SELESAI';
  stu.graduatedAt = nowIso;
  stu.graduationYear = record.graduationYear;
  if (record.postGradPhone) stu.phone = record.postGradPhone;
  const oldRoomId = stu.roomId;
  stu.roomId = '';
  stu.floorId = '';
  stu.updatedAt = nowIso;
  if (oldRoomId) recountRoom(dataset, oldRoomId);

  const account = findAccount(dataset, stu);
  if (account) {
    account.role = 'ALUMNI';
    account.roleLabel = 'Alumni Ma’had';
    account.graduatedAt = nowIso;
    account.scopeFloorId = undefined;
    account.requiresProfileOnboarding = false;
    account.updatedAt = nowIso;
  }
  return { ok: true, record, account };
}

/** Menolak kiriman: isian dibuang dan akses formulir dikunci kembali. */
export function rejectGraduationSubmission(stu: Student, nowIso: string): { ok: true } | { ok: false; error: string } {
  if (!isGraduationPending(stu)) return { ok: false, error: 'Tidak ada formulir kelulusan yang menunggu verifikasi.' };
  stu.graduationSubmission = undefined;
  stu.graduationFormUnlocked = false;
  stu.graduationFormUnlockedAt = undefined;
  stu.graduationFormUnlockedBy = undefined;
  stu.updatedAt = nowIso;
  return { ok: true };
}

export type RevertResult =
  | { ok: true; roomRestored: boolean; roomLabel?: string; account?: UserAccount }
  | { ok: false; error: string };

/**
 * Mengembalikan alumni yang terlanjur dikonversi menjadi mahasantri aktif.
 * Kamar lama dipulihkan bila masih ada dan belum penuh; bila tidak, Admin menempatkannya lewat Mutasi Kamar.
 */
export function revertAlumniToActive(dataset: GraduationDataset, stu: Student, nowIso: string): RevertResult {
  if (stu.coachingStatus !== 'SELESAI' && !stu.graduationOutput) {
    return { ok: false, error: 'Mahasantri ini tidak berstatus alumni.' };
  }
  const out = stu.graduationOutput;
  let roomRestored = false;
  let roomLabel: string | undefined;
  if (out?.releasedRoomNumber && stu.dormitoryId) {
    const floorsOfDorm = dataset.floors.filter((f) => f.dormitoryId === stu.dormitoryId);
    const preferredFloor = floorsOfDorm.find((f) => f.name === out.releasedFloorName);
    const candidates = dataset.rooms.filter(
      (r) =>
        r.dormitoryId === stu.dormitoryId &&
        r.roomNumber.toLowerCase() === out.releasedRoomNumber!.toLowerCase() &&
        (!preferredFloor || r.floorId === preferredFloor.id)
    );
    const room = candidates.find(
      (r) => dataset.students.filter((s) => s.roomId === r.id && s.coachingStatus === 'AKTIF').length < r.capacity
    );
    if (room) {
      stu.roomId = room.id;
      stu.floorId = room.floorId;
      roomRestored = true;
      roomLabel = `${dataset.floors.find((f) => f.id === room.floorId)?.name || ''} · Kamar ${room.roomNumber}`.trim();
    }
  }

  stu.graduationOutput = undefined;
  stu.graduationSubmission = undefined;
  stu.graduationFormUnlocked = false;
  stu.graduationFormUnlockedAt = undefined;
  stu.graduationFormUnlockedBy = undefined;
  stu.coachingStatus = 'AKTIF';
  stu.graduatedAt = undefined;
  stu.graduationYear = undefined;
  stu.updatedAt = nowIso;
  if (stu.roomId) recountRoom(dataset, stu.roomId);

  const account = findAccount(dataset, stu);
  if (account && account.role === 'ALUMNI') {
    account.role = 'MAHASANTRI';
    account.roleLabel = 'Mahasantri';
    account.graduatedAt = undefined;
    account.updatedAt = nowIso;
  }
  return { ok: true, roomRestored, roomLabel, account };
}
