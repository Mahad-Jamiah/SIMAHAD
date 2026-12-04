import type { Faculty, StudyProgram } from '../types/simahad';

/**
 * Daftar resmi Fakultas dan 20 Program Studi S1 Universitas Islam Negeri (UIN) Kendari
 * (Sumber resmi: uinkendari.ac.id / SPAN-PTKIN / UM-PTKIN).
 */
export const UIN_KENDARI_FACULTIES: Faculty[] = [
  { id: 'fac_ftik', code: 'FATIK', name: 'Fakultas Tarbiyah dan Ilmu Keguruan' },
  { id: 'fac_fasya', code: 'FASYA', name: 'Fakultas Syariah' },
  { id: 'fac_fuad', code: 'FUAD', name: 'Fakultas Ushuluddin, Adab, dan Dakwah' },
  { id: 'fac_febi', code: 'FEBI', name: 'Fakultas Ekonomi dan Bisnis Islam' },
];

export const UIN_KENDARI_STUDY_PROGRAMS: StudyProgram[] = [
  // 1. Fakultas Tarbiyah dan Ilmu Keguruan (FATIK) — 10 Program Studi
  { id: 'prodi_pai', facultyId: 'fac_ftik', code: 'PAI', name: 'Pendidikan Agama Islam' },
  { id: 'prodi_mpi', facultyId: 'fac_ftik', code: 'MPI', name: 'Manajemen Pendidikan Islam' },
  { id: 'prodi_pgmi', facultyId: 'fac_ftik', code: 'PGMI', name: 'Pendidikan Guru Madrasah Ibtidaiyah' },
  { id: 'prodi_piaud', facultyId: 'fac_ftik', code: 'PIAUD', name: 'Pendidikan Islam Anak Usia Dini' },
  { id: 'prodi_pba', facultyId: 'fac_ftik', code: 'PBA', name: 'Pendidikan Bahasa Arab' },
  { id: 'prodi_tbi', facultyId: 'fac_ftik', code: 'TBI', name: 'Tadris Bahasa Inggris' },
  { id: 'prodi_tipa', facultyId: 'fac_ftik', code: 'TIPA', name: 'Tadris Ilmu Pengetahuan Alam (IPA)' },
  { id: 'prodi_tbg', facultyId: 'fac_ftik', code: 'TBG', name: 'Tadris Biologi' },
  { id: 'prodi_tfis', facultyId: 'fac_ftik', code: 'TFIS', name: 'Tadris Fisika' },
  { id: 'prodi_tmtk', facultyId: 'fac_ftik', code: 'TMTK', name: 'Tadris Matematika' },

  // 2. Fakultas Syariah (FASYA) — 3 Program Studi
  { id: 'prodi_hki', facultyId: 'fac_fasya', code: 'HKI', name: 'Hukum Keluarga Islam (Ahwal Syakhshiyyah)' },
  { id: 'prodi_hes', facultyId: 'fac_fasya', code: 'HES', name: 'Hukum Ekonomi Syariah (Muamalah)' },
  { id: 'prodi_htn', facultyId: 'fac_fasya', code: 'HTN', name: 'Hukum Tata Negara (Siyasah)' },

  // 3. Fakultas Ushuluddin, Adab, dan Dakwah (FUAD) — 4 Program Studi
  { id: 'prodi_kpi', facultyId: 'fac_fuad', code: 'KPI', name: 'Komunikasi dan Penyiaran Islam' },
  { id: 'prodi_bpi', facultyId: 'fac_fuad', code: 'BPI', name: 'Bimbingan dan Penyuluhan Islam' },
  { id: 'prodi_md', facultyId: 'fac_fuad', code: 'MD', name: 'Manajemen Dakwah' },
  { id: 'prodi_iat', facultyId: 'fac_fuad', code: 'IAT', name: 'Ilmu Al-Qur’an dan Tafsir' },

  // 4. Fakultas Ekonomi dan Bisnis Islam (FEBI) — 3 Program Studi
  { id: 'prodi_es', facultyId: 'fac_febi', code: 'ESY', name: 'Ekonomi Syariah' },
  { id: 'prodi_pbs', facultyId: 'fac_febi', code: 'PBS', name: 'Perbankan Syariah' },
  { id: 'prodi_mbs', facultyId: 'fac_febi', code: 'MBS', name: 'Manajemen Bisnis Syariah' },
];
