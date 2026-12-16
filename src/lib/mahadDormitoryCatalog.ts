import type { Dormitory, Floor, Room, UserAccount } from '../types/simahad';

export interface FloorRoomSpec {
  id: string;
  dormitoryId: 'dorm_putra' | 'dorm_putri';
  floorNumber: number;
  name: string;
  floorLeaderId: string;
  mentorId: string;
  roomNumbers: string[];
}

export const DEFAULT_HERO_BANNER_URL =
  '/assets/aistudio/Vibrant_Blue-and-White_Campus_Courtyard_340c6a46.png';
export const DEFAULT_DORM_PUTRA_IMAGE_URL =
  '/assets/aistudio/Symmetrical_Blue-and-White_Campus_Building_276c6ca1.png';
export const DEFAULT_DORM_PUTRI_IMAGE_URL =
  '/assets/aistudio/Sunlit_Blue-Trimmed_Campus_Building_1cd3c30d.png';

export function normalizeDefaultDormitoryImageUrl(
  dormitoryId: string,
  category: 'PUTRA' | 'PUTRI',
  imageUrl?: string | null
): string {
  const trimmed = (imageUrl || '').trim();
  const defaultUrl =
    dormitoryId === 'dorm_putri' || category === 'PUTRI'
      ? DEFAULT_DORM_PUTRI_IMAGE_URL
      : DEFAULT_DORM_PUTRA_IMAGE_URL;
  if (
    !trimmed ||
    trimmed.includes('/assets/images/dorm_putra_exterior_') ||
    trimmed.includes('/assets/images/dorm_putri_exterior_')
  ) {
    return defaultUrl;
  }
  return trimmed;
}

export const OFFICIAL_FLOOR_SPECS: FloorRoomSpec[] = [
  // Ma’had Putra — 3 Lantai (43 kamar: 1..13, 14..28, 29..43)
  {
    id: 'floor_putra_1',
    dormitoryId: 'dorm_putra',
    floorNumber: 1,
    name: 'Lantai 1 Putra',
    floorLeaderId: 'usr_mudabbir_1',
    mentorId: 'usr_pengasuh_1',
    roomNumbers: Array.from({ length: 13 }, (_, idx) => String(idx + 1)), // 1..13 (13 kamar)
  },
  {
    id: 'floor_putra_2',
    dormitoryId: 'dorm_putra',
    floorNumber: 2,
    name: 'Lantai 2 Putra',
    floorLeaderId: 'usr_mudabbir_2',
    mentorId: 'usr_pengasuh_1',
    roomNumbers: Array.from({ length: 15 }, (_, idx) => String(idx + 14)), // 14..28 (15 kamar)
  },
  {
    id: 'floor_putra_3',
    dormitoryId: 'dorm_putra',
    floorNumber: 3,
    name: 'Lantai 3 Putra',
    floorLeaderId: 'usr_mudabbir_3',
    mentorId: 'usr_pengasuh_2',
    roomNumbers: Array.from({ length: 15 }, (_, idx) => String(idx + 29)), // 29..43 (15 kamar)
  },
  // Ma’had Putri — 4 Lantai (45 kamar)
  {
    id: 'floor_putri_1',
    dormitoryId: 'dorm_putri',
    floorNumber: 1,
    name: 'Lantai 1 Putri',
    floorLeaderId: 'usr_mudabbir_4',
    mentorId: 'usr_pengasuh_3',
    roomNumbers: ['103', '104', '105', '106', '107', '108', '110', '111', '112', '116', '117', '118'], // 12 kamar
  },
  {
    id: 'floor_putri_2',
    dormitoryId: 'dorm_putri',
    floorNumber: 2,
    name: 'Lantai 2 Putri',
    floorLeaderId: 'usr_mudabbir_5',
    mentorId: 'usr_pengasuh_3',
    roomNumbers: ['203', '204', '205', '206', '207', '208', '210', '211', '212', '213'], // 10 kamar
  },
  {
    id: 'floor_putri_3',
    dormitoryId: 'dorm_putri',
    floorNumber: 3,
    name: 'Lantai 3 Putri',
    floorLeaderId: 'usr_mudabbir_6',
    mentorId: 'usr_pengasuh_4',
    roomNumbers: ['303', '304', '305', '306', '307', '308', '310', '311', '312', '313', '316', '317', '318'], // 13 kamar
  },
  {
    id: 'floor_putri_4',
    dormitoryId: 'dorm_putri',
    floorNumber: 4,
    name: 'Lantai 4 Putri',
    floorLeaderId: 'usr_mudabbir_7',
    mentorId: 'usr_pengasuh_4',
    roomNumbers: ['403', '404', '405', '406', '407', '408', '410', '411', '412', '413'], // 10 kamar
  },
];

