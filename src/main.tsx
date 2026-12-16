import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

/**
 * Animasi pembuka (#simahad-splash di index.html) ditutup setelah aplikasi tergambar.
 * Ditampilkan minimal sebentar agar animasinya terlihat utuh, bukan sekadar berkedip.
 */
const SPLASH_MIN_VISIBLE_MS = 1300;
function hideSplash() {
  const splash = document.getElementById('simahad-splash');
  if (!splash) return;
  const elapsed = performance.now();
  window.setTimeout(() => {
    splash.classList.add('is-hidden');
    window.setTimeout(() => splash.remove(), 500);
  }, Math.max(0, SPLASH_MIN_VISIBLE_MS - elapsed));
}
requestAnimationFrame(() => requestAnimationFrame(hideSplash));
