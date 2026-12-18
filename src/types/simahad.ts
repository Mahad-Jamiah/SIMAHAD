export type SystemRole =
  | 'SUPER_ADMIN'
  | 'ADMIN_OPERATOR'
  | 'PIMPINAN'
  | 'PENGASUH'
  | 'MUDABBIR'
  | 'MAHASANTRI'
  | 'ALUMNI';

export type PortalCategory =
  | 'MAHASANTRI'
  | 'ALUMNI'
  | 'MUDABBIR'
  | 'PENGASUH'
  | 'PIMPINAN'
  | 'ADMIN';

export type GenderType = 'PUTRA' | 'PUTRI';
export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
export type CoachingStatus = 'AKTIF' | 'NONAKTIF' | 'SELESAI' | 'CUTI' | 'MENGUNDURKAN_DIRI';
export type AttendanceStatus = 'HADIR' | 'TERLAMBAT' | 'IZIN' | 'SAKIT' | 'ALPA' | 'BELUM_TERCATAT';
export type AttendanceMethod = 'QR_DINAMIS' | 'MANUAL_OTORISASI' | 'REKONSILIASI_IZIN' | 'REKONSILIASI_ALPA';
export type PermissionStatus =
  | 'DRAFT'
  | 'DIAJUKAN'
  | 'MENUNGGU_VERIFIKASI'
  | 'MENUNGGU_PERSETUJUAN'
  | 'PERLU_REVISI'
  | 'DISETUJUI'
  | 'DITOLAK'
  | 'DIBATALKAN'
  | 'SELESAI';

export type EvaluationStatus = 'DRAFT' | 'TERVERIFIKASI' | 'FINAL' | 'DIPUBLIKASIKAN' | 'ARSIP';
export type LetterStatus = 'DRAFT' | 'DIAJUKAN' | 'DIVERIFIKASI' | 'DISETUJUI' | 'DITERBITKAN' | 'DIBATALKAN';

export type MahadGovernanceTier =
  | 'MUDIR'
  | 'SEKRETARIS'
  | 'KESEKRETARIATAN'
  | 'PENGASUH_PUTRA'
  | 'PENGASUH_PUTRI'
  | 'MUDABBIR_PUTRA'
  | 'MUDABBIRAH_PUTRI';

export interface MahadGovernanceEntry {
  id: string;
  fullName: string;
  positionLabel: string;
  scopeLabel: string;
  tier: MahadGovernanceTier;
}

export interface MahadProfilePillar {
  index: string;
  title: string;
  description: string;
}

export interface MahadProfileScheduleItem {
  timeWita: string;
  activity: string;
  location: string;
}

export type MahadOrgNodeKind = 'OFFICIAL_SK' | 'SUPPORT_NON_SK' | 'COACHING_OBJECT';

export type MahadOrgLinkStyle = 'COMMAND' | 'COORDINATION';

export type MahadOrgLayout = 'STANDARD' | 'SIDE_ASSISTANT' | 'GROUP_ROW' | 'GROUP_GRID';

export interface MahadOrgMember {
  id: string;
  name: string;
  roleTitle?: string;
  photoDataUrl?: string | null;
}

export interface MahadOrgNode {
  id: string;
  parentId: string | null;
  title: string;
  subtitle?: string;
  nodeKind: MahadOrgNodeKind;
  linkStyle: MahadOrgLinkStyle;
  layout?: MahadOrgLayout;
  showHolderNames: boolean;
  holders: string[];
  members?: MahadOrgMember[];
  order: number;
}

