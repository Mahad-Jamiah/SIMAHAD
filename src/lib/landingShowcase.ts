import {
  buildOfficialDormitories,
  DEFAULT_DORM_PUTRA_IMAGE_URL,
  DEFAULT_DORM_PUTRI_IMAGE_URL,
  DEFAULT_HERO_BANNER_URL,
  DEFAULT_ROOM_CAPACITY,
  OFFICIAL_FLOOR_SPECS,
} from './mahadDormitoryCatalog.ts';
import type { Dormitory, Floor, Room } from '../types/simahad.ts';

export type DormitoryShowcaseFilter = 'ALL' | 'PUTRA' | 'PUTRI';

/**
 * Ringkasan publik gedung asrama untuk beranda (strictly zero-PII: tanpa data
 * penghuni, tanpa nama mahasantri, dan tanpa status okupansi sensitif).
 */
export interface PublicDormitoryShowcase {
  id: string;
  code: string;
  name: string;
  category: 'PUTRA' | 'PUTRI';
  status: 'AKTIF' | 'NONAKTIF';
  addressNote: string;
  imageUrl?: string | null;
  floorCount: number;
  roomCount: number;
  capacityPerRoom: number;
  totalCapacity: number;
}

const LEGACY_STOCK_DORM_PATTERNS = [
  '/assets/images/dorm_putra_exterior_',
  '/assets/images/dorm_putri_exterior_',
  DEFAULT_DORM_PUTRA_IMAGE_URL,
  DEFAULT_DORM_PUTRI_IMAGE_URL,
];

const LEGACY_STOCK_HERO_PATTERNS = [
  '/assets/images/hero_campus_mahad_',
  DEFAULT_HERO_BANNER_URL,
];

export function isStockHeroImage(url?: string | null): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return true;
  return LEGACY_STOCK_HERO_PATTERNS.some((pattern) => trimmed === pattern || trimmed.includes(pattern));
}

export function isStockDormitoryImage(url?: string | null): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return true;
  return LEGACY_STOCK_DORM_PATTERNS.some((pattern) => trimmed === pattern || trimmed.includes(pattern));
}

/**
 * Memprioritaskan foto banner unggahan Super Admin; bila belum diunggah atau masih
 * memakai gambar bawaan lama, tampilkan visual editorial baru beranda.
 */
export function resolveLandingHeroImage(
  adminHeroUrl: string | null | undefined,
  editorialFallbackUrl: string
): { src: string; isCustomAdminPhoto: boolean } {
  const trimmed = (adminHeroUrl || '').trim();
  if (trimmed && !isStockHeroImage(trimmed)) {
    return { src: trimmed, isCustomAdminPhoto: true };
  }
  return { src: editorialFallbackUrl, isCustomAdminPhoto: false };
}

/**
 * Memprioritaskan foto gedung unggahan Admin pada data asrama; bila belum diunggah
 * atau masih memakai gambar bawaan lama, tampilkan visual arsitektur editorial baru.
 */
export function resolveLandingDormImage(
  category: 'PUTRA' | 'PUTRI',
  storedImageUrl: string | null | undefined,
  editorialPutraUrl: string,
  editorialPutriUrl: string
): { src: string; isCustomAdminPhoto: boolean } {
  const trimmed = (storedImageUrl || '').trim();
  if (trimmed && !isStockDormitoryImage(trimmed)) {
    return { src: trimmed, isCustomAdminPhoto: true };
  }
  return {
    src: category === 'PUTRI' ? editorialPutriUrl : editorialPutraUrl,
    isCustomAdminPhoto: false,
  };
}

export function getDefaultPublicDormitoryShowcase(): PublicDormitoryShowcase[] {
  const officialDorms = buildOfficialDormitories();
  return officialDorms.map((dorm) => {
    const dormFloors = OFFICIAL_FLOOR_SPECS.filter((f) => f.dormitoryId === dorm.id);
    const roomCount = dormFloors.reduce((sum, f) => sum + f.roomNumbers.length, 0);
    return {
      id: dorm.id,
      code: dorm.code,
      name: dorm.name,
      category: dorm.category,
      status: dorm.status,
      addressNote: dorm.addressNote,
      imageUrl: dorm.imageUrl,
      floorCount: dormFloors.length,
      roomCount,
      capacityPerRoom: DEFAULT_ROOM_CAPACITY,
      totalCapacity: roomCount * DEFAULT_ROOM_CAPACITY,
    };
  });
}

