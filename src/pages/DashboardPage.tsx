import React, { useMemo, useState } from 'react';
import { ReligiousSummaryPanel } from '../components/ReligiousSummaryPanel';
import { countAttendances } from '../lib/attendanceStats';
import { getAttendanceBasisActivitiesForStudent } from '../lib/studentCoachingHelpers';
import { AlumniPortalView } from './GraduationAlumniPage';
import { Link } from 'react-router-dom';

/** Pengganti grafik saat belum ada data untuk ditampilkan. */
function ChartEmptyState({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="h-full w-full flex flex-col items-center justify-center text-center gap-2 px-4">
      <CalendarDays className="w-7 h-7 text-[#0075BA]" aria-hidden="true" />
      <p className="font-display text-sm font-semibold text-[#093F69]">{title}</p>
      <p className="text-xs text-[#64748B] max-w-xs">{hint}</p>
      <Link to="/app/kegiatan" className="mt-1 px-3 py-1.5 text-xs font-semibold text-[#005F99] border border-[#005F99]/40 rounded-lg hover:bg-slate-50">
        Lihat jadwal kegiatan
      </Link>
    </div>
  );
}
import {
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Info,
  QrCode,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSimahad } from '../context/SimahadContext';
import { LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { AboutApplicationContent, ApplicationGuideContent } from '../components/GuideAndAboutSection';
import { getDefaultRoleGuideId } from '../lib/guideContent';
import { computeAutomaticAcademicTerm } from '../lib/landingShowcase';
import { formatDateWita } from '../lib/domainLogic';

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
      <p className="text-xs font-medium text-[#64748B]">{label}</p>
      <p className="text-2xl font-bold text-[#093F69] tabular-nums">{value}</p>
      <p className="text-xs text-[#64748B] truncate">{sub}</p>
    </div>
  );
}

