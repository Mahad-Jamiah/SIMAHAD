/**
 * Izin sementara membuka formulir masuk selama Mode Pemeliharaan.
 *
 * Sengaja hanya disimpan di memori (bukan localStorage/sessionStorage): izin ini diberikan setelah
 * logo diketuk 5 kali dan otomatis hilang saat halaman dimuat ulang, sehingga pengguna yang memuat
 * ulang halaman login kembali melihat halaman pemberitahuan pemeliharaan.
 */
let loginUnlocked = false;

export function unlockMaintenanceLogin(): void {
  loginUnlocked = true;
}

export function isMaintenanceLoginUnlocked(): boolean {
  return loginUnlocked;
}
