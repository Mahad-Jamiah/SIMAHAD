import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import QRCode from 'qrcode';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  Plus,
  QrCode as QrIcon,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { ConfirmDialog, LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { formatDateTimeWita, formatYmdWita, formatClockRange } from '../lib/domainLogic';
import { getAttendanceBasisActivitiesForStudent } from '../lib/studentCoachingHelpers';
import { findOngoingActivityWindow, witaDateYmd } from '../lib/activityWindow';
import { activityRequiresCheckIn, findCheckIn } from '../lib/mudabbirCheckIn';
import MudabbirCheckInPanel from '../components/MudabbirCheckInPanel';
import { PRESENSI_DIALEK, scanErrorMessage } from '../lib/presensiDialek';
import { getSessionClosedAtMs, MANUAL_EXCUSE_GRACE_MS } from '../lib/attendanceReconcile';
import { createNativeQrDetector, startNativeQrScanner, type NativeQrScannerHandle } from '../lib/nativeQrScanner';

/** Menerjemahkan kegagalan aktivasi kamera menjadi alasan yang jelas bagi mahasantri */
function describeCameraError(err: unknown): string {
  const fallbackHint = 'Gunakan kolom kode cadangan di bawah sementara waktu.';
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return `Kamera hanya dapat digunakan bila SIMA’HAD dibuka melalui alamat https://. ${fallbackHint}`;
  }
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return `Browser ini tidak mendukung akses kamera. Buka SIMA’HAD langsung di Google Chrome atau Safari terbaru (bukan dari dalam aplikasi lain seperti WhatsApp). ${fallbackHint}`;
  }
  const text = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  if (/NotAllowed|Permission|denied|SecurityError/i.test(text)) {
    return `${PRESENSI_DIALEK.kameraBelumAktif} (Buka pengaturan situs lewat ikon gembok di bilah alamat.)`;
  }
  if (/NotFound|Overconstrained|not found|no camera|DevicesNotFound/i.test(text)) {
    return `Kamera tidak ditemukan pada perangkat ini. ${fallbackHint}`;
  }
  if (/NotReadable|TrackStart|Could not start|in use/i.test(text)) {
    return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi lain yang memakai kamera, lalu coba lagi.';
  }
  const detail = text.trim().slice(0, 120);
  return `Kamera tidak dapat diaktifkan${detail ? ` (${detail})` : ''}. ${fallbackHint}`;
}

function QrCanvas({ value }: { value: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) return;
    // QR dibuat mudah dibaca kamera HP dari layar: hitam murni di atas putih,
    // koreksi kesalahan rendah (kotak lebih renggang), zona tepi standar 4 kotak,
    // dan digambar beresolusi tinggi lalu diperkecil oleh CSS agar tetap tajam.
    QRCode.toCanvas(canvas, value, {
      width: 680,
      margin: 4,
      errorCorrectionLevel: 'L',
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then(() => {
        canvas.style.width = '100%';
        canvas.style.height = 'auto';
      })
      .catch(() => {});
  }, [value]);
  return (
    <div className="w-full max-w-[340px] mx-auto">
      <canvas ref={canvasRef} className="block w-full h-auto rounded-lg border border-slate-200 bg-white" />
    </div>
  );
}

