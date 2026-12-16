import React, { useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Modal } from './UiPrimitives';

/** Lebar/tinggi bingkai crop di layar (piksel CSS). */
const VIEWPORT = 280;
/** Ukuran bawaan foto hasil crop (piksel). */
const DEFAULT_OUTPUT_SIZE = 512;
/** Batas bawaan panjang data URL (batas server untuk foto profil). */
const DEFAULT_MAX_DATA_URL_LENGTH = 440_000;
const MAX_ZOOM = 4;

type Offset = { x: number; y: number };

function clampOffset(offset: Offset, displayW: number, displayH: number): Offset {
  return {
    x: Math.min(0, Math.max(VIEWPORT - displayW, offset.x)),
    y: Math.min(0, Math.max(VIEWPORT - displayH, offset.y)),
  };
}

/**
 * Jendela crop foto profil: bingkai persegi, foto bisa digeser (mouse/jari)
 * dan diperbesar. Hasilnya JPEG persegi 512×512 sebagai data URL.
 */
export function PhotoCropModal({
  imageSrc,
  onCancel,
  onConfirm,
  title = 'Sesuaikan Foto Profil',
  outputSize = DEFAULT_OUTPUT_SIZE,
  maxDataUrlLength = DEFAULT_MAX_DATA_URL_LENGTH,
}: {
  /** Data URL foto yang dipilih pengguna; null = jendela tertutup. */
  imageSrc: string | null;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
  title?: string;
  /** Lebar/tinggi hasil crop (piksel). */
  outputSize?: number;
  /** Panjang maksimal data URL hasil; kualitas JPEG diturunkan bila perlu. */
  maxDataUrlLength?: number;
}) {
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [loadError, setLoadError] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; origin: Offset } | null>(null);

  // Atur ulang saat foto berganti, langsung ketika render (bukan lewat effect),
  // supaya tidak menimpa hasil onLoad gambar yang sudah selesai dimuat.
  const [prevSrc, setPrevSrc] = useState(imageSrc);
  if (prevSrc !== imageSrc) {
    setPrevSrc(imageSrc);
    setNatural(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setLoadError(false);
  }

  const baseScale = natural ? VIEWPORT / Math.min(natural.w, natural.h) : 1;
  const scale = baseScale * zoom;
  const displayW = natural ? natural.w * scale : VIEWPORT;
  const displayH = natural ? natural.h * scale : VIEWPORT;

  function handleImageLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) {
      setLoadError(true);
      return;
    }
    setNatural({ w, h });
    const s = VIEWPORT / Math.min(w, h);
    // Posisikan foto di tengah bingkai.
    setOffset({ x: (VIEWPORT - w * s) / 2, y: (VIEWPORT - h * s) / 2 });
  }

  function applyZoom(nextZoom: number) {
    if (!natural) return;
    const z = Math.min(MAX_ZOOM, Math.max(1, nextZoom));
    const nextScale = baseScale * z;
    const center = VIEWPORT / 2;
    // Pertahankan titik tengah bingkai saat memperbesar/memperkecil.
    const next = {
      x: center - (center - offset.x) * (nextScale / scale),
      y: center - (center - offset.y) * (nextScale / scale),
    };
    setZoom(z);
    setOffset(clampOffset(next, natural.w * nextScale, natural.h * nextScale));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!natural) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origin: offset };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const next = {
      x: drag.origin.x + (e.clientX - drag.startX),
      y: drag.origin.y + (e.clientY - drag.startY),
    };
    setOffset(clampOffset(next, displayW, displayH));
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    if (!natural) return;
    applyZoom(zoom + (e.deltaY < 0 ? 0.1 : -0.1));
  }

  function handleConfirm() {
    const img = imgRef.current;
    if (!img || !natural) return;
    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Latar putih untuk foto PNG/WEBP yang transparan.
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outputSize, outputSize);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const sx = -offset.x / scale;
    const sy = -offset.y / scale;
    const sSize = VIEWPORT / scale;
    ctx.drawImage(img, sx, sy, sSize, sSize, 0, 0, outputSize, outputSize);
    let quality = 0.9;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > maxDataUrlLength && quality > 0.3) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    onConfirm(dataUrl);
  }

  return (
    <Modal
      open={imageSrc !== null}
      title={title}
      subtitle="Geser foto dan atur ukurannya agar wajah berada di tengah bingkai."
      onClose={onCancel}
      maxWidth="max-w-sm"
    >
      <div className="flex flex-col items-center gap-4">
        {loadError ? (
          <p className="text-xs text-[#DC2626] text-center">Berkas gambar tidak dapat dibaca. Silakan pilih foto lain.</p>
        ) : (
          <div
            className="relative overflow-hidden rounded-xl bg-slate-100 border border-slate-200 select-none touch-none cursor-grab active:cursor-grabbing"
            style={{ width: VIEWPORT, height: VIEWPORT }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            aria-label="Area crop foto profil. Geser untuk mengatur posisi foto."
          >
            {imageSrc && (
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Pratinjau foto profil"
                draggable={false}
                onLoad={handleImageLoad}
                onError={() => setLoadError(true)}
                className="absolute top-0 left-0 max-w-none pointer-events-none"
                style={{
                  width: displayW,
                  height: displayH,
                  transform: `translate(${offset.x}px, ${offset.y}px)`,
                  visibility: natural ? 'visible' : 'hidden',
                }}
              />
            )}
            <div className="absolute inset-0 pointer-events-none ring-2 ring-inset ring-[#EDC72A] rounded-xl" />
          </div>
        )}

        <div className="flex items-center gap-3 w-full" style={{ maxWidth: VIEWPORT }}>
          <button
            type="button"
            onClick={() => applyZoom(zoom - 0.2)}
            disabled={!natural || zoom <= 1}
            aria-label="Perkecil foto"
            className="p-1.5 rounded-lg text-[#093F69] border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={!natural}
            onChange={(e) => applyZoom(Number(e.target.value))}
            aria-label="Perbesar atau perkecil foto"
            className="flex-1 accent-[#005F99]"
          />
          <button
            type="button"
            onClick={() => applyZoom(zoom + 0.2)}
            disabled={!natural || zoom >= MAX_ZOOM}
            aria-label="Perbesar foto"
            className="p-1.5 rounded-lg text-[#093F69] border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-3 w-full">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold text-[#64748B] border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!natural}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#093F69] disabled:opacity-50"
          >
            Gunakan Foto
          </button>
        </div>
      </div>
    </Modal>
  );
}
