import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Building2,
  Camera,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  Home,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal, PasswordInput, StatusText } from '../components/UiPrimitives';
import { StudentIdCardModal } from '../components/StudentIdCardModal';
import { SignatureUploadCard } from '../components/SignatureUploadCard';
import { PhotoCropModal } from '../components/PhotoCropModal';
import { formatDateTimeWita, formatDateWita } from '../lib/domainLogic';
import {
  composeSportsInterest,
  ENTRY_HADITH_MEMORIZATION_OPTIONS,
  ENTRY_QURAN_MEMORIZATION_OPTIONS,
  FOREIGN_LANGUAGE_OPTIONS,
  formatForeignLanguages,
  formatHadithMemorization,
  formatQuranMemorization,
  parseSportsInterest,
  SPORTS_OPTIONS,
  validateParentWhatsappNumbers,
  validateStudentInterests,
} from '../lib/studentCoachingHelpers';
import type { Student, UserAccount } from '../types/simahad';

interface StudentProfileDetails extends Student {
  facultyName: string;
  facultyCode: string;
  studyProgramName: string;
  dormitoryName: string;
  floorName: string;
  roomNumber: string;
  mentorName: string;
  floorLeaderName: string;
}

interface ProfileBundle {
  user: UserAccount;
  authMode: 'FIREBASE_GOOGLE' | 'BOOTSTRAP_DEV';
  student: StudentProfileDetails | null;
  scopeSummary: {
    dormitoryName: string;
    floorName: string;
    managedStudentCount: number;
    managedRoomCount: number;
  };
  personalSummary: {
    attendanceRate: number;
    attendanceTotal: number;
    permissionCount: number;
    achievementCount: number;
    latestLhpmScore: number | null;
    latestLhpmPredicate: string | null;
  };
}

type ProfileTabKey = 'UMUM' | 'DOMISILI' | 'ORANG_TUA' | 'WALI' | 'EDIT';

interface ProfileFormState {
  // Staff-only editable fields
  fullName: string;
  nip: string;
  positionUnit: string;
  bioNote: string;
  // Lantai tugas Mudabbir/ah (dipilih mandiri satu kali, lalu terkunci)
  scopeFloorId: string;
  // Umum
  phone: string;
  kipStatus: string;
  birthPlaceDate: string;
  nik: string;
  religion: string;
  citizenship: string;
  bloodType: string;
  // Domisili
  address: string;
  rtRw: string;
  village: string;
  district: string;
  city: string;
  province: string;
  postalCode: string;
  residenceType: string;
  // Orang Tua
  fatherName: string;
  fatherAliveStatus: string;
  fatherEducation: string;
  fatherOccupation: string;
  fatherIncomeRange: string;
  fatherPhone: string;
  motherName: string;
  motherAliveStatus: string;
  motherEducation: string;
  motherOccupation: string;
  motherIncomeRange: string;
  motherPhone: string;
  parentsAddress: string;
  // Wali
  guardianName: string;
  guardianRelation: string;
  guardianOccupation: string;
  guardianPhone: string;
  guardianAddress: string;
  emergencyContact: string;
  // Minat & Bakat
  quranMemorizationCategory: string;
  quranMemorizationCustom: string;
  hadithMemorizationCategory: string;
  hadithMemorizationCustom: string;
  foreignLanguages: string[];
  foreignLanguageCustom: string;
  sportsInterest: string;
  sportsSelected: string[];
  sportsCustom: string;
  // Photo
  photoDataUrl: string | null;
}

const EMPTY_FORM: ProfileFormState = {
  fullName: '',
  nip: '',
  positionUnit: '',
  bioNote: '',
  scopeFloorId: '',
  phone: '',
  kipStatus: '',
  birthPlaceDate: '',
  nik: '',
  religion: 'Islam',
  citizenship: 'WNI (Indonesia)',
  bloodType: '',
  address: '',
  rtRw: '',
  village: '',
  district: '',
  city: '',
  province: '',
  postalCode: '',
  residenceType: '',
  fatherName: '',
  fatherAliveStatus: 'Masih Hidup',
  fatherEducation: '',
  fatherOccupation: '',
  fatherIncomeRange: '',
  fatherPhone: '',
  motherName: '',
  motherAliveStatus: 'Masih Hidup',
  motherEducation: '',
  motherOccupation: '',
  motherIncomeRange: '',
  motherPhone: '',
  parentsAddress: '',
  guardianName: '',
  guardianRelation: '',
  guardianOccupation: '',
  guardianPhone: '',
  guardianAddress: '',
  emergencyContact: '',
  quranMemorizationCategory: '',
  quranMemorizationCustom: '',
  hadithMemorizationCategory: '',
  hadithMemorizationCustom: '',
  foreignLanguages: [],
  foreignLanguageCustom: '',
  sportsInterest: '',
  sportsSelected: [],
  sportsCustom: '',
  photoDataUrl: null,
};

function buildFormFromBundle(data: ProfileBundle): ProfileFormState {
  const { user, student } = data;
  return {
    fullName: user.fullName || '',
    nip: user.nip || '',
    positionUnit: user.positionUnit || '',
    bioNote: user.bioNote || '',
    // Selama belum terkunci, Mudabbir/ah wajib memilih lantai secara sadar (tidak diisi otomatis)
    scopeFloorId: user.scopeFloorLockedAt ? user.scopeFloorId || '' : '',
    phone: student?.phone || user.phone || '',
    kipStatus: student?.kipStatus || '',
    birthPlaceDate: student?.birthPlaceDate || '',
    nik: student?.nik || '',
    religion: student?.religion || 'Islam',
    citizenship: student?.citizenship || 'WNI (Indonesia)',
    bloodType: student?.bloodType || '',
    address: student?.address || user.address || '',
    rtRw: student?.rtRw || '',
    village: student?.village || '',
    district: student?.district || '',
    city: student?.city || '',
    province: student?.province || 'Sulawesi Tenggara',
    postalCode: student?.postalCode || '',
    residenceType: student?.residenceType || '',
    fatherName: student?.fatherName || '',
    fatherAliveStatus: student?.fatherAliveStatus || 'Masih Hidup',
    fatherEducation: student?.fatherEducation || '',
    fatherOccupation: student?.fatherOccupation || '',
    fatherIncomeRange: student?.fatherIncomeRange || '',
    fatherPhone: student?.fatherPhone || '',
    motherName: student?.motherName || '',
    motherAliveStatus: student?.motherAliveStatus || 'Masih Hidup',
    motherEducation: student?.motherEducation || '',
    motherOccupation: student?.motherOccupation || '',
    motherIncomeRange: student?.motherIncomeRange || '',
    motherPhone: student?.motherPhone || '',
    parentsAddress: student?.parentsAddress || '',
    guardianName: student?.guardianName || '',
    guardianRelation: student?.guardianRelation || '',
    guardianOccupation: student?.guardianOccupation || '',
    guardianPhone: student?.guardianPhone || '',
    guardianAddress: student?.guardianAddress || '',
    emergencyContact: student?.emergencyContact || '',
    quranMemorizationCategory: student?.quranMemorizationCategory || '',
    quranMemorizationCustom: student?.quranMemorizationCustom || '',
    hadithMemorizationCategory: student?.hadithMemorizationCategory || '',
    hadithMemorizationCustom: student?.hadithMemorizationCustom || '',
    foreignLanguages: student?.foreignLanguages || [],
    foreignLanguageCustom: student?.foreignLanguageCustom || '',
    sportsInterest: student?.sportsInterest || '',
    sportsSelected: parseSportsInterest(student?.sportsInterest).selected,
    sportsCustom: parseSportsInterest(student?.sportsInterest).custom,
    photoDataUrl: user.photoDataUrl || null,
  };
}

