/**
 * Menghapus akun dan data demonstrasi/simulasi tanpa menyentuh data nyata.
 *
 * Data demo dibuat secara deterministik oleh createSyntheticDemoDataset, jadi data demo
 * dikenali dengan tepat: rekaman yang id-nya ada di dataset demo tetapi tidak ada di
 * dataset kosong (data awal resmi). Rekaman nyata yang dibuat pengguna memakai id acak,
 * sehingga tidak pernah ikut terhapus. Rekaman milik akun/mahasantri demo yang dibuat
 * kemudian (mis. notifikasi, presensi saat uji coba) juga ikut dihapus.
 *
 * Data acuan (kategori kegiatan, aturan disiplin, indikator evaluasi, gedung, lantai,
 * kamar, fakultas, prodi) tetap dipertahankan karena dapat dipakai oleh data nyata.
 */
import type { SimahadDataset } from '../src/types/simahad.ts';
import { PRIMARY_SUPER_ADMIN_ID } from '../src/lib/dataProtection.ts';

const REFERENCE_COLLECTIONS = new Set([
  'faculties',
  'studyPrograms',
  'dormitories',
  'floors',
  'rooms',
  'activityCategories',
  'disciplineRules',
  'evaluationIndicators',
  'finalExamSubjects',
]);

export interface DemoPurgeResult {
  removedUserIds: string[];
  removedUsers: number;
  removedStudents: number;
  removedRecords: number;
}

type AnyRecord = Record<string, unknown> & { id?: string };

function idsOf(list: unknown): Set<string> {
  return new Set(Array.isArray(list) ? list.map((x: AnyRecord) => x?.id).filter((id): id is string => typeof id === 'string') : []);
}

/** Jumlah akun demo yang masih ada (untuk ditampilkan/diputuskan). */
export function countDemoUsers(dataset: SimahadDataset, demoSeed: SimahadDataset, emptySeed: SimahadDataset): number {
  const emptyIds = idsOf(emptySeed.users);
  const demoIds = idsOf(demoSeed.users);
  return dataset.users.filter((u) => demoIds.has(u.id) && !emptyIds.has(u.id) && u.id !== PRIMARY_SUPER_ADMIN_ID).length;
}

export function purgeSyntheticDemoData(
  dataset: SimahadDataset,
  demoSeed: SimahadDataset,
  emptySeed: SimahadDataset
): DemoPurgeResult {
  const ds = dataset as unknown as Record<string, unknown>;
  const demo = demoSeed as unknown as Record<string, unknown>;
  const empty = emptySeed as unknown as Record<string, unknown>;

  const demoOnly = (key: string): Set<string> => {
    const keep = idsOf(empty[key]);
    return new Set([...idsOf(demo[key])].filter((id) => !keep.has(id)));
  };

  const removedUserIds = new Set([...demoOnly('users')].filter((id) => id !== PRIMARY_SUPER_ADMIN_ID));
  const removedStudentIds = demoOnly('students');
  // Mahasantri yang tertaut ke akun demo juga dianggap demo.
  for (const s of dataset.students) if (removedUserIds.has(s.userId)) removedStudentIds.add(s.id);

  const before = { users: dataset.users.length, students: dataset.students.length };
  let removedRecords = 0;

  const ownedByDemo = (rec: AnyRecord): boolean =>
    (typeof rec.userId === 'string' && removedUserIds.has(rec.userId)) ||
    (typeof rec.studentId === 'string' && removedStudentIds.has(rec.studentId));

  for (const key of Object.keys(ds)) {
    const list = ds[key];
    if (!Array.isArray(list) || REFERENCE_COLLECTIONS.has(key)) continue;
    const seedIds = key === 'users' ? removedUserIds : key === 'students' ? removedStudentIds : demoOnly(key);
    const kept = (list as AnyRecord[]).filter((rec) => {
      if (!rec || typeof rec !== 'object') return true;
      if (typeof rec.id === 'string' && seedIds.has(rec.id)) return false;
      if (key !== 'users' && ownedByDemo(rec)) return false;
      return true;
    });
    // Anggota/entri milik mahasantri demo di dalam rekaman nyata (mis. kelompok halaqah).
    for (const rec of kept) {
      for (const [field, value] of Object.entries(rec)) {
        if (Array.isArray(value) && value.some((v) => v && typeof v === 'object' && 'studentId' in v)) {
          rec[field] = value.filter((v: AnyRecord) => !(typeof v?.studentId === 'string' && removedStudentIds.has(v.studentId)));
        }
      }
    }
    if (key !== 'users' && key !== 'students') removedRecords += list.length - kept.length;
    ds[key] = kept;
  }

  dataset.demoSeeded = false;
  return {
    removedUserIds: [...removedUserIds],
    removedUsers: before.users - dataset.users.length,
    removedStudents: before.students - dataset.students.length,
    removedRecords,
  };
}

