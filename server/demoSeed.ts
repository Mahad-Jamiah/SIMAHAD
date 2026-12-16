import { generateDynamicQrToken } from '../src/lib/qrTokenEngine.ts';
import {
  buildDefaultReligiousSettings,
  computeMutabaahScore,
  computeTahfidzFinalScore,
  gradeTahfidzScore,
  shiftDate,
  todayWitaDate,
} from '../src/lib/religiousCoaching.ts';
import { SURAHS } from '../src/lib/quranCatalog.ts';
import { buildDefaultPermitNumbering } from '../src/lib/letterAdministration.ts';
import { DEFAULT_MAHAD_ACTIVITY_CATEGORIES } from '../src/lib/activitySchedule.ts';
import { buildGraduationOutputRecord } from '../src/lib/alumniOutput.ts';
import { buildDefaultFinalExamSubjects, buildFinalExamScoreRecord } from '../src/lib/finalExam.ts';
import { UIN_KENDARI_FACULTIES, UIN_KENDARI_STUDY_PROGRAMS } from '../src/lib/uinKendariAcademics.ts';
import {
  buildOfficialDormitories,
  buildOfficialFloors,
  buildOfficialRoomId,
  buildOfficialRooms,
  createMudabbirahLantai4User,
} from '../src/lib/mahadDormitoryCatalog.ts';
import type {
  Achievement,
  Activity,
  ActivityCategory,
  Announcement,
  AttendanceCorrection,
  AttendanceRecord,
  AttendanceSession,
  AuditLog,
  CoachingJournal,
  DisciplineRule,
  Dormitory,
  EvaluationIndicator,
  EvaluationRecord,
  FacilityReport,
  Faculty,
  Floor,
  InstitutionSettings,
  LetterRecord,
  NotificationItem,
  PermissionRequest,
  Room,
  RoomTransfer,
  SimahadDataset,
  Student,
  StudyProgram,
  UserAccount,
  ViolationRecord,
} from '../src/types/simahad.ts';
import { createDefaultLockedMahadProfile } from '../src/lib/mahadProfile.ts';

const MALE_FIRST_NAMES = [
  'Ahmad', 'Muhammad', 'Fauzan', 'Rizky', 'Ilham', 'Rahmat', 'Arif', 'Hidayat', 'Zulfikar', 'Irfan',
  'Syarif', 'Wahyu', 'Fajar', 'Farhan', 'Hafizh', 'Akbar', 'Yusuf', 'Imran', 'Lukman', 'Naufal',
  'Salman', 'Rasyid', 'Kamil', 'Iqbal', 'Haikal', 'Dzaki', 'Alif', 'Fikri', 'Taufiq', 'Ridwan',
];

const MALE_LAST_NAMES = [
  'Pratama', 'Hidayatullah', 'Saputra', 'Ramadhan', 'Mubarok', 'Hakim', 'Nugroho', 'Maulana', 'Firdaus', 'Anwar',
  'Kurniawan', 'Syahputra', 'Al-Faruq', 'Nasution', 'Hasibuan', 'Wijaya', 'Setiawan', 'Basyir', 'Aziz', 'Mansur',
];

const FEMALE_FIRST_NAMES = [
  'Aisyah', 'Siti', 'Nurul', 'Fatimah', 'Rahmawati', 'Khairunnisa', 'Nabila', 'Salwa', 'Zahra', 'Hafsah',
  'Mawaddah', 'Syifa', 'Aulia', 'Humaira', 'Annisa', 'Safira', 'Wardah', 'Luthfiyah', 'Hasnah', 'Raudhah',
  'Amirah', 'Nadia', 'Rizka', 'Salsabila', 'Mutmainnah', 'Fauziah', 'Zakia', 'Balqis', 'Miftahul', 'Shofiyah',
];

const FEMALE_LAST_NAMES = [
  'Azzahra', 'Ramadhani', 'Putri', 'Sari', 'Fitriani', 'Mulyani', 'Lestari', 'Hasan', 'Kamilah', 'Maharani',
  'Wulandari', 'Ningsih', 'Puspita', 'Cahyani', 'Kusuma', 'Amalia', 'Rahma', 'Fadillah', 'Kartika', 'Utami',
];

export function createInitialInstitution(): InstitutionSettings {
  return {
    id: 'main',
    appName: 'SIMA’HAD',
    fullName: 'Sistem Informasi Ma’had Al-Jami’ah UIN Kendari',
    unitName: 'UPT. Ma’had Al-Jami’ah',
    parentInstitution: 'Universitas Islam Negeri Kendari',
    tagline: 'Integrasi Digital Pembinaan dan Pengasuhan Mahasantri',
    leaderName: 'Dr. H. Danial, Lc., M.Th.I.',
    leaderTitle: 'Kepala UPT. Ma’had Al-Jami’ah',
    leaderNip: '',
    address: 'Jl. Sultan Qaimuddin No. 17, Baruga, Kota Kendari, Sulawesi Tenggara 93116',
    phone: '085287671947',
    email: 'mahad@iainkendari.ac.id',
    website: 'mahad.uinkendari.ac.id',
    logoDataUrl: null,
    heroBannerDataUrl: null,
    activeCoachingYear: '2025/2026',
    activePeriod: 'Semester Ganjil 2025/2026',
    qrRotationMinutes: 20,
    lateThresholdMinutes: 15,
    mahadProfile: createDefaultLockedMahadProfile('UPT. Ma’had Al-Jami’ah'),
    // Sentinel epoch timestamp so untouched seed data NEVER overrides newer admin settings stored in Firestore
    updatedAt: '1970-01-01T00:00:00.000Z',
  };
}

