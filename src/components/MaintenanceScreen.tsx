import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSimahad } from '../context/SimahadContext';
import { DEFAULT_MAINTENANCE_MESSAGE } from '../lib/maintenanceMode';
import { unlockMaintenanceLogin } from '../lib/maintenanceGate';
import { DEFAULT_DORM_PUTRA_IMAGE_URL, DEFAULT_DORM_PUTRI_IMAGE_URL } from '../lib/mahadDormitoryCatalog';
import type { PublicMaintenanceInfo } from '../types/simahad';
import './MaintenanceScreen.css';

/** Jumlah ketukan logo berturut-turut untuk membuka formulir masuk (tanpa petunjuk di layar). */
const SECRET_TAP_COUNT = 5;
const SECRET_TAP_WINDOW_MS = 1500;

const STARS: Array<{ top: string; left: string; delay: string }> = [
  { top: '12%', left: '14%', delay: '0s' },
  { top: '22%', left: '28%', delay: '1.1s' },
  { top: '9%', left: '46%', delay: '.6s' },
  { top: '18%', left: '70%', delay: '2s' },
  { top: '30%', left: '86%', delay: '1.5s' },
  { top: '40%', left: '6%', delay: '2.4s' },
  { top: '52%', left: '92%', delay: '.3s' },
  { top: '60%', left: '12%', delay: '1.8s' },
  { top: '34%', left: '58%', delay: '2.8s' },
  { top: '6%', left: '84%', delay: '.9s' },
];

/**
 * Halaman pemberitahuan satu layar yang tampil bagi semua pengunjung website & aplikasi Android
 * selama Mode Pemeliharaan aktif (kecuali halaman cek keaslian surat).
 */
export default function MaintenanceScreen({ info }: { info: PublicMaintenanceInfo }) {
  const { publicOverview, recheckMaintenance, logout, pushToast, user } = useSimahad();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);
  const tapsRef = useRef<{ count: number; last: number }>({ count: 0, last: 0 });
  const logo = publicOverview?.institution?.logoDataUrl || '/assets/brand/logo-mahad.webp';

  const photos = useMemo(() => {
    const dorms = publicOverview?.publicDormitories ?? [];
    const putra = dorms.find((d) => d.category === 'PUTRA' && d.imageUrl)?.imageUrl || DEFAULT_DORM_PUTRA_IMAGE_URL;
    const putri = dorms.find((d) => d.category === 'PUTRI' && d.imageUrl)?.imageUrl || DEFAULT_DORM_PUTRI_IMAGE_URL;
    return [putra, putri];
  }, [publicOverview?.publicDormitories]);

  async function handleRecheck() {
    setChecking(true);
    const ready = await recheckMaintenance();
    setChecking(false);
    if (ready) {
      pushToast('success', 'Pembaruan telah selesai. Selamat datang kembali di SIMA’HAD.');
    } else {
      pushToast('info', 'Sistem masih diperbarui. Silakan coba lagi beberapa saat lagi.');
    }
  }

  function handleLogoTap() {
    const now = Date.now();
    const taps = tapsRef.current;
    taps.count = now - taps.last <= SECRET_TAP_WINDOW_MS ? taps.count + 1 : 1;
    taps.last = now;
    if (taps.count >= SECRET_TAP_COUNT) {
      taps.count = 0;
      unlockMaintenanceLogin();
      navigate('/login');
    }
  }

  return (
    <div className="mt-root" role="main">
      {photos.map((src, index) => (
        <div
          key={`${index}-${src}`}
          className={`mt-photo${index === 1 ? ' mt-photo-2' : ''}`}
          aria-hidden="true"
          style={{ backgroundImage: `url("${src}")` }}
        />
      ))}
      <div className="mt-tint" aria-hidden="true" />
      <div className="mt-pattern" aria-hidden="true" />
      <svg className="mt-rosette" viewBox="0 0 200 200" aria-hidden="true">
        <g fill="none" stroke="#EDC72A" strokeWidth=".6">
          <circle cx="100" cy="100" r="96" />
          <circle cx="100" cy="100" r="88" strokeDasharray="2 3" />
          <rect x="35" y="35" width="130" height="130" />
          <rect x="35" y="35" width="130" height="130" transform="rotate(45 100 100)" />
          <rect x="55" y="55" width="90" height="90" transform="rotate(22.5 100 100)" />
          <rect x="55" y="55" width="90" height="90" transform="rotate(67.5 100 100)" />
          <circle cx="100" cy="100" r="46" />
        </g>
      </svg>
      <div className="mt-vignette" aria-hidden="true" />

      {STARS.map((star) => (
        <span
          key={`${star.top}-${star.left}`}
          className="mt-star"
          aria-hidden="true"
          style={{ top: star.top, left: star.left, animationDelay: star.delay }}
        />
      ))}

      <svg className="mt-crescent" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M40 6a26 26 0 1 0 18 44A22 22 0 1 1 40 6z" fill="#EDC72A" />
        <path d="M48 20l1.6 4.4 4.4 1.6-4.4 1.6L48 32l-1.6-4.4L42 26l4.4-1.6z" fill="#fff6cf" />
      </svg>

      <div className="mt-content">
        <div className="mt-logo-wrap">
          <div className="mt-ring-soft" />
          <div className="mt-ring" />
          <div className="mt-logo-disc" onClick={handleLogoTap}>
            <img src={logo} alt="Logo UPT. Ma’had Al-Jami’ah UIN Kendari" draggable={false} />
          </div>
        </div>

        <div className="mt-ayah" lang="ar">
          إِنَّ مَعَ الْعُسْرِ يُسْرًا
        </div>
        <div className="mt-ayah-tr">“Sesungguhnya bersama kesulitan ada kemudahan.”</div>
        <div className="mt-ayah-ref">(QS. Al-Insyirah: 6)</div>

        <div className="mt-badge">
          <i /> Pemeliharaan Sistem
        </div>
        <h1 className="mt-title">SIMA’HAD Sedang Diperbarui</h1>
        <p className="mt-message">{info.message || DEFAULT_MAINTENANCE_MESSAGE}</p>

        <div className="mt-progress" aria-hidden="true">
          <span />
        </div>
        <div className="mt-note">Halaman ini akan terbuka kembali secara otomatis setelah pembaruan selesai.</div>

        <div className="mt-actions">
          <button
            type="button"
            className="mt-btn mt-btn-primary"
            onClick={() => void handleRecheck()}
            disabled={checking}
          >
            &#x21bb; {checking ? 'Memeriksa...' : 'Periksa Lagi'}
          </button>
          {user && (
            <button type="button" className="mt-btn mt-btn-ghost" onClick={() => void logout()}>
              Keluar
            </button>
          )}
        </div>
      </div>

      <div className="mt-footer">UPT. Ma’had Al-Jami’ah · Universitas Islam Negeri Kendari</div>
    </div>
  );
}