/**
 * Menambahkan akun dan data simulasi secara aman tanpa menimpa data nyata,
 * akun terdaftar, atau logo/gambar lembaga yang sudah ada.
 */
export function mergeSyntheticDemoData(
  dataset: SimahadDataset,
  demoSeed: SimahadDataset
): { addedUsers: number; addedStudents: number; addedRecords: number } {
  const ds = dataset as unknown as Record<string, unknown>;
  const demo = demoSeed as unknown as Record<string, unknown>;

  const existingUserIds = new Set(dataset.users.map((u) => u.id));
  const existingUserEmails = new Set(dataset.users.map((u) => u.email.trim().toLowerCase()).filter(Boolean));
  const existingStudentIds = new Set(dataset.students.map((s) => s.id));
  const existingStudentNims = new Set(dataset.students.map((s) => s.nim.trim().toLowerCase()).filter(Boolean));

  let addedUsers = 0;
  for (const demoUser of demoSeed.users) {
    if (demoUser.id === PRIMARY_SUPER_ADMIN_ID) continue;
    if (existingUserIds.has(demoUser.id)) continue;
    const emailKey = demoUser.email.trim().toLowerCase();
    if (emailKey && existingUserEmails.has(emailKey)) continue;
    dataset.users.push({ ...demoUser });
    existingUserIds.add(demoUser.id);
    if (emailKey) existingUserEmails.add(emailKey);
    addedUsers += 1;
  }

  let addedStudents = 0;
  for (const demoStu of demoSeed.students) {
    if (existingStudentIds.has(demoStu.id)) continue;
    const nimKey = demoStu.nim.trim().toLowerCase();
    if (nimKey && existingStudentNims.has(nimKey)) continue;
    dataset.students.push({ ...demoStu });
    existingStudentIds.add(demoStu.id);
    if (nimKey) existingStudentNims.add(nimKey);
    addedStudents += 1;
  }

  let addedRecords = 0;
  for (const key of Object.keys(demo)) {
    if (key === 'users' || key === 'students') continue;
    // Jangan ubah indikator evaluasi bila sudah ada agar total bobot 100% tetap terjaga.
    if (key === 'evaluationIndicators' && Array.isArray(ds[key]) && (ds[key] as unknown[]).length > 0) {
      continue;
    }
    const demoList = demo[key];
    const targetList = ds[key];
    if (!Array.isArray(demoList) || !Array.isArray(targetList)) continue;
    const existingIds = idsOf(targetList);
    for (const item of demoList as AnyRecord[]) {
      if (item && typeof item === 'object' && typeof item.id === 'string' && !existingIds.has(item.id)) {
        targetList.push(item);
        existingIds.add(item.id);
        if (!REFERENCE_COLLECTIONS.has(key)) addedRecords += 1;
      }
    }
  }

  // Hitung ulang jumlah penghuni kamar secara akurat.
  const roomCounts = new Map<string, number>();
  for (const stu of dataset.students) {
    if (stu.roomId) roomCounts.set(stu.roomId, (roomCounts.get(stu.roomId) ?? 0) + 1);
  }
  for (const room of dataset.rooms) {
    room.occupiedCount = roomCounts.get(room.id) ?? 0;
  }

  dataset.demoSeeded = true;
  return { addedUsers, addedStudents, addedRecords };
}