export function createSyntheticDemoDataset(qrSecret: string): SimahadDataset {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayYmd = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  const faculties: Faculty[] = UIN_KENDARI_FACULTIES.map((f) => ({ ...f }));
  const studyPrograms: StudyProgram[] = UIN_KENDARI_STUDY_PROGRAMS.map((p) => ({ ...p }));

  // 2 Gedung Ma’had (Ma’had Putra: 3 Lantai / 43 Kamar & Ma’had Putri: 4 Lantai / 45 Kamar)
  const dormitories: Dormitory[] = buildOfficialDormitories();

  // Staff Accounts: 1 Super Admin, 1 Admin/Operator, 2 Pimpinan, 4 Pengasuh, 6 Mudabbir/Mudabbirah
  const staffUsers: UserAccount[] = [
    {
      id: 'usr_super_admin',
      uid: 'usr_super_admin',
      email: 'susenlatu971@gmail.com',
      fullName: 'Administrator Utama SIMA’HAD',
      gender: 'PUTRA',
      phone: '08114001000',
      role: 'SUPER_ADMIN',
      roleLabel: 'Super Admin',
      status: 'ACTIVE',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_admin_op',
      uid: 'usr_admin_op',
      email: 'operator@simahad.uinkendari.test',
      fullName: 'Operator Contoh, S.Kom.',
      gender: 'PUTRA',
      phone: '08114001001',
      role: 'ADMIN_OPERATOR',
      roleLabel: 'Administrator / Operator',
      status: 'ACTIVE',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_pimpinan_1',
      uid: 'usr_pimpinan_1',
      email: 'kepala.mahad@simahad.uinkendari.test',
      nip: '190001012000011001',
      identityType: 'NIP',
      employmentStatus: 'ASN',
      staffCategory: 'MUDIR',
      fullName: 'Dr. Mudir Contoh, M.Ag.',
      gender: 'PUTRA',
      phone: '08114001002',
      role: 'PIMPINAN',
      roleLabel: 'Kepala UPT. Ma’had Al-Jami’ah',
      status: 'ACTIVE',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_pimpinan_2',
      uid: 'usr_pimpinan_2',
      email: 'sekretaris.mahad@simahad.uinkendari.test',
      nip: '190001022000012002',
      identityType: 'NIP',
      employmentStatus: 'ASN',
      staffCategory: 'SEKRETARIS',
      fullName: 'Dr. Sekretaris Contoh, M.Pd.',
      gender: 'PUTRA',
      phone: '08114001003',
      role: 'PIMPINAN',
      roleLabel: 'Sekretaris',
      status: 'ACTIVE',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    // Pengasuh (Murabbi / Murabbiyah) + Musyrif Putra + Musyrifah Putri
    {
      id: 'usr_pengasuh_1',
      uid: 'usr_pengasuh_1',
      email: 'musyrif.1@simahad.uinkendari.test',
      nip: '190001032000011003',
      identityType: 'NIP',
      employmentStatus: 'ASN',
      staffCategory: 'PENGASUH',
      fullName: "Ust. Musyrif Contoh 1, M.Ag.",
      gender: 'PUTRA',
      phone: '08124002001',
      role: 'PENGASUH',
      roleLabel: 'Murabbi',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putra',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_pengasuh_2',
      uid: 'usr_pengasuh_2',
      email: 'musyrif.2@simahad.uinkendari.test',
      identityNumber: 'MSF-202501',
      identityType: 'ID_PENGURUS',
      employmentStatus: 'NON_ASN',
      staffCategory: 'MUSYRIF',
      fullName: 'Ust. Musyrif Contoh 2, M.Ag.',
      gender: 'PUTRA',
      phone: '08124002002',
      role: 'PENGASUH',
      roleLabel: 'Musyrif',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putra',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_pengasuh_3',
      uid: 'usr_pengasuh_3',
      email: 'musyrifah.1@simahad.uinkendari.test',
      identityNumber: '9900010101000001',
      identityType: 'NIK',
      employmentStatus: 'NON_ASN',
      staffCategory: 'PENGASUH',
      fullName: 'Ustzh. Musyrifah Contoh 1, M.Pd.',
      gender: 'PUTRI',
      phone: '08124002003',
      role: 'PENGASUH',
      roleLabel: 'Murabbiyah',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putri',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_pengasuh_4',
      uid: 'usr_pengasuh_4',
      email: 'musyrifah.2@simahad.uinkendari.test',
      identityNumber: 'MSFH-202501',
      identityType: 'ID_PENGURUS',
      employmentStatus: 'NON_ASN',
      staffCategory: 'MUSYRIFAH',
      fullName: 'Ustzh. Musyrifah Contoh 2, S.Pd.',
      gender: 'PUTRI',
      phone: '08124002004',
      role: 'PENGASUH',
      roleLabel: 'Musyrifah',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putri',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    // 6 Mudabbir / Mudabbirah (1 per lantai)
    {
      id: 'usr_mudabbir_1',
      uid: 'usr_mudabbir_1',
      email: 'mudabbir.p1@simahad.uinkendari.test',
      fullName: 'Mudabbir Contoh Lantai 1 Putra',
      gender: 'PUTRA',
      phone: '08134003001',
      role: 'MUDABBIR',
      roleLabel: 'Mudabbir Lantai 1 Putra',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putra',
      scopeFloorId: 'floor_putra_1',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_mudabbir_2',
      uid: 'usr_mudabbir_2',
      email: 'mudabbir.p2@simahad.uinkendari.test',
      fullName: 'Mudabbir Contoh Lantai 2 Putra',
      gender: 'PUTRA',
      phone: '08134003002',
      role: 'MUDABBIR',
      roleLabel: 'Mudabbir Lantai 2 Putra',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putra',
      scopeFloorId: 'floor_putra_2',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_mudabbir_3',
      uid: 'usr_mudabbir_3',
      email: 'mudabbir.p3@simahad.uinkendari.test',
      fullName: 'Mudabbir Contoh Lantai 3 Putra',
      gender: 'PUTRA',
      phone: '08134003003',
      role: 'MUDABBIR',
      roleLabel: 'Mudabbir Lantai 3 Putra',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putra',
      scopeFloorId: 'floor_putra_3',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_mudabbir_4',
      uid: 'usr_mudabbir_4',
      email: 'mudabbirah.i1@simahad.uinkendari.test',
      fullName: 'Mudabbirah Contoh Lantai 1 Putri',
      gender: 'PUTRI',
      phone: '08134003004',
      role: 'MUDABBIR',
      roleLabel: 'Mudabbirah Lantai 1 Putri',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putri',
      scopeFloorId: 'floor_putri_1',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_mudabbir_5',
      uid: 'usr_mudabbir_5',
      email: 'mudabbirah.i2@simahad.uinkendari.test',
      fullName: 'Mudabbirah Contoh Lantai 2 Putri',
      gender: 'PUTRI',
      phone: '08134003005',
      role: 'MUDABBIR',
      roleLabel: 'Mudabbirah Lantai 2 Putri',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putri',
      scopeFloorId: 'floor_putri_2',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    {
      id: 'usr_mudabbir_6',
      uid: 'usr_mudabbir_6',
      email: 'mudabbirah.i3@simahad.uinkendari.test',
      fullName: 'Mudabbirah Contoh Lantai 3 Putri',
      gender: 'PUTRI',
      phone: '08134003006',
      role: 'MUDABBIR',
      roleLabel: 'Mudabbirah Lantai 3 Putri',
      status: 'ACTIVE',
      scopeDormitoryId: 'dorm_putri',
      scopeFloorId: 'floor_putri_3',
      createdAt: '2025-08-01T01:00:00.000Z',
      updatedAt: nowIso,
    },
    createMudabbirahLantai4User(nowIso),
  ];

  // 7 Lantai Resmi (3 Lantai Putra, 4 Lantai Putri) & 88 Kamar Resmi (43 Putra, 45 Putri)
  const floors: Floor[] = buildOfficialFloors();
  const rooms: Room[] = buildOfficialRooms();

  // 120 Mahasantri (60 Putra across 3 floors = 20/floor, 60 Putri across 4 floors = 15/floor)
  const students: Student[] = [];
  const studentUsers: UserAccount[] = [];
  let seq = 1;

  floors.forEach((fl) => {
    const isPutra = fl.dormitoryId === 'dorm_putra';
    const floorRooms = rooms.filter((rm) => rm.floorId === fl.id);
    const studentsOnFloor = isPutra ? 20 : 15;

    for (let idxOnFloor = 0; idxOnFloor < studentsOnFloor; idxOnFloor++) {
      const isSampleAlumni = seq === 120;
      const room = floorRooms[idxOnFloor % floorRooms.length];
      if (!isSampleAlumni) {
        room.occupiedCount += 1;
      }

      const firstPool = isPutra ? MALE_FIRST_NAMES : FEMALE_FIRST_NAMES;
      const lastPool = isPutra ? MALE_LAST_NAMES : FEMALE_LAST_NAMES;
      const firstName = firstPool[(seq * 3 + idxOnFloor) % firstPool.length];
      const lastName = lastPool[(seq * 5 + fl.floorNumber) % lastPool.length];
      const fullName = `${firstName} ${lastName}`;

      const prodi = studyPrograms[seq % studyPrograms.length];
      const nim = `2025${String(prodi.facultyId === 'fac_ftik' ? '01' : prodi.facultyId === 'fac_febi' ? '02' : prodi.facultyId === 'fac_fuad' ? '03' : '04')}${String(seq).padStart(4, '0')}`;
      const studentId = `stu_${String(seq).padStart(3, '0')}`;
      const userId = `usr_${studentId}`;
      const email = `mahasantri.${String(seq).padStart(3, '0')}@simahad.uinkendari.test`;

      const sultraOrigins = [
        { city: 'Kota Kendari', district: 'Baruga', village: 'Baruga', postal: '93116', street: 'Jl. Sultan Qaimuddin No.' },
        { city: 'Kab. Konawe', district: 'Unaaha', village: 'Tuoy', postal: '93411', street: 'Jl. Poros Unaaha No.' },
        { city: 'Kab. Konawe Selatan', district: 'Andoolo', village: 'Potoro', postal: '93811', street: 'Jl. Trans Sulawesi No.' },
        { city: 'Kab. Kolaka', district: 'Kolaka', village: 'Lamokato', postal: '93511', street: 'Jl. Pemuda Kolaka No.' },
        { city: 'Kota Baubau', district: 'Murhum', village: 'Wajo', postal: '93724', street: 'Jl. Betoambari No.' },
        { city: 'Kab. Muna', district: 'Katobu', village: 'Raha I', postal: '93611', street: 'Jl. Jend. Sudirman Raha No.' },
        { city: 'Kab. Bombana', district: 'Rumbia', village: 'Kasipute', postal: '93771', street: 'Jl. Poros Kasipute No.' },
        { city: 'Kab. Kolaka Utara', district: 'Lasusua', village: 'Lasusua', postal: '93911', street: 'Jl. Trans Lasusua No.' },
        { city: 'Kab. Buton', district: 'Pasarwajo', village: 'Pasarwajo', postal: '93754', street: 'Jl. Raya Pasarwajo No.' },
        { city: 'Kab. Wakatobi', district: 'Wangi-Wangi', village: 'Pongo', postal: '93791', street: 'Jl. Merdeka Wangi-Wangi No.' },
        { city: 'Kab. Konawe Utara', district: 'Asera', village: 'Wanggudu', postal: '93354', street: 'Jl. Poros Asera No.' },
        { city: 'Kab. Kolaka Timur', district: 'Tirawuta', village: 'Rate-Rate', postal: '93572', street: 'Jl. Poros Rate-Rate No.' },
      ];
      const origin = sultraOrigins[seq % sultraOrigins.length];
      const fatherNames = ['H. La Ode Syamsuddin', 'Abdul Rahman', 'Muh. Darwis', 'H. Hasanuddin', 'Irwan Setiawan', 'Samsul Bahri', 'H. Rustam Efendi', 'Zainuddin', 'M. Nasir', 'Bachtiar'];
      const motherNames = ['Hj. St. Aminah', 'Nurhayati', 'Rahmawati', 'St. Fatimah', 'Hasniati', 'Murniati', 'Suharni', 'Rosmawati', 'Nurlaila', 'Marwah'];
      const fatherJobs = ['Petani / Pekebun', 'Wiraswasta', 'Nelayan', 'Pedagang', 'Buruh Harian', 'PNS / ASN', 'Sopir / Jasa Transportasi'];
      const motherJobs = ['Ibu Rumah Tangga', 'Pedagang Kecil', 'Penjahit', 'Petani / Pekebun', 'Guru Honorer'];
      const educations = ['SD / Sederajat', 'SMP / Sederajat', 'SMA / MA / SMK', 'D3 / Sarjana (S1)'];
      const incomes = ['< Rp 1.000.000', 'Rp 1.000.000 – Rp 2.000.000', 'Rp 2.000.000 – Rp 3.500.000'];
      const bloodTypes = ['O', 'A', 'B', 'AB'];

      const fatherName = fatherNames[(seq * 2) % fatherNames.length];
      const motherName = motherNames[(seq * 3) % motherNames.length];
      const fatherPhone = `0812${String(71000000 + seq)}`;
      const motherPhone = `0853${String(81000000 + seq)}`;
      const guardianUsesUncle = seq % 5 === 0;
      const guardianName = guardianUsesUncle ? `H. ${lastName} (Paman)` : fatherName;
      const guardianRelation = guardianUsesUncle ? 'Paman / Keluarga Terdekat' : 'Ayah Kandung';
      const guardianPhone = guardianUsesUncle ? `0853${String(91000000 + seq)}` : fatherPhone;
      const fullStreet = `${origin.street} ${(seq % 48) + 1}`;
      const rtRw = `00${(seq % 6) + 1} / 00${(seq % 4) + 1}`;
      const fullAddressText = `${fullStreet}, Kel/Desa ${origin.village}, Kec. ${origin.district}, ${origin.city}, Sulawesi Tenggara`;

      const quranPool = ['5 Juz', '10 Juz', '15 Juz', '20 Juz', '25 Juz', '30 Juz'];
      const hadithPool = ['5 Hadits', '10 Hadits', '25 Hadits', '50 Hadits', '100 Hadits'];
      const langPools: string[][] = [
        ['Bahasa Arab'],
        ['Bahasa Inggris'],
        ['Bahasa Arab', 'Bahasa Inggris'],
        ['Bahasa Arab', 'Bahasa Mandarin'],
        ['Bahasa Inggris', 'Bahasa Jerman'],
      ];
      const sportsPool = [
        'Futsal & Panahan',
        'Bulu Tangkis & Tenis Meja',
        'Kaligrafi & Tilawah',
        'Voli & Lari Pagi',
        'Pidato Bahasa Arab & Debat Ilmiah',
        'Pencak Silat & Bela Diri',
      ];
      const entryQuranCat = isSampleAlumni ? '20 Juz' : quranPool[seq % quranPool.length];
      const entryHadithCat = isSampleAlumni ? '25 Hadits' : hadithPool[seq % hadithPool.length];
      const entryLangs = isSampleAlumni ? ['Bahasa Arab'] : langPools[seq % langPools.length];
      const entrySports = isSampleAlumni ? 'Tilawah Al-Qur’an & Bulu Tangkis' : sportsPool[seq % sportsPool.length];
      const sampleAlumniGradIso = '2025-07-15T06:00:00.000Z';

      const baseStudent: Student = {
        id: studentId,
        userId,
        nim: isSampleAlumni ? '2023010120' : nim,
        fullName: isSampleAlumni ? 'Aisyah Nur Rahmadani' : fullName,
        gender: isPutra ? 'PUTRA' : 'PUTRI',
        birthPlaceDate: `${origin.city.replace(/^Kab\. |^Kota /, '')}, ${String((seq % 27) + 1).padStart(2, '0')} ${['Januari', 'Maret', 'Mei', 'Agustus', 'Oktober'][seq % 5]} ${isSampleAlumni ? 2005 : 2006}`,
        nik: `7471${String((seq % 12) + 10)}${String((seq % 27) + 1).padStart(2, '0')}0506${String(1000 + seq)}`,
        religion: 'Islam',
        citizenship: 'WNI (Indonesia)',
        bloodType: bloodTypes[seq % bloodTypes.length],
        facultyId: prodi.facultyId,
        studyProgramId: prodi.id,
        cohort: isSampleAlumni ? '2023' : seq % 4 === 0 ? '2024' : '2025',
        phone: `0852${String(41000000 + seq)}`,
        email: isSampleAlumni ? 'alumni.2025@simahad.uinkendari.test' : email,
        kipStatus: isSampleAlumni ? 'NON_KIP' : seq % 15 === 0 ? 'EVALUASI' : 'AKTIF_KIP',
        entryYear: isSampleAlumni ? '2023' : seq % 4 === 0 ? '2024' : '2025',
        coachingPeriod: isSampleAlumni ? 'Tahun Akademik 2023/2025 (Lulus)' : 'Semester Ganjil 2025/2026',
        coachingStatus: isSampleAlumni ? 'SELESAI' : seq === 119 ? 'CUTI' : 'AKTIF',
        dormitoryId: fl.dormitoryId,
        floorId: isSampleAlumni ? '' : fl.id,
        roomId: isSampleAlumni ? '' : room.id,
        mentorId: fl.mentorId ?? 'usr_pengasuh_1',
        floorLeaderId: fl.floorLeaderId ?? 'usr_mudabbir_1',
        coachingGroupId: `grp_${fl.id}`,
        address: fullStreet,
        rtRw,
        village: origin.village,
        district: origin.district,
        city: origin.city,
        province: 'Sulawesi Tenggara',
        postalCode: origin.postal,
        residenceType: isSampleAlumni
          ? 'Alumni Ma’had (Domisili Pribadi / Keluarga)'
          : 'Asrama UPT. Ma’had Al-Jami’ah (Domisili Asal Bersama Orang Tua)',
        fatherName,
        fatherAliveStatus: 'Masih Hidup',
        fatherEducation: educations[seq % educations.length],
        fatherOccupation: fatherJobs[seq % fatherJobs.length],
        fatherIncomeRange: incomes[seq % incomes.length],
        fatherPhone,
        motherName,
        motherAliveStatus: 'Masih Hidup',
        motherEducation: educations[(seq + 1) % educations.length],
        motherOccupation: motherJobs[seq % motherJobs.length],
        motherIncomeRange: incomes[0],
        motherPhone,
        parentsAddress: fullAddressText,
        guardianName,
        guardianRelation,
        guardianOccupation: guardianUsesUncle ? 'Wiraswasta' : fatherJobs[seq % fatherJobs.length],
        guardianPhone,
        guardianAddress: fullAddressText,
        emergencyContact: `${motherName} (${motherPhone})`,
        guardianContact: `${guardianName} (${guardianPhone})`,
        quranMemorizationCategory: entryQuranCat,
        quranMemorizationCustom: '',
        hadithMemorizationCategory: entryHadithCat,
        hadithMemorizationCustom: '',
        foreignLanguages: entryLangs,
        foreignLanguageCustom: '',
        sportsInterest: entrySports,
        profileCompleted: true,
        graduationFormUnlocked: false,
        createdAt: isSampleAlumni ? '2023-08-15T02:00:00.000Z' : '2025-08-15T02:00:00.000Z',
        updatedAt: nowIso,
      };

      if (isSampleAlumni) {
        const dormObj = dormitories.find((d) => d.id === fl.dormitoryId);
        baseStudent.graduatedAt = sampleAlumniGradIso;
        baseStudent.graduationYear = '2025';
        baseStudent.graduationOutput = buildGraduationOutputRecord(
          baseStudent,
          {
            coachingDuration: '2_TAHUN',
            graduationYear: '2025',
            exitQuranCategory: '30 Juz',
            exitQuranCustom: '',
            exitHadithCategory: '100 Hadits',
            exitHadithCustom: '',
            exitForeignLanguages: ['Bahasa Arab', 'Bahasa Inggris'],
            exitForeignLanguageCustom: '',
            exitSportsInterest: 'Tilawah Al-Qur’an, Bulu Tangkis & Public Speaking Bahasa Arab',
            achievementsSummary: 'Juara 1 Musabaqah Hifdzil Qur’an 30 Juz Tingkat UIN Kendari 2025',
            postGradPhone: baseStudent.phone,
            postGradEmail: baseStudent.email,
            reflectionNote:
              'Pembinaan tahfidz, bahasa, dan kedisiplinan selama 2 tahun di Ma’had Al-Jami’ah sangat membantu penyelesaian hafalan 30 Juz dan pembentukan akhlak.',
          },
          {
            dormitoryName: dormObj?.name,
            floorName: fl.name,
            roomNumber: room.roomNumber,
          },
          sampleAlumniGradIso
        );
      }

      students.push(baseStudent);

      studentUsers.push({
        id: userId,
        uid: userId,
        email: baseStudent.email,
        nim: baseStudent.nim,
        fullName: baseStudent.fullName,
        gender: isPutra ? 'PUTRA' : 'PUTRI',
        phone: baseStudent.phone,
        role: isSampleAlumni ? 'ALUMNI' : 'MAHASANTRI',
        roleLabel: isSampleAlumni ? 'Alumni Ma’had' : isPutra ? 'Mahasantri Putra' : 'Mahasantri Putri',
        status: 'ACTIVE',
        scopeDormitoryId: fl.dormitoryId,
        scopeFloorId: isSampleAlumni ? undefined : fl.id,
        studentId,
        requiresProfileOnboarding: false,
        graduatedAt: isSampleAlumni ? sampleAlumniGradIso : undefined,
        createdAt: baseStudent.createdAt,
        updatedAt: nowIso,
      });

      seq += 1;
    }
  });

  // Kategori Kegiatan Pembinaan Ma'had Lengkap
  const activityCategories: ActivityCategory[] = DEFAULT_MAHAD_ACTIVITY_CATEGORIES.map((c) => ({ ...c }));

  const activities: Activity[] = [
    {
      id: 'act_subuh_today',
      title: 'Salat Subuh Berjamaah & Kultum Pagi',
      categoryId: 'cat_salat',
      description: 'Salat Subuh berjamaah dilanjutkan pembacaan dzikir pagi dan kultum tematik.',
      date: todayYmd,
      startTime: '04:45',
      endTime: '05:45',
      location: 'Masjid Baitul Hikmah UIN Kendari',
      picName: 'Ust. Musyrif Contoh 1, M.Ag.',
      mentorId: 'usr_pengasuh_1',
      targetScope: 'SEMUA',
      mandatory: true,
      recurrence: 'HARIAN',
      attendanceMethod: 'QR_DINAMIS',
      status: 'SELESAI',
      evaluationNote: 'Pelaksanaan berjalan tertib dan kondusif.',
      createdAt: '2025-11-25T00:00:00.000Z',
    },
    {
      id: 'act_tahsin_today',
      title: 'Halaqah Tahsin Al-Qur’an & Tajwid',
      categoryId: 'cat_tahsin',
      description: 'Pembinaan bacaan Al-Qur’an per kelompok lantai dengan bimbingan Mudabbir/Mudabbirah.',
      date: todayYmd,
      startTime: '18:30',
      endTime: '20:00',
      location: 'Aula Lantai Masing-Masing',
      picName: 'Tim Mudabbir & Mudabbirah',
      mentorId: 'usr_pengasuh_1',
      targetScope: 'SEMUA',
      mandatory: true,
      recurrence: 'HARIAN',
      attendanceMethod: 'QR_DINAMIS',
      status: 'BERLANGSUNG',
      createdAt: '2025-11-25T00:00:00.000Z',
    },
    {
      id: 'act_arab_week',
      title: 'Muhadatsah & Pembinaan Bahasa Arab',
      categoryId: 'cat_arab',
      description: 'Latihan percakapan Bahasa Arab dasar dan mufradat harian asrama.',
      date: todayYmd,
      startTime: '20:15',
      endTime: '21:30',
      location: 'Ruang Pembinaan Gedung Putra & Putri',
      picName: 'Ustzh. Musyrifah Contoh 1, M.Pd.',
      mentorId: 'usr_pengasuh_3',
      targetScope: 'SEMUA',
      mandatory: true,
      recurrence: 'MINGGUAN',
      attendanceMethod: 'QR_DINAMIS',
      status: 'TERJADWAL',
      createdAt: '2025-11-26T00:00:00.000Z',
    },
    {
      id: 'act_kajian_jumat',
      title: 'Kajian Kitab Adabul Alim wal Muta’allim',
      categoryId: 'cat_kajian',
      description: 'Kajian akhlak penuntut ilmu bersama Pimpinan dan Pengasuh Ma’had.',
      date: todayYmd,
      startTime: '19:45',
      endTime: '21:00',
      location: 'Masjid Baitul Hikmah UIN Kendari',
      picName: 'Dr. Mudir Contoh, M.Ag.',
      targetScope: 'SEMUA',
      mandatory: true,
      recurrence: 'MINGGUAN',
      attendanceMethod: 'QR_DINAMIS',
      status: 'SELESAI',
      createdAt: '2025-11-20T00:00:00.000Z',
    },
    {
      id: 'act_kerjabakti',
      title: 'Kerja Bakti & Evaluasi Kebersihan Kamar',
      categoryId: 'cat_bakti',
      description: 'Pembersihan serentak lorong asrama, taman, dan penilaian kebersihan kamar.',
      date: todayYmd,
      startTime: '06:30',
      endTime: '08:00',
      location: 'Seluruh Kompleks Asrama Putra & Putri',
      picName: 'Koordinator Kebersihan Ma’had',
      targetScope: 'SEMUA',
      mandatory: true,
      recurrence: 'MINGGUAN',
      attendanceMethod: 'QR_DINAMIS',
      status: 'SELESAI',
      createdAt: '2025-11-22T00:00:00.000Z',
    },
  ];

  // Live Active QR Session for Lantai 1 Putra + Historical Reconciled Sessions
  const nowMs = now.getTime();
  const closesAtMs = nowMs + 90 * 60 * 1000;
  const liveQr = generateDynamicQrToken({
    sessionId: 'sess_tahsin_p1_live',
    activityId: 'act_tahsin_today',
    scopeFloorId: 'floor_putra_1',
    sessionClosesAtMs: closesAtMs,
    nowMs,
    secret: qrSecret,
  });

  const liveQrPutri = generateDynamicQrToken({
    sessionId: 'sess_tahsin_i1_live',
    activityId: 'act_tahsin_today',
    scopeFloorId: 'floor_putri_1',
    sessionClosesAtMs: closesAtMs,
    nowMs,
    secret: qrSecret,
  });

  const attendanceSessions: AttendanceSession[] = [
    {
      id: 'sess_tahsin_p1_live',
      activityId: 'act_tahsin_today',
      activityTitle: 'Halaqah Tahsin Al-Qur’an & Tajwid',
      scopeDormitoryId: 'dorm_putra',
      scopeFloorId: 'floor_putra_1',
      scopeFloorName: 'Lantai 1 Putra',
      openedBy: 'usr_mudabbir_1',
      openedByName: 'Mudabbir Contoh Lantai 1 Putra',
      openedAt: new Date(nowMs - 5 * 60 * 1000).toISOString(),
      closesAt: new Date(closesAtMs).toISOString(),
      status: 'OPEN',
      activeTokenId: liveQr.tokenId,
      activeToken: liveQr.token,
      tokenIssuedAt: liveQr.issuedAt,
      tokenExpiresAt: liveQr.expiresAt,
      rotationCount: 0,
    },
    {
      id: 'sess_tahsin_i1_live',
      activityId: 'act_tahsin_today',
      activityTitle: 'Halaqah Tahsin Al-Qur’an & Tajwid',
      scopeDormitoryId: 'dorm_putri',
      scopeFloorId: 'floor_putri_1',
      scopeFloorName: 'Lantai 1 Putri',
      openedBy: 'usr_mudabbir_4',
      openedByName: 'Mudabbirah Contoh Lantai 1 Putri',
      openedAt: new Date(nowMs - 4 * 60 * 1000).toISOString(),
      closesAt: new Date(closesAtMs).toISOString(),
      status: 'OPEN',
      activeTokenId: liveQrPutri.tokenId,
      activeToken: liveQrPutri.token,
      tokenIssuedAt: liveQrPutri.issuedAt,
      tokenExpiresAt: liveQrPutri.expiresAt,
      rotationCount: 0,
    },
    {
      id: 'sess_subuh_reconciled',
      activityId: 'act_subuh_today',
      activityTitle: 'Salat Subuh Berjamaah & Kultum Pagi',
      scopeDormitoryId: 'dorm_putra',
      scopeFloorId: 'floor_putra_1',
      scopeFloorName: 'Seluruh Lantai (Rekap)',
      openedBy: 'usr_mudabbir_1',
      openedByName: 'Mudabbir Contoh Lantai 1 Putra',
      openedAt: `${todayYmd}T04:40:00.000Z`,
      closesAt: `${todayYmd}T05:50:00.000Z`,
      status: 'RECONCILED',
      activeTokenId: 'qr_closed_1',
      activeToken: '',
      tokenIssuedAt: `${todayYmd}T04:40:00.000Z`,
      tokenExpiresAt: `${todayYmd}T05:00:00.000Z`,
      rotationCount: 2,
    },
  ];

  // Generate realistic historical attendance across all 120 students for Subuh & Kajian + partial live scans for Tahsin
  const attendances: AttendanceRecord[] = [];
  let attSeq = 1;
  students.forEach((stu, i) => {
    const subuhStatus =
      i % 25 === 0 ? 'ALPA' : i % 17 === 0 ? 'IZIN' : i % 19 === 0 ? 'SAKIT' : i % 9 === 0 ? 'TERLAMBAT' : 'HADIR';
    attendances.push({
      id: `att_${attSeq++}`,
      sessionId: 'sess_subuh_reconciled',
      activityId: 'act_subuh_today',
      studentId: stu.id,
      userId: stu.userId,
      studentName: stu.fullName,
      nim: stu.nim,
      floorId: stu.floorId,
      status: subuhStatus,
      method: subuhStatus === 'ALPA' ? 'REKONSILIASI_ALPA' : subuhStatus === 'IZIN' || subuhStatus === 'SAKIT' ? 'REKONSILIASI_IZIN' : 'QR_DINAMIS',
      recordedAt: `${todayYmd}T04:50:00.000Z`,
      recordedBy: stu.userId,
    });

    const kajianStatus = i % 29 === 0 ? 'ALPA' : i % 14 === 0 ? 'IZIN' : i % 11 === 0 ? 'TERLAMBAT' : 'HADIR';
    attendances.push({
      id: `att_${attSeq++}`,
      sessionId: 'sess_kajian_reconciled',
      activityId: 'act_kajian_jumat',
      studentId: stu.id,
      userId: stu.userId,
      studentName: stu.fullName,
      nim: stu.nim,
      floorId: stu.floorId,
      status: kajianStatus,
      method: kajianStatus === 'ALPA' ? 'REKONSILIASI_ALPA' : 'QR_DINAMIS',
      recordedAt: `${todayYmd}T19:50:00.000Z`,
      recordedBy: stu.userId,
    });

    // Live session: 10 students from Lantai 1 Putra (indices 2..11) already scanned so student #1 (stu_001) can still scan live!
    if (stu.floorId === 'floor_putra_1' && i >= 2 && i <= 11) {
      attendances.push({
        id: `att_${attSeq++}`,
        sessionId: 'sess_tahsin_p1_live',
        activityId: 'act_tahsin_today',
        studentId: stu.id,
        userId: stu.userId,
        studentName: stu.fullName,
        nim: stu.nim,
        floorId: stu.floorId,
        status: 'HADIR',
        method: 'QR_DINAMIS',
        recordedAt: new Date(nowMs - (12 - i) * 30000).toISOString(),
        recordedBy: stu.userId,
      });
    }
  });

  const attendanceCorrections: AttendanceCorrection[] = [
    {
      id: 'corr_001',
      attendanceId: attendances[0].id,
      studentId: students[0].id,
      studentName: students[0].fullName,
      activityTitle: 'Salat Subuh Berjamaah & Kultum Pagi',
      previousStatus: 'ALPA',
      newStatus: 'HADIR',
      reason: 'Kendala kamera smartphone saat pemindaian; terkonfirmasi hadir di saf kedua oleh Mudabbir.',
      requestedBy: 'Mudabbir Contoh Lantai 1 Putra',
      status: 'MENUNGGU',
      createdAt: nowIso,
    },
  ];

  // Permissions
  const permissionRequests: PermissionRequest[] = [
    {
      id: 'perm_001',
      code: 'IZN-2026-001',
      studentId: students[0].id,
      userId: students[0].userId,
      studentName: students[0].fullName,
      nim: students[0].nim,
      dormitoryId: students[0].dormitoryId,
      floorId: students[0].floorId,
      type: 'Izin Kepentingan Akademik',
      reason: 'Mengikuti praktikum dan bimbingan proposal di Fakultas Tarbiyah hingga pukul 19.30 WITA.',
      destination: 'Gedung Laboratorium FTIK UIN Kendari',
      contactDuringLeave: students[0].phone,
      startTime: `${todayYmd}T16:00:00.000Z`,
      endTime: `${todayYmd}T19:30:00.000Z`,
      affectedActivityIds: ['act_tahsin_today'],
      status: 'MENUNGGU_VERIFIKASI',
      requiresLeaderApproval: false,
      history: [
        {
          step: 'Pengajuan Mahasantri',
          actorId: students[0].userId,
          actorName: students[0].fullName,
          actorRole: 'MAHASANTRI',
          decision: 'DIAJUKAN',
          note: 'Melampirkan jadwal praktikum resmi.',
          timestamp: new Date(nowMs - 3600000).toISOString(),
        },
      ],
      createdAt: new Date(nowMs - 3600000).toISOString(),
      updatedAt: new Date(nowMs - 1800000).toISOString(),
    },
    {
      id: 'perm_002',
      code: 'IZN-2026-002',
      studentId: students[60].id,
      userId: students[60].userId,
      studentName: students[60].fullName,
      nim: students[60].nim,
      dormitoryId: students[60].dormitoryId,
      floorId: students[60].floorId,
      type: 'Izin Menginap di Luar Asrama',
      reason: 'Menghadiri acara pernikahan kakak kandung di Konawe Selatan.',
      destination: 'Kec. Ranomeeto, Konawe Selatan',
      contactDuringLeave: students[60].guardianContact,
      startTime: `${todayYmd}T14:00:00.000Z`,
      endTime: new Date(nowMs + 48 * 3600000).toISOString(),
      affectedActivityIds: ['act_tahsin_today', 'act_arab_week'],
      status: 'MENUNGGU_VERIFIKASI',
      requiresLeaderApproval: true,
      reviewerId: 'usr_pengasuh_3',
      reviewerName: 'Ustzh. Musyrifah Contoh 1, M.Pd.',
      history: [
        {
          step: 'Pengajuan Mahasantri',
          actorId: students[60].userId,
          actorName: students[60].fullName,
          actorRole: 'MAHASANTRI',
          decision: 'DIAJUKAN',
          note: 'Wali sudah mengonfirmasi melalui telepon.',
          timestamp: new Date(nowMs - 5400000).toISOString(),
        },
      ],
      createdAt: new Date(nowMs - 5400000).toISOString(),
      updatedAt: new Date(nowMs - 5400000).toISOString(),
    },
    {
      id: 'perm_003',
      code: 'IZN-2026-003',
      studentId: students[4].id,
      userId: students[4].userId,
      studentName: students[4].fullName,
      nim: students[4].nim,
      dormitoryId: students[4].dormitoryId,
      floorId: students[4].floorId,
      type: 'Izin Sakit',
      reason: 'Demam ringan dan beristirahat di klinik kampus berdasarkan surat keterangan dokter.',
      destination: 'Klinik Pratama UIN Kendari',
      contactDuringLeave: students[4].phone,
      startTime: `${todayYmd}T07:00:00.000Z`,
      endTime: `${todayYmd}T22:00:00.000Z`,
      affectedActivityIds: ['act_tahsin_today'],
      status: 'DISETUJUI',
      requiresLeaderApproval: false,
      checkedOutAt: `${todayYmd}T07:15:00.000Z`,
      history: [
        {
          step: 'Pengajuan Mahasantri',
          actorId: students[4].userId,
          actorName: students[4].fullName,
          actorRole: 'MAHASANTRI',
          decision: 'DIAJUKAN',
          note: 'Surat istirahat klinik terlampir.',
          timestamp: `${todayYmd}T06:50:00.000Z`,
        },
        {
          step: 'Persetujuan Pengasuh',
          actorId: 'usr_pengasuh_1',
          actorName: 'Ust. Musyrif Contoh 1, M.Ag.',
          actorRole: 'PENGASUH',
          decision: 'DISETUJUI',
          note: 'Disetujui, harap beristirahat dan lapor saat kondisi membaik.',
          timestamp: `${todayYmd}T07:05:00.000Z`,
        },
      ],
      createdAt: `${todayYmd}T06:50:00.000Z`,
      updatedAt: `${todayYmd}T07:05:00.000Z`,
    },
  ];

  // Discipline Rules, Violations & Achievements
  const disciplineRules: DisciplineRule[] = [
    { id: 'rule_01', code: 'TT-01', category: 'RINGAN', title: 'Terlambat mengikuti salat berjamaah tanpa keterangan', points: 5, guidanceNote: 'Teguran lisan & pembinaan manajemen waktu oleh Mudabbir.' },
    { id: 'rule_02', code: 'TT-02', category: 'RINGAN', title: 'Kamar tidak tertib saat inspeksi kebersihan mingguan', points: 5, guidanceNote: 'Pembinaan kebersihan bersama teman sekamar.' },
    { id: 'rule_03', code: 'TT-03', category: 'SEDANG', title: 'Kembali melewati batas jam malam asrama (22.00 WITA)', points: 15, guidanceNote: 'Klarifikasi & bimbingan khusus bersama Musyrif/Musyrifah.' },
    { id: 'rule_04', code: 'TT-04', category: 'SEDANG', title: 'Tidak mengikuti kegiatan wajib 3 kali berturut-turut tanpa izin', points: 20, guidanceNote: 'Konseling pembinaan & surat pembinaan tertulis.' },
    { id: 'rule_05', code: 'TT-05', category: 'BERAT', title: 'Meninggalkan asrama bermalam tanpa izin resmi', points: 35, guidanceNote: 'Pemanggilan klarifikasi bersama Pengasuh dan Pimpinan Ma’had.' },
  ];

  const violationRecords: ViolationRecord[] = [
    {
      id: 'vio_001',
      studentId: students[5].id,
      studentName: students[5].fullName,
      nim: students[5].nim,
      floorId: students[5].floorId,
      ruleId: 'rule_03',
      ruleTitle: 'Kembali melewati batas jam malam asrama (22.00 WITA)',
      category: 'SEDANG',
      points: 15,
      chronology: 'Kembali ke asrama pukul 22.35 WITA setelah kegiatan organisasi kemahasiswaan tanpa pengajuan izin terlambat.',
      studentClarification: 'Rapat panitia kampus selesai terlambat dan baterai ponsel habis.',
      status: 'PEMBINAAN',
      followUpDecision: 'Pembinaan lisan oleh Musyrif & komitmen mengajukan izin digital sebelum pukul 21.00 WITA.',
      decidedBy: 'Ust. Musyrif Contoh 1, M.Ag.',
      recordedBy: 'Mudabbir Contoh Lantai 1 Putra',
      createdAt: new Date(nowMs - 86400000 * 2).toISOString(),
    },
    {
      id: 'vio_002',
      studentId: students[64].id,
      studentName: students[64].fullName,
      nim: students[64].nim,
      floorId: students[64].floorId,
      ruleId: 'rule_01',
      ruleTitle: 'Terlambat mengikuti salat berjamaah tanpa keterangan',
      category: 'RINGAN',
      points: 5,
      chronology: 'Terlambat 20 menit pada Salat Subuh berjamaah.',
      status: 'KLARIFIKASI',
      recordedBy: 'Mudabbirah Contoh Lantai 1 Putri',
      createdAt: new Date(nowMs - 86400000).toISOString(),
    },
  ];

  const achievements: Achievement[] = [
    {
      id: 'ach_001',
      studentId: students[0].id,
      studentName: students[0].fullName,
      nim: students[0].nim,
      floorId: students[0].floorId,
      title: 'Juara 1 Musabaqah Hifzhil Qur’an 5 Juz Tingkat Universitas',
      category: 'Tahfiz Al-Qur’an',
      level: 'KAMPUS',
      rank: 'Juara 1',
      date: '2026-10-18',
      description: 'Meraih peringkat pertama pada MTQ Mahasiswa UIN Kendari cabang 5 Juz.',
      recordedBy: 'Ust. Musyrif Contoh 1, M.Ag.',
      submittedByRole: 'PENGASUH',
      verificationStatus: 'TERVERIFIKASI',
      verifiedBy: 'usr_pengasuh_1',
      verifiedByName: 'Ust. Musyrif Contoh 1, M.Ag.',
      verifiedAt: '2026-10-19T02:00:00.000Z',
    },
    {
      id: 'ach_002',
      studentId: students[60].id,
      studentName: students[60].fullName,
      nim: students[60].nim,
      floorId: students[60].floorId,
      title: 'Mahasantri Teladan Kebersihan & Kedisiplinan Bulan November',
      category: 'Karakter & Keasramaan',
      level: 'MAHAD',
      rank: 'Terbaik 1',
      date: '2026-11-28',
      description: 'Kehadiran 100% kegiatan wajib dan kamar terbersih Lantai 1 Putri.',
      recordedBy: 'Ustzh. Musyrifah Contoh 1, M.Pd.',
      submittedByRole: 'PENGASUH',
      verificationStatus: 'TERVERIFIKASI',
      verifiedBy: 'usr_pengasuh_3',
      verifiedByName: 'Ustzh. Musyrifah Contoh 1, M.Pd.',
      verifiedAt: '2026-11-28T09:00:00.000Z',
    },
  ];

  // Coaching Journals (General vs Confidential Individual)
  const coachingJournals: CoachingJournal[] = [
    {
      id: 'jrn_001',
      journalType: 'UMUM_KEGIATAN',
      confidential: false,
      date: todayYmd,
      coachingType: 'Tahsin Al-Qur’an',
      authorId: 'usr_mudabbir_1',
      authorName: 'Mudabbir Contoh Lantai 1 Putra',
      authorRole: 'MUDABBIR',
      floorId: 'floor_putra_1',
      topic: 'Makharijul Huruf & Hukum Mad Thabi’i',
      observation: 'Sebanyak 18 dari 20 mahasantri Lantai 1 Putra sudah mampu mempraktikkan makhraj huruf halqiyah dengan baik.',
      progressNote: 'Peningkatan kelancaran bacaan signifikan dibandingkan bulan Oktober.',
      obstacles: '2 mahasantri masih perlu pendampingan privat pada hukum idgham.',
      recommendation: 'Adakan kelas klinik tajwid tambahan setiap hari Ahad pagi.',
      verifiedBy: 'Ust. Musyrif Contoh 1, M.Ag.',
      verifiedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: 'jrn_002',
      journalType: 'PENGASUHAN_INDIVIDUAL',
      confidential: true,
      date: todayYmd,
      coachingType: 'Konseling Pengasuhan',
      authorId: 'usr_pengasuh_1',
      authorName: 'Ust. Musyrif Contoh 1, M.Ag.',
      authorRole: 'PENGASUH',
      floorId: 'floor_putra_1',
      studentId: students[5].id,
      studentName: students[5].fullName,
      topic: 'Adaptasi Jadwal Perkuliahan & Kehidupan Berasrama',
      observation: 'Mahasantri memiliki semangat organisasi tinggi namun kesulitan mengatur waktu istirahat malam.',
      progressNote: 'Menunjukkan sikap terbuka dan berkomitmen menyusun jadwal harian.',
      obstacles: 'Kegiatan kepanitiaan kampus kerap berlangsung hingga larut.',
      recommendation: 'Monitoring mingguan bersama Mudabbir Lantai 1 dan evaluasi ulang akhir bulan.',
      createdAt: nowIso,
    },
  ];

  // Evaluation Indicators (Exact Sum = 100%)
  const evaluationIndicators: EvaluationIndicator[] = [
    { id: 'ind_hadir', name: 'Kehadiran Kegiatan Wajib', weight: 25, description: 'Rekap presensi digital harian & mingguan', active: true },
    { id: 'ind_disiplin', name: 'Kedisiplinan & Tata Tertib', weight: 15, description: 'Kepatuhan jam malam, izin, dan aturan asrama', active: true },
    { id: 'ind_quran', name: 'Tahsin & Hafalan Al-Qur’an', weight: 20, description: 'Kualitas tajwid dan capaian setoran hafalan', active: true },
    { id: 'ind_bahasa', name: 'Pembinaan Bahasa (Arab/Inggris)', weight: 15, description: 'Keaktifan muhadatsah dan penguasaan kosakata', active: true },
    { id: 'ind_akhlak', name: 'Akhlak, Karakter & Kebersihan', weight: 15, description: 'Adab bermasyarakat, tanggung jawab, kebersihan kamar', active: true },
    { id: 'ind_sosial', name: 'Partisipasi Sosial & Prestasi', weight: 10, description: 'Kontribusi kegiatan sosial kemahasantrian & prestasi', active: true },
  ];

  const evaluationRecords: EvaluationRecord[] = students.slice(0, 24).map((stu, idx) => {
    const dorm = dormitories.find((d) => d.id === stu.dormitoryId)!;
    const room = rooms.find((r) => r.id === stu.roomId)!;
    const fac = faculties.find((f) => f.id === stu.facultyId)!;
    const prodi = studyPrograms.find((p) => p.id === stu.studyProgramId)!;
    const isUnassessed = idx === 22 || idx === 23;
    const scores: Record<string, number | null> = isUnassessed
      ? { ind_hadir: null, ind_disiplin: null, ind_quran: null, ind_bahasa: null, ind_akhlak: null, ind_sosial: null }
      : {
          ind_hadir: 86 + (idx % 12),
          ind_disiplin: 82 + (idx % 15),
          ind_quran: 84 + (idx % 14),
          ind_bahasa: 78 + (idx % 16),
          ind_akhlak: 88 + (idx % 10),
          ind_sosial: 80 + (idx % 15),
        };
    const finalScore = isUnassessed
      ? null
      : Math.round(
          ((scores.ind_hadir! * 25 +
            scores.ind_disiplin! * 15 +
            scores.ind_quran! * 20 +
            scores.ind_bahasa! * 15 +
            scores.ind_akhlak! * 15 +
            scores.ind_sosial! * 10) /
            100) *
            10
        ) / 10;

    const status = isUnassessed
      ? 'DRAFT'
      : idx < 12
        ? 'DIPUBLIKASIKAN'
        : idx < 16
          ? 'FINAL'
          : idx < 20
            ? 'TERVERIFIKASI'
            : 'DRAFT';

    return {
      id: `eval_${stu.id}`,
      studentId: stu.id,
      userId: stu.userId,
      studentName: stu.fullName,
      nim: stu.nim,
      dormitoryName: dorm.name,
      floorId: stu.floorId,
      roomNumber: room.roomNumber,
      facultyName: fac.name,
      studyProgramName: prodi.name,
      periodId: 'per_2025_1',
      periodName: 'Semester Ganjil 2025/2026',
      scores,
      finalScore,
      predicate:
        finalScore === null
          ? 'Belum Dinilai'
          : finalScore >= 90
            ? 'Mumtaz (Sangat Baik)'
            : finalScore >= 80
              ? 'Jayyid Jiddan (Baik Sekali)'
              : 'Jayyid (Baik)',
      attendanceSummary: {
        hadir: 42 - (idx % 4),
        terlambat: idx % 3,
        izin: idx % 2,
        sakit: idx % 5 === 0 ? 1 : 0,
        alpa: idx % 7 === 0 ? 1 : 0,
        percentage: 92 - (idx % 6),
      },
      publicNote: isUnassessed
        ? ''
        : 'Menunjukkan konsistensi ibadah berjamaah, adab berasrama yang baik, dan kemajuan positif dalam halaqah tahsin Al-Qur’an.',
      recommendation: isUnassessed
        ? ''
        : 'Pertahankan kedisiplinan harian dan tingkatkan target hafalan juz amma serta keaktifan muhadatsah Bahasa Arab.',
      status,
      verifierName: status !== 'DRAFT' ? 'Ust. Musyrif Contoh 1, M.Ag.' : undefined,
      approverName: status === 'FINAL' || status === 'DIPUBLIKASIKAN' ? 'Dr. Mudir Contoh, M.Ag.' : undefined,
      updatedAt: nowIso,
    };
  });

  // Also ensure Putri student #60 has a published evaluation record
  const stu60 = students[60];
  evaluationRecords.push({
    id: `eval_${stu60.id}`,
    studentId: stu60.id,
    userId: stu60.userId,
    studentName: stu60.fullName,
    nim: stu60.nim,
    dormitoryName: dormitories[1].name,
    floorId: stu60.floorId,
    roomNumber: rooms.find((r) => r.id === stu60.roomId)!.roomNumber,
    facultyName: faculties.find((f) => f.id === stu60.facultyId)!.name,
    studyProgramName: studyPrograms.find((p) => p.id === stu60.studyProgramId)!.name,
    periodId: 'per_2025_1',
    periodName: 'Semester Ganjil 2025/2026',
    scores: { ind_hadir: 96, ind_disiplin: 94, ind_quran: 92, ind_bahasa: 89, ind_akhlak: 95, ind_sosial: 90 },
    finalScore: 93.2,
    predicate: 'Mumtaz (Sangat Baik)',
    attendanceSummary: { hadir: 45, terlambat: 1, izin: 1, sakit: 0, alpa: 0, percentage: 97 },
    publicNote: 'Sangat teladan dalam kedisiplinan kamar, keaktifan kajian keislaman, dan pembinaan bahasa.',
    recommendation: 'Direkomendasikan sebagai calon asisten Mudabbirah pada periode pembinaan berikutnya.',
    status: 'DIPUBLIKASIKAN',
    verifierName: 'Ustzh. Musyrifah Contoh 1, M.Pd.',
    approverName: 'Dr. Mudir Contoh, M.Ag.',
    updatedAt: nowIso,
  });

  // Letters & Correspondence
  const letters: LetterRecord[] = [
    {
      id: 'ltr_001',
      direction: 'KELUAR',
      letterNumber: 'B-041/Un.23/UPT.MA/PP.00.9/12/2026',
      type: 'Surat Pemberitahuan Hasil Evaluasi Pembinaan',
      subject: 'Pemberitahuan Hasil Evaluasi Pembinaan Mahasantri Semester Ganjil 2025/2026',
      requesterId: 'usr_admin_1',
      requesterName: 'Operator Contoh, S.Kom.',
      studentId: students[0].id,
      studentName: students[0].fullName,
      studentNim: students[0].nim,
      recipient: { to: `Orang Tua/Wali dari ${students[0].fullName}`, institution: 'Mahasantri Ma’had Al-Jami’ah', place: 'Tempat' },
      attachmentNote: '1 Lembar LHPM',
      body: `Dengan hormat, bersama ini kami sampaikan hasil evaluasi pembinaan mahasantri atas nama ${students[0].fullName} (NIM ${students[0].nim}) selama mengikuti program pembinaan di Ma’had Al-Jami’ah dengan predikat Jayyid Jiddan (Baik Sekali).\n\nKami berharap hasil evaluasi ini dapat menjadi bahan koordinasi dan motivasi dalam pembinaan ananda bersama orang tua/wali.`,
      status: 'DITERBITKAN',
      approvedBy: 'Dr. Mudir Contoh, M.Ag.',
      signatureMode: 'QR',
      signer: {
        userId: 'usr_pimpinan_1',
        name: 'Dr. Mudir Contoh, M.Ag.',
        title: 'Mudir Ma’had Al-Jami’ah',
        nip: '190001012000011001',
      },
      verificationCode: 'LTR-EVAL-2026-001',
      issuedAt: new Date(nowMs - 86400000 * 3).toISOString(),
      createdAt: new Date(nowMs - 86400000 * 4).toISOString(),
    },
    {
      id: 'ltr_002',
      direction: 'KELUAR',
      letterNumber: '',
      type: 'Surat Pemanggilan Orang Tua/Wali Mahasantri',
      subject: 'Undangan Koordinasi Pembinaan Mahasantri Asrama Putri',
      requesterId: 'usr_pengasuh_3',
      requesterName: 'Ustzh. Musyrifah Contoh 1, M.Pd.',
      studentId: students[60].id,
      studentName: students[60].fullName,
      studentNim: students[60].nim,
      recipient: { to: `Orang Tua/Wali dari ${students[60].fullName}`, institution: '', place: 'Tempat' },
      attachmentNote: '-',
      body: `Dalam rangka pembinaan mahasantri, kami mengundang Bapak/Ibu selaku orang tua/wali dari ${students[60].fullName} (NIM ${students[60].nim}) untuk hadir di Kantor Ma’had Al-Jami’ah guna membicarakan perkembangan pembinaan putri Bapak/Ibu.`,
      status: 'DIVERIFIKASI',
      dispositionNote: 'Menunggu penomoran Admin dan persetujuan Pimpinan UPT.',
      createdAt: new Date(nowMs - 86400000).toISOString(),
    },
    {
      id: 'ltr_003',
      direction: 'MASUK',
      letterNumber: '089/WR.III/UIN-KDI/XI/2026',
      type: 'Surat Masuk',
      subject: 'Undangan Rapat Koordinasi Evaluasi Penerima Beasiswa KIP Kuliah Semester Ganjil',
      requesterName: 'Wakil Rektor III Bidang Kemahasiswaan UIN Kendari',
      status: 'DISETUJUI',
      dispositionNote: 'Disposisi ke Sekretaris UPT dan Koordinator Pengasuh untuk menyiapkan rekap kehadiran.',
      approvedBy: 'Dr. Mudir Contoh, M.Ag.',
      createdAt: new Date(nowMs - 86400000 * 2).toISOString(),
    },
    {
      id: 'ltr_004',
      direction: 'KELUAR',
      letterNumber: '',
      type: 'Surat Peringatan Pertama (SP-1)',
      subject: 'Peringatan Pertama atas Pelanggaran Tata Tertib Ma’had',
      requesterId: 'usr_pengasuh_1',
      requesterName: 'Ust. Musyrif Contoh 1, M.Ag.',
      studentId: students[2].id,
      studentName: students[2].fullName,
      studentNim: students[2].nim,
      recipient: { to: `Saudara ${students[2].fullName}`, institution: 'Mahasantri Ma’had Al-Jami’ah', place: 'Tempat' },
      attachmentNote: '-',
      body: `Berdasarkan hasil pemantauan dan catatan pembinaan, Saudara ${students[2].fullName} (NIM ${students[2].nim}) telah tiga kali tidak mengikuti kegiatan wajib tanpa keterangan. Oleh karena itu, dengan ini diberikan Surat Peringatan Pertama (SP-1) agar Saudara memperbaiki sikap dan tidak mengulangi pelanggaran tersebut.\n\nApabila pelanggaran kembali terjadi, Ma’had akan memberikan tindak lanjut pembinaan sesuai ketentuan yang berlaku.`,
      status: 'DISETUJUI',
      dispositionNote: 'Disetujui, menunggu nomor surat dari Bagian Umum Kampus.',
      approvedBy: 'Dr. Mudir Contoh, M.Ag.',
      createdAt: new Date(nowMs - 86400000).toISOString(),
    },
  ];

  // Public & Internal Announcements
  const announcements: Announcement[] = [
    {
      id: 'ann_pub_001',
      title: 'Pemberlakuan Presensi Digital QR Code Dinamis Semester Ganjil 2025/2026',
      content: 'Seluruh kegiatan pembinaan wajib di lingkungan UPT. Ma’had Al-Jami’ah UIN Kendari menggunakan sistem presensi QR Code dinamis yang diperbarui setiap 20 menit oleh Mudabbir/Mudabbirah masing-masing lantai.',
      category: 'KEGIATAN',
      targetAudience: 'PUBLIK',
      isPublic: true,
      createdBy: 'usr_pimpinan_1',
      createdByName: 'Dr. Mudir Contoh, M.Ag.',
      createdAt: new Date(nowMs - 86400000 * 2).toISOString(),
    },
    {
      id: 'ann_pub_002',
      title: 'Jadwal Layanan Administrasi & Verifikasi Perizinan Mahasantri',
      content: 'Pengajuan izin keluar asrama, izin menginap, serta pemantauan surat pembinaan resmi dilakukan secara digital melalui Portal Mahasantri SIMA’HAD maksimal 3 jam sebelum keberangkatan.',
      category: 'UMUM',
      targetAudience: 'PUBLIK',
      isPublic: true,
      createdBy: 'usr_admin_op',
      createdByName: 'Operator Contoh, S.Kom.',
      createdAt: new Date(nowMs - 86400000 * 5).toISOString(),
    },
    {
      id: 'ann_pub_003',
      title: 'Publikasi Laporan Hasil Pembinaan Mahasantri (LHPM) Tengah Semester',
      content: 'Mahasantri dapat memantau capaian evaluasi pembinaan nonakademik yang telah diverifikasi dan dipublikasikan melalui menu Evaluasi Pembinaan pada Portal Mahasantri.',
      category: 'EVALUASI',
      targetAudience: 'PUBLIK',
      isPublic: true,
      createdBy: 'usr_pimpinan_2',
      createdByName: 'Dr. Sekretaris Contoh, M.Pd.',
      createdAt: new Date(nowMs - 86400000 * 7).toISOString(),
    },
    {
      id: 'ann_int_001',
      title: 'Rapat Koordinasi Pengasuh dan Mudabbir/Mudabbirah Pekan Ini',
      content: 'Dimohon kehadiran seluruh Musyrif, Musyrifah, Mudabbir, dan Mudabbirah pada hari Jumat pukul 16.00 WITA di Ruang Rapat UPT. Ma’had untuk evaluasi kedisiplinan bulanan.',
      category: 'ASRAMA',
      targetAudience: 'PENGASUH',
      isPublic: false,
      createdBy: 'usr_pimpinan_1',
      createdByName: 'Dr. Mudir Contoh, M.Ag.',
      createdAt: new Date(nowMs - 3600000 * 6).toISOString(),
    },
  ];

  const roomTransfers: RoomTransfer[] = [
    {
      id: 'trf_001',
      studentId: students[2].id,
      studentName: students[2].fullName,
      nim: students[2].nim,
      fromDormitoryId: 'dorm_putra',
      fromFloorId: 'floor_putra_1',
      fromRoomId: buildOfficialRoomId('dorm_putra', '2'),
      fromRoomNumber: '2',
      toDormitoryId: 'dorm_putra',
      toFloorId: 'floor_putra_1',
      toRoomId: buildOfficialRoomId('dorm_putra', '1'),
      toRoomNumber: '1',
      reason: 'Penyesuaian kelompok halaqah tahsin tingkat lanjut.',
      approvedBy: 'Operator Contoh, S.Kom.',
      createdAt: new Date(nowMs - 86400000 * 10).toISOString(),
    },
  ];

  const facilityReports: FacilityReport[] = [
    {
      id: 'facrep_001',
      dormitoryId: 'dorm_putra',
      floorId: 'floor_putra_2',
      roomId: buildOfficialRoomId('dorm_putra', '16'),
      roomNumber: '16',
      itemName: 'Lampu LED Kamar',
      description: 'Lampu utama berkedip dan perlu penggantian ballast.',
      severity: 'RINGAN',
      status: 'DIPROSES',
      reportedBy: 'Mudabbir Contoh Lantai 2 Putra',
      createdAt: new Date(nowMs - 86400000).toISOString(),
    },
    {
      id: 'facrep_002',
      dormitoryId: 'dorm_putri',
      floorId: 'floor_putri_1',
      roomId: buildOfficialRoomId('dorm_putri', '104'),
      roomNumber: '104',
      itemName: 'Kran Air Kamar Mandi',
      description: 'Kran bocor halus di sisi kanan, perlu penggantian seal.',
      severity: 'SEDANG',
      status: 'DILAPORKAN',
      reportedBy: 'Mudabbirah Contoh Lantai 1 Putri',
      createdAt: new Date(nowMs - 43200000).toISOString(),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'ntf_001',
      userId: 'ALL',
      title: 'Sesi Presensi QR Tahsin Dibuka',
      message: 'Sesi presensi Halaqah Tahsin Al-Qur’an Lantai 1 Putra & Putri sedang aktif. Segera pindai QR Code dari Mudabbir/Mudabbirah.',
      type: 'PRESENSI',
      read: false,
      createdAt: new Date(nowMs - 300000).toISOString(),
    },
    {
      id: 'ntf_002',
      userId: 'usr_pengasuh_1',
      title: 'Permohonan Izin Menunggu Persetujuan',
      message: `Pengajuan izin ${students[0].fullName} (${students[0].nim}) telah diverifikasi Mudabbir dan menunggu persetujuan Anda.`,
      type: 'IZIN',
      read: false,
      createdAt: new Date(nowMs - 1800000).toISOString(),
    },
    {
      id: 'ntf_003',
      userId: students[0].userId,
      title: 'LHPM Semester Ganjil Dipublikasikan',
      message: 'Laporan Hasil Pembinaan Mahasantri (LHPM) Anda telah dipublikasikan dan siap diunduh dalam format PDF A4.',
      type: 'EVALUASI',
      read: false,
      createdAt: new Date(nowMs - 7200000).toISOString(),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'aud_001',
      userId: 'usr_super_admin',
      userName: 'Administrator Utama SIMA’HAD',
      role: 'SUPER_ADMIN',
      action: 'SEED_DEMO_DATA',
      entity: 'SYSTEM',
      summary: 'Inisialisasi dataset demonstrasi sintetis: 2 gedung, 6 lantai, 24 kamar, 120 mahasantri, 14 pengelola.',
      success: true,
      createdAt: new Date(nowMs - 86400000).toISOString(),
    },
    {
      id: 'aud_002',
      userId: 'usr_mudabbir_1',
      userName: 'Mudabbir Contoh Lantai 1 Putra',
      role: 'MUDABBIR',
      action: 'QR_SESSION_OPEN',
      entity: 'ATTENDANCE_SESSION',
      summary: 'Membuka sesi presensi QR dinamis (20 menit) untuk Halaqah Tahsin Al-Qur’an — Lantai 1 Putra.',
      success: true,
      createdAt: new Date(nowMs - 300000).toISOString(),
    },
    {
      id: 'aud_003',
      userId: 'usr_pengasuh_1',
      userName: 'Ust. Musyrif Contoh 1, M.Ag.',
      role: 'PENGASUH',
      action: 'PERMISSION_APPROVE',
      entity: 'PERMISSION_REQUEST',
      summary: `Menyetujui izin sakit IZN-2026-003 atas nama ${students[4].fullName}.`,
      success: true,
      createdAt: `${todayYmd}T07:05:00.000Z`,
    },
  ];

  // Ujian Akhir Mahasantri (5 Mata Ujian Utama + Sampel Nilai Putra, Putri & Alumni)
  const finalExamSubjects = buildDefaultFinalExamSubjects(nowIso);
  const sampleExamStudents = [
    ...students.slice(0, 14),
    ...students.slice(60, 72),
    ...(students.length >= 120 ? [students[119]] : []),
  ];
  const seenExamStu = new Set<string>();
  const finalExamScores = sampleExamStudents
    .filter((stu) => {
      if (!stu || seenExamStu.has(stu.id)) return false;
      seenExamStu.add(stu.id);
      return true;
    })
    .map((stu, idx) => {
      // Variasi predikat realistis: Mumtaz, Jayyid Jiddan, Jayyid, Maqbul, & 2 sampel yang belum lulus 1 mapel (< 69,5)
      const isMumtaz = idx === 0 || idx === 14 || stu.coachingStatus === 'SELESAI';
      const hasFailedSubject = idx === 5 || idx === 19;
      const scores: Record<string, number | null> = isMumtaz
        ? {
            exam_hadits: 95,
            exam_fiqih: 96,
            exam_tafsir: 94.5,
            exam_moderasi: 97,
            exam_btq: 95.5,
          }
        : hasFailedSubject
          ? {
              exam_hadits: 76,
              exam_fiqih: 64.5,
              exam_tafsir: 72,
              exam_moderasi: 82,
              exam_btq: 68,
            }
          : {
              exam_hadits: 74 + ((idx * 5) % 21),
              exam_fiqih: 76 + ((idx * 3) % 19),
              exam_tafsir: 72 + ((idx * 7) % 22),
              exam_moderasi: 80 + ((idx * 4) % 17),
              exam_btq: 78 + ((idx * 6) % 20),
            };
      return buildFinalExamScoreRecord({
        id: `exrec_${stu.id}`,
        student: stu,
        scores,
        subjects: finalExamSubjects,
        updatedBy: 'usr_super_admin',
        updatedByName: 'Administrator Utama SIMA’HAD',
        updatedAt: nowIso,
      });
    });

  return {
    institution: createInitialInstitution(),
    users: [...staffUsers, ...studentUsers],
    faculties,
    studyPrograms,
    dormitories,
    floors,
    rooms,
    roomTransfers,
    facilityReports,
    students,
    activityCategories,
    activities,
    attendanceSessions,
    attendances,
    attendanceCorrections,
    mudabbirCheckIns: [],
    mudabbirLeaveRequests: [],
    permissionRequests,
    disciplineRules,
    violationRecords,
    achievements,
    coachingJournals,
    evaluationIndicators,
    evaluationRecords,
    finalExamSubjects,
    finalExamScores,
    finalExamTranscriptRequests: [],
    letters,
    announcements,
    notifications,
    registrationRequests: [],
    passwordResetRequests: [],
    auditLogs,
    ...buildSyntheticReligiousCoaching(students, staffUsers, nowIso),
    permitNumbering: buildDefaultPermitNumbering(nowIso),
    demoSeeded: true,
  };
}

/**
 * Data contoh Pembinaan Keagamaan (hanya untuk mode simulasi/demo): setoran hafalan Juz 30,
 * dua halaqah (tahsin putra & kajian kitab putri), setoran mufradat, dan mutaba'ah 5 hari terakhir.
 */
function buildSyntheticReligiousCoaching(students: Student[], staffUsers: UserAccount[], nowIso: string) {
  const today = todayWitaDate(new Date(nowIso));
  const findStaff = (id: string) => staffUsers.find((u) => u.id === id);
  const putra = students.filter((s) => s.floorId === 'floor_putra_1').slice(0, 8);
  const putri = students.filter((s) => s.floorId === 'floor_putri_1').slice(0, 8);
  const examinerPutra = findStaff('usr_pengasuh_2') ?? staffUsers[0];
  const examinerPutri = findStaff('usr_pengasuh_4') ?? staffUsers[0];

  // Urutan hafalan Juz 30 dari An-Naba' (78) ke atas.
  const juz30Order = [78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90];
  const tahfidzRecords: SimahadDataset['tahfidzRecords'] = [];
  [...putra, ...putri].forEach((stu, idx) => {
    const examiner = stu.gender === 'PUTRA' ? examinerPutra : examinerPutri;
    const surahCount = 2 + (idx % 6);
    juz30Order.slice(0, surahCount).forEach((surahNumber, k) => {
      const surah = SURAHS[surahNumber - 1];
      const fluency = 68 + ((idx * 7 + k * 5) % 30);
      const tajwid = 65 + ((idx * 5 + k * 3) % 32);
      const finalScore = computeTahfidzFinalScore(fluency, tajwid);
      const { grade, passed } = gradeTahfidzScore(finalScore);
      tahfidzRecords.push({
        id: `thf_demo_${idx}_${k}`,
        studentId: stu.id,
        studentName: stu.fullName,
        nim: stu.nim,
        floorId: stu.floorId,
        date: shiftDate(today, -((surahCount - k) * 3)),
        depositType: 'ZIYADAH',
        surahNumber,
        ayahFrom: 1,
        ayahTo: surah.ayahCount,
        fluencyScore: fluency,
        tajwidScore: tajwid,
        finalScore,
        grade,
        passed,
        note: passed ? 'Lancar, perhatikan panjang pendek mad.' : 'Masih tersendat, wajib mengulang setoran.',
        examinerId: examiner.id,
        examinerName: examiner.fullName,
        createdAt: nowIso,
      });
    });
  });

  const toMembers = (list: Student[]) => list.map((s) => ({ studentId: s.id, studentName: s.fullName, nim: s.nim }));
  const halaqahGroups: SimahadDataset['halaqahGroups'] = [
    {
      id: 'hlq_demo_tahsin_putra',
      name: 'Halaqah Tahsin Putra A',
      programType: 'TAHSIN',
      subject: 'Tahsin Jilid 3 — Hukum Nun Sukun & Tanwin',
      teacherId: examinerPutra.id,
      teacherName: examinerPutra.fullName,
      dormitoryId: 'dorm_putra',
      schedule: 'Senin & Kamis, ba’da Subuh (05.15–06.15 WITA)',
      members: toMembers(putra),
      active: true,
      createdById: examinerPutra.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'hlq_demo_kitab_putri',
      name: 'Kajian Kitab Putri A',
      programType: 'KAJIAN_KITAB',
      subject: 'Ta’lim al-Muta’allim — Az-Zarnuji',
      teacherId: examinerPutri.id,
      teacherName: examinerPutri.fullName,
      dormitoryId: 'dorm_putri',
      schedule: 'Selasa & Jumat, ba’da Maghrib (18.45–19.30 WITA)',
      members: toMembers(putri),
      active: true,
      createdById: examinerPutri.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  const materials = {
    hlq_demo_tahsin_putra: ['Izhar Halqi', 'Idgham Bighunnah & Bilaghunnah', 'Iqlab & Ikhfa’ Haqiqi'],
    hlq_demo_kitab_putri: ['Muqaddimah: Hakikat Ilmu dan Keutamaannya', 'Fasal Niat dalam Menuntut Ilmu', 'Fasal Memilih Guru dan Teman'],
  } as const;
  const halaqahMeetings: SimahadDataset['halaqahMeetings'] = [];
  halaqahGroups.forEach((g) => {
    materials[g.id as keyof typeof materials].forEach((material, m) => {
      halaqahMeetings.push({
        id: `hlm_demo_${g.id}_${m}`,
        groupId: g.id,
        date: shiftDate(today, -(3 - m) * 4),
        meetingNumber: m + 1,
        material,
        entries: g.members.map((mem, i) => {
          const attendance = (i + m) % 9 === 4 ? 'IZIN' : (i + m) % 11 === 7 ? 'ALPA' : 'HADIR';
          return {
            studentId: mem.studentId,
            studentName: mem.studentName,
            attendance,
            score: attendance === 'HADIR' ? 70 + ((i * 3 + m * 7) % 28) : null,
            note: '',
          };
        }),
        generalNote: 'Pertemuan berjalan tertib.',
        recordedById: g.teacherId,
        recordedByName: g.teacherName,
        createdAt: nowIso,
      });
    });
  });

  const languageRecords: SimahadDataset['languageRecords'] = [];
  const languageLevels: SimahadDataset['languageLevels'] = [];
  [...putra.slice(0, 5), ...putri.slice(0, 5)].forEach((stu, idx) => {
    const recorder = stu.gender === 'PUTRA' ? findStaff('usr_mudabbir_1') ?? examinerPutra : findStaff('usr_mudabbir_4') ?? examinerPutri;
    for (let d = 0; d < 4; d += 1) {
      const wordCount = 5 + ((idx + d) % 6);
      languageRecords.push({
        id: `lng_demo_${idx}_${d}`,
        studentId: stu.id,
        studentName: stu.fullName,
        nim: stu.nim,
        floorId: stu.floorId,
        language: d % 2 === 0 ? 'ARAB' : 'INGGRIS',
        recordType: 'SETORAN_MUFRADAT',
        date: shiftDate(today, -(d * 2 + 1)),
        wordCount,
        vocabulary: d % 2 === 0 ? 'كِتَابٌ (buku), قَلَمٌ (pena), سَرِيْرٌ (ranjang), نَافِذَةٌ (jendela), بَابٌ (pintu)' : 'bucket, broom, pillow, blanket, cupboard',
        score: 75 + ((idx * 4 + d) % 20),
        note: '',
        recordedById: recorder.id,
        recordedByName: recorder.fullName,
        createdAt: nowIso,
      });
    }
    languageLevels.push({
      id: `lvl_demo_${idx}`,
      studentId: stu.id,
      language: 'ARAB',
      level: idx % 3 === 0 ? 'MUTAWASSITH' : 'MUBTADI',
      note: 'Hasil tes penempatan awal semester.',
      assessedById: recorder.id,
      assessedByName: recorder.fullName,
      assessedAt: nowIso,
    });
  });

  const mutabaahEntries: SimahadDataset['mutabaahEntries'] = [];
  const settings = buildDefaultReligiousSettings(nowIso);
  [...putra, ...putri].forEach((stu, idx) => {
    for (let d = 1; d <= 5; d += 1) {
      const pick = (seed: number) => (seed % 7 === 0 ? 'MUNFARID' : seed % 13 === 0 ? 'TIDAK' : 'JAMAAH') as 'JAMAAH' | 'MUNFARID' | 'TIDAK';
      const prayers = {
        subuh: pick(idx + d * 3),
        dzuhur: pick(idx * 2 + d),
        ashar: pick(idx + d * 5 + 1),
        maghrib: 'JAMAAH' as const,
        isya: pick(idx * 3 + d + 2),
      };
      const base = {
        prayers,
        tilawahPages: (idx + d) % 4,
        qiyamulLail: (idx + d) % 3 === 0,
        dhuha: (idx + d) % 2 === 0,
        puasaSunnah: d === 4 && idx % 2 === 0,
        dzikirPagi: (idx + d) % 5 !== 0,
        dzikirPetang: (idx + d) % 4 !== 0,
      };
      mutabaahEntries.push({
        id: `mtb_demo_${idx}_${d}`,
        studentId: stu.id,
        studentName: stu.fullName,
        floorId: stu.floorId,
        date: shiftDate(today, -d),
        ...base,
        note: '',
        scorePercent: computeMutabaahScore(base, settings.tilawahTargetPages),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  });

  return {
    tahfidzRecords,
    halaqahGroups,
    halaqahMeetings,
    languageRecords,
    languageLevels,
    mutabaahEntries,
    religiousSettings: settings,
  };
}

export function createEmptyDataset(): SimahadDataset {
  const nowIso = new Date().toISOString();
  return {
    institution: createInitialInstitution(),
    users: [
      {
        id: 'usr_super_admin',
        uid: 'usr_super_admin',
        email: 'susenlatu971@gmail.com',
        fullName: 'Administrator Utama SIMA’HAD',
        gender: 'PUTRA',
        phone: '08114001000',
        role: 'SUPER_ADMIN',
        roleLabel: 'Super Admin',
        status: 'ACTIVE',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    faculties: UIN_KENDARI_FACULTIES.map((f) => ({ ...f })),
    studyPrograms: UIN_KENDARI_STUDY_PROGRAMS.map((p) => ({ ...p })),
    dormitories: buildOfficialDormitories(),
    floors: buildOfficialFloors(),
    rooms: buildOfficialRooms(),
    roomTransfers: [],
    facilityReports: [],
    students: [],
    activityCategories: DEFAULT_MAHAD_ACTIVITY_CATEGORIES.map((c) => ({ ...c })),
    activities: [],
    attendanceSessions: [],
    attendances: [],
    attendanceCorrections: [],
    mudabbirCheckIns: [],
    mudabbirLeaveRequests: [],
    permissionRequests: [],
    disciplineRules: [],
    violationRecords: [],
    achievements: [],
    coachingJournals: [],
    evaluationIndicators: [
      { id: 'ind_hadir', name: 'Kehadiran Kegiatan Wajib', weight: 40, description: 'Rekap kehadiran', active: true },
      { id: 'ind_disiplin', name: 'Kedisiplinan & Tata Tertib', weight: 30, description: 'Kepatuhan aturan', active: true },
      { id: 'ind_quran', name: 'Tahsin & Hafalan Al-Qur’an', weight: 30, description: 'Capaian Al-Qur’an', active: true },
    ],
    evaluationRecords: [],
    finalExamSubjects: buildDefaultFinalExamSubjects(nowIso),
    finalExamScores: [],
    finalExamTranscriptRequests: [],
    letters: [],
    announcements: [
      {
        id: 'ann_pub_init',
        title: 'Sistem Informasi Ma’had Al-Jami’ah UIN Kendari Siap Digunakan',
        content: 'Silakan masuk melalui portal sesuai kewenangan untuk memulai pengelolaan data pembinaan.',
        category: 'UMUM',
        targetAudience: 'PUBLIK',
        isPublic: true,
        createdBy: 'usr_super_admin',
        createdByName: 'Administrator Utama SIMA’HAD',
        createdAt: nowIso,
      },
    ],
    notifications: [],
    registrationRequests: [],
    passwordResetRequests: [],
    auditLogs: [],
    tahfidzRecords: [],
    halaqahGroups: [],
    halaqahMeetings: [],
    languageRecords: [],
    languageLevels: [],
    mutabaahEntries: [],
    religiousSettings: buildDefaultReligiousSettings(nowIso),
    permitNumbering: buildDefaultPermitNumbering(nowIso),
    demoSeeded: false,
  };
}
