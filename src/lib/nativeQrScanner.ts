/**
 * Pemindai QR memakai pembaca bawaan HP (BarcodeDetector), seperti aplikasi QRIS.
 *
 * Berbeda dengan html5-qrcode yang memperkecil gambar kamera ke ukuran kotak di layar
 * sebelum dibaca, pemindai ini membaca langsung video kamera beresolusi penuh di seluruh
 * tampilan kamera, sehingga QR langsung terbaca begitu terlihat, walau kecil, miring,
 * atau belum berada di tengah.
 *
 * Tersedia di Chrome Android dan aplikasi Android (TWA). Bila tidak tersedia (mis. iPhone
 * atau Chrome desktop), `createNativeQrDetector` mengembalikan null dan pemanggil memakai
 * pemindai cadangan (html5-qrcode).
 */

interface DetectedBarcodeLike {
  rawValue: string;
}

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcodeLike[]>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

export async function createNativeQrDetector(): Promise<BarcodeDetectorLike | null> {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    if (Ctor.getSupportedFormats) {
      const formats = await Ctor.getSupportedFormats();
      if (!formats.includes('qr_code')) return null;
    }
    return new Ctor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}

export interface NativeQrScannerHandle {
  stop: () => void;
}

/** Jeda antar-pembacaan (ms): sekitar 12 kali per detik. */
const DETECT_INTERVAL_MS = 80;

export async function startNativeQrScanner(params: {
  detector: BarcodeDetectorLike;
  container: HTMLElement;
  onDecode: (text: string) => void;
}): Promise<NativeQrScannerHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      // Fokus otomatis berkelanjutan bila didukung kamera (diabaikan bila tidak).
      advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
    },
  });

  const video = document.createElement('video');
  video.setAttribute('playsinline', 'true');
  video.setAttribute('aria-label', 'Tampilan kamera pemindai QR');
  video.muted = true;
  video.autoplay = true;
  video.style.width = '100%';
  video.style.display = 'block';
  video.srcObject = stream;
  params.container.appendChild(video);

  let stopped = false;
  let timer: number | undefined;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timer !== undefined) window.clearTimeout(timer);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    video.remove();
  };

  try {
    await video.play();
  } catch (err) {
    stop();
    throw err;
  }

  const tick = async () => {
    if (stopped) return;
    if (video.readyState >= 2) {
      try {
        const codes = await params.detector.detect(video);
        const text = codes.find((c) => c.rawValue)?.rawValue;
        if (text && !stopped) {
          stop();
          params.onDecode(text);
          return;
        }
      } catch {
        // Bingkai belum siap atau gagal dibaca: coba lagi pada bingkai berikutnya.
      }
    }
    if (!stopped) timer = window.setTimeout(() => void tick(), DETECT_INTERVAL_MS);
  };
  void tick();

  return { stop };
}