export interface MahadProfileContent {
  overviewHeading: string;
  overviewParagraphs: string[];
  vision: string;
  missions: string[];
  coachingPillars: MahadProfilePillar[];
  dailySchedule: MahadProfileScheduleItem[];
  serviceHours: string;
  serviceHoursNote: string;
  useCustomGovernance?: boolean;
  customGovernance?: MahadGovernanceEntry[];
  /** Dynamic hierarchical organizational chart nodes (editable positions, parent-child links, non-SK support nodes, and coaching object foundation) */
  orgChartNodes?: MahadOrgNode[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface InstitutionSettings {
  id: string;
  appName: string;
  fullName: string;
  unitName: string;
  parentInstitution: string;
  tagline: string;
  leaderName: string;
  leaderTitle: string;
  leaderNip: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logoDataUrl: string | null;
  heroBannerDataUrl?: string | null;
  activeCoachingYear: string;
  activePeriod: string;
  qrRotationMinutes: number;
  lateThresholdMinutes: number;
  mahadProfile?: MahadProfileContent;
  updatedAt: string;
}

export type StaffCategory =
  | 'MUDIR'
  | 'SEKRETARIS'
  | 'PENGASUH'
  | 'MUSYRIF'
  | 'MUSYRIFAH'
  | 'MUDABBIR'
  | 'MUDABBIRAH'
  | 'ADMIN_OPERATOR'
  | 'SUPER_ADMIN';

export type EmploymentStatus = 'ASN' | 'NON_ASN';

export type IdentityDocumentType = 'NIP' | 'NIK' | 'NIDN' | 'NUPTK' | 'ID_PENGURUS' | 'NIM';

export interface UserAccount {
  id: string;
  uid: string;
  email: string;
  nim?: string;
  nip?: string;
  identityNumber?: string;
  identityType?: IdentityDocumentType;
  employmentStatus?: EmploymentStatus;
  staffCategory?: StaffCategory;
  fullName: string;
  gender: GenderType;
  phone: string;
  address?: string;
  positionUnit?: string;
  bioNote?: string;
  photoDataUrl?: string | null;
  /** Gambar tanda tangan asli (PNG/JPG) untuk surat elektronik. Hanya dikirim ke pemiliknya sendiri. */
  signatureDataUrl?: string | null;
  /** Penanda ringan (tanpa gambar) bahwa pengguna sudah mengunggah tanda tangan. */
  hasSignature?: boolean;
  role: SystemRole;
  roleLabel: string; // e.g., "Mudir", "Sekretaris", "Pengasuh", "Musyrif", "Musyrifah", "Mudabbir"
  status: AccountStatus;
  scopeDormitoryId?: string;
  scopeFloorId?: string;
  /** Waktu lantai tugas Mudabbir/ah dikunci (setelah dipilih mandiri atau ditetapkan Admin). Terkunci = hanya Admin/Super Admin yang dapat mengubah. */
  scopeFloorLockedAt?: string;
  scopeGroupIds?: string[];
  studentId?: string;
  requiresProfileOnboarding?: boolean;
  graduatedAt?: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Faculty {
  id: string;
  code: string;
  name: string;
}

export interface StudyProgram {
  id: string;
  facultyId: string;
  code: string;
  name: string;
}

export interface Dormitory {
  id: string;
  code: string;
  name: string;
  category: GenderType;
  status: 'AKTIF' | 'NONAKTIF';
  addressNote: string;
  imageUrl: string;
}

export interface Floor {
  id: string;
  dormitoryId: string;
  floorNumber: number;
  name: string;
  floorLeaderId?: string;
  mentorId?: string;
}

export interface Room {
  id: string;
  dormitoryId: string;
  floorId: string;
  roomNumber: string;
  capacity: number;
  occupiedCount: number;
  status: 'AKTIF' | 'PERBAIKAN' | 'NONAKTIF';
  inventorySummary: string;
  /** Daftar barang inventaris kamar (terstruktur). Bila kosong, diturunkan dari inventorySummary. */
  inventoryItems?: RoomInventoryItem[];
}

export type RoomInventoryCondition = 'BAIK' | 'RUSAK_RINGAN' | 'RUSAK_BERAT';

export interface RoomInventoryItem {
  name: string;
  quantity: number;
  condition: RoomInventoryCondition;
  note?: string;
}

export interface RoomTransfer {
  id: string;
  studentId: string;
  studentName: string;
  nim: string;
  fromDormitoryId: string;
  fromFloorId: string;
  fromRoomId: string;
  fromRoomNumber: string;
  toDormitoryId: string;
  toFloorId: string;
  toRoomId: string;
  toRoomNumber: string;
  reason: string;
  approvedBy: string;
  createdAt: string;
}

export interface FacilityReport {
  id: string;
  dormitoryId: string;
  floorId: string;
  roomId: string;
  roomNumber: string;
  itemName: string;
  description: string;
  severity: 'RINGAN' | 'SEDANG' | 'BERAT';
  status: 'DILAPORKAN' | 'DIPROSES' | 'SELESAI';
  reportedBy: string;
  evidenceImageDataUrl?: string | null;
  evidenceImageName?: string | null;
  createdAt: string;
}

export interface Student {
  id: string;
  userId: string;
  nim: string;
  fullName: string;
  gender: GenderType;
  birthPlaceDate: string;
  nik?: string;
  religion?: string;
  citizenship?: string;
  bloodType?: string;
  facultyId: string;
  studyProgramId: string;
  cohort: string;
  phone: string;
  email: string;
  kipStatus: 'AKTIF_KIP' | 'NON_KIP' | 'EVALUASI';
  entryYear: string;
  coachingPeriod: string;
  coachingStatus: CoachingStatus;
  dormitoryId: string;
  floorId: string;
  roomId: string;
  mentorId: string;
  floorLeaderId: string;
  coachingGroupId: string;
  // Domisili asal
  address: string;
  rtRw?: string;
  village?: string;
  district?: string;
  city?: string;
  province?: string;
  postalCode?: string;
  residenceType?: string;
  // Data Orang Tua (Ayah & Ibu)
  fatherName?: string;
  fatherAliveStatus?: string;
  fatherEducation?: string;
  fatherOccupation?: string;
  fatherIncomeRange?: string;
  fatherPhone?: string;
  motherName?: string;
  motherAliveStatus?: string;
  motherEducation?: string;
  motherOccupation?: string;
  motherIncomeRange?: string;
  motherPhone?: string;
  parentsAddress?: string;
  // Data Wali & Kontak Darurat
  guardianName?: string;
  guardianRelation?: string;
  guardianOccupation?: string;
  guardianPhone?: string;
  guardianAddress?: string;
  emergencyContact: string;
  guardianContact: string;
  // Identifikasi Minat & Bakat (Khusus Mahasantri)
  quranMemorizationCategory?: string;
  quranMemorizationCustom?: string;
  hadithMemorizationCategory?: string;
  hadithMemorizationCustom?: string;
  foreignLanguages?: string[];
  foreignLanguageCustom?: string;
  sportsInterest?: string;
  profileCompleted?: boolean;
  // Kontrol & Output Pembinaan Kelulusan (1–2 Tahun) -> Konversi Alumni
  graduationFormUnlocked?: boolean;
  graduationFormUnlockedAt?: string;
  graduationFormUnlockedBy?: string;
  graduationOutput?: GraduationOutputRecord;
  /**
   * Formulir output pembinaan yang sudah dikirim mahasantri tetapi BELUM diverifikasi Admin.
   * Selama masih di sini, mahasantri tetap aktif (bukan alumni), tetap di kamarnya, dan masih bisa mengubah isian.
   */
  graduationSubmission?: GraduationOutputRecord & { lastEditedAt?: string };
  graduatedAt?: string;
  graduationYear?: string;
  createdAt: string;
  updatedAt: string;
}

export type CoachingDurationOption = '1_TAHUN' | '1_5_TAHUN' | '2_TAHUN';

export interface GraduationOutputRecord {
  submittedAt: string;
  graduationYear: string;
  coachingDuration: CoachingDurationOption;
  // Snapshot awal masuk (dari formulir profil awal)
  entryQuranCategory: string;
  entryQuranCustom?: string;
  entryHadithCategory: string;
  entryHadithCustom?: string;
  entryForeignLanguages: string[];
  entryForeignLanguageCustom?: string;
  entrySportsInterest?: string;
  // Capaian saat lulus dari Ma'had
  exitQuranCategory: string;
  exitQuranCustom?: string;
  exitHadithCategory: string;
  exitHadithCustom?: string;
  exitForeignLanguages: string[];
  exitForeignLanguageCustom?: string;
  exitSportsInterest?: string;
  // Indikator perbandingan output
  quranDeltaLabel: string;
  hadithDeltaLabel: string;
  languageDeltaLabel: string;
  // Informasi tambahan pasca-lulus
  achievementsSummary?: string;
  postGradPhone?: string;
  postGradEmail?: string;
  reflectionNote?: string;
  releasedDormitoryName?: string;
  releasedFloorName?: string;
  releasedRoomNumber?: string;
}

export interface ActivityCategory {
  id: string;
  name: string;
  mandatoryDefault: boolean;
  active: boolean;
}

export interface Activity {
  id: string;
  title: string;
  categoryId: string;
  customCategoryName?: string;
  description: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  location: string;
  picName: string;
  mentorId?: string;
  targetScope: 'SEMUA' | 'PUTRA' | 'PUTRI' | 'LANTAI';
  targetFloorId?: string;
  mandatory: boolean;
  recurrence: 'TUNGGAL' | 'HARIAN' | 'MINGGUAN' | 'HARI_TERTENTU';
  /** Hari pelaksanaan untuk recurrence HARI_TERTENTU (0 = Ahad, 1 = Senin, ... 6 = Sabtu), mulai dari tanggal kegiatan. */
  recurrenceDays?: number[];
  attendanceMethod: 'QR_DINAMIS' | 'MANUAL';
  status: 'TERJADWAL' | 'BERLANGSUNG' | 'SELESAI' | 'DIBATALKAN';
  evaluationNote?: string;
  /** Titik ceklok Mudabbir/Mudabbirah (koordinat lokasi kegiatan). Kosong = tidak wajib ceklok. */
  checkInLat?: number;
  checkInLng?: number;
  /** Radius ceklok dalam meter dari titik lokasi kegiatan. */
  checkInRadiusM?: number;
  /** Sejak kapan kegiatan mewajibkan ceklok (pertemuan sebelumnya tidak dihitung di laporan keaktifan). */
  checkInEnabledAt?: string;
  createdAt: string;
}

/** Ceklok kehadiran Mudabbir/Mudabbirah di lokasi kegiatan (syarat menerbitkan QR presensi). */
export interface MudabbirCheckIn {
  id: string;
  activityId: string;
  activityTitle: string;
  /** Tanggal pertemuan kegiatan (YYYY-MM-DD, WITA). */
  occurrenceDate: string;
  userId: string;
  userName: string;
  gender: GenderType;
  floorId?: string;
  checkedInAt: string;
  late: boolean;
  lat: number;
  lng: number;
  accuracyM: number;
  distanceM: number;
  radiusM: number;
}

export type MudabbirLeaveReason = 'SAKIT' | 'IZIN_KEGIATAN' | 'LAINNYA';

/** Izin tidak hadir Mudabbir/Mudabbirah pada satu pertemuan kegiatan, diputuskan Musyrif/Musyrifah. */
export interface MudabbirLeaveRequest {
  id: string;
  activityId: string;
  activityTitle: string;
  occurrenceDate: string;
  userId: string;
  userName: string;
  gender: GenderType;
  floorId?: string;
  reasonType: MudabbirLeaveReason;
  reason: string;
  attachmentDataUrl?: string;
  attachmentName?: string;
  status: 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK';
  createdAt: string;
  resolvedById?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface AttendanceSession {
  id: string;
  activityId: string;
  activityTitle: string;
  scopeDormitoryId: string;
  scopeFloorId: string;
  scopeFloorName: string;
  openedBy: string;
  openedByName: string;
  openedAt: string;
  closesAt: string;
  /** Waktu presensi benar-benar ditutup (otomatis pada jam penutupan atau lebih awal oleh petugas). */
  closedAt?: string;
  status: 'OPEN' | 'CLOSED' | 'RECONCILED';
  activeTokenId: string;
  activeToken: string;
  tokenIssuedAt: string;
  tokenExpiresAt: string;
  rotationCount: number;
  /** Hanya di respons state Mudabbir: QR disembunyikan sampai Mudabbir ceklok di lokasi kegiatan. */
  checkInRequired?: boolean;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  activityId: string;
  studentId: string;
  userId: string;
  studentName: string;
  nim: string;
  floorId: string;
  status: AttendanceStatus;
  method: AttendanceMethod;
  recordedAt: string;
  recordedBy: string;
  note?: string;
}

export interface AttendanceCorrection {
  id: string;
  attendanceId: string;
  studentId: string;
  studentName: string;
  activityTitle: string;
  previousStatus: AttendanceStatus;
  newStatus: AttendanceStatus;
  reason: string;
  requestedBy: string;
  approvedBy?: string;
  status: 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK';
  createdAt: string;
  resolvedAt?: string;
  /** IZIN_MANUAL: pengajuan izin/sakit manual oleh Mudabbir/Mudabbirah, diputuskan Musyrif (putra) / Musyrifah (putri). */
  kind?: 'KOREKSI' | 'IZIN_MANUAL';
  sessionId?: string;
  activityId?: string;
  studentGender?: 'PUTRA' | 'PUTRI';
  floorId?: string;
  requestedById?: string;
  approvedById?: string;
  resolutionNote?: string;
}

export interface ApprovalStepLog {
  step: string;
  actorId: string;
  actorName: string;
  actorRole: SystemRole;
  decision: 'DIAJUKAN' | 'VERIFIKASI' | 'REVISI' | 'DISETUJUI' | 'DITOLAK' | 'SELESAI';
  note: string;
  timestamp: string;
}

export interface PermissionRequest {
  id: string;
  code: string;
  studentId: string;
  userId: string;
  studentName: string;
  nim: string;
  dormitoryId: string;
  floorId: string;
  type: string;
  reason: string;
  destination: string;
  contactDuringLeave: string;
  startTime: string;
  endTime: string;
  affectedActivityIds: string[];
  status: PermissionStatus;
  requiresLeaderApproval: boolean;
  checkedOutAt?: string;
  returnedAt?: string;
  isLateReturn?: boolean;
  attachmentDataUrl?: string | null;
  attachmentName?: string | null;
  history: ApprovalStepLog[];
  /** Pengasuh/Musyrif(ah) yang dipilih mahasantri untuk mempertimbangkan izin > 24 jam. */
  reviewerId?: string;
  reviewerName?: string;
  /** Rekomendasi pengasuh/musyrif kepada Mudir/Sekretaris. */
  recommendation?: { byId: string; byName: string; note: string; at: string };
  /** Surat izin elektronik yang terbit setelah disetujui. */
  permitLetter?: PermitLetter;
  createdAt: string;
  updatedAt: string;
}

export type SignatureMode = 'QR' | 'TTD';

export interface LetterSigner {
  userId: string;
  name: string;
  title: string;
  nip: string;
  /** Salinan gambar tanda tangan saat surat diterbitkan (hanya bila mode TTD). */
  signatureDataUrl?: string | null;
}

export interface PermitLetter {
  number: string;
  sequence: number;
  issuedAt: string;
  signer: LetterSigner;
  signatureMode: SignatureMode;
  verificationCode: string;
}

/** Pengaturan penomoran otomatis Surat Izin Ma'had. */
export interface PermitNumberingSettings {
  /** Format nomor, wajib memuat {NOMOR}. Penanda lain: {BULAN}, {BULAN_ROMAWI}, {TAHUN}. */
  format: string;
  /** Nomor urut yang akan dipakai surat izin berikutnya. */
  nextNumber: number;
  /** Jumlah digit nomor urut (contoh 3 → 001). */
  padding: number;
  /** Kembali ke nomor 1 setiap pergantian tahun. */
  resetYearly: boolean;
  /** Tahun berjalan dari nomor urut terakhir. */
  currentYear: number;
  updatedAt: string;
  updatedBy: string;
}

export interface LetterRecipient {
  /** Jabatan atau nama penerima, contoh: Wakil Rektor Bidang Kemahasiswaan. */
  to: string;
  /** Instansi/unit penerima. */
  institution: string;
  /** Tempat, ditulis setelah "di". */
  place: string;
}

export interface DisciplineRule {
  id: string;
  code: string;
  category: 'RINGAN' | 'SEDANG' | 'BERAT';
  title: string;
  points: number;
  guidanceNote: string;
}

export interface ViolationRecord {
  id: string;
  studentId: string;
  studentName: string;
  nim: string;
  floorId: string;
  ruleId: string;
  ruleTitle: string;
  category: 'RINGAN' | 'SEDANG' | 'BERAT';
  points: number;
  chronology: string;
  studentClarification?: string;
  status: 'DILAPORKAN' | 'KLARIFIKASI' | 'PEMBINAAN' | 'SELESAI';
  followUpDecision?: string;
  decidedBy?: string;
  recordedBy: string;
  createdAt: string;
}

export type AchievementLevel =
  | 'MAHAD'
  | 'KAMPUS'
  | 'KAB_KOTA'
  | 'PROVINSI'
  | 'REGIONAL'
  | 'NASIONAL'
  | 'INTERNASIONAL'
  | 'LAINNYA';

export type AchievementVerificationStatus = 'MENUNGGU_VERIFIKASI' | 'TERVERIFIKASI' | 'DITOLAK';

export interface Achievement {
  id: string;
  studentId: string;
  studentName: string;
  nim: string;
  floorId: string;
  /** Jenis / Judul Prestasi atau Penghargaan */
  title: string;
  /** Bidang prestasi (mis. Tahfidz, Olahraga, Karya Tulis Ilmiah, dll.) */
  category: string;
  level: AchievementLevel;
  /** Diisi manual saat level === 'LAINNYA' */
  customLevel?: string;
  /** Juara / Peringkat (mis. Juara 1, Juara 2, Harapan 1, Finalis) */
  rank?: string;
  date: string;
  description: string;
  recordedBy: string;
  submittedByRole?: SystemRole;
  /** Dokumen bukti prestasi (PDF/PNG/JPG/WEBP data URL) */
  evidenceFileName?: string | null;
  evidenceMimeType?: string | null;
  evidenceDataUrl?: string | null;
  verificationStatus?: AchievementVerificationStatus;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationNote?: string;
}

export interface FinalExamSubject {
  id: string;
  code: string;
  name: string;
  order: number;
  passingScore: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FinalExamScoreRecord {
  id: string;
  studentId: string;
  nim: string;
  studentName: string;
  /** Map subjectId -> angka nilai (0-100) atau null jika belum dinilai */
  scores: Record<string, number | null>;
  averageScore: number | null;
  predicate: string;
  passedAll: boolean;
  passedCount: number;
  failedCount: number;
  gradedCount: number;
  updatedAt: string;
  updatedBy?: string;
  updatedByName?: string;
}

export interface CoachingJournal {
  id: string;
  journalType: 'UMUM_KEGIATAN' | 'PENGASUHAN_INDIVIDUAL';
  confidential: boolean;
  date: string;
  coachingType: string;
  authorId: string;
  authorName: string;
  authorRole: SystemRole;
  floorId: string;
  studentId?: string;
  studentName?: string;
  topic: string;
  observation: string;
  progressNote: string;
  obstacles: string;
  recommendation: string;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface EvaluationIndicator {
  id: string;
  name: string;
  weight: number; // Sum across active indicators MUST equal 100
  description: string;
  active: boolean;
}

export interface EvaluationRecord {
  id: string;
  studentId: string;
  userId: string;
  studentName: string;
  nim: string;
  dormitoryName: string;
  floorId: string;
  roomNumber: string;
  facultyName: string;
  studyProgramName: string;
  periodId: string;
  periodName: string;
  scores: Record<string, number | null>; // null = belum dinilai (distinct from 0)
  finalScore: number | null;
  predicate: string;
  attendanceSummary: {
    hadir: number;
    terlambat: number;
    izin: number;
    sakit: number;
    alpa: number;
    percentage: number;
  };
  publicNote: string;
  recommendation: string;
  status: EvaluationStatus;
  verifierName?: string;
  approverName?: string;
  updatedAt: string;
}

export interface LetterRecord {
  id: string;
  direction: 'MASUK' | 'KELUAR' | 'PENGAJUAN_MAHASANTRI';
  letterNumber: string;
  type: string;
  subject: string;
  requesterId?: string;
  requesterName: string;
  status: LetterStatus;
  dispositionNote?: string;
  approvedBy?: string;
  issuedAt?: string;
  createdAt: string;
  /** Tujuan surat (Kepada Yth.). */
  recipient?: LetterRecipient;
  /** Mahasantri yang menjadi pokok surat (Surat Peringatan, KIP, keterangan, dll.). */
  studentId?: string;
  studentName?: string;
  studentNim?: string;
  /** Isi surat. */
  body?: string;
  /** Keterangan lampiran, contoh "1 (satu) berkas". */
  attachmentNote?: string;
  signer?: LetterSigner;
  signatureMode?: SignatureMode;
  verificationCode?: string;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  category: 'UMUM' | 'KEGIATAN' | 'ASRAMA' | 'EVALUASI' | 'DARURAT';
  targetAudience:
    | 'PUBLIK'
    | 'SEMUA_PENGGUNA'
    | 'MAHASANTRI'
    | 'PUTRA'
    | 'PUTRI'
    | 'PENGASUH'
    | 'MUDABBIR'
    | 'PIMPINAN'
    | 'LANTAI_TERTENTU';
  targetFloorId?: string;
  isPublic: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string; // or 'ALL'
  title: string;
  message: string;
  type: 'JADWAL' | 'PRESENSI' | 'IZIN' | 'EVALUASI' | 'PENGUMUMAN' | 'TINDAK_LANJUT' | 'PEMBINAAN' | 'SURAT';
  read: boolean;
  createdAt: string;
}

export interface AccountRegistrationRequest {
  id: string;
  ticketCode: string;
  fullName: string;
  email: string;
  nim?: string;
  nip?: string;
  phone: string;
  gender: GenderType;
  requestedRole: 'MAHASANTRI' | 'MUDABBIR' | 'PENGASUH' | 'PIMPINAN';
  facultyId?: string;
  studyProgramId?: string;
  /** Status beasiswa KIP Kuliah yang dipilih mahasantri saat mendaftar akun. */
  kipStatus?: 'AKTIF_KIP' | 'NON_KIP';
  note?: string;
  status: 'MENUNGGU_VERIFIKASI' | 'DISETUJUI' | 'DITOLAK';
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface PasswordResetRequest {
  id: string;
  ticketCode: string;
  identifier: string;
  matchedUserId?: string;
  matchedUserName?: string;
  matchedUserRole?: string;
  contactPhone?: string;
  reason?: string;
  status: 'MENUNGGU_VERIFIKASI' | 'SELESAI' | 'DITOLAK';
  resolvedBy?: string;
  resolutionNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  role: SystemRole;
  action: string;
  entity: string;
  summary: string;
  success: boolean;
  createdAt: string;
}

// ===========================================================================
// PEMBINAAN KEAGAMAAN: TAHFIDZ, HALAQAH TAHSIN/KITAB, PROGRAM BAHASA, MUTABA'AH
// ===========================================================================

export type TahfidzDepositType = 'ZIYADAH' | 'MURAJAAH';

/** Satu setoran hafalan Al-Qur'an yang disimak oleh musyrif/mudabbir. */
export interface TahfidzRecord {
  id: string;
  studentId: string;
  studentName: string;
  nim: string;
  floorId: string;
  date: string; // YYYY-MM-DD (WITA)
  depositType: TahfidzDepositType;
  surahNumber: number; // 1..114
  ayahFrom: number;
  ayahTo: number;
  fluencyScore: number; // Kelancaran 0..100
  tajwidScore: number; // Tajwid & makharijul huruf 0..100
  finalScore: number;
  grade: string; // Mumtaz, Jayyid Jiddan, Jayyid, Maqbul, Rasib
  passed: boolean; // Hanya setoran ZIYADAH yang lulus dihitung sebagai hafalan baru
  note: string;
  examinerId: string;
  examinerName: string;
  createdAt: string;
}

export type HalaqahProgramType = 'TAHSIN' | 'KAJIAN_KITAB';
export type HalaqahAttendance = 'HADIR' | 'IZIN' | 'SAKIT' | 'ALPA';

export interface HalaqahMember {
  studentId: string;
  studentName: string;
  nim: string;
}

/** Kelompok halaqah tahsin Al-Qur'an atau kajian kitab dengan satu pengampu. */
export interface HalaqahGroup {
  id: string;
  name: string;
  programType: HalaqahProgramType;
  subject: string; // Nama kitab / jilid tahsin
  teacherId: string;
  teacherName: string;
  dormitoryId: string;
  schedule: string;
  members: HalaqahMember[];
  active: boolean;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface HalaqahMeetingEntry {
  studentId: string;
  studentName: string;
  attendance: HalaqahAttendance;
  score: number | null; // null = tidak dinilai (misal tidak hadir)
  note: string;
}

/** Catatan satu pertemuan halaqah: materi, kehadiran, dan nilai per anggota. */
export interface HalaqahMeeting {
  id: string;
  groupId: string;
  date: string;
  meetingNumber: number;
  material: string;
  entries: HalaqahMeetingEntry[];
  generalNote: string;
  recordedById: string;
  recordedByName: string;
  createdAt: string;
}

export type LanguageCode = 'ARAB' | 'INGGRIS';
export type LanguageLevel = 'MUBTADI' | 'MUTAWASSITH' | 'MUTAQADDIM';
export type LanguageRecordType = 'SETORAN_MUFRADAT' | 'PELANGGARAN_ZONA';

/** Setoran mufradat/vocabulary atau catatan pelanggaran zona wajib berbahasa. */
export interface LanguageRecord {
  id: string;
  studentId: string;
  studentName: string;
  nim: string;
  floorId: string;
  language: LanguageCode;
  recordType: LanguageRecordType;
  date: string;
  wordCount: number; // Jumlah kosakata disetor (0 untuk pelanggaran)
  vocabulary: string; // Daftar kosakata / uraian pelanggaran
  score: number | null;
  note: string;
  recordedById: string;
  recordedByName: string;
  createdAt: string;
}

export interface LanguageLevelAssignment {
  id: string;
  studentId: string;
  language: LanguageCode;
  level: LanguageLevel;
  note: string;
  assessedById: string;
  assessedByName: string;
  assessedAt: string;
}

export type MutabaahPrayerStatus = 'JAMAAH' | 'MUNFARID' | 'TIDAK' | 'UDZUR';
export type MutabaahPrayerKey = 'subuh' | 'dzuhur' | 'ashar' | 'maghrib' | 'isya';

/** Lembar mutaba'ah yaumiyah: satu entri per mahasantri per hari, diisi mandiri. */
export interface MutabaahEntry {
  id: string;
  studentId: string;
  studentName: string;
  floorId: string;
  date: string;
  prayers: Record<MutabaahPrayerKey, MutabaahPrayerStatus>;
  tilawahPages: number;
  qiyamulLail: boolean;
  dhuha: boolean;
  puasaSunnah: boolean;
  dzikirPagi: boolean;
  dzikirPetang: boolean;
  note: string;
  scorePercent: number;
  reviewedById?: string;
  reviewedByName?: string;
  reviewNote?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReligiousProgramSettings {
  tahfidzTargetJuz: number; // Target hafalan per periode pembinaan
  tilawahTargetPages: number; // Target tilawah harian (halaman)
  mufradatWeeklyTarget: number; // Target kosakata per pekan
  updatedAt: string;
  updatedBy: string;
}

export interface MaintenanceState {
  active: boolean;
  /** Pesan yang ditampilkan kepada pengguna selama pemeliharaan. */
  message: string;
  startedAt: string;
  startedBy: string;
}

/** Status pemeliharaan yang aman ditampilkan ke publik (tanpa nama Super Admin). */
export interface PublicMaintenanceInfo {
  active: boolean;
  message: string;
  startedAt: string;
}

export interface DataProtectionState {
  locked: boolean;
  lockedAt: string;
  lockedBy: string;
  note: string;
}

export type FinalExamTranscriptStatus = 'MENUNGGU_PENGESAHAN' | 'DISAHKAN' | 'DITOLAK';

export interface FinalExamTranscriptRequest {
  id: string;
  studentId: string;
  userId?: string;
  nim: string;
  studentName: string;
  gender: GenderType;
  cohort: string;
  facultyName: string;
  studyProgramName: string;
  dormitoryName: string;
  status: FinalExamTranscriptStatus;
  requestedAt: string;
  requestedBy: string;
  requestedByName: string;
  /** Snapshot evaluasi saat pengajuan atau pengesahan terakhir */
  averageScore: number | null;
  predicate: string;
  passedAll: boolean;
  /** Timestamp pembaruan nilai terakhir saat dokumen disahkan (untuk deteksi perubahan nilai). */
  scoreUpdatedAt?: string;
  documentNumber?: string;
  verificationCode?: string;
  signatureMode?: SignatureMode;
  signer?: LetterSigner;
  signedAt?: string;
  rejectedAt?: string;
  rejectedByName?: string;
  rejectionNote?: string;
  updatedAt: string;
}

export interface MudirContactInfo {
  userId?: string;
  name: string;
  title: string;
  nip?: string;
  /** Nomor WhatsApp ternormalisasi (628...) atau null jika belum tersedia. */
  phone: string | null;
  /** Jenis kelamin Mudir, untuk sapaan Ustadz/Ustadzah pada pesan WA. */
  gender?: GenderType | null;
}

export interface SimahadDataset {
  institution: InstitutionSettings;
  users: UserAccount[];
  faculties: Faculty[];
  studyPrograms: StudyProgram[];
  dormitories: Dormitory[];
  floors: Floor[];
  rooms: Room[];
  roomTransfers: RoomTransfer[];
  facilityReports: FacilityReport[];
  students: Student[];
  activityCategories: ActivityCategory[];
  activities: Activity[];
  attendanceSessions: AttendanceSession[];
  attendances: AttendanceRecord[];
  attendanceCorrections: AttendanceCorrection[];
  mudabbirCheckIns: MudabbirCheckIn[];
  mudabbirLeaveRequests: MudabbirLeaveRequest[];
  permissionRequests: PermissionRequest[];
  disciplineRules: DisciplineRule[];
  violationRecords: ViolationRecord[];
  achievements: Achievement[];
  coachingJournals: CoachingJournal[];
  evaluationIndicators: EvaluationIndicator[];
  evaluationRecords: EvaluationRecord[];
  letters: LetterRecord[];
  permitNumbering: PermitNumberingSettings;
  announcements: Announcement[];
  notifications: NotificationItem[];
  registrationRequests: AccountRegistrationRequest[];
  passwordResetRequests: PasswordResetRequest[];
  auditLogs: AuditLog[];
  tahfidzRecords: TahfidzRecord[];
  halaqahGroups: HalaqahGroup[];
  halaqahMeetings: HalaqahMeeting[];
  languageRecords: LanguageRecord[];
  languageLevels: LanguageLevelAssignment[];
  mutabaahEntries: MutabaahEntry[];
  religiousSettings: ReligiousProgramSettings;
  finalExamSubjects: FinalExamSubject[];
  finalExamScores: FinalExamScoreRecord[];
  finalExamTranscriptRequests: FinalExamTranscriptRequest[];
  /** Informasi kontak resmi Mudir Ma'had untuk tautan WA pengajuan pengesahan dokumen nilai. Hanya di respons state. */
  mudirContact?: MudirContactInfo | null;
  demoSeeded: boolean;
  /** true setelah Admin/Super Admin mengedit sebaran kamar: daftar kamar tersimpan tidak lagi diselaraskan ke katalog bawaan. */
  roomCatalogCustomized?: boolean;
  /** Mode Pemeliharaan (dinyalakan/dimatikan khusus Super Admin), mis. sebelum redeploy. */
  maintenance?: MaintenanceState | null;
  dataProtection?: DataProtectionState;
  /** Pemberitahuan sistem untuk semua pengguna (mis. data sedang dipulihkan). Hanya di respons state. */
  systemNotice?: string | null;
  /**
   * Rekap seluruh presensi (semua periode) yang terlihat oleh pengguna. Daftar `attendances`
   * di respons state hanya memuat periode aktif agar aplikasi tetap ringan; riwayat lama
   * diambil lewat /api/attendances. Hanya di respons state.
   */
  attendanceStats?: AttendanceStats;
}

export interface AttendanceStatusCounts {
  total: number;
  HADIR: number;
  TERLAMBAT: number;
  IZIN: number;
  SAKIT: number;
  ALPA: number;
}

export interface AttendanceStats {
  /** Jumlah hari presensi terakhir yang dikirim lengkap di `attendances`. */
  windowDays: number;
  windowStart: string;
  /** Rekaman yang lebih lama dari periode aktif (tidak dikirim, tetap tersimpan). */
  olderCount: number;
  all: AttendanceStatusCounts;
  byFloor: Record<string, AttendanceStatusCounts>;
  byStudent: Record<string, AttendanceStatusCounts>;
}