export default function QrAttendancePage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();

  const isMahasantri = user?.role === 'MAHASANTRI';
  const isPimpinan = user?.role === 'PIMPINAN';
  const isPengasuh = user?.role === 'PENGASUH';
  const canOpenSession = ['PENGASUH', 'MUDABBIR'].includes(user?.role || '');
  const canApproveCorrection = user?.role === 'PENGASUH';
  const isMudabbir = user?.role === 'MUDABBIR';

  const [tab, setTab] = useState<'LIVE' | 'RIWAYAT' | 'KOREKSI'>('LIVE');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Open new session modal
  const [openModal, setOpenModal] = useState(false);
  const [newSessionForm, setNewSessionForm] = useState({ activityId: '', scopeFloorId: '' });

  // Manual fallback attendance modal
  const [manualModal, setManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({ studentId: '', status: 'HADIR', note: '' });

  // Correction modal
  const [corrModal, setCorrModal] = useState(false);
  const [corrForm, setCorrForm] = useState({ attendanceId: '', newStatus: 'HADIR', reason: '' });
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('ALL');

  // Pengajuan izin/sakit manual Mudabbir (disetujui Musyrif/Musyrifah)
  const [excuseModal, setExcuseModal] = useState(false);
  const [excuseForm, setExcuseForm] = useState({ sessionId: '', studentId: '', status: 'IZIN', reason: '' });

  // Close session confirm dialog
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);

  // Mahasantri camera / token scan state
  const [scanToken, setScanToken] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [scanResult, setScanResult] = useState<{ ok: boolean; message: string } | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const nativeScannerRef = useRef<NativeQrScannerHandle | null>(null);
  const scannerBusyRef = useRef(false);

  async function safeStopScanner() {
    const nativeScanner = nativeScannerRef.current;
    nativeScannerRef.current = null;
    nativeScanner?.stop();
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (!scanner) return;
    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
    } catch {
      // Ignore if scanner was already stopped or never started
    }
    try {
      scanner.clear();
    } catch {
      // Ignore DOM cleanup errors if container already unmounted
    }
  }

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (tab !== 'LIVE' && cameraActive) {
      void safeStopScanner().finally(() => setCameraActive(false));
    }
  }, [tab, cameraActive]);

  useEffect(() => {
    return () => {
      void safeStopScanner();
    };
  }, []);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  if (isPimpinan) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-3">
        <h1 className="text-lg font-bold text-[#093F69]">Fitur QR Presensi Tidak Tersedia untuk Akun Pimpinan</h1>
        <p className="text-xs text-[#64748B] leading-relaxed">
          Penyediaan QR Presensi dikelola oleh <strong>Mudabbir/Mudabbirah</strong> (khusus lantai binaan) serta{' '}
          <strong>Musyrif/Musyrifah &amp; Pengasuh</strong> (tersedia untuk seluruh mahasantri). Pimpinan dapat memantau rekapitulasi kehadiran melalui menu <strong>Dashboard</strong> dan <strong>Monitoring &amp; Laporan</strong>.
        </p>
      </div>
    );
  }

  const openSessions = dataset.attendanceSessions.filter((s) => s.status === 'OPEN');
  const myStudent = isMahasantri
    ? dataset.students.find((s) => s.id === user.studentId || s.userId === user.id) ?? dataset.students[0]
    : null;
  const basisActivities = isMahasantri ? getAttendanceBasisActivitiesForStudent(dataset.activities, myStudent) : [];
  const activeSession =
    openSessions.find((s) => s.id === selectedSessionId) || openSessions[0] || dataset.attendanceSessions[0];

  const remainingSec = activeSession
    ? Math.max(0, Math.floor((Date.parse(activeSession.tokenExpiresAt) - nowMs) / 1000))
    : 0;
  const countdownText = `${String(Math.floor(remainingSec / 60)).padStart(2, '0')}:${String(remainingSec % 60).padStart(2, '0')}`;

  // Mudabbir/ah dapat menampilkan QR sesi seluruh asrama, tetapi hanya mengelola sesi lantai binaannya sendiri
  const canManageActiveSession =
    canOpenSession &&
    Boolean(activeSession) &&
    (isPengasuh ||
      (activeSession!.scopeFloorId !== 'ALL' && activeSession!.scopeFloorId === user.scopeFloorId));

  const eligibleFloorsForUser = dataset.floors.filter((f) => {
    if (user.role === 'MUDABBIR') return f.id === user.scopeFloorId;
    if (user.role === 'PENGASUH') return true;
    return false;
  });

  const sessionAttendances = activeSession
    ? dataset.attendances.filter((a) => a.sessionId === activeSession.id)
    : [];

  // Hanya kegiatan yang sedang berlangsung (jam mulai s.d. jam selesai) yang dapat diterbitkan QR-nya
  const ongoingActivities = dataset.activities
    .map((a) => ({ activity: a, window: findOngoingActivityWindow(a, nowMs) }))
    .filter((x): x is { activity: typeof x.activity; window: { startMs: number; endMs: number } } => x.window !== null);

  /** Mudabbir wajib ceklok di lokasi kegiatan (bila kegiatan punya titik ceklok) sebelum menerbitkan QR. */
  function mudabbirMissingCheckIn(activityId: string): boolean {
    if (!isMudabbir) return false;
    const entry = ongoingActivities.find((x) => x.activity.id === activityId);
    if (!entry || !activityRequiresCheckIn(entry.activity)) return false;
    return !findCheckIn(dataset?.mudabbirCheckIns ?? [], user?.id ?? '', activityId, witaDateYmd(entry.window.startMs));
  }
  const selectedOpenActivityId = newSessionForm.activityId || ongoingActivities[0]?.activity.id || '';
  const openNeedsCheckIn = mudabbirMissingCheckIn(selectedOpenActivityId);

  async function handleOpenSession(e: React.FormEvent) {
    e.preventDefault();
    const activityId = newSessionForm.activityId || ongoingActivities[0]?.activity.id;
    if (!activityId) {
      pushToast('error', 'Tidak ada kegiatan yang sedang berlangsung. QR hanya dapat diterbitkan selama jam kegiatan.');
      return;
    }
    try {
      const res = await apiFetch<{ session: { id: string } }>('/api/qr/sessions', {
        method: 'POST',
        body: JSON.stringify({
          activityId,
          scopeFloorId: newSessionForm.scopeFloorId || (isPengasuh ? 'ALL' : eligibleFloorsForUser[0]?.id),
        }),
      });
      await refreshState();
      setSelectedSessionId(res.session.id);
      setOpenModal(false);
      pushToast('success', 'QR presensi diterbitkan dan berlaku hingga jam selesai kegiatan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membuka sesi QR.');
    }
  }

  async function handleRotateQr() {
    if (!activeSession) return;
    try {
      await apiFetch('/api/qr/rotate', {
        method: 'POST',
        body: JSON.stringify({ sessionId: activeSession.id }),
      });
      await refreshState();
      pushToast('success', 'Kode QR baru diterbitkan. QR sebelumnya otomatis tidak berlaku.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal merotasi QR.');
    }
  }

  async function handleCloseSession() {
    if (!activeSession) return;
    try {
      const res = await apiFetch<{ reconciled: { izinCount: number; alpaCount: number } }>('/api/qr/close', {
        method: 'POST',
        body: JSON.stringify({ sessionId: activeSession.id }),
      });
      await refreshState();
      setCloseConfirmOpen(false);
      pushToast(
        'success',
        `Sesi ditutup & direkonsiliasi: ${res.reconciled.izinCount} izin/sakit terintegrasi, ${res.reconciled.alpaCount} alpa.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menutup sesi.');
    }
  }

  async function submitQrToken(tokenValue: string, simulateStudentId?: string) {
    setScanResult(null);
    try {
      const res = await apiFetch<{ message: string; record?: { status?: string } }>('/api/qr/validate', {
        method: 'POST',
        body: JSON.stringify({ token: tokenValue, simulateStudentId }),
      });
      await refreshState();
      const okMessage = res.record?.status === 'TERLAMBAT' ? `${PRESENSI_DIALEK.berhasilAbsen} (Status: Terlambat)` : PRESENSI_DIALEK.berhasilAbsen;
      setScanResult({ ok: true, message: okMessage });
      setScanToken('');
      pushToast('success', okMessage);
    } catch (err) {
      const msg = scanErrorMessage(err, err instanceof Error ? err.message : 'Validasi presensi QR gagal.');
      setScanResult({ ok: false, message: msg });
      pushToast('error', msg);
    }
  }

  async function toggleCameraScanner() {
    if (scannerBusyRef.current) return;
    if (cameraActive) {
      scannerBusyRef.current = true;
      try {
        await safeStopScanner();
      } finally {
        setCameraActive(false);
        scannerBusyRef.current = false;
      }
      return;
    }
    scannerBusyRef.current = true;
    let timeoutId: number | undefined;
    // Bila kamera baru menyala setelah batas waktu terlewati, langsung matikan lagi.
    let startAbandoned = false;
    try {
      await safeStopScanner();
      // Wadah pemindai wajib terlihat (memiliki lebar) sebelum kamera dinyalakan:
      // html5-qrcode mengunci lebar video sesuai lebar wadah saat start(), sehingga
      // wadah tersembunyi menghasilkan video selebar 0px (kamera tidak tampak).
      flushSync(() => setCameraStarting(true));
      const container = document.getElementById('simahad-qr-reader');
      if (!container) {
        throw new Error('Elemen pemindai tidak ditemukan.');
      }
      let decodedOnce = false;
      // Pembaca bisa melapor beberapa kali sebelum kamera berhenti; kirim sekali saja.
      const handleDecoded = (decodedText: string) => {
        if (decodedOnce) return;
        decodedOnce = true;
        void safeStopScanner().finally(() => {
          setCameraActive(false);
          void submitQrToken(decodedText);
        });
      };

      let startPromise: Promise<unknown>;
      const nativeDetector = await createNativeQrDetector();
      if (nativeDetector) {
        // Utama (Android/APK): pembaca QR bawaan HP membaca video kamera resolusi penuh
        // di seluruh tampilan kamera, seperti aplikasi QRIS.
        startPromise = startNativeQrScanner({ detector: nativeDetector, container, onDecode: handleDecoded }).then(
          (handle) => {
            if (startAbandoned) handle.stop();
            else nativeScannerRef.current = handle;
          }
        );
      } else {
        // Cadangan (mis. iPhone): html5-qrcode, hanya mencari QR Code, seluruh tampilan
        // kamera dipindai (tanpa kotak baca), resolusi lebih tinggi, dan fokus otomatis.
        const scanner = new Html5Qrcode('simahad-qr-reader', {
          verbose: false,
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        });
        scannerRef.current = scanner;
        startPromise = scanner.start(
          { facingMode: 'environment' },
          {
            fps: 15,
            videoConstraints: {
              facingMode: 'environment',
              width: { ideal: 1280 },
              height: { ideal: 720 },
              advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
            },
          },
          handleDecoded,
          () => {}
        );
      }
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(
          () => reject(new Error('Kamera tidak merespons dalam 15 detik')),
          15000
        );
      });
      await Promise.race([startPromise, timeoutPromise]);
      setCameraActive(true);
    } catch (err) {
      startAbandoned = true;
      await safeStopScanner();
      setCameraActive(false);
      console.error('[SIMAHAD] Gagal mengaktifkan kamera pemindai:', err);
      pushToast('error', describeCameraError(err));
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      setCameraStarting(false);
      scannerBusyRef.current = false;
    }
  }

  async function handleManualAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSession) return;
    try {
      await apiFetch('/api/qr/manual', {
        method: 'POST',
        body: JSON.stringify({ sessionId: activeSession.id, ...manualForm }),
      });
      await refreshState();
      setManualModal(false);
      setManualForm({ studentId: '', status: 'HADIR', note: '' });
      pushToast('success', 'Presensi manual terbatas berhasil dicatat dengan alasan resmi.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mencatat presensi manual.');
    }
  }

  async function handleRequestCorrection(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/qr/corrections', { method: 'POST', body: JSON.stringify(corrForm) });
      await refreshState();
      setCorrModal(false);
      setCorrForm({ attendanceId: '', newStatus: 'HADIR', reason: '' });
      pushToast('success', 'Pengajuan koreksi presensi dikirim untuk persetujuan.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengajukan koreksi.');
    }
  }

  // Sesi lantai binaan yang masih dapat diajukan izin/sakit manual (berjalan atau maks. 1 jam setelah ditutup)
  const mudabbirFloor = isMudabbir ? dataset.floors.find((f) => f.id === user.scopeFloorId) : undefined;
  const excuseSessions = mudabbirFloor
    ? dataset.attendanceSessions.filter((s) => {
        const coversFloor =
          s.scopeFloorId === mudabbirFloor.id ||
          (s.scopeFloorId === 'ALL' && (!s.scopeDormitoryId || s.scopeDormitoryId === 'ALL' || s.scopeDormitoryId === mudabbirFloor.dormitoryId));
        return coversFloor && Date.parse(s.openedAt) <= nowMs && nowMs <= getSessionClosedAtMs(s) + MANUAL_EXCUSE_GRACE_MS;
      })
    : [];
  const excuseStudents = mudabbirFloor
    ? dataset.students.filter((s) => s.floorId === mudabbirFloor.id && s.coachingStatus === 'AKTIF')
    : [];

  async function handleSubmitExcuse(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/qr/excuses', { method: 'POST', body: JSON.stringify(excuseForm) });
      await refreshState();
      setExcuseModal(false);
      setExcuseForm({ sessionId: '', studentId: '', status: 'IZIN', reason: '' });
      pushToast('success', 'Pengajuan izin/sakit dikirim dan menunggu persetujuan Musyrif/Musyrifah.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengirim pengajuan izin/sakit.');
    }
  }

  async function handleResolveCorrection(id: string, approve: boolean) {
    try {
      await apiFetch(`/api/qr/corrections/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ approve }),
      });
      await refreshState();
      pushToast('success', approve ? 'Koreksi presensi disetujui.' : 'Koreksi presensi ditolak.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses koreksi.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Presensi Digital QR Code Dinamis</h1>
          <p className="text-xs text-[#64748B]">
            QR berganti otomatis setiap 20 menit. Mudabbir/Mudabbirah melayani lantai binaannya; Musyrif/Musyrifah dan Pengasuh melayani seluruh mahasantri.
          </p>
        </div>
        {canOpenSession && (
          <button
            type="button"
            onClick={() => {
              setNewSessionForm({
                activityId: ongoingActivities[0]?.activity.id || '',
                scopeFloorId: isPengasuh ? 'ALL' : eligibleFloorsForUser[0]?.id || '',
              });
              setOpenModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Buka Sesi Presensi Baru
          </button>
        )}
        {isMudabbir && mudabbirFloor && (
          <button
            type="button"
            onClick={() => {
              setExcuseForm({ sessionId: excuseSessions[0]?.id || '', studentId: '', status: 'IZIN', reason: '' });
              setExcuseModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99] rounded-lg hover:bg-sky-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajukan Izin/Sakit Manual
          </button>
        )}
      </div>

      {user.role === 'MUDABBIR' && !dataset.floors.some((f) => f.id === user.scopeFloorId) && (
        <div role="alert" className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-xs text-[#92400E] space-y-1">
          <p className="font-bold">Lantai tugas Anda belum ditetapkan</p>
          <p>
            QR Presensi hanya dapat ditampilkan setelah akun Anda memiliki lantai binaan. Pilih lantai tugas melalui{' '}
            <strong>Profil Saya → Edit Data → Lokasi Penugasan</strong>, atau hubungi Admin/Super Admin untuk menetapkannya.
          </p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {([
          { id: 'LIVE', label: isMahasantri ? 'Pindai QR Presensi' : 'Sesi QR Aktif' },
          { id: 'RIWAYAT', label: `Rekap Kehadiran (${dataset.attendanceStats?.all.total ?? dataset.attendances.length})` },
          { id: 'KOREKSI', label: `Koreksi Presensi (${dataset.attendanceCorrections.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === t.id ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: LIVE QR (MAHASANTRI SCANNER vs STAFF GENERATOR) */}
      {tab === 'LIVE' && isMahasantri && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#1E293B]">Pemindaian QR Code Mahasantri</h2>
              <p className="text-xs text-[#64748B]">
                Pindai QR Code yang ditampilkan oleh Mudabbir/Mudabbirah lantai Anda. Kehadiran hanya sah setelah konfirmasi server.
              </p>
            </div>

            <div className="rounded-lg overflow-hidden bg-slate-50 border border-slate-200 min-h-[160px] flex flex-col items-center justify-center">
              {/* Dedicated empty mount node owned exclusively by Html5Qrcode so React never conflicts with DOM mutations */}
              <div id="simahad-qr-reader" className={cameraActive || cameraStarting ? 'w-full' : 'hidden'} />
              {cameraStarting && !cameraActive && (
                <p className="text-xs text-[#64748B] p-3">Menyalakan kamera... izinkan akses kamera bila diminta.</p>
              )}
              {!cameraActive && !cameraStarting && (
                <div className="text-center p-6 space-y-3">
                  <Camera className="w-8 h-8 text-[#0075BA] mx-auto" />
                  <p className="text-xs text-[#64748B]">Gunakan kamera smartphone untuk memindai QR Code dinamis.</p>
                  <button
                    type="button"
                    onClick={() => void toggleCameraScanner()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
                  >
                    Aktifkan Kamera Pemindai
                  </button>
                </div>
              )}
            </div>

            {cameraActive && (
              <button
                type="button"
                onClick={() => void toggleCameraScanner()}
                className="w-full py-2 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-lg hover:bg-red-50"
              >
                Matikan Kamera
              </button>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitQrToken(scanToken);
              }}
              className="space-y-3 pt-4 border-t border-slate-200"
            >
              <label htmlFor="manual-qr-token" className="block text-xs font-medium text-[#1E293B]">
                Kamera bermasalah? Tempel kode cadangan dari Mudabbir di sini
              </label>
              <div className="flex gap-2">
                <input
                  id="manual-qr-token"
                  type="text"
                  required
                  value={scanToken}
                  onChange={(e) => setScanToken(e.target.value)}
                  placeholder="Tempel kode cadangan"
                  className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
                >
                  Validasi Presensi
                </button>
              </div>
            </form>

            {scanResult && (
              <div
                role="status"
                className={`p-3.5 rounded-lg border text-xs flex items-start gap-2 ${
                  scanResult.ok
                    ? 'bg-blue-50 border-blue-200 text-[#005F99]'
                    : 'bg-red-50 border-red-200 text-[#DC2626]'
                }`}
              >
                {scanResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{scanResult.message}</span>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-bold text-[#1E293B]">Sesi Presensi QR Aktif</h2>
              {openSessions.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Saat ini belum ada sesi presensi aktif untuk lantai Anda maupun sesi seluruh mahasantri.
                </p>
              ) : (
                openSessions.map((s) => (
                  <div key={s.id} className="p-4 border border-slate-200 rounded-lg space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-[#1E293B]">{s.activityTitle}</p>
                      <StatusText status="OPEN" />
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {s.scopeFloorName} · Dibuka oleh {s.openedByName}
                    </p>
                    <p className="text-[11px] text-[#64748B] tabular-nums">
                      Berakhir pukul {formatDateTimeWita(s.closesAt)}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#1E293B]">Agenda Kegiatan Dasar Pengabsenan</h2>
                <p className="text-xs text-[#64748B]">
                  Presensi QR aktif secara otomatis sesuai tanggal dan rentang waktu WITA yang diatur pada jadwal kegiatan (atau saat dibuka langsung oleh Mudabbir/Pengasuh).
                </p>
              </div>
              {basisActivities.length === 0 ? (
                <p className="text-xs text-[#64748B]">Belum ada kegiatan terjadwal untuk cakupan asrama Anda.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {basisActivities.map((act) => {
                    const sessionOpen = openSessions.some((s) => s.activityId === act.id);
                    return (
                      <div key={act.id} className="py-3 space-y-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-[#1E293B]">{act.title}</p>
                          <StatusText status={sessionOpen ? 'OPEN' : act.status} />
                        </div>
                        <p className="text-xs text-[#64748B] tabular-nums">
                          {formatYmdWita(act.date)} · {formatClockRange(act.startTime, act.endTime)} WITA · {act.location}
                        </p>
                        <p className="text-[11px] font-medium text-[#005F99]">
                          {sessionOpen
                            ? 'Sesi QR sedang aktif — silakan pindai QR Code pada layar pembina.'
                            : act.attendanceMethod === 'QR_DINAMIS'
                            ? `Aktif otomatis pada ${formatYmdWita(act.date)} pukul ${formatClockRange(act.startTime, act.endTime)} WITA.`
                            : 'Dicatat secara manual oleh petugas pembina.'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'LIVE' && isMudabbir && <MudabbirCheckInPanel nowMs={nowMs} />}

      {tab === 'LIVE' && !isMahasantri && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Dynamic QR Generator & Countdown */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            {openSessions.length > 1 && (
              <select
                value={activeSession?.id || ''}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                aria-label="Pilih sesi presensi aktif"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {openSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.activityTitle} — {s.scopeFloorName}
                  </option>
                ))}
              </select>
            )}

            {activeSession && activeSession.status === 'OPEN' ? (
              <>
                <div className="space-y-1 text-center">
                  <p className="text-xs font-semibold text-[#0075BA]">{activeSession.scopeFloorName}</p>
                  <h2 className="text-base font-bold text-[#1E293B]">{activeSession.activityTitle}</h2>
                  <p className="text-xs text-[#64748B]">
                    Petugas: {activeSession.openedByName}
                  </p>
                </div>

                {activeSession.checkInRequired ? (
                  <div role="alert" className="p-5 rounded-lg border border-amber-300 bg-amber-50 text-center space-y-1">
                    <Lock className="w-6 h-6 mx-auto text-[#92400E]" />
                    <p className="text-sm font-bold text-[#92400E]">{PRESENSI_DIALEK.belumCeklok}</p>
                    <p className="text-xs text-[#92400E]">
                      Tekan <strong>Ceklok Sekarang</strong> di panel atas.
                    </p>
                  </div>
                ) : (
                  <QrCanvas value={activeSession.activeToken} />
                )}

                {!activeSession.checkInRequired && (
                <>
                <div className="flex items-center justify-center gap-2 text-sm font-mono font-bold text-[#005F99] tabular-nums">
                  <Clock className="w-4 h-4 text-[#EDC72A]" />
                  <span>Sisa Masa Berlaku QR: {countdownText}</span>
                </div>

                <p className="text-xs text-center text-[#475569]">{PRESENSI_DIALEK.qrTampil}</p>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0075BA]" /> Kode cadangan bila kamera mahasantri bermasalah
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(activeSession.activeToken);
                        pushToast('info', 'Kode cadangan disalin. Kirimkan ke mahasantri yang kameranya bermasalah.');
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-[#005F99] hover:underline"
                    >
                      <Copy className="w-3 h-3" /> Salin
                    </button>
                  </div>
                </div>
                </>
                )}

                {canManageActiveSession && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleRotateQr()}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-slate-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Perbarui QR
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualModal(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1E293B] bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Manual Terbatas
                    </button>
                    <button
                      type="button"
                      onClick={() => setCloseConfirmOpen(true)}
                      className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-red-700"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Tutup Sesi &amp; Rekonsiliasi Alpa/Izin
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="py-10 text-center space-y-2">
                <QrIcon className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-[#1E293B]">Belum Ada Sesi QR Aktif</p>
                <p className="text-xs text-[#64748B]">Buka sesi presensi baru untuk menerbitkan QR Code dinamis 20 menit.</p>
              </div>
            )}
          </div>

          {/* Right: Live Attendance Feed + Server Validation Simulator */}
          <div className="lg:col-span-7 space-y-5">
            {/* Live Attendance Monitor */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#1E293B]">Pemantauan Presensi Waktu Nyata</h2>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {sessionAttendances.length} mahasantri tercatat pada sesi terpilih
                  </p>
                </div>
                {activeSession && <StatusText status={activeSession.status} />}
              </div>

              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
                {sessionAttendances.length === 0 ? (
                  <p className="py-6 text-center text-[#64748B]">Menunggu mahasantri memindai QR Code...</p>
                ) : (
                  sessionAttendances.map((att) => (
                    <div key={att.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#1E293B]">{att.studentName}</p>
                        <p className="text-[11px] font-mono text-[#64748B]">
                          {att.nim} · {att.method.replace(/_/g, ' ')} · {formatDateTimeWita(att.recordedAt)}
                        </p>
                      </div>
                      <StatusText status={att.status} />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDANCE HISTORY */}
      {tab === 'RIWAYAT' && (() => {
        const q = historySearch.trim().toLowerCase();
        const filteredHistory = dataset.attendances.filter((att) => {
          if (historyStatusFilter !== 'ALL' && att.status !== historyStatusFilter) return false;
          if (!q) return true;
          const act = dataset.activities.find((a) => a.id === att.activityId);
          return (
            att.studentName.toLowerCase().includes(q) ||
            att.nim.toLowerCase().includes(q) ||
            (act?.title || '').toLowerCase().includes(q)
          );
        });
        const shownHistory = q ? filteredHistory.slice(0, 120) : filteredHistory.slice(0, 60);
        return (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Cari Nama Mahasantri, NIM, atau nama kegiatan..."
                  aria-label="Cari Nama atau NIM pada Rekap Kehadiran"
                  className="w-full pl-9 pr-8 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#0075BA]"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={historyStatusFilter}
                  onChange={(e) => setHistoryStatusFilter(e.target.value)}
                  aria-label="Filter status kehadiran"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="HADIR">HADIR</option>
                  <option value="TERLAMBAT">TERLAMBAT</option>
                  <option value="IZIN">IZIN</option>
                  <option value="SAKIT">SAKIT</option>
                  <option value="ALPA">ALPA</option>
                </select>
                <span className="text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                  Menampilkan {shownHistory.length} dari {filteredHistory.length} catatan
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#64748B]">
                    <th className="py-2.5 px-3">Waktu Server</th>
                    <th className="py-2.5 px-3">NIM / Mahasantri</th>
                    <th className="py-2.5 px-3">Kegiatan</th>
                    <th className="py-2.5 px-3">Metode</th>
                    <th className="py-2.5 px-3">Status</th>
                    {canOpenSession && <th className="py-2.5 px-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shownHistory.length === 0 ? (
                    <tr>
                      <td colSpan={canOpenSession ? 6 : 5} className="py-8 text-center text-[#64748B]">
                        Tidak ada catatan presensi yang cocok dengan pencarian &ldquo;{historySearch}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    shownHistory.map((att) => {
                      const act = dataset.activities.find((a) => a.id === att.activityId);
                      return (
                        <tr key={att.id}>
                          <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap tabular-nums">
                            {formatDateTimeWita(att.recordedAt)}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-[#1E293B]">{att.studentName}</p>
                            <p className="font-mono text-[11px] text-[#64748B]">{att.nim}</p>
                          </td>
                          <td className="py-2.5 px-3 text-[#1E293B]">{act?.title || att.activityId}</td>
                          <td className="py-2.5 px-3 text-[#64748B]">{att.method.replace(/_/g, ' ')}</td>
                          <td className="py-2.5 px-3"><StatusText status={att.status} /></td>
                          {canOpenSession && (
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setCorrForm({ attendanceId: att.id, newStatus: 'HADIR', reason: '' });
                                  setCorrModal(true);
                                }}
                                className="text-xs font-medium text-[#0075BA] hover:underline whitespace-nowrap"
                              >
                                Ajukan Koreksi
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* TAB 3: ATTENDANCE CORRECTIONS */}
      {tab === 'KOREKSI' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px] text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#64748B]">
                <th className="py-2.5 px-3">Waktu</th>
                <th className="py-2.5 px-3">Mahasantri &amp; Kegiatan</th>
                <th className="py-2.5 px-3">Perubahan</th>
                <th className="py-2.5 px-3">Alasan &amp; Pengaju</th>
                <th className="py-2.5 px-3">Status</th>
                {canApproveCorrection && <th className="py-2.5 px-3 text-right">Persetujuan</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dataset.attendanceCorrections.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">{formatDateTimeWita(c.createdAt)}</td>
                  <td className="py-2.5 px-3">
                    <p className="font-semibold text-[#1E293B]">{c.studentName}</p>
                    <p className="text-[11px] text-[#64748B]">{c.activityTitle}</p>
                  </td>
                  <td className="py-2.5 px-3 font-mono">
                    {c.kind === 'IZIN_MANUAL' && (
                      <p className="font-sans text-[11px] font-semibold text-[#B45309]">
                        Izin/Sakit Manual · {c.studentGender === 'PUTRI' ? 'Musyrifah' : 'Musyrif'}
                      </p>
                    )}
                    {c.previousStatus} → <strong className="text-[#005F99]">{c.newStatus}</strong>
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="text-[#1E293B]">{c.reason}</p>
                    <p className="text-[11px] text-[#64748B]">Pengaju: {c.requestedBy}</p>
                  </td>
                  <td className="py-2.5 px-3"><StatusText status={c.status} /></td>
                  {canApproveCorrection && (
                    <td className="py-2.5 px-3 text-right">
                      {c.status === 'MENUNGGU' &&
                      c.kind === 'IZIN_MANUAL' &&
                      user.staffCategory !== (c.studentGender === 'PUTRI' ? 'MUSYRIFAH' : 'MUSYRIF') ? (
                        <span className="text-[#64748B]">
                          Menunggu {c.studentGender === 'PUTRI' ? 'Musyrifah' : 'Musyrif'}
                        </span>
                      ) : c.status === 'MENUNGGU' ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleResolveCorrection(c.id, true)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#16A34A] rounded-md"
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResolveCorrection(c.id, false)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] rounded-md"
                          >
                            Tolak
                          </button>
                        </div>
                      ) : (
                        <span className="text-[#64748B]">{c.approvedBy || '-'}</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Open New QR Session Modal */}
      <Modal open={openModal} title="Buka Sesi Presensi QR Code Dinamis" onClose={() => setOpenModal(false)} maxWidth="max-w-md">
        <form onSubmit={handleOpenSession} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Kegiatan yang Sedang Berlangsung</label>
            {ongoingActivities.length > 0 ? (
              <select
                required
                value={newSessionForm.activityId}
                onChange={(e) => setNewSessionForm({ ...newSessionForm, activityId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {ongoingActivities.map(({ activity: a }) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({formatClockRange(a.startTime, a.endTime)} WITA)
                  </option>
                ))}
              </select>
            ) : (
              <p role="alert" className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-[#92400E]">
                Tidak ada kegiatan yang sedang berlangsung. QR presensi hanya dapat diterbitkan selama jam kegiatan.
              </p>
            )}
          </div>
          <div>
            <label htmlFor="qr-scope-select" className="block font-medium mb-1">
              {isPengasuh ? 'Cakupan Mahasantri Presensi QR' : 'Wilayah Lantai Binaan (Terkunci)'}
            </label>
            <select
              id="qr-scope-select"
              required
              value={newSessionForm.scopeFloorId}
              onChange={(e) => setNewSessionForm({ ...newSessionForm, scopeFloorId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {isPengasuh && (
                <option value="ALL">Seluruh Mahasantri (Ma’had Putra &amp; Ma’had Putri)</option>
              )}
              {eligibleFloorsForUser.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#64748B] mt-1">
              {isPengasuh
                ? 'Musyrif/Musyrifah & Pengasuh dapat menyediakan QR Presensi untuk seluruh mahasantri maupun lantai tertentu.'
                : 'Mudabbir/Mudabbirah hanya menyediakan QR Presensi khusus mahasantri pada lantai binaannya.'}
            </p>
          </div>
          <p className="text-[11px] text-[#64748B]">
            QR berlaku hingga jam selesai kegiatan dan otomatis tertutup setelahnya.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpenModal(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            {openNeedsCheckIn && (
              <p role="alert" className="mr-auto self-center text-[11px] font-semibold text-[#92400E]">
                {PRESENSI_DIALEK.belumCeklok}
              </p>
            )}
            <button
              type="submit"
              disabled={ongoingActivities.length === 0 || openNeedsCheckIn}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Terbitkan QR Dinamis
            </button>
          </div>
        </form>
      </Modal>

      {/* Manual Fallback Modal */}
      <Modal
        open={manualModal}
        title="Presensi Manual Terbatas (Kendala Perangkat/Jaringan)"
        subtitle="Diotorisasi khusus untuk mahasantri dalam cakupan sesi aktif dan tercatat dalam catatan aktivitas."
        onClose={() => setManualModal(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleManualAttendance} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Mahasantri ({activeSession?.scopeFloorName})</label>
            <select
              required
              value={manualForm.studentId}
              onChange={(e) => setManualForm({ ...manualForm, studentId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Mahasantri --</option>
              {dataset.students
                .filter((s) => activeSession?.scopeFloorId === 'ALL' || s.floorId === activeSession?.scopeFloorId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nim} — {s.fullName}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Status Kehadiran</label>
            <select
              value={manualForm.status}
              onChange={(e) => setManualForm({ ...manualForm, status: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="HADIR">HADIR</option>
              <option value="TERLAMBAT">TERLAMBAT</option>
              {!isMudabbir && <option value="IZIN">IZIN</option>}
              {!isMudabbir && <option value="SAKIT">SAKIT</option>}
            </select>
            {isMudabbir && (
              <p className="text-[11px] text-[#64748B] mt-1">
                Izin/Sakit diajukan melalui tombol <strong>Ajukan Izin/Sakit Manual</strong> dan disetujui Musyrif/Musyrifah.
              </p>
            )}
          </div>
          <div>
            <label className="block font-medium mb-1">Alasan Kendala Perangkat / Jaringan</label>
            <textarea
              required
              minLength={5}
              rows={2}
              value={manualForm.note}
              onChange={(e) => setManualForm({ ...manualForm, note: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setManualModal(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">
              Catat Presensi Manual
            </button>
          </div>
        </form>
      </Modal>

      {/* Correction Request Modal */}
      <Modal open={corrModal} title="Ajukan Koreksi Status Presensi" onClose={() => setCorrModal(false)} maxWidth="max-w-md">
        <form onSubmit={handleRequestCorrection} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Status Baru</label>
            <select
              value={corrForm.newStatus}
              onChange={(e) => setCorrForm({ ...corrForm, newStatus: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="HADIR">HADIR</option>
              <option value="TERLAMBAT">TERLAMBAT</option>
              {!isMudabbir && <option value="IZIN">IZIN</option>}
              {!isMudabbir && <option value="SAKIT">SAKIT</option>}
              <option value="ALPA">ALPA</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Alasan Koreksi</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={corrForm.reason}
              onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCorrModal(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">
              Kirim Pengajuan Koreksi
            </button>
          </div>
        </form>
      </Modal>

      {/* Pengajuan Izin/Sakit Manual (Mudabbir/Mudabbirah) */}
      <Modal open={excuseModal} title="Ajukan Izin/Sakit Manual" onClose={() => setExcuseModal(false)} maxWidth="max-w-md">
        <form onSubmit={handleSubmitExcuse} className="space-y-4 text-xs">
          <p className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[#475569] leading-relaxed">
            Untuk mahasantri lantai binaan yang izin/sakit tanpa pengajuan di aplikasi. Dapat diajukan selama presensi
            berlangsung hingga <strong>1 jam setelah presensi ditutup</strong>, lalu diputuskan oleh{' '}
            <strong>Musyrif</strong> (mahasantri putra) atau <strong>Musyrifah</strong> (mahasantri putri).
          </p>
          <div>
            <label htmlFor="excuse-session" className="block font-medium mb-1">Kegiatan / Sesi Presensi</label>
            {excuseSessions.length > 0 ? (
              <select
                id="excuse-session"
                required
                value={excuseForm.sessionId}
                onChange={(e) => setExcuseForm({ ...excuseForm, sessionId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {excuseSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.activityTitle} · {formatDateTimeWita(s.openedAt)}
                    {s.status === 'OPEN' ? ' (berlangsung)' : ' (ditutup)'}
                  </option>
                ))}
              </select>
            ) : (
              <p role="alert" className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-[#92400E]">
                Tidak ada presensi yang masih dapat diajukan (berlangsung atau ditutup kurang dari 1 jam lalu).
              </p>
            )}
          </div>
          <div>
            <label htmlFor="excuse-student" className="block font-medium mb-1">Mahasantri</label>
            <select
              id="excuse-student"
              required
              value={excuseForm.studentId}
              onChange={(e) => setExcuseForm({ ...excuseForm, studentId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="">-- Pilih Mahasantri --</option>
              {excuseStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nim} — {s.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="excuse-status" className="block font-medium mb-1">Status</label>
            <select
              id="excuse-status"
              value={excuseForm.status}
              onChange={(e) => setExcuseForm({ ...excuseForm, status: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="IZIN">IZIN</option>
              <option value="SAKIT">SAKIT</option>
            </select>
          </div>
          <div>
            <label htmlFor="excuse-reason" className="block font-medium mb-1">Keterangan</label>
            <textarea
              id="excuse-reason"
              required
              minLength={5}
              rows={3}
              value={excuseForm.reason}
              onChange={(e) => setExcuseForm({ ...excuseForm, reason: e.target.value })}
              placeholder="contoh: Sakit demam sejak pagi, dirawat di kamar"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExcuseModal(false)} className="px-4 py-2 border border-slate-200 rounded-lg">
              Batal
            </button>
            <button
              type="submit"
              disabled={excuseSessions.length === 0}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Kirim Pengajuan
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={closeConfirmOpen}
        title="Tutup Sesi & Rekonsiliasi Presensi?"
        message="QR Code akan dinonaktifkan permanen. Mahasantri pada lantai ini yang belum tercatat hadir akan direkonsiliasi menjadi IZIN/SAKIT (jika memiliki izin disetujui) atau ALPA."
        confirmLabel="Tutup & Rekonsiliasi"
        danger
        onConfirm={() => void handleCloseSession()}
        onCancel={() => setCloseConfirmOpen(false)}
      />
    </div>
  );
}
