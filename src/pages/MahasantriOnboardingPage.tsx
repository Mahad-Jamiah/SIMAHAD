import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  BookOpen,
  Camera,
  CheckCircle2,
  DoorOpen,
  GraduationCap,
  Layers,
  MapPin,
  Save,
  ShieldCheck,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton } from '../components/UiPrimitives';
import { PhotoCropModal } from '../components/PhotoCropModal';
import {
  composeSportsInterest,
  ENTRY_HADITH_MEMORIZATION_OPTIONS,
  ENTRY_QURAN_MEMORIZATION_OPTIONS,
  FOREIGN_LANGUAGE_OPTIONS,
  parseSportsInterest,
  SPORTS_OPTIONS,
  validateParentWhatsappNumbers,
  validateStudentInterests,
} from '../lib/studentCoachingHelpers';
import { normalizeWhatsappNumber } from '../lib/whatsapp';
import type { UserAccount } from '../types/simahad';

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

export default function MahasantriOnboardingPage() {
  const { user, dataset, loading, apiFetch, refreshState, updateCurrentUser, pushToast } = useSimahad();
  const navigate = useNavigate();

  const myStudent = useMemo(() => {
    if (!dataset || !user) return null;
    return dataset.students.find((s) => s.id === user.studentId || s.userId === user.id) || null;
  }, [dataset, user]);

  const defaultDormId = useMemo(() => {
    if (myStudent?.dormitoryId) return myStudent.dormitoryId;
    if (user?.gender === 'PUTRI') return 'dorm_putri';
    return 'dorm_putra';
  }, [myStudent?.dormitoryId, user?.gender]);

  const [cropSource, setCropSource] = useState<string | null>(null);
  const [form, setForm] = useState({
    // Penempatan Asrama
    dormitoryId: '',
    floorId: '',
    roomId: '',
    // Akademik & Umum
    facultyId: '',
    studyProgramId: '',
    phone: '',
    nik: '',
    birthPlaceDate: '',
    religion: 'Islam',
    citizenship: 'WNI (Indonesia)',
    bloodType: 'O',
    photoDataUrl: '' as string | null,
    // Domisili Asal
    address: '',
    rtRw: '',
    village: '',
    district: '',
    city: '',
    province: 'Sulawesi Tenggara',
    postalCode: '',
    residenceType: 'Asrama UPT. Ma’had Al-Jami’ah (Domisili Asal Bersama Orang Tua)',
    // Orang Tua
    fatherName: '',
    fatherAliveStatus: 'Masih Hidup',
    fatherEducation: 'SMA / MA / SMK',
    fatherOccupation: '',
    fatherIncomeRange: 'Rp 1.000.000 – Rp 2.000.000',
    fatherPhone: '',
    motherName: '',
    motherAliveStatus: 'Masih Hidup',
    motherEducation: 'SMA / MA / SMK',
    motherOccupation: 'Ibu Rumah Tangga',
    motherIncomeRange: '< Rp 1.000.000',
    motherPhone: '',
    parentsAddress: '',
    // Wali & Kontak Darurat
    guardianName: '',
    guardianRelation: 'Ayah Kandung',
    guardianOccupation: '',
    guardianPhone: '',
    guardianAddress: '',
    emergencyContact: '',
    // Identifikasi Minat & Bakat Mahasantri
    quranMemorizationCategory: '',
    quranMemorizationCustom: '',
    hadithMemorizationCategory: '',
    hadithMemorizationCustom: '',
    foreignLanguages: [] as string[],
    foreignLanguageCustom: '',
    sportsInterest: '',
    sportsSelected: [] as string[],
    sportsCustom: '',
  });

  const [initialized, setInitialized] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!dataset || !user || initialized) return;
    const facId = myStudent?.facultyId || dataset.faculties[0]?.id || 'fac_ftik';
    const prodiId =
      myStudent?.studyProgramId ||
      dataset.studyPrograms.find((p) => p.facultyId === facId)?.id ||
      dataset.studyPrograms[0]?.id ||
      '';

    setForm((prev) => ({
      ...prev,
      dormitoryId: defaultDormId,
      floorId: myStudent?.floorId || '',
      roomId: myStudent?.roomId || '',
      facultyId: facId,
      studyProgramId: prodiId,
      phone: myStudent?.phone || user.phone || '',
      nik: myStudent?.nik || '',
      birthPlaceDate: myStudent?.birthPlaceDate || '',
      address: myStudent?.address || '',
      village: myStudent?.village || '',
      district: myStudent?.district || '',
      city: myStudent?.city || '',
      province: myStudent?.province || 'Sulawesi Tenggara',
      fatherPhone: myStudent?.fatherPhone || '',
      motherPhone: myStudent?.motherPhone || '',
      quranMemorizationCategory: myStudent?.quranMemorizationCategory || '',
      quranMemorizationCustom: myStudent?.quranMemorizationCustom || '',
      hadithMemorizationCategory: myStudent?.hadithMemorizationCategory || '',
      hadithMemorizationCustom: myStudent?.hadithMemorizationCustom || '',
      foreignLanguages: myStudent?.foreignLanguages || [],
      foreignLanguageCustom: myStudent?.foreignLanguageCustom || '',
      sportsInterest: myStudent?.sportsInterest || '',
      sportsSelected: parseSportsInterest(myStudent?.sportsInterest).selected,
      sportsCustom: parseSportsInterest(myStudent?.sportsInterest).custom,
      photoDataUrl: user.photoDataUrl || null,
    }));
    setInitialized(true);
  }, [dataset, user, myStudent, defaultDormId, initialized]);

  const floorsInSelectedDorm = useMemo(() => {
    if (!dataset || !form.dormitoryId) return [];
    return dataset.floors
      .filter((f) => f.dormitoryId === form.dormitoryId)
      .sort((a, b) => a.floorNumber - b.floorNumber);
  }, [dataset, form.dormitoryId]);

  const roomsInSelectedFloor = useMemo(() => {
    if (!dataset || !form.floorId) return [];
    return dataset.rooms
      .filter((r) => r.floorId === form.floorId)
      .sort((a, b) => Number(a.roomNumber) - Number(b.roomNumber));
  }, [dataset, form.floorId]);

  const selectedFloor = useMemo(
    () => floorsInSelectedDorm.find((f) => f.id === form.floorId) || null,
    [floorsInSelectedDorm, form.floorId]
  );

  const selectedFloorLeader = useMemo(() => {
    if (!dataset || !selectedFloor?.floorLeaderId) return null;
    return dataset.users.find((u) => u.id === selectedFloor.floorLeaderId) || null;
  }, [dataset, selectedFloor]);

  const selectedFloorMentor = useMemo(() => {
    if (!dataset || !selectedFloor?.mentorId) return null;
    return dataset.users.find((u) => u.id === selectedFloor.mentorId) || null;
  }, [dataset, selectedFloor]);

  const filteredProdis = useMemo(() => {
    if (!dataset) return [];
    return dataset.studyPrograms.filter((p) => p.facultyId === form.facultyId);
  }, [dataset, form.facultyId]);

  if (loading || !dataset || !user) {
    return <LoadingSkeleton rows={8} />;
  }

  const setField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  function handleDormitoryChange(dormId: string) {
    setForm((prev) => ({
      ...prev,
      dormitoryId: dormId,
      floorId: '',
      roomId: '',
    }));
  }

  function handleFloorChange(floorId: string) {
    setForm((prev) => ({
      ...prev,
      floorId,
      roomId: '',
    }));
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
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
        // Buka jendela crop dulu; foto dipakai setelah pengguna menekan "Gunakan Foto".
        setCropSource(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function copyAddressToParents() {
    const parts = [
      form.address,
      form.rtRw ? `RT/RW ${form.rtRw}` : '',
      form.village ? `Kel/Desa ${form.village}` : '',
      form.district ? `Kec. ${form.district}` : '',
      form.city,
      form.province,
    ].filter(Boolean);
    setField('parentsAddress', parts.join(', '));
  }

  function copyFatherToGuardian() {
    setForm((prev) => ({
      ...prev,
      guardianName: prev.fatherName,
      guardianRelation: 'Ayah Kandung',
      guardianOccupation: prev.fatherOccupation,
      guardianPhone: prev.fatherPhone || prev.phone,
      guardianAddress: prev.parentsAddress || prev.address,
      emergencyContact: prev.fatherName && prev.fatherPhone ? `${prev.fatherName} (${prev.fatherPhone})` : prev.emergencyContact,
    }));
  }

  function toggleForeignLanguage(lang: string) {
    setForm((prev) => {
      const exists = prev.foreignLanguages.includes(lang);
      const next = exists ? prev.foreignLanguages.filter((l) => l !== lang) : [...prev.foreignLanguages, lang];
      return {
        ...prev,
        foreignLanguages: next,
        foreignLanguageCustom: next.includes('Lainnya') ? prev.foreignLanguageCustom : '',
      };
    });
  }

  const studentWaNorm = normalizeWhatsappNumber(form.phone);
  const fatherMatchesStudent = Boolean(
    form.fatherPhone.trim() &&
      ((studentWaNorm && studentWaNorm === normalizeWhatsappNumber(form.fatherPhone)) ||
        (form.phone.replace(/\D/g, '').length >= 9 &&
          form.phone.replace(/\D/g, '') === form.fatherPhone.replace(/\D/g, '')))
  );
  const motherMatchesStudent = Boolean(
    form.motherPhone.trim() &&
      ((studentWaNorm && studentWaNorm === normalizeWhatsappNumber(form.motherPhone)) ||
        (form.phone.replace(/\D/g, '').length >= 9 &&
          form.phone.replace(/\D/g, '') === form.motherPhone.replace(/\D/g, '')))
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.dormitoryId || !form.floorId || !form.roomId) {
      pushToast('error', 'Silakan pilih Gedung Asrama, Lantai Hunian, dan Nomor Kamar Anda.');
      return;
    }

    const parentWaCheck = validateParentWhatsappNumbers({
      studentPhone: form.phone,
      fatherPhone: form.fatherPhone,
      motherPhone: form.motherPhone,
    });
    if (!parentWaCheck.ok) {
      pushToast('error', parentWaCheck.error);
      return;
    }

    if (form.sportsSelected.includes('Lainnya') && !form.sportsCustom.trim()) {
      pushToast('error', 'Mohon isi cabang olahraga lainnya pada kolom pengisian manual.');
      return;
    }

    const interestsCheck = validateStudentInterests(form, { requireReligiousSelection: true });
    if (!interestsCheck.ok) {
      pushToast('error', interestsCheck.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; user: UserAccount }>('/api/profile/onboarding', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      updateCurrentUser(res.user);
      await refreshState();
      pushToast(
        'success',
        'Biodata & penempatan asrama tersimpan! Data Anda telah otomatis masuk ke Administrator dan Mudabbir/Mudabbirah lantai Anda.'
      );
      navigate('/app', { replace: true });
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan data diri.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#093F69] via-[#055A92] to-[#0075BA] text-white rounded-xl p-6 border-b-4 border-[#EDC72A]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#EDC72A] tracking-wide">
              TAHAP WAJIB LOGIN PERTAMA · AKUN TERVERIFIKASI
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Formulir Data Diri &amp; Penempatan Asrama Mahasantri
            </h1>
            <p className="text-xs text-sky-100/90 max-w-2xl leading-relaxed">
              Selamat datang, <strong className="text-white">{user.fullName}</strong> (NIM{' '}
              <span className="font-mono">{myStudent?.nim || user.nim || '-'}</span>). Sebelum mengakses Dashboard
              SIMA’HAD, lengkapi data profil pengguna serta gedung, lantai, dan kamar asrama Anda agar data masuk secara
              otomatis ke Administrator dan Mudabbir/Mudabbirah penanggung jawab lantai.
            </p>
          </div>
          <div className="bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-xs shrink-0 space-y-1">
            <p className="text-sky-100">Email Terdaftar</p>
            <p className="font-mono font-semibold text-white">{user.email}</p>
            <p className="text-[11px] text-[#EDC72A]">Status: Aktif · Wajib Lengkapi Profil</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* BAGIAN 1: PENEMPATAN ASRAMA (GEDUNG, LANTAI, NOMOR KAMAR) */}
        <section className="bg-white border-2 border-[#005F99]/30 rounded-xl p-5 sm:p-6 space-y-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#005F99] text-white flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#093F69]">
                  1. Penempatan Gedung, Lantai &amp; Nomor Kamar Asrama (Wajib)
                </h2>
                <p className="text-xs text-[#64748B]">
                  Pilihan lantai akan secara otomatis menyinkronkan data Anda ke akun Mudabbir/Mudabbirah pembina lantai.
                </p>
              </div>
            </div>
          </div>

          {/* Pilihan Gedung Putra / Putri */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#1E293B]">
              Pilih Gedung Asrama Tempat Tinggal <span className="text-[#DC2626]">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {dataset.dormitories
                .filter((d) => d.status === 'AKTIF')
                .map((dorm) => {
                  const isSelected = form.dormitoryId === dorm.id;
                  const floorCount = dataset.floors.filter((f) => f.dormitoryId === dorm.id).length;
                  const roomCount = dataset.rooms.filter((r) => r.dormitoryId === dorm.id).length;
                  return (
                    <button
                      key={dorm.id}
                      type="button"
                      data-testid={`select-dorm-${dorm.id}`}
                      onClick={() => handleDormitoryChange(dorm.id)}
                      className={`text-left p-4 rounded-xl border-2 transition-colors ${
                        isSelected
                          ? 'border-[#005F99] bg-[#005F99]/[0.05]'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#093F69]">{dorm.name}</span>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-[#1A9343] shrink-0" />}
                      </div>
                      <p className="text-xs text-[#64748B] mt-1">
                        {dorm.category === 'PUTRA' ? 'Asrama Mahasantri Laki-laki' : 'Asrama Mahasantri Perempuan'} ·{' '}
                        <span className="font-semibold text-[#1E293B] tabular-nums">
                          {floorCount} Lantai ({roomCount} Kamar)
                        </span>
                      </p>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Pilihan Lantai & Kamar */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="onboarding-floor" className="flex items-center gap-1.5 text-xs font-semibold text-[#1E293B] mb-1.5">
                <Layers className="w-3.5 h-3.5 text-[#005F99]" />
                Lantai Hunian <span className="text-[#DC2626]">*</span>
              </label>
              <select
                id="onboarding-floor"
                required
                value={form.floorId}
                onChange={(e) => handleFloorChange(e.target.value)}
                className="w-full px-3 py-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              >
                <option value="">-- Pilih Lantai Asrama --</option>
                {floorsInSelectedDorm.map((fl) => (
                  <option key={fl.id} value={fl.id}>
                    Lantai {fl.floorNumber}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="onboarding-room" className="flex items-center gap-1.5 text-xs font-semibold text-[#1E293B] mb-1.5">
                <DoorOpen className="w-3.5 h-3.5 text-[#005F99]" />
                Nomor Kamar <span className="text-[#DC2626]">*</span>
              </label>
              <select
                id="onboarding-room"
                required
                disabled={!form.floorId}
                value={form.roomId}
                onChange={(e) => setField('roomId', e.target.value)}
                className="w-full px-3 py-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99] disabled:bg-slate-100 disabled:text-slate-400"
              >
                <option value="">
                  {form.floorId ? '-- Pilih Nomor Kamar --' : '-- Pilih Lantai Terlebih Dahulu --'}
                </option>
                {roomsInSelectedFloor.map((rm) => (
                  <option key={rm.id} value={rm.id} disabled={rm.status !== 'AKTIF'}>
                    Kamar {rm.roomNumber}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Info Penanggung Jawab Lantai Otomatis */}
          {selectedFloor && (
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-[#093F69]">
                  Penanggung Jawab Pembinaan — {selectedFloor.name}
                </p>
                <p className="text-[#64748B] mt-0.5">
                  Mudabbir/Mudabbirah:{' '}
                  <strong className="text-[#1E293B]">{selectedFloorLeader?.fullName || 'Pengurus Lantai'}</strong> ·
                  Pengasuh: <strong className="text-[#1E293B]">{selectedFloorMentor?.fullName || 'Pengasuh Asrama'}</strong>
                </p>
              </div>
              <span className="text-[11px] font-semibold text-[#1A9343] shrink-0">
                Sinkronisasi Otomatis Aktif
              </span>
            </div>
          )}
        </section>

        {/* BAGIAN 2: INFORMASI UMUM & AKADEMIK */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
            <UserIcon className="w-4 h-4 text-[#005F99]" />
            <div>
              <h2 className="text-sm font-bold text-[#093F69]">2. Informasi Umum, Akademik &amp; Foto Profil</h2>
              <p className="text-xs text-[#64748B]">
                Data identitas utama untuk buku induk mahasantri dan keperluan administrasi UPT. Ma’had Al-Jami’ah.
              </p>
            </div>
          </div>

          {/* Optional Photo Upload */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-3.5 bg-[#F8FAFC] border border-slate-200 rounded-lg">
            {form.photoDataUrl ? (
              <img
                src={form.photoDataUrl}
                alt="Pratinjau foto profil"
                className="w-16 h-16 rounded-lg object-cover border border-slate-300 bg-white shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-[#093F69]/10 text-[#093F69] flex items-center justify-center shrink-0">
                <Camera className="w-6 h-6" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[#1E293B]">Foto Profil Mahasantri (Opsional)</p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Format PNG/JPG/WEBP maksimal 300 KB. Foto dapat juga diunggah atau diganti nanti di menu Profil Pengguna.
              </p>
              <label className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 text-xs font-semibold text-[#005F99] bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                <Camera className="w-3.5 h-3.5" />
                <span>{form.photoDataUrl ? 'Ganti Foto' : 'Unggah Foto'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label htmlFor="ob-faculty" className="flex items-center gap-1 font-medium text-[#1E293B] mb-1">
                <GraduationCap className="w-3.5 h-3.5 text-[#005F99]" />
                Fakultas (UIN Kendari)
              </label>
              <select
                id="ob-faculty"
                value={form.facultyId}
                onChange={(e) => {
                  const nextFac = e.target.value;
                  const firstProdi = dataset.studyPrograms.find((p) => p.facultyId === nextFac)?.id || '';
                  setForm((prev) => ({ ...prev, facultyId: nextFac, studyProgramId: firstProdi }));
                }}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              >
                {dataset.faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} — {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ob-prodi" className="block font-medium text-[#1E293B] mb-1">
                Program Studi
              </label>
              <select
                id="ob-prodi"
                value={form.studyProgramId}
                onChange={(e) => setField('studyProgramId', e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              >
                {filteredProdis.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ob-phone" className="block font-medium text-[#1E293B] mb-1">
                Nomor HP / WhatsApp Aktif <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-phone"
                type="text"
                required
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                placeholder="0852xxxxxxxx"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-nik" className="block font-medium text-[#1E293B] mb-1">
                NIK (Sesuai KTP / KK) <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-nik"
                type="text"
                required
                value={form.nik}
                onChange={(e) => setField('nik', e.target.value)}
                placeholder="16 digit NIK"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-ttl" className="block font-medium text-[#1E293B] mb-1">
                Tempat, Tanggal Lahir <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-ttl"
                type="text"
                required
                value={form.birthPlaceDate}
                onChange={(e) => setField('birthPlaceDate', e.target.value)}
                placeholder="Kendari, 14 Mei 2006"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-blood" className="block font-medium text-[#1E293B] mb-1">
                Golongan Darah
              </label>
              <select
                id="ob-blood"
                value={form.bloodType}
                onChange={(e) => setField('bloodType', e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              >
                {BLOOD_TYPES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ob-religion" className="block font-medium text-[#1E293B] mb-1">
                Agama
              </label>
              <input
                id="ob-religion"
                type="text"
                value={form.religion}
                onChange={(e) => setField('religion', e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-citizen" className="block font-medium text-[#1E293B] mb-1">
                Kewarganegaraan
              </label>
              <input
                id="ob-citizen"
                type="text"
                value={form.citizenship}
                onChange={(e) => setField('citizenship', e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>
          </div>
        </section>

        {/* BAGIAN 3: DOMISILI ASAL */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
            <MapPin className="w-4 h-4 text-[#005F99]" />
            <div>
              <h2 className="text-sm font-bold text-[#093F69]">3. Data Domisili Asal</h2>
              <p className="text-xs text-[#64748B]">Alamat tempat tinggal asal sesuai KTP / Kartu Keluarga.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label htmlFor="ob-address" className="block font-medium text-[#1E293B] mb-1">
                Alamat Jalan / Dusun / Lorong <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-address"
                type="text"
                required
                value={form.address}
                onChange={(e) => setField('address', e.target.value)}
                placeholder="Jl. Poros Baruga No. 12"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-rtrw" className="block font-medium text-[#1E293B] mb-1">
                RT / RW
              </label>
              <input
                id="ob-rtrw"
                type="text"
                value={form.rtRw}
                onChange={(e) => setField('rtRw', e.target.value)}
                placeholder="001 / 002"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-village" className="block font-medium text-[#1E293B] mb-1">
                Kelurahan / Desa <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-village"
                type="text"
                required
                value={form.village}
                onChange={(e) => setField('village', e.target.value)}
                placeholder="Baruga"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-district" className="block font-medium text-[#1E293B] mb-1">
                Kecamatan <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-district"
                type="text"
                required
                value={form.district}
                onChange={(e) => setField('district', e.target.value)}
                placeholder="Baruga"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-city" className="block font-medium text-[#1E293B] mb-1">
                Kabupaten / Kota <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-city"
                type="text"
                required
                value={form.city}
                onChange={(e) => setField('city', e.target.value)}
                placeholder="Kota Kendari"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-province" className="block font-medium text-[#1E293B] mb-1">
                Provinsi <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-province"
                type="text"
                required
                value={form.province}
                onChange={(e) => setField('province', e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
              />
            </div>

            <div>
              <label htmlFor="ob-postal" className="block font-medium text-[#1E293B] mb-1">
                Kode Pos
              </label>
              <input
                id="ob-postal"
                type="text"
                value={form.postalCode}
                onChange={(e) => setField('postalCode', e.target.value)}
                placeholder="93116"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#005F99]"
              />
            </div>
          </div>
        </section>

        {/* BAGIAN 4: DATA ORANG TUA */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-[#005F99]" />
              <div>
                <h2 className="text-sm font-bold text-[#093F69]">4. Data Orang Tua Kandung</h2>
                <p className="text-xs text-[#64748B]">
                  Nomor WhatsApp Ayah dan Ibu wajib diisi (tidak boleh sama dengan nomor HP mahasantri) untuk pengiriman laporan pembinaan dari pengasuh, musyrif/musyrifah, dan unsur pimpinan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={copyAddressToParents}
              className="text-xs font-semibold text-[#005F99] hover:underline self-start sm:self-auto"
            >
              Samakan alamat orang tua dengan domisili asal
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            {/* Data Ayah */}
            <div className="space-y-3 border border-slate-200 rounded-xl p-4 bg-[#F8FAFC]/60">
              <h3 className="font-semibold text-[#093F69]">Data Ayah Kandung</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="ob-father-name" className="block font-medium mb-1">
                    Nama Lengkap Ayah <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="ob-father-name"
                    type="text"
                    required
                    value={form.fatherName}
                    onChange={(e) => setField('fatherName', e.target.value)}
                    placeholder="Nama lengkap ayah kandung"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ob-father-status" className="block font-medium mb-1">
                    Status Hidup
                  </label>
                  <select
                    id="ob-father-status"
                    value={form.fatherAliveStatus}
                    onChange={(e) => setField('fatherAliveStatus', e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {ALIVE_STATUS_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ob-father-edu" className="block font-medium mb-1">
                    Pendidikan Terakhir
                  </label>
                  <select
                    id="ob-father-edu"
                    value={form.fatherEducation}
                    onChange={(e) => setField('fatherEducation', e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {EDUCATION_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ob-father-job" className="block font-medium mb-1">
                    Pekerjaan Ayah
                  </label>
                  <input
                    id="ob-father-job"
                    type="text"
                    value={form.fatherOccupation}
                    onChange={(e) => setField('fatherOccupation', e.target.value)}
                    placeholder="Petani / Wiraswasta / ASN"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ob-father-income" className="block font-medium mb-1">
                    Penghasilan / Bulan
                  </label>
                  <select
                    id="ob-father-income"
                    value={form.fatherIncomeRange}
                    onChange={(e) => setField('fatherIncomeRange', e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {INCOME_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="ob-father-phone" className="block font-medium mb-1">
                    Nomor HP / WhatsApp Ayah <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="ob-father-phone"
                    type="text"
                    required
                    value={form.fatherPhone}
                    onChange={(e) => setField('fatherPhone', e.target.value)}
                    placeholder="0812xxxxxxxx (tidak boleh sama dengan HP mahasantri)"
                    className={`w-full px-3 py-2 bg-white border rounded-lg font-mono ${
                      fatherMatchesStudent ? 'border-[#DC2626] focus:outline-none' : 'border-slate-300'
                    }`}
                  />
                  {fatherMatchesStudent ? (
                    <p className="text-[11px] text-[#DC2626] mt-1 font-medium">
                      Nomor HP Ayah tidak boleh sama dengan Nomor HP Mahasantri.
                    </p>
                  ) : (
                    <p className="text-[11px] text-[#64748B] mt-1">
                      Wajib diisi untuk pengiriman laporan pembinaan via WhatsApp.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Data Ibu */}
            <div className="space-y-3 border border-slate-200 rounded-xl p-4 bg-[#F8FAFC]/60">
              <h3 className="font-semibold text-[#093F69]">Data Ibu Kandung</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="ob-mother-name" className="block font-medium mb-1">
                    Nama Lengkap Ibu <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="ob-mother-name"
                    type="text"
                    required
                    value={form.motherName}
                    onChange={(e) => setField('motherName', e.target.value)}
                    placeholder="Nama lengkap ibu kandung"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ob-mother-status" className="block font-medium mb-1">
                    Status Hidup
                  </label>
                  <select
                    id="ob-mother-status"
                    value={form.motherAliveStatus}
                    onChange={(e) => setField('motherAliveStatus', e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {ALIVE_STATUS_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ob-mother-edu" className="block font-medium mb-1">
                    Pendidikan Terakhir
                  </label>
                  <select
                    id="ob-mother-edu"
                    value={form.motherEducation}
                    onChange={(e) => setField('motherEducation', e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {EDUCATION_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ob-mother-job" className="block font-medium mb-1">
                    Pekerjaan Ibu
                  </label>
                  <input
                    id="ob-mother-job"
                    type="text"
                    value={form.motherOccupation}
                    onChange={(e) => setField('motherOccupation', e.target.value)}
                    placeholder="Ibu Rumah Tangga / Pedagang"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="ob-mother-income" className="block font-medium mb-1">
                    Penghasilan / Bulan
                  </label>
                  <select
                    id="ob-mother-income"
                    value={form.motherIncomeRange}
                    onChange={(e) => setField('motherIncomeRange', e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    {INCOME_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="ob-mother-phone" className="block font-medium mb-1">
                    Nomor HP / WhatsApp Ibu <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="ob-mother-phone"
                    type="text"
                    required
                    value={form.motherPhone}
                    onChange={(e) => setField('motherPhone', e.target.value)}
                    placeholder="0853xxxxxxxx (tidak boleh sama dengan HP mahasantri)"
                    className={`w-full px-3 py-2 bg-white border rounded-lg font-mono ${
                      motherMatchesStudent ? 'border-[#DC2626] focus:outline-none' : 'border-slate-300'
                    }`}
                  />
                  {motherMatchesStudent ? (
                    <p className="text-[11px] text-[#DC2626] mt-1 font-medium">
                      Nomor HP Ibu tidak boleh sama dengan Nomor HP Mahasantri.
                    </p>
                  ) : (
                    <p className="text-[11px] text-[#64748B] mt-1">
                      Wajib diisi untuk pengiriman laporan pembinaan via WhatsApp.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="text-xs">
            <label htmlFor="ob-parents-addr" className="block font-medium text-[#1E293B] mb-1">
              Alamat Lengkap Orang Tua
            </label>
            <input
              id="ob-parents-addr"
              type="text"
              value={form.parentsAddress}
              onChange={(e) => setField('parentsAddress', e.target.value)}
              placeholder="Alamat domisili orang tua saat ini"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </section>

        {/* BAGIAN 5: WALI & KONTAK DARURAT */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#005F99]" />
              <div>
                <h2 className="text-sm font-bold text-[#093F69]">5. Data Wali &amp; Kontak Darurat</h2>
                <p className="text-xs text-[#64748B]">
                  Digunakan Pengasuh dan Pengelola Ma’had untuk konfirmasi perizinan dan kondisi darurat.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={copyFatherToGuardian}
              className="text-xs font-semibold text-[#005F99] hover:underline self-start sm:self-auto"
            >
              Isi otomatis dari data Ayah
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label htmlFor="ob-guardian-name" className="block font-medium text-[#1E293B] mb-1">
                Nama Lengkap Wali <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-guardian-name"
                type="text"
                required
                value={form.guardianName}
                onChange={(e) => setField('guardianName', e.target.value)}
                placeholder="Nama wali mahasantri"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="ob-guardian-rel" className="block font-medium text-[#1E293B] mb-1">
                Hubungan dengan Mahasantri
              </label>
              <select
                id="ob-guardian-rel"
                value={form.guardianRelation}
                onChange={(e) => setField('guardianRelation', e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
              >
                {GUARDIAN_RELATIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ob-guardian-phone" className="block font-medium text-[#1E293B] mb-1">
                Nomor HP / WhatsApp Wali <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-guardian-phone"
                type="text"
                required
                value={form.guardianPhone}
                onChange={(e) => setField('guardianPhone', e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label htmlFor="ob-guardian-job" className="block font-medium text-[#1E293B] mb-1">
                Pekerjaan Wali
              </label>
              <input
                id="ob-guardian-job"
                type="text"
                value={form.guardianOccupation}
                onChange={(e) => setField('guardianOccupation', e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="ob-emergency" className="block font-medium text-[#1E293B] mb-1">
                Kontak Darurat Utama (Nama &amp; Nomor Telepon) <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="ob-emergency"
                type="text"
                required
                value={form.emergencyContact}
                onChange={(e) => setField('emergencyContact', e.target.value)}
                placeholder="Contoh: Hj. St. Aminah (0853xxxxxxxx)"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="ob-guardian-addr" className="block font-medium text-[#1E293B] mb-1">
                Alamat Lengkap Wali
              </label>
              <input
                id="ob-guardian-addr"
                type="text"
                value={form.guardianAddress}
                onChange={(e) => setField('guardianAddress', e.target.value)}
                placeholder="Alamat tempat tinggal wali"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </section>

        {/* BAGIAN 6: IDENTIFIKASI MINAT & BAKAT MAHASANTRI */}
        {user.role === 'MAHASANTRI' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
            <BookOpen className="w-4 h-4 text-[#005F99]" />
            <div>
              <h2 className="text-sm font-bold text-[#093F69]">
                6. Identifikasi Minat &amp; Bakat Mahasantri
              </h2>
              <p className="text-xs text-[#64748B]">
                Pendataan capaian dan minat mahasantri pada bidang Keagamaan, Penguasaan Bahasa Asing, serta Olahraga untuk pemetaan pembinaan Ma’had.
              </p>
            </div>
          </div>

          <div className="space-y-5 text-xs">
            {/* A. Keagamaan */}
            <div className="space-y-4 border border-slate-200 rounded-xl p-4 bg-[#F8FAFC]/60">
              <p className="font-semibold text-[#093F69]">A. Identifikasi Bidang Keagamaan</p>

              {/* Hafalan Al-Qur'an */}
              <div className="space-y-2">
                <label htmlFor="ob-quran-cat" className="block font-medium text-[#1E293B]">
                  Jumlah Hafalan Al-Qur’an <span className="text-[#DC2626]">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ENTRY_QURAN_MEMORIZATION_OPTIONS.map((opt) => {
                    const active = form.quranMemorizationCategory === opt;
                    return (
                      <label
                        key={opt}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? 'border-[#005F99] bg-[#005F99]/5 text-[#093F69] font-semibold'
                            : 'border-slate-200 bg-white text-[#1E293B] hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="quranMemorizationCategory"
                          value={opt}
                          checked={active}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              quranMemorizationCategory: e.target.value,
                              quranMemorizationCustom:
                                e.target.value === 'Lainnya' ? prev.quranMemorizationCustom : '',
                            }))
                          }
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
                {form.quranMemorizationCategory === 'Lainnya' && (
                  <div className="pt-1">
                    <label htmlFor="ob-quran-custom" className="block font-medium text-[#1E293B] mb-1">
                      Keterangan Hafalan Al-Qur’an <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      id="ob-quran-custom"
                      type="text"
                      required
                      value={form.quranMemorizationCustom}
                      onChange={(e) => setField('quranMemorizationCustom', e.target.value)}
                      placeholder="Contoh: 2 Juz (Juz 29 & 30) / Sedang menghafal Juz 30"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                    />
                  </div>
                )}
              </div>

              {/* Hafalan Hadits */}
              <div className="space-y-2 pt-3 border-t border-slate-200">
                <label htmlFor="ob-hadith-cat" className="block font-medium text-[#1E293B]">
                  Jumlah Hafalan Hadits <span className="text-[#DC2626]">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ENTRY_HADITH_MEMORIZATION_OPTIONS.map((opt) => {
                    const active = form.hadithMemorizationCategory === opt;
                    return (
                      <label
                        key={opt}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? 'border-[#005F99] bg-[#005F99]/5 text-[#093F69] font-semibold'
                            : 'border-slate-200 bg-white text-[#1E293B] hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="hadithMemorizationCategory"
                          value={opt}
                          checked={active}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              hadithMemorizationCategory: e.target.value,
                              hadithMemorizationCustom:
                                e.target.value === 'Lainnya' ? prev.hadithMemorizationCustom : '',
                            }))
                          }
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
                {form.hadithMemorizationCategory === 'Lainnya' && (
                  <div className="pt-1">
                    <label htmlFor="ob-hadith-custom" className="block font-medium text-[#1E293B] mb-1">
                      Keterangan Hafalan Hadits <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      id="ob-hadith-custom"
                      type="text"
                      required
                      value={form.hadithMemorizationCustom}
                      onChange={(e) => setField('hadithMemorizationCustom', e.target.value)}
                      placeholder="Contoh: 42 Hadits Arba’in Nawawi / Belum ada hafalan"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* B. Penguasaan Bahasa Asing */}
            <div className="space-y-3 border border-slate-200 rounded-xl p-4 bg-[#F8FAFC]/60">
              <div>
                <p className="font-semibold text-[#093F69]">B. Penguasaan Bahasa Asing</p>
                <p className="text-[11px] text-[#64748B]">Pilih satu atau lebih bahasa asing yang dikuasai atau sedang dipelajari.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FOREIGN_LANGUAGE_OPTIONS.map((lang) => {
                  const checked = form.foreignLanguages.includes(lang);
                  return (
                    <label
                      key={lang}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#005F99] bg-[#005F99]/5 text-[#093F69] font-semibold'
                          : 'border-slate-200 bg-white text-[#1E293B] hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleForeignLanguage(lang)}
                      />
                      <span>{lang}</span>
                    </label>
                  );
                })}
              </div>
              {form.foreignLanguages.includes('Lainnya') && (
                <div>
                  <label htmlFor="ob-lang-custom" className="block font-medium text-[#1E293B] mb-1">
                    Bahasa Asing Lainnya <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="ob-lang-custom"
                    type="text"
                    required
                    value={form.foreignLanguageCustom}
                    onChange={(e) => setField('foreignLanguageCustom', e.target.value)}
                    placeholder="Contoh: Bahasa Turki, Bahasa Jepang, atau Belum menguasai bahasa asing"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                  />
                </div>
              )}
            </div>

            {/* C. Olahraga */}
            <div className="space-y-3 border border-slate-200 rounded-xl p-4 bg-[#F8FAFC]/60">
              <div>
                <p className="font-semibold text-[#093F69]">C. Bidang Olahraga</p>
                <p className="text-[11px] text-[#64748B]">Pilih satu atau lebih cabang olahraga yang diminati atau dikuasai.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SPORTS_OPTIONS.map((sport) => {
                  const checked = form.sportsSelected.includes(sport);
                  return (
                    <label
                      key={sport}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#005F99] bg-[#005F99]/5 text-[#093F69] font-semibold'
                          : 'border-slate-200 bg-white text-[#1E293B] hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setForm((prev) => {
                            const sportsSelected = prev.sportsSelected.includes(sport)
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
                <div>
                  <label htmlFor="ob-sports-custom" className="block font-medium text-[#1E293B] mb-1">
                    Olahraga Lainnya <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="ob-sports-custom"
                    type="text"
                    required
                    maxLength={150}
                    value={form.sportsCustom}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        sportsCustom: e.target.value,
                        sportsInterest: composeSportsInterest(prev.sportsSelected, e.target.value),
                      }))
                    }
                    placeholder="Contoh: Sepak Takraw, Tenis Lapangan"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#005F99]"
                  />
                </div>
              )}
            </div>
          </div>
        </section>
        )}

        {/* Submit Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-[#64748B]">
            Dengan menekan tombol simpan, seluruh data diri dan pilihan lantai/kamar Anda akan diteruskan ke
            Administrator dan Mudabbir/Mudabbirah lantai binaan Anda.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-xs font-bold text-white bg-[#1A9343] rounded-lg hover:bg-[#157a37] disabled:opacity-50 whitespace-nowrap transition-colors"
          >
            <Save className="w-4 h-4" />
            {submitting ? 'Menyimpan Data Diri...' : 'Simpan Data Diri & Masuk ke Dashboard'}
          </button>
        </div>
      </form>

      <PhotoCropModal
        imageSrc={cropSource}
        onCancel={() => setCropSource(null)}
        onConfirm={(dataUrl) => {
          setCropSource(null);
          setField('photoDataUrl', dataUrl);
        }}
      />
    </div>
  );
}