/**
 * Memproyeksikan data asrama aktif ke format publik tanpa PII dan tanpa angka okupansi
 * sensitif. Mengurutkan Ma'had Putra terlebih dahulu lalu Ma'had Putri.
 */
export function buildPublicDormitoryShowcase(
  dormitories: Dormitory[] | undefined,
  floors: Floor[] | undefined,
  rooms: Room[] | undefined
): PublicDormitoryShowcase[] {
  const activeDorms = (dormitories ?? []).filter((d) => d.status === 'AKTIF');
  if (activeDorms.length === 0) {
    return getDefaultPublicDormitoryShowcase();
  }

  const floorList = floors ?? [];
  const roomList = rooms ?? [];

  const projected: PublicDormitoryShowcase[] = activeDorms.map((dorm) => {
    const dormFloors = floorList.filter((f) => f.dormitoryId === dorm.id);
    const dormRooms = roomList.filter((r) => r.dormitoryId === dorm.id && r.status !== 'NONAKTIF');
    const officialFallbackFloors = OFFICIAL_FLOOR_SPECS.filter((f) => f.dormitoryId === dorm.id);

    const floorCount = dormFloors.length > 0 ? dormFloors.length : officialFallbackFloors.length;
    const roomCount =
      dormRooms.length > 0
        ? dormRooms.length
        : officialFallbackFloors.reduce((sum, f) => sum + f.roomNumbers.length, 0);
    const totalCapacity =
      dormRooms.length > 0
        ? dormRooms.reduce((sum, r) => sum + Math.max(1, Number(r.capacity) || DEFAULT_ROOM_CAPACITY), 0)
        : roomCount * DEFAULT_ROOM_CAPACITY;
    const capacityPerRoom =
      roomCount > 0 ? Math.round(totalCapacity / roomCount) : DEFAULT_ROOM_CAPACITY;

    return {
      id: dorm.id,
      code: dorm.code,
      name: dorm.name,
      category: dorm.category,
      status: dorm.status,
      addressNote: dorm.addressNote,
      imageUrl: dorm.imageUrl ?? null,
      floorCount,
      roomCount,
      capacityPerRoom,
      totalCapacity,
    };
  });

  return projected.sort((a, b) => {
    if (a.category === b.category) return a.name.localeCompare(b.name, 'id');
    return a.category === 'PUTRA' ? -1 : 1;
  });
}

export function filterPublicDormitories(
  items: PublicDormitoryShowcase[],
  filter: DormitoryShowcaseFilter
): PublicDormitoryShowcase[] {
  if (filter === 'ALL') return items;
  return items.filter((item) => item.category === filter);
}

export interface AutomaticAcademicTerm {
  coachingYear: string;
  semester: 'Ganjil' | 'Genap';
  periodLabel: string;
}

/**
 * Menghitung Tahun Pembinaan & Semester secara otomatis mengikuti kalender akademik
 * perguruan tinggi (Agustus–Januari: Semester Ganjil; Februari–Juli: Semester Genap).
 */
export function computeAutomaticAcademicTerm(referenceDate: Date = new Date()): AutomaticAcademicTerm {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth(); // 0 = Jan, 7 = Aug, 11 = Dec

  if (month >= 7) {
    // Agustus – Desember: Semester Ganjil tahun berjalan / tahun berikutnya
    const coachingYear = `${year}/${year + 1}`;
    return {
      coachingYear,
      semester: 'Ganjil',
      periodLabel: `Semester Ganjil ${coachingYear}`,
    };
  }

  if (month === 0) {
    // Januari: kelanjutan Semester Ganjil tahun sebelumnya / tahun berjalan
    const coachingYear = `${year - 1}/${year}`;
    return {
      coachingYear,
      semester: 'Ganjil',
      periodLabel: `Semester Ganjil ${coachingYear}`,
    };
  }

  // Februari – Juli: Semester Genap tahun sebelumnya / tahun berjalan
  const coachingYear = `${year - 1}/${year}`;
  return {
    coachingYear,
    semester: 'Genap',
    periodLabel: `Semester Genap ${coachingYear}`,
  };
}