function InfoRow({ label, value, mono = false }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-1 sm:gap-4 border-b border-slate-100 last:border-b-0">
      <span className="text-xs text-[#64748B] shrink-0">{label}</span>
      <span
        className={`text-xs font-medium text-[#1E293B] sm:text-right break-words ${
          mono ? 'font-mono tabular-nums' : ''
        }`}
      >
        {value || '-'}
      </span>
    </div>
  );
}

function FormField({
  id,
  label,
  value,
  onChange,
  placeholder,
  mono = false,
  required = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  mono?: boolean;
  required?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-[#1E293B] mb-1">
        {label}
      </label>
      <input
        id={id}
        type="text"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99] ${
          mono ? 'font-mono' : ''
        }`}
      />
    </div>
  );
}

function SelectField({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: string[];
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-[#1E293B] mb-1">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
      >
        <option value="">-- Pilih --</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </div>
  );
}

const KIP_LABELS: Record<string, string> = {
  AKTIF_KIP: 'Penerima Aktif KIP Kuliah',
  NON_KIP: 'Reguler (Non-KIP)',
  EVALUASI: 'Dalam Evaluasi KIP Kuliah',
};

const ROLE_RIGHTS_SUMMARY: Record<string, string> = {
  SUPER_ADMIN: 'Kendali Teknis Sistem, RBAC, Keamanan Data, Backup/Restore, Media Web, Evaluasi Akhir & Wisuda',
  ADMIN_OPERATOR: 'Tata Usaha, Verifikasi Akun, Master Mahasantri/Asrama, Jadwal Kegiatan, Penomoran Surat, Evaluasi Akhir & Database Alumni',
  PIMPINAN: 'Executive Dashboard, Persetujuan Akhir Izin & Surat, Tanda Tangan Resmi, Pengesahan Kartu Hasil Evaluasi Akhir & Pemantauan Laporan',
  PENGASUH: 'Pembinaan Asrama Binaan, Verifikasi Jurnal, Tindak Lanjut Disiplin, Persetujuan Izin, Presensi, Pembinaan Keagamaan & Pemantauan Evaluasi Akhir',
  MUDABBIR: 'Pendampingan Lantai Binaan, Pembukaan Presensi QR Dinamis, Pembinaan Keagamaan, Jurnal Harian & Konfirmasi Kepulangan Izin',
  MAHASANTRI: 'Jadwal Pembinaan, Pemindaian Presensi QR, Pembinaan Keagamaan, Pengajuan Perizinan, Unduh Surat, Kartu Hasil Evaluasi Akhir & Kelulusan',
};

const BLOOD_TYPES = ['A', 'B', 'AB', 'O', 'Belum Diketahui'];
const ALIVE_STATUS_OPTIONS = ['Masih Hidup', 'Almarhum / Almarhumah'];
const EDUCATION_OPTIONS = [
  'Tidak Sekolah / Belum Tamat SD',
  'SD / Sederajat',
  'SMP / Sederajat',
  'SMA / MA / SMK',
  'D1 / D2 / D3',
  'Sarjana (S1)',
  'Pascasarjana (S2 / S3)',
];
const INCOME_OPTIONS = [
  '< Rp 1.000.000',
  'Rp 1.000.000 – Rp 2.000.000',
  'Rp 2.000.000 – Rp 3.500.000',
  'Rp 3.500.000 – Rp 5.000.000',
  '> Rp 5.000.000',
];
const GUARDIAN_RELATIONS = [
  'Ayah Kandung',
  'Ibu Kandung',
  'Kakak Kandung',
  'Paman / Bibi',
  'Kakek / Nenek',
  'Wali Keluarga Terdekat',
];

export default function ProfilePage() {
  const { apiFetch, refreshState, updateCurrentUser, pushToast, dataset } = useSimahad();
  const [bundle, setBundle] = useState<ProfileBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [cropSource, setCropSource] = useState<{ src: string; autoSave: boolean } | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTabKey>('UMUM');
  const [form, setForm] = useState<ProfileFormState>(EMPTY_FORM);
  const [idCardOpen, setIdCardOpen] = useState(false);

  // Password change modal
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ProfileBundle>('/api/profile/me');
      setBundle(data);
      setForm(buildFormFromBundle(data));
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memuat profil pengguna.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, pushToast]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const setField = <K extends keyof ProfileFormState>(key: K, value: ProfileFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  async function persistPhotoImmediately(nextPhoto: string | null) {
    setSavingPhoto(true);
    try {
      const res = await apiFetch<{ ok: boolean; user: UserAccount }>('/api/profile/me', {
        method: 'PUT',
        body: JSON.stringify({ photoDataUrl: nextPhoto }),
      });
      setField('photoDataUrl', nextPhoto);
      updateCurrentUser(res.user);
      setBundle((prev) => (prev ? { ...prev, user: res.user } : prev));
      await refreshState();
      pushToast('success', nextPhoto ? 'Foto profil akun berhasil diperbarui.' : 'Foto profil berhasil dihapus.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui foto profil.');
    } finally {
      setSavingPhoto(false);
    }
  }

  function handlePhotoFileChange(e: React.ChangeEvent<HTMLInputElement>, autoSave: boolean) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      pushToast('error', 'Format foto profil harus PNG, JPG, atau WEBP.');
      return;
    }
    if (file.size > 300 * 1024) {
      pushToast('error', 'Ukuran foto profil maksimal 300 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        // Buka jendela crop dulu; foto disimpan setelah pengguna menekan "Gunakan Foto".
        setCropSource({ src: reader.result, autoSave });
      }
    };
    reader.readAsDataURL(file);
  }

  function handleCroppedPhoto(dataUrl: string) {
    const autoSave = cropSource?.autoSave ?? false;
    setCropSource(null);
    setField('photoDataUrl', dataUrl);
    if (autoSave) {
      void persistPhotoImmediately(dataUrl);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!bundle) return;
    if (bundle.user.role === 'MAHASANTRI') {
      const parentCheck = validateParentWhatsappNumbers({
        studentPhone: form.phone,
        fatherPhone: form.fatherPhone,
        motherPhone: form.motherPhone,
      });
      if (!parentCheck.ok) {
        pushToast('error', parentCheck.error);
        return;
      }
      if (form.sportsSelected.includes('Lainnya') && !form.sportsCustom.trim()) {
        pushToast('error', 'Mohon isi cabang olahraga lainnya pada kolom pengisian manual.');
        return;
      }
      const interestCheck = validateStudentInterests(form, { requireReligiousSelection: false });
      if (!interestCheck.ok) {
        pushToast('error', interestCheck.error);
        return;
      }
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> =
        bundle.user.role === 'MAHASANTRI'
          ? {
              photoDataUrl: form.photoDataUrl,
              phone: form.phone,
              birthPlaceDate: form.birthPlaceDate,
              nik: form.nik,
              religion: form.religion,
              citizenship: form.citizenship,
              bloodType: form.bloodType,
              address: form.address,
              rtRw: form.rtRw,
              village: form.village,
              district: form.district,
              city: form.city,
              province: form.province,
              postalCode: form.postalCode,
              residenceType: form.residenceType,
              fatherName: form.fatherName,
              fatherAliveStatus: form.fatherAliveStatus,
              fatherEducation: form.fatherEducation,
              fatherOccupation: form.fatherOccupation,
              fatherIncomeRange: form.fatherIncomeRange,
              fatherPhone: form.fatherPhone,
              motherName: form.motherName,
              motherAliveStatus: form.motherAliveStatus,
              motherEducation: form.motherEducation,
              motherOccupation: form.motherOccupation,
              motherIncomeRange: form.motherIncomeRange,
              motherPhone: form.motherPhone,
              parentsAddress: form.parentsAddress,
              guardianName: form.guardianName,
              guardianRelation: form.guardianRelation,
              guardianOccupation: form.guardianOccupation,
              guardianPhone: form.guardianPhone,
              guardianAddress: form.guardianAddress,
              emergencyContact: form.emergencyContact,
              quranMemorizationCategory: form.quranMemorizationCategory,
              quranMemorizationCustom: form.quranMemorizationCustom,
              hadithMemorizationCategory: form.hadithMemorizationCategory,
              hadithMemorizationCustom: form.hadithMemorizationCustom,
              foreignLanguages: form.foreignLanguages,
              foreignLanguageCustom: form.foreignLanguageCustom,
              sportsInterest: form.sportsInterest,
              kipStatus: form.kipStatus === 'AKTIF_KIP' || form.kipStatus === 'NON_KIP' ? form.kipStatus : undefined,
            }
          : {
              fullName: form.fullName,
              nip: form.nip,
              positionUnit: form.positionUnit,
              phone: form.phone,
              address: form.address,
              bioNote: form.bioNote,
              photoDataUrl: form.photoDataUrl,
              ...(bundle.user.role === 'MUDABBIR' && !bundle.user.scopeFloorLockedAt && form.scopeFloorId
                ? { scopeFloorId: form.scopeFloorId }
                : {}),
            };

      const res = await apiFetch<{ ok: boolean; user: UserAccount }>('/api/profile/me', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      updateCurrentUser(res.user);
      await refreshState();
      await loadProfile();
      pushToast('success', 'Perubahan data profil berhasil disimpan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pembaruan profil.');
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      pushToast('error', 'Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      pushToast('error', 'Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setSavingPwd(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      setNewPassword('');
      setConfirmPassword('');
      setPwdModalOpen(false);
      pushToast('success', 'Kata sandi akun berhasil diperbarui. Login dengan Google maupun kata sandi manual keduanya tetap aktif.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setSavingPwd(false);
    }
  }

  if (loading || !bundle) {
    return <LoadingSkeleton rows={6} />;
  }

  const { user, student, scopeSummary, personalSummary, authMode } = bundle;
  const isStudent = Boolean(student);
  const activePhoto = form.photoDataUrl ?? user.photoDataUrl ?? null;

  const initials = user.fullName
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const tabs: { key: ProfileTabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = isStudent
    ? [
        { key: 'UMUM', label: 'Informasi Umum', icon: UserIcon },
        { key: 'DOMISILI', label: 'Domisili', icon: MapPin },
        { key: 'ORANG_TUA', label: 'Orang Tua', icon: Users },
        { key: 'WALI', label: 'Wali', icon: ShieldCheck },
        { key: 'EDIT', label: 'Edit Data', icon: Pencil },
      ]
    : [
        { key: 'UMUM', label: 'Informasi Umum', icon: UserIcon },
        { key: 'DOMISILI', label: 'Penugasan & Domisili', icon: MapPin },
        { key: 'EDIT', label: 'Edit Data', icon: Pencil },
      ];

  return (
    <div className="space-y-6">
      {/* Top Identity Banner with Prominent Foto Profil Mahasantri */}
      <div className="bg-gradient-to-r from-[#093F69] via-[#055A92] to-[#0075BA] text-white rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b-4 border-[#EDC72A]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
          <div className="relative shrink-0 w-24 h-24">
            {activePhoto ? (
              <img
                src={activePhoto}
                alt={`Foto profil ${user.fullName}`}
                className="w-24 h-24 rounded-xl object-cover border-2 border-[#EDC72A] bg-white shadow-sm"
              />
            ) : (
              <div className="w-24 h-24 rounded-xl bg-white/15 border-2 border-[#EDC72A] text-[#EDC72A] text-2xl font-bold flex flex-col items-center justify-center">
                <span>{initials}</span>
                <span className="text-[9px] font-medium text-sky-100/90 mt-0.5">Belum ada foto</span>
              </div>
            )}
            <label
              htmlFor="header-profile-photo-input"
              title="Unggah atau ganti foto profil"
              className="absolute -bottom-2 -right-2 w-8 h-8 rounded-lg bg-[#EDC72A] text-[#093F69] flex items-center justify-center cursor-pointer hover:bg-amber-300 transition-colors shadow"
            >
              <Camera className="w-4 h-4" />
              <input
                id="header-profile-photo-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={savingPhoto}
                onChange={(e) => handlePhotoFileChange(e, true)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#EDC72A]">{user.roleLabel}</span>
              {student && (
                <>
                  <span className="text-sky-200/60" aria-hidden="true">·</span>
                  <span className="text-xs font-mono tabular-nums text-sky-100">NIM {student.nim}</span>
                </>
              )}
              {!student && user.nip && (
                <>
                  <span className="text-sky-200/60" aria-hidden="true">·</span>
                  <span className="text-xs font-mono tabular-nums text-sky-100">NIP {user.nip}</span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">{user.fullName}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sky-100/90">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#EDC72A]" />
                {user.email}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Phone className="w-3.5 h-3.5 text-[#EDC72A]" />
                {student?.phone || user.phone || '-'}
              </span>
              {student && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {student.dormitoryName} · Kamar {student.roomNumber}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {student && dataset?.institution && (
            <button
              type="button"
              onClick={() => setIdCardOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#093F69] bg-[#EDC72A] rounded-lg hover:bg-amber-300 transition-colors whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5" />
              Kartu Mahasantri &amp; QR
            </button>
          )}
          {activePhoto && (
            <button
              type="button"
              disabled={savingPhoto}
              onClick={() => void persistPhotoImmediately(null)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white border border-white/30 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Foto
            </button>
          )}
          {activeTab !== 'EDIT' && (
            <button
              type="button"
              onClick={() => setActiveTab('EDIT')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#093F69] bg-[#EDC72A] rounded-lg hover:bg-amber-300 transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Profil
            </button>
          )}
          <button
            type="button"
            onClick={() => setPwdModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white border border-white/30 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Ubah Sandi
          </button>
        </div>
      </div>

      {/* Role-Specific Compact Summary Strip */}
      {student ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Kehadiran Pembinaan</p>
            <p className="text-xl font-bold text-[#093F69] tabular-nums mt-1">{personalSummary.attendanceRate}%</p>
            <p className="text-[11px] text-[#64748B] mt-0.5">{personalSummary.attendanceTotal} sesi tercatat</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Asrama &amp; Kamar</p>
            <p className="text-xl font-bold text-[#005F99] font-mono tabular-nums mt-1">{student.roomNumber}</p>
            <p className="text-[11px] text-[#64748B] truncate mt-0.5">{student.dormitoryName}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Nilai Evaluasi Terbaru</p>
            <p className="text-xl font-bold text-[#093F69] tabular-nums mt-1">
              {personalSummary.latestLhpmScore ?? '-'}
            </p>
            <p className="text-[11px] text-[#64748B] truncate mt-0.5">
              {personalSummary.latestLhpmPredicate || 'Belum dipublikasikan'}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Perizinan &amp; Prestasi</p>
            <p className="text-xl font-bold text-[#093F69] tabular-nums mt-1">
              {personalSummary.permissionCount} / {personalSummary.achievementCount}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">Pengajuan izin / prestasi</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#64748B]">Wilayah Penugasan</p>
              <p className="text-sm font-bold text-[#093F69] mt-1">{scopeSummary.dormitoryName}</p>
              <p className="text-[11px] text-[#64748B] mt-0.5">{scopeSummary.floorName}</p>
            </div>
            <Building2 className="w-5 h-5 text-[#0075BA] shrink-0" />
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#64748B]">Cakupan Mahasantri Binaan</p>
              <p className="text-xl font-bold text-[#093F69] tabular-nums mt-1">{scopeSummary.managedStudentCount}</p>
              <p className="text-[11px] text-[#64748B] mt-0.5">Mahasantri dalam kewenangan Anda</p>
            </div>
            <GraduationCap className="w-5 h-5 text-[#0075BA] shrink-0" />
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#64748B]">Cakupan Kamar Asrama</p>
              <p className="text-xl font-bold text-[#093F69] tabular-nums mt-1">{scopeSummary.managedRoomCount}</p>
              <p className="text-[11px] text-[#64748B] mt-0.5">Kamar dalam wilayah binaan</p>
            </div>
            <Award className="w-5 h-5 text-[#B48907] shrink-0" />
          </div>
        </div>
      )}

      <SignatureUploadCard />

      {/* Structured Profile Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div
          role="tablist"
          aria-label="Kategori Data Profil Pengguna"
          className="flex flex-wrap items-center gap-1 px-4 pt-3 border-b border-slate-200 bg-[#F8FAFC]"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            const isEditTab = tab.key === 'EDIT';
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`profile-tab-${tab.key.toLowerCase()}`}
                aria-selected={isActive}
                aria-controls={`profile-panel-${tab.key.toLowerCase()}`}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors whitespace-nowrap ${
                  isActive
                    ? isEditTab
                      ? 'bg-white text-[#093F69] border-[#EDC72A]'
                      : 'bg-white text-[#005F99] border-[#005F99]'
                    : 'text-[#64748B] border-transparent hover:text-[#093F69] hover:bg-white/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: INFORMASI UMUM */}
        {activeTab === 'UMUM' && (
          <div
            role="tabpanel"
            id="profile-panel-umum"
            aria-labelledby="profile-tab-umum"
            className="p-5 sm:p-6 space-y-6"
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Biodata Pribadi & Akun */}
              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                  <UserIcon className="w-4 h-4 text-[#005F99]" />
                  <h2 className="text-sm font-semibold text-[#093F69]">Biodata Pribadi &amp; Akun</h2>
                </div>
                <div>
                  <InfoRow label="Nama Lengkap" value={user.fullName} />
                  {student && <InfoRow label="NIM" value={student.nim} mono />}
                  {student && <InfoRow label="NIK (KTP / KK)" value={student.nik || 'Belum diisi'} mono />}
                  {student && <InfoRow label="Tempat, Tanggal Lahir" value={student.birthPlaceDate} />}
                  {!student && <InfoRow label="NIP / Kode Pegawai" value={user.nip || 'Belum diisi'} mono />}
                  <InfoRow
                    label="Jenis Kelamin"
                    value={user.gender === 'PUTRA' ? 'Putra (Laki-laki)' : 'Putri (Perempuan)'}
                  />
                  {student && <InfoRow label="Agama" value={student.religion || 'Islam'} />}
                  {student && <InfoRow label="Kewarganegaraan" value={student.citizenship || 'WNI (Indonesia)'} />}
                  {student && <InfoRow label="Golongan Darah" value={student.bloodType || 'Belum diisi'} />}
                  <InfoRow label="Email Terdaftar" value={user.email} mono />
                  <InfoRow label="Nomor HP / WhatsApp" value={student?.phone || user.phone || '-'} mono />
                  <InfoRow label="Status Akun" value={<StatusText status={user.status} />} />
                  <InfoRow
                    label="Metode Autentikasi"
                    value={authMode === 'FIREBASE_GOOGLE' ? 'Firebase Google Auth' : 'Autentikasi SIMA’HAD'}
                  />
                  <InfoRow label="Terdaftar Sejak" value={formatDateWita(user.createdAt)} />
                  <InfoRow
                    label="Login Terakhir (WITA)"
                    value={user.lastLoginAt ? formatDateTimeWita(user.lastLoginAt) : '-'}
                  />
                </div>
              </div>

              {/* Akademik & Keasramaan (Mahasantri) or Kewenangan (Staff) */}
              {student ? (
                <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                    <GraduationCap className="w-4 h-4 text-[#005F99]" />
                    <h2 className="text-sm font-semibold text-[#093F69]">
                      Akademik, KIP Kuliah &amp; Keasramaan
                    </h2>
                  </div>
                  <div>
                    <InfoRow label="Fakultas" value={`${student.facultyCode} — ${student.facultyName}`} />
                    <InfoRow label="Program Studi" value={student.studyProgramName} />
                    <InfoRow label="Angkatan / Tahun Masuk" value={`${student.cohort} / ${student.entryYear}`} mono />
                    <InfoRow label="Periode Pembinaan" value={student.coachingPeriod} />
                    <InfoRow label="Status Beasiswa" value={KIP_LABELS[student.kipStatus] || student.kipStatus} />
                    <InfoRow label="Status Pembinaan" value={<StatusText status={student.coachingStatus} />} />
                    <InfoRow label="Gedung Asrama" value={student.dormitoryName} />
                    <InfoRow label="Lantai Penempatan" value={student.floorName} />
                    <InfoRow label="Nomor Kamar" value={student.roomNumber} mono />
                    <InfoRow label="Pengasuh (Musyrif / Musyrifah)" value={student.mentorName} />
                    <InfoRow label="Mudabbir / Mudabbirah Lantai" value={student.floorLeaderName} />
                  </div>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                    <Shield className="w-4 h-4 text-[#005F99]" />
                    <h2 className="text-sm font-semibold text-[#093F69]">Kewenangan &amp; Peran Kelembagaan</h2>
                  </div>
                  <div>
                    <InfoRow label="Kode Peran RBAC" value={user.role} mono />
                    <InfoRow label="Peran Sistem" value={user.roleLabel} />
                    <InfoRow label="Jabatan / Unit Kerja" value={user.positionUnit || user.roleLabel} />
                    <InfoRow label="Cakupan Hak Akses" value={ROLE_RIGHTS_SUMMARY[user.role] || '-'} />
                    <InfoRow label="Catatan Bidang Tugas" value={user.bioNote || 'Belum diisi'} />
                  </div>
                </div>
              )}
            </div>

            {student && (
              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                  <Award className="w-4 h-4 text-[#005F99]" />
                  <h2 className="text-sm font-semibold text-[#093F69]">Identifikasi Minat &amp; Bakat Mahasantri</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                  <InfoRow
                    label="Hafalan Al-Qur’an"
                    value={formatQuranMemorization(student.quranMemorizationCategory, student.quranMemorizationCustom)}
                  />
                  <InfoRow
                    label="Hafalan Hadits"
                    value={formatHadithMemorization(student.hadithMemorizationCategory, student.hadithMemorizationCustom)}
                  />
                  <InfoRow
                    label="Penguasaan Bahasa Asing"
                    value={formatForeignLanguages(student.foreignLanguages, student.foreignLanguageCustom)}
                  />
                  <InfoRow label="Bidang Olahraga" value={student.sportsInterest || '-'} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DOMISILI */}
        {activeTab === 'DOMISILI' && (
          <div
            role="tabpanel"
            id="profile-panel-domisili"
            aria-labelledby="profile-tab-domisili"
            className="p-5 sm:p-6 space-y-6"
          >
            {student ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                    <MapPin className="w-4 h-4 text-[#005F99]" />
                    <h2 className="text-sm font-semibold text-[#093F69]">Alamat Domisili Asal</h2>
                  </div>
                  <div>
                    <InfoRow label="Alamat Jalan / Dusun" value={student.address || 'Belum diisi'} />
                    <InfoRow label="RT / RW" value={student.rtRw || 'Belum diisi'} mono />
                    <InfoRow label="Kelurahan / Desa" value={student.village || 'Belum diisi'} />
                    <InfoRow label="Kecamatan" value={student.district || 'Belum diisi'} />
                    <InfoRow label="Kabupaten / Kota" value={student.city || 'Belum diisi'} />
                    <InfoRow label="Provinsi" value={student.province || 'Sulawesi Tenggara'} />
                    <InfoRow label="Kode Pos" value={student.postalCode || 'Belum diisi'} mono />
                    <InfoRow label="Status Tempat Tinggal" value={student.residenceType || 'Belum diisi'} />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                    <Home className="w-4 h-4 text-[#005F99]" />
                    <h2 className="text-sm font-semibold text-[#093F69]">Domisili Asrama Ma’had Aktif</h2>
                  </div>
                  <div>
                    <InfoRow label="Unit Penyelenggara" value="UPT. Ma’had Al-Jami’ah UIN Kendari" />
                    <InfoRow label="Gedung Asrama" value={student.dormitoryName} />
                    <InfoRow label="Lantai" value={student.floorName} />
                    <InfoRow label="Nomor Kamar" value={student.roomNumber} mono />
                    <InfoRow label="Pengasuh Binaan" value={student.mentorName} />
                    <InfoRow label="Mudabbir / Mudabbirah" value={student.floorLeaderName} />
                    <InfoRow
                      label="Alamat Kampus"
                      value="Jl. Sultan Qaimuddin No. 17 Baruga, Kota Kendari, Sulawesi Tenggara"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                  <MapPin className="w-4 h-4 text-[#005F99]" />
                  <h2 className="text-sm font-semibold text-[#093F69]">Penugasan Asrama &amp; Alamat Domisili</h2>
                </div>
                <div>
                  <InfoRow label="Wilayah Gedung Asrama" value={scopeSummary.dormitoryName} />
                  <InfoRow label="Wilayah Lantai" value={scopeSummary.floorName} />
                  <InfoRow label="Alamat Domisili" value={user.address || 'Belum diisi'} />
                  <InfoRow label="Nomor HP / WhatsApp" value={user.phone || '-'} mono />
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ORANG TUA (MAHASANTRI) */}
        {activeTab === 'ORANG_TUA' && student && (
          <div
            role="tabpanel"
            id="profile-panel-orang_tua"
            aria-labelledby="profile-tab-orang_tua"
            className="p-5 sm:p-6 space-y-6"
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Data Ayah */}
              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                  <Users className="w-4 h-4 text-[#005F99]" />
                  <h2 className="text-sm font-semibold text-[#093F69]">Data Ayah Kandung</h2>
                </div>
                <div>
                  <InfoRow label="Nama Lengkap Ayah" value={student.fatherName || 'Belum diisi'} />
                  <InfoRow label="Status Hidup" value={student.fatherAliveStatus || 'Belum diisi'} />
                  <InfoRow label="Pendidikan Terakhir" value={student.fatherEducation || 'Belum diisi'} />
                  <InfoRow label="Pekerjaan" value={student.fatherOccupation || 'Belum diisi'} />
                  <InfoRow label="Penghasilan per Bulan" value={student.fatherIncomeRange || 'Belum diisi'} />
                  <InfoRow label="Nomor HP / WhatsApp" value={student.fatherPhone || 'Belum diisi'} mono />
                </div>
              </div>

              {/* Data Ibu */}
              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                  <Users className="w-4 h-4 text-[#0075BA]" />
                  <h2 className="text-sm font-semibold text-[#093F69]">Data Ibu Kandung</h2>
                </div>
                <div>
                  <InfoRow label="Nama Lengkap Ibu" value={student.motherName || 'Belum diisi'} />
                  <InfoRow label="Status Hidup" value={student.motherAliveStatus || 'Belum diisi'} />
                  <InfoRow label="Pendidikan Terakhir" value={student.motherEducation || 'Belum diisi'} />
                  <InfoRow label="Pekerjaan" value={student.motherOccupation || 'Belum diisi'} />
                  <InfoRow label="Penghasilan per Bulan" value={student.motherIncomeRange || 'Belum diisi'} />
                  <InfoRow label="Nomor HP / WhatsApp" value={student.motherPhone || 'Belum diisi'} mono />
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                <MapPin className="w-4 h-4 text-[#005F99]" />
                <h2 className="text-sm font-semibold text-[#093F69]">Alamat Lengkap Orang Tua</h2>
              </div>
              <p className="text-xs text-[#1E293B] leading-relaxed pt-1">
                {student.parentsAddress || student.address || 'Alamat orang tua belum diisi.'}
              </p>
            </div>
          </div>
        )}

        {/* TAB 4: WALI (MAHASANTRI) */}
        {activeTab === 'WALI' && student && (
          <div
            role="tabpanel"
            id="profile-panel-wali"
            aria-labelledby="profile-tab-wali"
            className="p-5 sm:p-6 space-y-6"
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                  <ShieldCheck className="w-4 h-4 text-[#005F99]" />
                  <h2 className="text-sm font-semibold text-[#093F69]">Identitas Wali Mahasantri</h2>
                </div>
                <div>
                  <InfoRow label="Nama Lengkap Wali" value={student.guardianName || 'Belum diisi'} />
                  <InfoRow label="Hubungan dengan Mahasantri" value={student.guardianRelation || 'Belum diisi'} />
                  <InfoRow label="Pekerjaan Wali" value={student.guardianOccupation || 'Belum diisi'} />
                  <InfoRow label="Nomor HP / WhatsApp Wali" value={student.guardianPhone || 'Belum diisi'} mono />
                  <InfoRow label="Alamat Lengkap Wali" value={student.guardianAddress || 'Belum diisi'} />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                  <Phone className="w-4 h-4 text-[#005F99]" />
                  <h2 className="text-sm font-semibold text-[#093F69]">Kontak Darurat &amp; Koordinasi Asrama</h2>
                </div>
                <div>
                  <InfoRow label="Kontak Darurat Utama" value={student.emergencyContact || 'Belum diisi'} />
                  <InfoRow label="Ringkasan Kontak Wali" value={student.guardianContact || 'Belum diisi'} />
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    Data wali dan kontak darurat digunakan oleh Pengasuh (Musyrif/Musyrifah) dan Pengelola UPT. Ma’had Al-Jami’ah untuk konfirmasi perizinan bermalam, kondisi kesehatan mendesak, serta koordinasi pembinaan mahasantri.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: EDIT DATA */}
        {activeTab === 'EDIT' && (
          <form
            role="tabpanel"
            id="profile-panel-edit"
            aria-labelledby="profile-tab-edit"
            onSubmit={handleSaveProfile}
            className="p-5 sm:p-6 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-semibold text-[#093F69]">Pembaruan Data Profil Pengguna</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Perbarui biodata pribadi, domisili, data orang tua, dan data wali apabila terjadi perubahan. Untuk mengganti foto profil, klik ikon kamera pada foto akun di bagian atas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setForm(buildFormFromBundle(bundle))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#64748B] border border-slate-200 rounded-lg hover:bg-slate-50 shrink-0 self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Formulir
              </button>
            </div>

            {student ? (
              <>
                {/* Section 2: Informasi Umum */}
                <div className="border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                    <UserIcon className="w-4 h-4 text-[#005F99]" />
                    <h3 className="text-xs font-semibold text-[#093F69]">1. Informasi Umum &amp; Kontak</h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="edit-kip" className="block text-xs font-medium text-[#1E293B] mb-1">
                        Status Beasiswa KIP Kuliah
                      </label>
                      <select
                        id="edit-kip"
                        value={form.kipStatus}
                        onChange={(e) => setField('kipStatus', e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                      >
                        {form.kipStatus !== 'AKTIF_KIP' && form.kipStatus !== 'NON_KIP' && (
                          <option value={form.kipStatus}>
                            {form.kipStatus === 'EVALUASI' ? 'Dalam Evaluasi KIP Kuliah' : '-- Pilih --'}
                          </option>
                        )}
                        <option value="AKTIF_KIP">Penerima KIP Kuliah</option>
                        <option value="NON_KIP">Non KIP</option>
                      </select>
                    </div>
                    <FormField
                      id="edit-phone"
                      label="Nomor HP / WhatsApp Aktif"
                      value={form.phone}
                      onChange={(v) => setField('phone', v)}
                      placeholder="0852xxxxxxxx"
                      mono
                    />
                    <FormField
                      id="edit-nik"
                      label="NIK (Sesuai KTP / KK)"
                      value={form.nik}
                      onChange={(v) => setField('nik', v)}
                      placeholder="16 digit NIK"
                      mono
                    />
                    <FormField
                      id="edit-ttl"
                      label="Tempat, Tanggal Lahir"
                      value={form.birthPlaceDate}
                      onChange={(v) => setField('birthPlaceDate', v)}
                      placeholder="Kendari, 12 Mei 2006"
                    />
                    <FormField
                      id="edit-religion"
                      label="Agama"
                      value={form.religion}
                      onChange={(v) => setField('religion', v)}
                      placeholder="Islam"
                    />
                    <FormField
                      id="edit-citizenship"
                      label="Kewarganegaraan"
                      value={form.citizenship}
                      onChange={(v) => setField('citizenship', v)}
                      placeholder="WNI (Indonesia)"
                    />
                    <SelectField
                      id="edit-blood"
                      label="Golongan Darah"
                      value={form.bloodType}
                      onChange={(v) => setField('bloodType', v)}
                      options={BLOOD_TYPES}
                    />
                  </div>
                </div>

                {/* Section 3: Domisili */}
                <div className="border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                    <MapPin className="w-4 h-4 text-[#005F99]" />
                    <h3 className="text-xs font-semibold text-[#093F69]">2. Data Domisili Asal</h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <FormField
                        id="edit-address"
                        label="Alamat Jalan / Dusun / Lorong"
                        value={form.address}
                        onChange={(v) => setField('address', v)}
                        placeholder="Jl. Sultan Qaimuddin No. 17"
                      />
                    </div>
                    <FormField
                      id="edit-rtrw"
                      label="RT / RW"
                      value={form.rtRw}
                      onChange={(v) => setField('rtRw', v)}
                      placeholder="001 / 002"
                      mono
                    />
                    <FormField
                      id="edit-village"
                      label="Kelurahan / Desa"
                      value={form.village}
                      onChange={(v) => setField('village', v)}
                      placeholder="Baruga"
                    />
                    <FormField
                      id="edit-district"
                      label="Kecamatan"
                      value={form.district}
                      onChange={(v) => setField('district', v)}
                      placeholder="Baruga"
                    />
                    <FormField
                      id="edit-city"
                      label="Kabupaten / Kota"
                      value={form.city}
                      onChange={(v) => setField('city', v)}
                      placeholder="Kota Kendari"
                    />
                    <FormField
                      id="edit-province"
                      label="Provinsi"
                      value={form.province}
                      onChange={(v) => setField('province', v)}
                      placeholder="Sulawesi Tenggara"
                    />
                    <FormField
                      id="edit-postal"
                      label="Kode Pos"
                      value={form.postalCode}
                      onChange={(v) => setField('postalCode', v)}
                      placeholder="93116"
                      mono
                    />
                    <FormField
                      id="edit-residence"
                      label="Status Tempat Tinggal"
                      value={form.residenceType}
                      onChange={(v) => setField('residenceType', v)}
                      placeholder="Asrama Ma’had / Bersama Orang Tua"
                    />
                  </div>
                </div>

                {/* Section 4: Orang Tua */}
                <div className="border border-slate-200 rounded-xl p-5 space-y-5">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                    <Users className="w-4 h-4 text-[#005F99]" />
                    <h3 className="text-xs font-semibold text-[#093F69]">3. Data Orang Tua (Ayah &amp; Ibu)</h3>
                  </div>

                  <div className="space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#005F99]">Ayah Kandung</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <FormField
                        id="edit-father-name"
                        label="Nama Lengkap Ayah"
                        value={form.fatherName}
                        onChange={(v) => setField('fatherName', v)}
                        placeholder="Nama lengkap ayah"
                      />
                      <SelectField
                        id="edit-father-status"
                        label="Status Hidup Ayah"
                        value={form.fatherAliveStatus}
                        onChange={(v) => setField('fatherAliveStatus', v)}
                        options={ALIVE_STATUS_OPTIONS}
                      />
                      <SelectField
                        id="edit-father-edu"
                        label="Pendidikan Terakhir Ayah"
                        value={form.fatherEducation}
                        onChange={(v) => setField('fatherEducation', v)}
                        options={EDUCATION_OPTIONS}
                      />
                      <FormField
                        id="edit-father-job"
                        label="Pekerjaan Ayah"
                        value={form.fatherOccupation}
                        onChange={(v) => setField('fatherOccupation', v)}
                        placeholder="Petani / Wiraswasta / ASN"
                      />
                      <SelectField
                        id="edit-father-income"
                        label="Penghasilan Ayah"
                        value={form.fatherIncomeRange}
                        onChange={(v) => setField('fatherIncomeRange', v)}
                        options={INCOME_OPTIONS}
                      />
                      <FormField
                        id="edit-father-phone"
                        label="Nomor HP / WhatsApp Ayah *"
                        value={form.fatherPhone}
                        onChange={(v) => setField('fatherPhone', v)}
                        placeholder="0812xxxxxxxx"
                        required
                        mono
                      />
                    </div>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0075BA]">Ibu Kandung</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <FormField
                        id="edit-mother-name"
                        label="Nama Lengkap Ibu"
                        value={form.motherName}
                        onChange={(v) => setField('motherName', v)}
                        placeholder="Nama lengkap ibu"
                      />
                      <SelectField
                        id="edit-mother-status"
                        label="Status Hidup Ibu"
                        value={form.motherAliveStatus}
                        onChange={(v) => setField('motherAliveStatus', v)}
                        options={ALIVE_STATUS_OPTIONS}
                      />
                      <SelectField
                        id="edit-mother-edu"
                        label="Pendidikan Terakhir Ibu"
                        value={form.motherEducation}
                        onChange={(v) => setField('motherEducation', v)}
                        options={EDUCATION_OPTIONS}
                      />
                      <FormField
                        id="edit-mother-job"
                        label="Pekerjaan Ibu"
                        value={form.motherOccupation}
                        onChange={(v) => setField('motherOccupation', v)}
                        placeholder="Ibu Rumah Tangga / Pedagang"
                      />
                      <SelectField
                        id="edit-mother-income"
                        label="Penghasilan Ibu"
                        value={form.motherIncomeRange}
                        onChange={(v) => setField('motherIncomeRange', v)}
                        options={INCOME_OPTIONS}
                      />
                      <FormField
                        id="edit-mother-phone"
                        label="Nomor HP / WhatsApp Ibu *"
                        value={form.motherPhone}
                        onChange={(v) => setField('motherPhone', v)}
                        placeholder="0853xxxxxxxx"
                        required
                        mono
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="edit-parents-address" className="block text-xs font-medium text-[#1E293B] mb-1">
                      Alamat Lengkap Orang Tua
                    </label>
                    <textarea
                      id="edit-parents-address"
                      rows={2}
                      value={form.parentsAddress}
                      onChange={(e) => setField('parentsAddress', e.target.value)}
                      placeholder="Masukkan alamat lengkap tempat tinggal orang tua"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                    />
                  </div>
                </div>

                {/* Section 5: Wali */}
                <div className="border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                    <ShieldCheck className="w-4 h-4 text-[#005F99]" />
                    <h3 className="text-xs font-semibold text-[#093F69]">4. Data Wali &amp; Kontak Darurat</h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <FormField
                      id="edit-guardian-name"
                      label="Nama Lengkap Wali"
                      value={form.guardianName}
                      onChange={(v) => setField('guardianName', v)}
                      placeholder="Nama wali mahasantri"
                    />
                    <SelectField
                      id="edit-guardian-relation"
                      label="Hubungan dengan Mahasantri"
                      value={form.guardianRelation}
                      onChange={(v) => setField('guardianRelation', v)}
                      options={GUARDIAN_RELATIONS}
                    />
                    <FormField
                      id="edit-guardian-job"
                      label="Pekerjaan Wali"
                      value={form.guardianOccupation}
                      onChange={(v) => setField('guardianOccupation', v)}
                      placeholder="Pekerjaan wali"
                    />
                    <FormField
                      id="edit-guardian-phone"
                      label="Nomor HP / WhatsApp Wali"
                      value={form.guardianPhone}
                      onChange={(v) => setField('guardianPhone', v)}
                      placeholder="0812xxxxxxxx"
                      mono
                    />
                    <div className="sm:col-span-2">
                      <FormField
                        id="edit-emergency"
                        label="Kontak Darurat Utama (Nama & Nomor)"
                        value={form.emergencyContact}
                        onChange={(v) => setField('emergencyContact', v)}
                        placeholder="contoh: Nurhayati (0853xxxxxxxx)"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="edit-guardian-address" className="block text-xs font-medium text-[#1E293B] mb-1">
                      Alamat Lengkap Wali
                    </label>
                    <textarea
                      id="edit-guardian-address"
                      rows={2}
                      value={form.guardianAddress}
                      onChange={(e) => setField('guardianAddress', e.target.value)}
                      placeholder="Masukkan alamat lengkap wali"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                    />
                  </div>
                </div>

                {/* Section 6: Minat & Bakat */}
                <div className="border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                    <Award className="w-4 h-4 text-[#005F99]" />
                    <h3 className="text-xs font-semibold text-[#093F69]">5. Identifikasi Minat &amp; Bakat Mahasantri</h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <SelectField
                        id="edit-quran-cat"
                        label="Hafalan Al-Qur’an (Keagamaan)"
                        value={form.quranMemorizationCategory}
                        onChange={(v) =>
                          setForm((prev) => ({
                            ...prev,
                            quranMemorizationCategory: v,
                            quranMemorizationCustom: v === 'Lainnya' ? prev.quranMemorizationCustom : '',
                          }))
                        }
                        options={[...ENTRY_QURAN_MEMORIZATION_OPTIONS]}
                      />
                      {form.quranMemorizationCategory === 'Lainnya' && (
                        <div className="mt-2">
                          <FormField
                            id="edit-quran-custom"
                            label="Hafalan Al-Qur’an Lainnya *"
                            value={form.quranMemorizationCustom}
                            onChange={(v) => setField('quranMemorizationCustom', v)}
                            placeholder="Contoh: 2 Juz (Juz 29-30)"
                            required
                          />
                        </div>
                      )}
                    </div>
                    <div>
                      <SelectField
                        id="edit-hadith-cat"
                        label="Hafalan Hadits (Keagamaan)"
                        value={form.hadithMemorizationCategory}
                        onChange={(v) =>
                          setForm((prev) => ({
                            ...prev,
                            hadithMemorizationCategory: v,
                            hadithMemorizationCustom: v === 'Lainnya' ? prev.hadithMemorizationCustom : '',
                          }))
                        }
                        options={[...ENTRY_HADITH_MEMORIZATION_OPTIONS]}
                      />
                      {form.hadithMemorizationCategory === 'Lainnya' && (
                        <div className="mt-2">
                          <FormField
                            id="edit-hadith-custom"
                            label="Hafalan Hadits Lainnya *"
                            value={form.hadithMemorizationCustom}
                            onChange={(v) => setField('hadithMemorizationCustom', v)}
                            placeholder="Contoh: 42 Hadits Arba’in"
                            required
                          />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2 text-xs">
                    <p className="font-medium text-[#1E293B]">Penguasaan Bahasa Asing</p>
                    <div className="flex flex-wrap gap-2">
                      {FOREIGN_LANGUAGE_OPTIONS.map((lang) => {
                        const checked = form.foreignLanguages.includes(lang);
                        return (
                          <label
                            key={lang}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border cursor-pointer ${
                              checked
                                ? 'border-[#005F99] bg-[#005F99]/5 text-[#093F69] font-semibold'
                                : 'border-slate-200 bg-white text-[#1E293B]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setForm((prev) => {
                                  const next = checked
                                    ? prev.foreignLanguages.filter((l) => l !== lang)
                                    : [...prev.foreignLanguages, lang];
                                  return {
                                    ...prev,
                                    foreignLanguages: next,
                                    foreignLanguageCustom: next.includes('Lainnya')
                                      ? prev.foreignLanguageCustom
                                      : '',
                                  };
                                })
                              }
                            />
                            <span>{lang}</span>
                          </label>
                        );
                      })}
                    </div>
                    {form.foreignLanguages.includes('Lainnya') && (
                      <div className="pt-1">
                        <FormField
                          id="edit-lang-custom"
                          label="Bahasa Asing Lainnya *"
                          value={form.foreignLanguageCustom}
                          onChange={(v) => setField('foreignLanguageCustom', v)}
                          placeholder="Sebutkan bahasa asing lainnya"
                          required
                        />
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 text-xs">
                    <p className="font-medium text-[#1E293B]">Bidang Olahraga</p>
                    <div className="flex flex-wrap gap-2">
                      {SPORTS_OPTIONS.map((sport) => {
                        const checked = form.sportsSelected.includes(sport);
                        return (
                          <label
                            key={sport}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border cursor-pointer ${
                              checked
                                ? 'border-[#005F99] bg-[#005F99]/5 text-[#093F69] font-semibold'
                                : 'border-slate-200 bg-white text-[#1E293B]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setForm((prev) => {
                                  const sportsSelected = checked
                                    ? prev.sportsSelected.filter((s) => s !== sport)
                                    : [...prev.sportsSelected, sport];
                                  const sportsCustom = sportsSelected.includes('Lainnya') ? prev.sportsCustom : '';
                                  return {
                                    ...prev,
                                    sportsSelected,
                                    sportsCustom,
                                    sportsInterest: composeSportsInterest(sportsSelected, sportsCustom),
                                  };
                                })
                              }
                            />
                            <span>{sport}</span>
                          </label>
                        );
                      })}
                    </div>
                    {form.sportsSelected.includes('Lainnya') && (
                      <div className="pt-1">
                        <FormField
                          id="edit-sports-custom"
                          label="Olahraga Lainnya *"
                          value={form.sportsCustom}
                          onChange={(v) =>
                            setForm((prev) => ({
                              ...prev,
                              sportsCustom: v,
                              sportsInterest: composeSportsInterest(prev.sportsSelected, v),
                            }))
                          }
                          placeholder="Contoh: Sepak Takraw, Tenis Lapangan"
                          required
                        />
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              /* Staff Edit Fields */
              <div className="border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    id="edit-staff-name"
                    label="Nama Lengkap & Gelar"
                    value={form.fullName}
                    onChange={(v) => setField('fullName', v)}
                    required
                  />
                  <FormField
                    id="edit-staff-nip"
                    label="NIP / NIDN / Kode Pegawai"
                    value={form.nip}
                    onChange={(v) => setField('nip', v)}
                    placeholder="contoh: 198204122009121004"
                    mono
                  />
                  <FormField
                    id="edit-staff-unit"
                    label="Jabatan / Unit Kerja"
                    value={form.positionUnit}
                    onChange={(v) => setField('positionUnit', v)}
                    placeholder={user.roleLabel}
                  />
                  <FormField
                    id="edit-staff-phone"
                    label="Nomor HP / WhatsApp Aktif"
                    value={form.phone}
                    onChange={(v) => setField('phone', v)}
                    placeholder="0812xxxxxxxx"
                    mono
                  />
                </div>
                {user.role === 'MUDABBIR' && (() => {
                  // Daftar pilihan seluruh lantai, dikelompokkan per gedung (Ma’had Putra & Ma’had Putri)
                  const allFloors = dataset?.floors ?? [];
                  const dormitoryGroups = (dataset?.dormitories ?? [])
                    .map((d) => ({ id: d.id, name: d.name, floors: allFloors.filter((f) => f.dormitoryId === d.id) }))
                    .filter((g) => g.floors.length > 0);
                  const ungroupedFloors = allFloors.filter((f) => !dormitoryGroups.some((g) => g.id === f.dormitoryId));
                  const lockedFloorName = dataset?.floors.find((f) => f.id === user.scopeFloorId)?.name;
                  return (
                    <div className="order-first p-4 rounded-lg border border-[#005F99]/20 bg-sky-50/60 space-y-2">
                      <label htmlFor="edit-staff-floor" className="block text-xs font-semibold text-[#093F69]">
                        Lokasi Penugasan (Lantai Binaan){!user.scopeFloorLockedAt && ' *'}
                      </label>
                      {user.scopeFloorLockedAt ? (
                        <>
                          <div className="flex items-center gap-2 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-[#1E293B]">
                            <Lock className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                            <span className="font-medium">{lockedFloorName || 'Lantai tidak dikenal'}</span>
                          </div>
                          <p className="text-[11px] text-[#64748B]">
                            Lantai tugas telah dikunci. Perubahan hanya dapat dilakukan oleh Admin atau Super Admin.
                          </p>
                        </>
                      ) : (
                        <>
                          <select
                            id="edit-staff-floor"
                            required
                            value={form.scopeFloorId}
                            onChange={(e) => setField('scopeFloorId', e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                          >
                            <option value="">-- Pilih lantai tempat Anda bertugas --</option>
                            {dormitoryGroups.map((g) => (
                              <optgroup key={g.id} label={g.name}>
                                {g.floors.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                            {ungroupedFloors.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                          <p className="text-[11px] font-medium text-[#B45309]">
                            Perhatian: setelah disimpan, lantai tugas terkunci otomatis dan hanya dapat diubah oleh Admin atau Super Admin.
                          </p>
                        </>
                      )}
                    </div>
                  );
                })()}
                <div>
                  <label htmlFor="edit-staff-address" className="block text-xs font-medium text-[#1E293B] mb-1">
                    Alamat Domisili
                  </label>
                  <textarea
                    id="edit-staff-address"
                    rows={2}
                    value={form.address}
                    onChange={(e) => setField('address', e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                  />
                </div>
                <div>
                  <label htmlFor="edit-staff-bio" className="block text-xs font-medium text-[#1E293B] mb-1">
                    Catatan Bidang Tugas / Pembinaan
                  </label>
                  <textarea
                    id="edit-staff-bio"
                    rows={2}
                    value={form.bioNote}
                    onChange={(e) => setField('bioNote', e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                  />
                </div>
              </div>
            )}

            {/* Submit Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200">
              <div className="flex items-start gap-2 text-[11px] text-[#64748B]">
                <CheckCircle2 className="w-4 h-4 text-[#1A9343] shrink-0 mt-0.5" />
                <span>Setiap perubahan data profil tersimpan aman dan tercatat otomatis pada jejak audit sistem.</span>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Menyimpan Perubahan...' : 'Simpan Perubahan'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Change Password Modal */}
      <Modal
        open={pwdModalOpen}
        title="Ubah Kata Sandi Akun"
        subtitle="Kata sandi Anda disimpan dalam bentuk terenkripsi dan tidak dapat dibaca oleh siapa pun."
        onClose={() => setPwdModalOpen(false)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handlePasswordUpdate} className="space-y-4">
          <div>
            <label htmlFor="prof-new-pwd" className="block text-xs font-medium text-[#1E293B] mb-1">
              Kata Sandi Baru (Min. 8 Karakter)
            </label>
            <PasswordInput
              id="prof-new-pwd"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              inputClassName="text-sm"
            />
          </div>
          <div>
            <label htmlFor="prof-confirm-pwd" className="block text-xs font-medium text-[#1E293B] mb-1">
              Konfirmasi Kata Sandi Baru
            </label>
            <PasswordInput
              id="prof-confirm-pwd"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              inputClassName="text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPwdModalOpen(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingPwd}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              {savingPwd ? 'Menyimpan...' : 'Simpan Sandi'}
            </button>
          </div>
        </form>
      </Modal>

      {student && dataset?.institution && (
        <StudentIdCardModal
          open={idCardOpen}
          data={{
            student,
            photoDataUrl: bundle?.user.photoDataUrl || null,
            facultyName: student.facultyCode || student.facultyName || '-',
            studyProgramName: student.studyProgramName || '-',
            dormitoryName: student.dormitoryName || '-',
            floorName: student.floorName || '-',
            roomNumber: student.roomNumber || '-',
            institution: dataset.institution,
          }}
          onClose={() => setIdCardOpen(false)}
          onDownloaded={() => pushToast('success', 'Kartu Identitas Mahasantri & QR (PDF) berhasil diunduh.')}
        />
      )}

      <PhotoCropModal
        imageSrc={cropSource?.src ?? null}
        onCancel={() => setCropSource(null)}
        onConfirm={handleCroppedPhoto}
      />
    </div>
  );
}