export default function DashboardPage() {
  const { user, dataset, loading } = useSimahad();
  const [infoModal, setInfoModal] = useState<'GUIDE' | 'ABOUT' | null>(null);

  const metrics = useMemo(() => {
    if (!dataset) return null;
    const activeStudents = dataset.students.filter((s) => s.coachingStatus === 'AKTIF');
    const putraCount = activeStudents.filter((s) => s.gender === 'PUTRA').length;
    const putriCount = activeStudents.filter((s) => s.gender === 'PUTRI').length;
    const mentorCount = dataset.users.filter((u) => u.role === 'PENGASUH' && u.status === 'ACTIVE').length;
    const mudabbirCount = dataset.users.filter((u) => u.role === 'MUDABBIR' && u.status === 'ACTIVE').length;

    const totalCapacity = dataset.rooms.reduce((a, r) => a + r.capacity, 0);
    const totalOccupied = dataset.rooms.reduce((a, r) => a + r.occupiedCount, 0);
    const availableRooms = dataset.rooms.filter((r) => r.status === 'AKTIF' && r.occupiedCount < r.capacity).length;
    const occupancyRate = totalCapacity > 0 ? Math.round((totalOccupied / totalCapacity) * 1000) / 10 : 0;

    // Rekap seluruh periode (server hanya mengirim daftar presensi periode aktif).
    const attAll = dataset.attendanceStats?.all ?? countAttendances(dataset.attendances);
    const hadirCount = attAll.HADIR;
    const terlambatCount = attAll.TERLAMBAT;
    const izinCount = attAll.IZIN;
    const sakitCount = attAll.SAKIT;
    const alpaCount = attAll.ALPA;
    const totalAtt = attAll.total;
    const attendanceRate = totalAtt > 0 ? Math.round(((hadirCount + terlambatCount) / totalAtt) * 1000) / 10 : 0;

    const pendingPermissions = dataset.permissionRequests.filter((p) =>
      ['DIAJUKAN', 'MENUNGGU_VERIFIKASI', 'MENUNGGU_PERSETUJUAN'].includes(p.status)
    ).length;
    const ongoingActivities = dataset.activities.filter((a) => a.status === 'BERLANGSUNG').length;

    const floorOccupancyData = dataset.floors.map((fl) => {
      const flRooms = dataset.rooms.filter((r) => r.floorId === fl.id);
      const cap = flRooms.reduce((a, r) => a + r.capacity, 0);
      const occ = flRooms.reduce((a, r) => a + r.occupiedCount, 0);
      const occPct = cap > 0 ? Math.round((occ / cap) * 100) : 0;
      const flAtt = dataset.attendanceStats?.byFloor[fl.id] ?? countAttendances(dataset.attendances.filter((a) => a.floorId === fl.id));
      const flPresent = flAtt.HADIR + flAtt.TERLAMBAT;
      const attPct = flAtt.total > 0 ? Math.round((flPresent / flAtt.total) * 100) : 0;
      return {
        name: fl.name.replace('Lantai ', 'Lt.'),
        Hunian: occPct,
        Kehadiran: attPct,
      };
    });

    const attendancePie = [
      { name: 'Hadir', value: hadirCount, color: '#0075BA' },
      { name: 'Terlambat', value: terlambatCount, color: '#EDC72A' },
      { name: 'Izin', value: izinCount, color: '#0284C7' },
      { name: 'Sakit', value: sakitCount, color: '#64748B' },
      { name: 'Alpa', value: alpaCount, color: '#DC2626' },
    ].filter((d) => d.value > 0);

    return {
      activeCount: activeStudents.length,
      putraCount,
      putriCount,
      mentorCount,
      mudabbirCount,
      totalCapacity,
      totalOccupied,
      availableRooms,
      occupancyRate,
      attendanceRate,
      pendingPermissions,
      ongoingActivities,
      floorOccupancyData,
      attendancePie,
      totalAtt,
    };
  }, [dataset]);

  if (loading || !dataset || !user || !metrics) {
    return <LoadingSkeleton rows={6} />;
  }

  const inst = dataset.institution;

  const infoQuickBar = (
    <>
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#093F69]">Pusat Informasi &amp; Bantuan SIMA’HAD</p>
          <p className="text-xs text-[#64748B]">
            Baca panduan lengkap penggunaan setiap fitur sesuai peran atau lihat informasi tentang aplikasi dan tim pengembang.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setInfoModal('GUIDE')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-[#005F99] hover:text-white transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4" />
            <span>Panduan Penggunaan</span>
          </button>
          <button
            type="button"
            onClick={() => setInfoModal('ABOUT')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#1E293B] bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Info className="w-4 h-4 text-[#0075BA]" />
            <span>Tentang Aplikasi</span>
          </button>
        </div>
      </div>

      <Modal
        open={infoModal === 'GUIDE'}
        onClose={() => setInfoModal(null)}
        title="Panduan Penggunaan Aplikasi SIMA’HAD"
        subtitle="Petunjuk langkah demi langkah berdasarkan peran pengguna"
        maxWidth="max-w-5xl"
      >
        <ApplicationGuideContent compact defaultRoleId={getDefaultRoleGuideId(user.role)} />
      </Modal>

      <Modal
        open={infoModal === 'ABOUT'}
        onClose={() => setInfoModal(null)}
        title="Tentang Aplikasi & Tim Pengembang"
        subtitle="Profil sistem dan tim penyusun SIMA’HAD UPT. Ma’had Al-Jami’ah UIN Kendari"
        maxWidth="max-w-5xl"
      >
        <AboutApplicationContent
          appName={inst.appName}
          fullName={inst.fullName}
          unitName={inst.unitName}
          parentInstitution={inst.parentInstitution}
          website={inst.website || 'mahad.uinkendari.ac.id'}
          activeCoachingYear={computeAutomaticAcademicTerm().coachingYear}
        />
      </Modal>
    </>
  );

  // =========================================================================
  // ALUMNI READ-ONLY PORTAL
  // =========================================================================
  if (user.role === 'ALUMNI') {
    const me = dataset.students.find((s) => s.id === user.studentId || s.userId === user.id) ?? null;
    const evalCount = dataset.evaluationRecords.filter(
      (ev) => ev.studentId === me?.id && ev.status === 'DIPUBLIKASIKAN'
    ).length;
    return <AlumniPortalView student={me} user={user} evaluationCount={evalCount} />;
  }

  // =========================================================================
  // MAHASANTRI MOBILE-OPTIMIZED PERSONAL DASHBOARD
  // =========================================================================
  if (user.role === 'MAHASANTRI') {
    const me = dataset.students.find((s) => s.id === user.studentId || s.userId === user.id) ?? dataset.students[0];
    const dorm = dataset.dormitories.find((d) => d.id === me?.dormitoryId);
    const room = dataset.rooms.find((r) => r.id === me?.roomId);
    const fac = dataset.faculties.find((f) => f.id === me?.facultyId);
    const prodi = dataset.studyPrograms.find((p) => p.id === me?.studyProgramId);
    const myExamScore = (dataset.finalExamScores ?? []).find((e) => e.studentId === me?.id);
    const openSessions = dataset.attendanceSessions.filter((s) => s.status === 'OPEN');
    const mahasantriActivities = getAttendanceBasisActivitiesForStudent(dataset.activities, me).slice(0, 4);

    return (
      <div className="space-y-6">
        {/* Personal Greeting Header */}
        <div className="bg-gradient-to-r from-[#093F69] via-[#055A92] to-[#0075BA] text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#EDC72A]">Assalamu’alaikum Warahmatullahi Wabarakatuh</p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{me?.fullName || user.fullName}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-200">
              <span className="font-mono tabular-nums">NIM {me?.nim || user.nim}</span>
              <span aria-hidden="true">·</span>
              <span>{fac?.code} / {prodi?.name}</span>
              <span aria-hidden="true">·</span>
              <span>{dorm?.name} · Kamar {room?.roomNumber}</span>
            </div>
          </div>
          <Link
            to="/app/presensi"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#EDC72A] text-[#093F69] rounded-lg hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            <QrCode className="w-4 h-4" />
            Pindai QR Presensi
          </Link>
        </div>

        {me?.graduationFormUnlocked && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 text-xs">
              <p className="font-bold text-[#15803D]">
                Formulir Output Pembinaan &amp; Kelulusan Ma’had Telah Dibuka oleh Admin
              </p>
              <p className="text-[#334155]">
                Silakan isi capaian akhir pembinaan Anda untuk mencatat peningkatan dari awal masuk hingga lulus dan beralih status ke Akun Alumni Ma’had.
              </p>
            </div>
            <Link
              to="/app/kelulusan"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700 whitespace-nowrap text-center shrink-0"
            >
              Isi Formulir Kelulusan
            </Link>
          </div>
        )}

        {/* Personal KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Kehadiran Pribadi" value={`${metrics.attendanceRate}%`} sub={`${metrics.totalAtt} catatan sesi`} />
          <StatCard label="Status Pembinaan" value={me?.coachingStatus || 'AKTIF'} sub={me?.kipStatus === 'AKTIF_KIP' ? 'Penerima KIP Kuliah' : 'Reguler'} />
          <StatCard label="Pengajuan Izin" value={dataset.permissionRequests.length} sub={`${metrics.pendingPermissions} menunggu proses`} />
          <StatCard
            label="Rata-Rata Ujian Akhir"
            value={myExamScore?.averageScore !== null && myExamScore?.averageScore !== undefined ? myExamScore.averageScore : '-'}
            sub={myExamScore?.predicate || 'Belum dinilai'}
          />
        </div>

        {openSessions.length > 0 && (
          <div className="bg-white border border-[#0075BA]/40 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#0075BA]">Sesi Presensi Sedang Dibuka di Lantai Anda</p>
              <p className="text-sm font-semibold text-[#1E293B]">{openSessions[0].activityTitle}</p>
              <p className="text-xs text-[#64748B]">
                Dibuka oleh {openSessions[0].openedByName} · {openSessions[0].scopeFloorName}
              </p>
            </div>
            <Link
              to="/app/presensi"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap text-center"
            >
              Buka Pemindai QR
            </Link>
          </div>
        )}

        {me && <ReligiousSummaryPanel dataset={dataset} studentId={me.id} />}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Today's Schedule */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1E293B]">Jadwal Pembinaan &amp; Dasar Presensi</h2>
              <Link to="/app/kegiatan" className="text-xs font-medium text-[#0075BA] hover:underline">
                Lihat semua
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {mahasantriActivities.length === 0 ? (
                <p className="py-4 text-xs text-[#64748B]">Belum ada jadwal pembinaan aktif untuk asrama Anda.</p>
              ) : (
                mahasantriActivities.map((act) => (
                  <div key={act.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1E293B] truncate">{act.title}</p>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        {act.date} · {act.startTime}–{act.endTime} WITA · {act.location}
                      </p>
                    </div>
                    <StatusText status={act.status} />
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Latest Announcements */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1E293B]">Pengumuman Terbaru</h2>
              <Link to="/app/pengumuman" className="text-xs font-medium text-[#0075BA] hover:underline">
                Selengkapnya
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {dataset.announcements.slice(0, 3).map((ann) => (
                <div key={ann.id} className="py-3 space-y-1">
                  <p className="text-xs text-[#64748B]">
                    {ann.category} · {formatDateWita(ann.createdAt)}
                  </p>
                  <p className="text-sm font-medium text-[#1E293B]">{ann.title}</p>
                  <p className="text-xs text-[#64748B] line-clamp-2">{ann.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {infoQuickBar}
      </div>
    );
  }

  // =========================================================================
  // STAFF / EXECUTIVE / ADMIN / PENGASUH / MUDABBIR DASHBOARD
  // =========================================================================
  const roleSubtitle: Record<string, string> = {
    SUPER_ADMIN: 'Pusat Kendali Sistem, RBAC, dan Konfigurasi Kelembagaan UPT. Ma’had Al-Jami’ah',
    ADMIN_OPERATOR: 'Ringkasan Operasional Administrasi, Asrama, Presensi, dan Pembinaan Mahasantri',
    PIMPINAN: 'Executive Information System — Pemantauan Capaian Program & Pengambilan Keputusan Pimpinan',
    PENGASUH: 'Dashboard Wilayah Pengasuhan (Musyrif / Musyrifah) dan Monitoring Mahasantri Binaan',
    MUDABBIR: 'Dashboard Pendampingan Lantai Binaan, Presensi QR Dinamis, dan Jurnal Harian',
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#0075BA]">{user.roleLabel}</p>
          <h1 className="text-2xl font-bold text-[#093F69] tracking-tight">
            {user.role === 'PIMPINAN' ? 'Executive Dashboard Pimpinan Ma’had' : 'Ringkasan Pembinaan & Keasramaan'}
          </h1>
          <p className="text-sm text-[#64748B]">{roleSubtitle[user.role]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {(user.role === 'MUDABBIR' || user.role === 'PENGASUH' || user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR') && (
            <Link
              to="/app/presensi"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] transition-colors whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" />
              Kelola Presensi QR
            </Link>
          )}
          {user.role === 'PIMPINAN' && (
            <Link
              to="/app/laporan"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] transition-colors whitespace-nowrap"
            >
              <ClipboardCheck className="w-4 h-4" />
              Unduh Laporan Pimpinan
            </Link>
          )}
        </div>
      </div>

      {/* KPI Strip — 100% Computed from Live Dataset */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Mahasantri Aktif (Cakupan Anda)"
          value={metrics.activeCount}
          sub={`Putra ${metrics.putraCount} · Putri ${metrics.putriCount}`}
        />
        <StatCard
          label="Tingkat Hunian Asrama"
          value={`${metrics.occupancyRate}%`}
          sub={`${metrics.totalOccupied}/${metrics.totalCapacity} tempat · ${metrics.availableRooms} kamar tersedia`}
        />
        <StatCard
          label="Persentase Kehadiran"
          value={`${metrics.attendanceRate}%`}
          sub={`Dari ${metrics.totalAtt} rekaman presensi`}
        />
        <StatCard
          label="Perizinan & Kegiatan Aktif"
          value={metrics.pendingPermissions}
          sub={`Izin diproses · ${metrics.ongoingActivities} kegiatan berlangsung`}
        />
      </div>

      {/* Secondary Institutional KPIs for Admin & Pimpinan */}
      {(user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR' || user.role === 'PIMPINAN') && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#64748B]">Pengasuh (Musyrif/ah)</p>
              <p className="text-lg font-bold text-[#1E293B] tabular-nums">{metrics.mentorCount}</p>
            </div>
            <UserCheck className="w-5 h-5 text-[#0075BA]" />
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#64748B]">Mudabbir / Mudabbirah</p>
              <p className="text-lg font-bold text-[#1E293B] tabular-nums">{metrics.mudabbirCount}</p>
            </div>
            <Users className="w-5 h-5 text-[#0075BA]" />
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[#64748B]">Gedung Asrama</p>
              <p className="text-lg font-bold text-[#1E293B] tabular-nums">{dataset.dormitories.length}</p>
            </div>
            <Building2 className="w-5 h-5 text-[#0075BA]" />
          </div>
          <Link
            to="/app/ujian-wisuda"
            className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex items-center justify-between hover:border-[#0075BA]/50 transition-colors"
          >
            <div>
              <p className="text-xs text-[#64748B]">Lulus Ujian Akhir</p>
              <p className="text-lg font-bold text-[#1E293B] tabular-nums">
                {(dataset.finalExamScores ?? []).filter((e) => e.passedAll).length}
              </p>
            </div>
            <Award className="w-5 h-5 text-[#B48907]" />
          </Link>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1E293B]">Hunian &amp; Persentase Kehadiran per Lantai</h2>
              <p className="text-xs text-[#64748B]">Perbandingan persentase hunian kamar dan tingkat kehadiran aktual (%)</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#64748B] shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#005F99]" aria-hidden="true" />
                Kehadiran (%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#EDC72A]" aria-hidden="true" />
                Hunian (%)
              </span>
            </div>
          </div>
          <div className="h-64 w-full">
            {metrics.floorOccupancyData.every((d) => !d.Kehadiran && !d.Hunian) ? (
              <ChartEmptyState title="Belum ada data hunian dan kehadiran" hint="Grafik muncul setelah mahasantri menempati kamar dan kegiatan pertama diabsen." />
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.floorOccupancyData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(value) => `${value ?? 0}%`} />
                <Bar dataKey="Kehadiran" name="Kehadiran" fill="#005F99" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Hunian" name="Hunian" fill="#EDC72A" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#1E293B]">Distribusi Status Presensi</h2>
            <p className="text-xs text-[#64748B]">Rekap aktual seluruh sesi tercatat</p>
          </div>
          <div className="h-48 w-full">
            {metrics.attendancePie.every((item) => !item.value) ? (
              <ChartEmptyState title="Belum ada presensi tercatat" hint="Rekap muncul setelah kegiatan pertama diabsen." />
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={metrics.attendancePie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={74}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {metrics.attendancePie.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            )}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-2 border-t border-slate-100 tabular-nums">
            {metrics.attendancePie.map((item) => (
              <div key={item.name} className="flex items-center justify-between">
                <span className="text-[#64748B]">{item.name}</span>
                <span className="font-semibold text-[#1E293B]">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Action Queues Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Permissions */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1E293B]">Antrean Perizinan Mahasantri</h2>
            <Link to="/app/persuratan?tab=perizinan" className="text-xs font-medium text-[#0075BA] hover:underline">
              Proses izin
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {dataset.permissionRequests.slice(0, 4).map((p) => (
              <div key={p.id} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1E293B] truncate">
                    {p.studentName} <span className="text-xs font-mono text-[#64748B]">({p.nim})</span>
                  </p>
                  <p className="text-xs text-[#64748B] truncate">
                    {p.type} · {p.destination}
                  </p>
                </div>
                <StatusText status={p.status} />
              </div>
            ))}
          </div>
        </div>

        {/* Ongoing / Upcoming Activities */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1E293B]">Agenda Kegiatan Pembinaan</h2>
            <Link to="/app/kegiatan" className="text-xs font-medium text-[#0075BA] hover:underline">
              Kalender kegiatan
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {dataset.activities.slice(0, 4).map((act) => (
              <div key={act.id} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1E293B] truncate">{act.title}</p>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    <CalendarDays className="w-3.5 h-3.5 inline mr-1 text-slate-400" />
                    {act.date} · {act.startTime}–{act.endTime} WITA · {act.location}
                  </p>
                </div>
                <StatusText status={act.status} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Verification Check for Pimpinan / Pengasuh */}
      {(user.role === 'PIMPINAN' || user.role === 'PENGASUH') && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#0075BA] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#1E293B]">
                Integritas Data &amp; Audit Trail Terjaga
              </p>
              <p className="text-xs text-[#64748B]">
                Seluruh keputusan persetujuan perizinan, verifikasi jurnal, finalisasi evaluasi, dan disposisi surat tercatat secara permanen pada jejak audit lembaga.
              </p>
            </div>
          </div>
          <Link
            to="/app/ujian-wisuda"
            className="px-4 py-2 text-xs font-semibold text-[#005F99] border border-[#005F99]/30 rounded-lg hover:bg-[#005F99] hover:text-white transition-colors whitespace-nowrap"
          >
            Tinjau Ujian Akhir &amp; Wisuda
          </Link>
        </div>
      )}

      {infoQuickBar}
    </div>
  );
}
