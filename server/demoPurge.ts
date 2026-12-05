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
