import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Lock,
  Send,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { ConfirmDialog, LoadingSkeleton, StatusText } from '../components/UiPrimitives';
import {
  FOREIGN_LANGUAGE_OPTIONS,
  HADITH_MEMORIZATION_OPTIONS,
  QURAN_MEMORIZATION_OPTIONS,
  formatForeignLanguages,
  formatHadithMemorization,
  formatQuranMemorization,
} from '../lib/studentCoachingHelpers';
import {
  COACHING_DURATION_OPTIONS,
  computeGraduationComparison,
  formatCoachingDuration,
  isAlumniStudent,
} from '../lib/alumniOutput';
import { formatDateTimeWita } from '../lib/domainLogic';
import { isGraduationPending } from '../lib/graduationVerification';
import type { CoachingDurationOption, Student, UserAccount } from '../types/simahad';

export function AlumniPortalView({
  student,
  user,
  evaluationCount,
}: {
  student: Student | null;
  user: UserAccount;
  evaluationCount: number;
}) {
  const out = student?.graduationOutput;
  const entryQuran = formatQuranMemorization(
    out?.entryQuranCategory ?? student?.quranMemorizationCategory,
    out?.entryQuranCustom ?? student?.quranMemorizationCustom
  );
  const exitQuran = formatQuranMemorization(out?.exitQuranCategory, out?.exitQuranCustom);

  const entryHadith = formatHadithMemorization(
    out?.entryHadithCategory ?? student?.hadithMemorizationCategory,
    out?.entryHadithCustom ?? student?.hadithMemorizationCustom
  );
  const exitHadith = formatHadithMemorization(out?.exitHadithCategory, out?.exitHadithCustom);

  const entryLang = formatForeignLanguages(
    out?.entryForeignLanguages ?? student?.foreignLanguages,
    out?.entryForeignLanguageCustom ?? student?.foreignLanguageCustom
  );
  const exitLang = formatForeignLanguages(out?.exitForeignLanguages, out?.exitForeignLanguageCustom);

  const entrySports = out?.entrySportsInterest || student?.sportsInterest || '-';
  const exitSports = out?.exitSportsInterest || '-';

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-[#093F69] to-[#005F99] text-white rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4" /> Portal Alumni UPT. Ma’had Al-Jami’ah
          </p>
          <h1 className="text-xl sm:text-2xl font-bold">{student?.fullName || user.fullName}</h1>
          <p className="text-xs text-sky-100">
            NIM {student?.nim || user.nim || '-'} · Angkatan {student?.cohort || '-'} · Lulus Ma’had Tahun{' '}
            <strong>{out?.graduationYear || student?.graduationYear || '-'}</strong> · Masa Pembinaan{' '}
            <strong>{formatCoachingDuration(out?.coachingDuration)}</strong>
          </p>
        </div>
        <div className="bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-xs space-y-1 shrink-0">
          <p className="text-sky-200 font-medium">Status Akun</p>
          <p className="text-sm font-bold text-white">Alumni Ma’had (Arsip Baca-Saja)</p>
          {out?.submittedAt && (
            <p className="text-[11px] text-sky-100">Tercatat: {formatDateTimeWita(out.submittedAt)}</p>
          )}
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Akses Aktivitas Kemahasantrian Telah Ditutup:</strong> Karena Anda telah menyelesaikan masa pembinaan dan mengisi Formulir Output Kelulusan, akun Anda otomatis berstatus <strong>Alumni Ma’had</strong>. Fitur presensi QR, pengajuan perizinan, dan aktivitas pembinaan harian sudah dinonaktifkan, namun arsip output pembinaan dan Kartu Hasil Ujian Akhir Anda tetap tersimpan dengan aman.
        </p>
      </div>

      {out && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#093F69] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#1A9343]" />
                Rekam Output Pembinaan: Sebelum Masuk vs Saat Lulus Ma’had
              </h2>
              <p className="text-xs text-[#64748B]">
                Perbandingan otomatis data profil awal login pertama dengan capaian akhir kelulusan Anda.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[#64748B]">
                  <th className="py-3 px-4 font-semibold">Aspek Pembinaan</th>
                  <th className="py-3 px-4 font-semibold">Saat Masuk Ma’had (Awal)</th>
                  <th className="py-3 px-4 font-semibold">Saat Lulus Ma’had (Output)</th>
                  <th className="py-3 px-4 font-semibold">Perubahan / Peningkatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 px-4 font-semibold text-[#1E293B]">Hafalan Al-Qur’an</td>
                  <td className="py-3 px-4 text-[#475569]">{entryQuran}</td>
                  <td className="py-3 px-4 font-semibold text-[#093F69]">{exitQuran}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-semibold ${
                        /meningkat|\+/i.test(out.quranDeltaLabel) ? 'text-[#15803D]' : 'text-[#475569]'
                      }`}
                    >
                      {out.quranDeltaLabel}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-[#1E293B]">Hafalan Hadits</td>
                  <td className="py-3 px-4 text-[#475569]">{entryHadith}</td>
                  <td className="py-3 px-4 font-semibold text-[#093F69]">{exitHadith}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-semibold ${
                        /meningkat|\+/i.test(out.hadithDeltaLabel) ? 'text-[#15803D]' : 'text-[#475569]'
                      }`}
                    >
                      {out.hadithDeltaLabel}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-[#1E293B]">Penguasaan Bahasa Asing</td>
                  <td className="py-3 px-4 text-[#475569]">{entryLang}</td>
                  <td className="py-3 px-4 font-semibold text-[#093F69]">{exitLang}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-semibold ${
                        /meningkat|\+/i.test(out.languageDeltaLabel) ? 'text-[#15803D]' : 'text-[#475569]'
                      }`}
                    >
                      {out.languageDeltaLabel}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-[#1E293B]">Minat, Bakat &amp; Olahraga</td>
                  <td className="py-3 px-4 text-[#475569]">{entrySports}</td>
                  <td className="py-3 px-4 font-semibold text-[#093F69]">{exitSports}</td>
                  <td className="py-3 px-4 text-[#475569]">Terdokumentasi pada Database Alumni</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <p className="font-semibold text-[#093F69] flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-[#005F99]" /> Riwayat Asrama Terakhir
          </p>
          <p className="text-[#334155]">
            {out?.releasedDormitoryName || 'Ma’had Al-Jami’ah'}
            {out?.releasedFloorName ? ` · ${out.releasedFloorName}` : ''}
            {out?.releasedRoomNumber ? ` · Kamar ${out.releasedRoomNumber}` : ''}
          </p>
          <p className="text-[11px] text-[#64748B]">
            Penempatan kamar otomatis dilepas dan dicatat sebagai arsip database asrama.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <p className="font-semibold text-[#093F69] flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#1A9343]" /> Prestasi &amp; Catatan Pembinaan
          </p>
          <p className="text-[#334155] leading-relaxed">
            {out?.achievementsSummary || 'Tidak ada catatan prestasi tambahan.'}
          </p>
          {out?.reflectionNote && (
            <p className="text-[11px] text-[#64748B] italic">&ldquo;{out.reflectionNote}&rdquo;</p>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 flex flex-col justify-between">
          <div className="space-y-1.5">
            <p className="font-semibold text-[#093F69] flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-[#005F99]" /> Kartu Hasil Evaluasi Akhir
            </p>
            <p className="text-[#334155]">
              Lihat daftar nilai capaian komponen evaluasi akhir, status kelulusan, rata-rata nilai, predikat, serta pengajuan pengesahan dokumen resmi Ma’had{evaluationCount > 0 ? ` (${evaluationCount} arsip tersimpan)` : ''}.
            </p>
          </div>
          <Link
            to="/app/ujian-wisuda"
            className="inline-flex items-center justify-center px-3.5 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
          >
            Buka Kartu Hasil Evaluasi Akhir
          </Link>
        </div>
      </div>
    </div>
  );
}

function PendingVerificationNotice({
  submission,
  editable,
}: {
  submission: NonNullable<Student['graduationSubmission']>;
  editable: boolean;
}) {
  return (
    <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 flex items-start gap-3 text-xs text-[#093F69]">
      <Clock className="w-5 h-5 text-[#005F99] shrink-0 mt-0.5" />
      <div className="space-y-1 leading-relaxed">
        <p className="font-bold text-sm">Formulir Anda Sedang Menunggu Verifikasi Admin</p>
        <p>
          Dikirim {formatDateTimeWita(submission.submittedAt)}
          {submission.lastEditedAt ? ` · terakhir diubah ${formatDateTimeWita(submission.lastEditedAt)}` : ''}. Anda tetap
          berstatus <strong>mahasantri aktif</strong> sampai Admin / Super Admin menyetujui formulir ini.
        </p>
        <p className="text-[#475569]">
          {editable
            ? 'Masih ada yang perlu diperbaiki? Ubah isian di bawah lalu tekan "Simpan Perubahan Formulir".'
            : 'Akses formulir sedang dikunci Admin, jadi isian belum bisa diubah. Isian Anda tetap tersimpan untuk diverifikasi.'}
        </p>
      </div>
    </div>
  );
}

export default function GraduationAlumniPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();

  const myStudent = useMemo(() => {
    if (!dataset || !user) return null;
    return dataset.students.find((s) => s.id === user.studentId || s.userId === user.id) || null;
  }, [dataset, user]);

  const currentYear = String(new Date().getFullYear());
  const [form, setForm] = useState<{
    graduationYear: string;
    coachingDuration: CoachingDurationOption;
    exitQuranCategory: string;
    exitQuranCustom: string;
    exitHadithCategory: string;
    exitHadithCustom: string;
    exitForeignLanguages: string[];
    exitForeignLanguageCustom: string;
    exitSportsInterest: string;
    achievementsSummary: string;
    postGradPhone: string;
    postGradEmail: string;
    reflectionNote: string;
  }>(() => ({
    graduationYear: currentYear,
    coachingDuration: '1_TAHUN',
    exitQuranCategory: myStudent?.quranMemorizationCategory || '',
    exitQuranCustom: myStudent?.quranMemorizationCustom || '',
    exitHadithCategory: myStudent?.hadithMemorizationCategory || '',
    exitHadithCustom: myStudent?.hadithMemorizationCustom || '',
    exitForeignLanguages: myStudent?.foreignLanguages ? [...myStudent.foreignLanguages] : [],
    exitForeignLanguageCustom: myStudent?.foreignLanguageCustom || '',
    exitSportsInterest: myStudent?.sportsInterest || '',
    achievementsSummary: '',
    postGradPhone: myStudent?.phone || user?.phone || '',
    postGradEmail: myStudent?.email || user?.email || '',
    reflectionNote: '',
  }));

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Formulir yang sudah dikirim dan menunggu verifikasi: isian dimuat kembali agar bisa diubah.
  const pendingSubmission = myStudent && isGraduationPending(myStudent) ? myStudent.graduationSubmission : undefined;
  const loadedSubmissionRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingSubmission || loadedSubmissionRef.current === pendingSubmission.submittedAt) return;
    loadedSubmissionRef.current = pendingSubmission.submittedAt;
    setForm({
      graduationYear: pendingSubmission.graduationYear,
      coachingDuration: pendingSubmission.coachingDuration,
      exitQuranCategory: pendingSubmission.exitQuranCategory || '',
      exitQuranCustom: pendingSubmission.exitQuranCustom || '',
      exitHadithCategory: pendingSubmission.exitHadithCategory || '',
      exitHadithCustom: pendingSubmission.exitHadithCustom || '',
      exitForeignLanguages: [...(pendingSubmission.exitForeignLanguages || [])],
      exitForeignLanguageCustom: pendingSubmission.exitForeignLanguageCustom || '',
      exitSportsInterest: pendingSubmission.exitSportsInterest || '',
      achievementsSummary: pendingSubmission.achievementsSummary || '',
      postGradPhone: pendingSubmission.postGradPhone || '',
      postGradEmail: pendingSubmission.postGradEmail || '',
      reflectionNote: pendingSubmission.reflectionNote || '',
    });
  }, [pendingSubmission]);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={5} />;

  if (user.role === 'ALUMNI' || (myStudent && isAlumniStudent(myStudent))) {
    const evalCount = dataset.evaluationRecords.filter(
      (ev) => ev.studentId === myStudent?.id && ev.status === 'DIPUBLIKASIKAN'
    ).length;
    return <AlumniPortalView student={myStudent} user={user} evaluationCount={evalCount} />;
  }

  if (!myStudent) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-[#64748B]">
        Profil mahasantri tidak ditemukan.
      </div>
    );
  }

  const entryQuranFmt = formatQuranMemorization(
    myStudent.quranMemorizationCategory,
    myStudent.quranMemorizationCustom
  );
  const entryHadithFmt = formatHadithMemorization(
    myStudent.hadithMemorizationCategory,
    myStudent.hadithMemorizationCustom
  );
  const entryLangFmt = formatForeignLanguages(
    myStudent.foreignLanguages,
    myStudent.foreignLanguageCustom
  );

  // Jika akses BELUM dibuka oleh Admin / Super Admin
  if (!myStudent.graduationFormUnlocked) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Output Pembinaan &amp; Kelulusan Ma’had</h1>
          <p className="text-xs text-[#64748B]">
            Evaluasi capaian akhir masa pembinaan (1–2 tahun) dan peralihan status menjadi Alumni UPT. Ma’had Al-Jami’ah.
          </p>
        </div>

        {pendingSubmission && <PendingVerificationNotice submission={pendingSubmission} editable={false} />}

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-amber-700" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[#093F69]">Formulir Kelulusan Saat Ini Masih Terkunci</h2>
                <StatusText status="AKTIF" />
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Masa pembinaan di UPT. Ma’had Al-Jami’ah berlangsung paling cepat <strong>1 tahun</strong> dan paling lama <strong>2 tahun</strong>. Formulir Output Pembinaan &amp; Kelulusan hanya dapat diisi setelah <strong>Admin / Super Admin</strong> membuka akses untuk Anda pada masa akhir pembinaan, agar tidak memengaruhi akun aktif Anda selama masih menjadi mahasantri.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <p className="text-xs font-semibold text-[#093F69] mb-3 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-[#005F99]" />
              Rekam Kondisi Awal Masuk Anda (Akan Dibandingkan Saat Lulus)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-[#64748B]">Hafalan Al-Qur’an (Masuk)</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">{entryQuranFmt}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-[#64748B]">Hafalan Hadits (Masuk)</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">{entryHadithFmt}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-[#64748B]">Bahasa Asing (Masuk)</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">{entryLangFmt}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-[#64748B]">Minat &amp; Olahraga (Masuk)</p>
                <p className="font-semibold text-[#1E293B] mt-0.5">{myStudent.sportsInterest || '-'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Akses SUDAH DIBUKA oleh Admin / Super Admin -> Tampilkan Formulir Output Pembinaan
  const liveComparison = computeGraduationComparison(
    {
      quranCategory: myStudent.quranMemorizationCategory,
      quranCustom: myStudent.quranMemorizationCustom,
      hadithCategory: myStudent.hadithMemorizationCategory,
      hadithCustom: myStudent.hadithMemorizationCustom,
      foreignLanguages: myStudent.foreignLanguages,
      foreignLanguageCustom: myStudent.foreignLanguageCustom,
    },
    {
      quranCategory: form.exitQuranCategory,
      quranCustom: form.exitQuranCustom,
      hadithCategory: form.exitHadithCategory,
      hadithCustom: form.exitHadithCustom,
      foreignLanguages: form.exitForeignLanguages,
      foreignLanguageCustom: form.exitForeignLanguageCustom,
    }
  );

  function toggleExitLanguage(lang: string) {
    setForm((prev) => {
      const exists = prev.exitForeignLanguages.includes(lang);
      const next = exists
        ? prev.exitForeignLanguages.filter((l) => l !== lang)
        : [...prev.exitForeignLanguages, lang];
      return {
        ...prev,
        exitForeignLanguages: next,
        exitForeignLanguageCustom: next.includes('Lainnya') ? prev.exitForeignLanguageCustom : '',
      };
    });
  }

  function handleRequestConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!form.exitQuranCategory) {
      pushToast('error', 'Silakan pilih capaian Hafalan Al-Qur’an saat lulus.');
      return;
    }
    if (form.exitQuranCategory === 'Lainnya' && !form.exitQuranCustom.trim()) {
      pushToast('error', 'Mohon isi keterangan Hafalan Al-Qur’an pada kolom manual.');
      return;
    }
    if (!form.exitHadithCategory) {
      pushToast('error', 'Silakan pilih capaian Hafalan Hadits saat lulus.');
      return;
    }
    if (form.exitHadithCategory === 'Lainnya' && !form.exitHadithCustom.trim()) {
      pushToast('error', 'Mohon isi keterangan Hafalan Hadits pada kolom manual.');
      return;
    }
    if (form.exitForeignLanguages.includes('Lainnya') && !form.exitForeignLanguageCustom.trim()) {
      pushToast('error', 'Mohon isi penguasaan bahasa asing lainnya pada kolom manual.');
      return;
    }
    setConfirmOpen(true);
  }

  async function handleSubmitGraduation() {
    setSubmitting(true);
    try {
      const res = await apiFetch<{ student: Student; mode: 'CREATED' | 'UPDATED' }>('/api/student/graduation-output', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setConfirmOpen(false);
      await refreshState();
      pushToast(
        'success',
        res.mode === 'UPDATED'
          ? 'Perubahan formulir tersimpan. Formulir Anda tetap menunggu verifikasi Admin.'
          : 'Formulir terkirim dan sedang menunggu verifikasi Admin. Anda masih bisa mengubah isian selama menunggu.'
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengirim formulir kelulusan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Formulir Output Pembinaan &amp; Kelulusan Ma’had</h1>
          <p className="text-xs text-[#64748B]">
            Isi capaian akhir pembinaan Anda untuk mengukur peningkatan dari kondisi saat masuk hingga lulus dari Ma’had.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
          <CheckCircle2 className="w-4 h-4" /> Akses Dibuka oleh {myStudent.graduationFormUnlockedBy || 'Admin Ma’had'}
        </span>
      </div>

      {pendingSubmission && <PendingVerificationNotice submission={pendingSubmission} editable />}

      {/* Ringkasan Perbandingan Langsung */}
      <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 space-y-2.5 text-xs">
        <p className="font-semibold text-[#093F69] flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4 text-[#005F99]" />
          Pratinjau Perbandingan Output (Masuk → Lulus)
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-white border border-sky-100 rounded-lg p-3">
            <p className="text-[11px] text-[#64748B]">Hafalan Al-Qur’an</p>
            <p className="text-[#334155] mt-0.5">
              {entryQuranFmt} → <strong>{formatQuranMemorization(form.exitQuranCategory, form.exitQuranCustom)}</strong>
            </p>
            <p className={`text-[11px] font-semibold mt-1 ${liveComparison.quranDelta && liveComparison.quranDelta > 0 ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
              {form.exitQuranCategory ? liveComparison.quranDeltaLabel : 'Pilih capaian akhir'}
            </p>
          </div>
          <div className="bg-white border border-sky-100 rounded-lg p-3">
            <p className="text-[11px] text-[#64748B]">Hafalan Hadits</p>
            <p className="text-[#334155] mt-0.5">
              {entryHadithFmt} → <strong>{formatHadithMemorization(form.exitHadithCategory, form.exitHadithCustom)}</strong>
            </p>
            <p className={`text-[11px] font-semibold mt-1 ${liveComparison.hadithDelta && liveComparison.hadithDelta > 0 ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
              {form.exitHadithCategory ? liveComparison.hadithDeltaLabel : 'Pilih capaian akhir'}
            </p>
          </div>
          <div className="bg-white border border-sky-100 rounded-lg p-3">
            <p className="text-[11px] text-[#64748B]">Penguasaan Bahasa Asing</p>
            <p className="text-[#334155] mt-0.5">
              {entryLangFmt} → <strong>{formatForeignLanguages(form.exitForeignLanguages, form.exitForeignLanguageCustom)}</strong>
            </p>
            <p className={`text-[11px] font-semibold mt-1 ${liveComparison.languageDelta > 0 ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
              {liveComparison.languageDeltaLabel}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleRequestConfirm} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6 text-xs">
        {/* Bagian 1: Masa Pembinaan & Tahun Lulus */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-[#093F69] border-b border-slate-100 pb-2">
            1. Masa Pembinaan &amp; Kelulusan
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">
                Lama Masa Pembinaan di Ma’had <span className="text-red-600">*</span>
              </label>
              <select
                required
                value={form.coachingDuration}
                onChange={(e) => setForm({ ...form, coachingDuration: e.target.value as CoachingDurationOption })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {COACHING_DURATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">
                Tahun Lulus Ma’had <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                pattern="\d{4}"
                maxLength={4}
                value={form.graduationYear}
                onChange={(e) => setForm({ ...form, graduationYear: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                placeholder="Contoh: 2026"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>
        </div>

        {/* Bagian 2: Output Capaian Keagamaan & Bahasa */}
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-[#093F69] border-b border-slate-100 pb-2">
            2. Capaian Output Pembinaan Saat Lulus (Dibandingkan dengan Data Masuk)
          </h2>

          {/* Hafalan Al-Qur'an */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-[#093F69]">
                Hafalan Al-Qur’an Saat Lulus <span className="text-red-600">*</span>
              </label>
              <span className="text-[11px] text-[#64748B]">
                Data saat masuk: <strong className="text-[#1E293B]">{entryQuranFmt}</strong>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {QURAN_MEMORIZATION_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      exitQuranCategory: opt,
                      exitQuranCustom: opt === 'Lainnya' ? prev.exitQuranCustom : '',
                    }))
                  }
                  className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                    form.exitQuranCategory === opt
                      ? 'bg-[#005F99] text-white border-[#005F99]'
                      : 'bg-white text-[#334155] border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {form.exitQuranCategory === 'Lainnya' && (
              <input
                type="text"
                required
                value={form.exitQuranCustom}
                onChange={(e) => setForm({ ...form, exitQuranCustom: e.target.value })}
                placeholder="Contoh: 3 Juz (Juz 28–30) atau 22 Juz"
                className="w-full px-3 py-2 border border-[#0075BA] rounded-lg bg-white"
              />
            )}
          </div>

          {/* Hafalan Hadits */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-[#093F69]">
                Hafalan Hadits Saat Lulus <span className="text-red-600">*</span>
              </label>
              <span className="text-[11px] text-[#64748B]">
                Data saat masuk: <strong className="text-[#1E293B]">{entryHadithFmt}</strong>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {HADITH_MEMORIZATION_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      exitHadithCategory: opt,
                      exitHadithCustom: opt === 'Lainnya' ? prev.exitHadithCustom : '',
                    }))
                  }
                  className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                    form.exitHadithCategory === opt
                      ? 'bg-[#005F99] text-white border-[#005F99]'
                      : 'bg-white text-[#334155] border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {form.exitHadithCategory === 'Lainnya' && (
              <input
                type="text"
                required
                value={form.exitHadithCustom}
                onChange={(e) => setForm({ ...form, exitHadithCustom: e.target.value })}
                placeholder="Contoh: 40 Hadits Arba’in Nawawi"
                className="w-full px-3 py-2 border border-[#0075BA] rounded-lg bg-white"
              />
            )}
          </div>

          {/* Bahasa Asing */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-[#093F69]">
                Penguasaan Bahasa Asing Saat Lulus
              </label>
              <span className="text-[11px] text-[#64748B]">
                Data saat masuk: <strong className="text-[#1E293B]">{entryLangFmt}</strong>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {FOREIGN_LANGUAGE_OPTIONS.map((lang) => {
                const active = form.exitForeignLanguages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleExitLanguage(lang)}
                    className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                      active
                        ? 'bg-[#005F99] text-white border-[#005F99]'
                        : 'bg-white text-[#334155] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {active ? '✓ ' : ''}
                    {lang}
                  </button>
                );
              })}
            </div>
            {form.exitForeignLanguages.includes('Lainnya') && (
              <input
                type="text"
                required
                value={form.exitForeignLanguageCustom}
                onChange={(e) => setForm({ ...form, exitForeignLanguageCustom: e.target.value })}
                placeholder="Sebutkan bahasa asing lain yang dikuasai (contoh: Bahasa Jepang)"
                className="w-full px-3 py-2 border border-[#0075BA] rounded-lg bg-white"
              />
            )}
          </div>

          {/* Minat, Bakat & Olahraga */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">
                Perkembangan Minat, Bakat &amp; Olahraga Selama di Ma’had
              </label>
              <p className="text-[11px] text-[#64748B] mb-1">
                Data saat masuk: {myStudent.sportsInterest || '-'}
              </p>
              <input
                type="text"
                value={form.exitSportsInterest}
                onChange={(e) => setForm({ ...form, exitSportsInterest: e.target.value })}
                placeholder="Contoh: Muhadhoroh, Kaligrafi, Tilawah, Bulu Tangkis"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">
                Prestasi / Capaian Khusus Selama Pembinaan (Opsional)
              </label>
              <p className="text-[11px] text-[#64748B] mb-1">
                Juara lomba, sertifikat tahfidz, pengurus kegiatan, dll.
              </p>
              <input
                type="text"
                value={form.achievementsSummary}
                onChange={(e) => setForm({ ...form, achievementsSummary: e.target.value })}
                placeholder="Contoh: Juara 1 MTQ Cabang Tahfidz 30 Juz Tingkat Kampus"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Bagian 3: Kontak Alumni & Refleksi */}
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-[#093F69] border-b border-slate-100 pb-2">
            3. Kontak Database Alumni &amp; Refleksi Pembinaan
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">Nomor HP / WhatsApp Aktif Pasca-Lulus</label>
              <input
                type="tel"
                value={form.postGradPhone}
                onChange={(e) => setForm({ ...form, postGradPhone: e.target.value })}
                placeholder="08xxxxxxxxxx"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#1E293B] mb-1">Email Aktif Pasca-Lulus</label>
              <input
                type="email"
                value={form.postGradEmail}
                onChange={(e) => setForm({ ...form, postGradEmail: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#1E293B] mb-1">Kesan, Pesan &amp; Refleksi Pembinaan di Ma’had</label>
            <textarea
              rows={3}
              value={form.reflectionNote}
              onChange={(e) => setForm({ ...form, reflectionNote: e.target.value })}
              placeholder="Tuliskan kesan atau masukan singkat selama menjalani masa pembinaan di UPT. Ma’had Al-Jami’ah..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-[11px] text-amber-950 leading-relaxed">
          <strong>Perhatian:</strong> Setelah dikirim, formulir ini akan <strong>diverifikasi oleh Admin / Super Admin</strong>. Selama menunggu, Anda tetap mahasantri aktif dan masih bisa mengubah isian. Setelah disetujui, akun Anda berubah menjadi <strong>Akun Alumni</strong>, kamar asrama dilepas dari hunian aktif, dan aktivitas kemahasantrian (presensi QR, perizinan, dll.) ditutup.
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700 disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {pendingSubmission ? 'Simpan Perubahan Formulir' : 'Kirim Formulir untuk Diverifikasi Admin'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        title={pendingSubmission ? 'Simpan Perubahan Formulir?' : 'Kirim Formulir untuk Diverifikasi?'}
        message={`Anda akan mencatat kelulusan tahun ${form.graduationYear} (${formatCoachingDuration(form.coachingDuration)}) dengan capaian Al-Qur’an "${formatQuranMemorization(form.exitQuranCategory, form.exitQuranCustom)}". Formulir akan diverifikasi Admin; akun Anda baru berubah menjadi Alumni setelah disetujui. Lanjutkan?`}
        confirmLabel={submitting ? 'Memproses...' : pendingSubmission ? 'Ya, Simpan' : 'Ya, Kirim'}
        onConfirm={() => void handleSubmitGraduation()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