export const DEFAULT_ROOM_CAPACITY = 4;

export function buildOfficialRoomId(dormitoryId: 'dorm_putra' | 'dorm_putri', roomNumber: string): string {
  const sector = dormitoryId === 'dorm_putra' ? 'putra' : 'putri';
  return `room_${sector}_${roomNumber}`;
}

export function buildOfficialDormitories(): Dormitory[] {
  return [
    {
      id: 'dorm_putra',
      code: 'MP-01',
      name: 'Ma’had Putra',
      category: 'PUTRA',
      status: 'AKTIF',
      addressNote: 'Kompleks Ma’had Al-Jami’ah UIN Kendari — Gedung Putra (3 Lantai, 43 Kamar)',
      imageUrl: DEFAULT_DORM_PUTRA_IMAGE_URL,
    },
    {
      id: 'dorm_putri',
      code: 'MI-02',
      name: 'Ma’had Putri',
      category: 'PUTRI',
      status: 'AKTIF',
      addressNote: 'Kompleks Ma’had Al-Jami’ah UIN Kendari — Gedung Putri (4 Lantai, 45 Kamar)',
      imageUrl: DEFAULT_DORM_PUTRI_IMAGE_URL,
    },
  ];
}

export function buildOfficialFloors(): Floor[] {
  return OFFICIAL_FLOOR_SPECS.map((spec) => ({
    id: spec.id,
    dormitoryId: spec.dormitoryId,
    floorNumber: spec.floorNumber,
    name: spec.name,
    floorLeaderId: spec.floorLeaderId,
    mentorId: spec.mentorId,
  }));
}

export function buildOfficialRooms(capacity = DEFAULT_ROOM_CAPACITY): Room[] {
  const rooms: Room[] = [];
  for (const spec of OFFICIAL_FLOOR_SPECS) {
    for (const roomNumber of spec.roomNumbers) {
      rooms.push({
        id: buildOfficialRoomId(spec.dormitoryId, roomNumber),
        dormitoryId: spec.dormitoryId,
        floorId: spec.id,
        roomNumber,
        capacity,
        occupiedCount: 0,
        status: 'AKTIF',
        inventorySummary: `${capacity} Dipan, ${capacity} Lemari, 2 Meja Belajar, 1 Kipas Angin`,
      });
    }
  }
  return rooms;
}

export function createMudabbirahLantai4User(nowIso: string): UserAccount {
  return {
    id: 'usr_mudabbir_7',
    uid: 'usr_mudabbir_7',
    email: 'mudabbirah.i4@simahad.uinkendari.test',
    fullName: 'Mudabbirah Contoh Lantai 4 Putri',
    gender: 'PUTRI',
    phone: '08134003007',
    role: 'MUDABBIR',
    roleLabel: 'Mudabbirah Lantai 4 Putri',
    status: 'ACTIVE',
    scopeDormitoryId: 'dorm_putri',
    scopeFloorId: 'floor_putri_4',
    createdAt: '2025-08-01T01:00:00.000Z',
    updatedAt: nowIso,
  };
}
