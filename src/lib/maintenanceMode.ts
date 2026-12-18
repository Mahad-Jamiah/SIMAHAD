import type { MaintenanceState, PublicMaintenanceInfo, SystemRole } from '../types/simahad';

/**
 * Mode Pemeliharaan: dinyalakan Super Admin sebelum redeploy agar tidak ada data yang
 * diisi pengguna saat server berganti versi. Selama aktif, hanya Super Admin yang dapat
 * masuk dan menyimpan data; pengguna lain melihat halaman pemberitahuan.
 */

export const MAINTENANCE_ERROR_CODE = 'MAINTENANCE';

export const DEFAULT_MAINTENANCE_MESSAGE =
  'SIMA’HAD sedang diperbarui untuk peningkatan layanan. Silakan kembali beberapa saat lagi.';

export const MAINTENANCE_MESSAGE_MAX_LENGTH = 300;

/** Hanya peran ini yang boleh masuk & menyimpan data selama pemeliharaan. */
export const MAINTENANCE_ALLOWED_ROLES: readonly SystemRole[] = ['SUPER_ADMIN'];

export function isMaintenanceActive(dataset: { maintenance?: MaintenanceState | null } | null | undefined): boolean {
  return Boolean(dataset?.maintenance?.active);
}

export function canAccessDuringMaintenance(role: SystemRole | null | undefined): boolean {
  return Boolean(role) && MAINTENANCE_ALLOWED_ROLES.includes(role as SystemRole);
}

/** true bila pengguna dengan peran ini harus ditahan saat ini. */
export function isBlockedByMaintenance(
  dataset: { maintenance?: MaintenanceState | null } | null | undefined,
  role: SystemRole | null | undefined
): boolean {
  return isMaintenanceActive(dataset) && !canAccessDuringMaintenance(role);
}

export function normalizeMaintenanceMessage(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (!text) return DEFAULT_MAINTENANCE_MESSAGE;
  return text.slice(0, MAINTENANCE_MESSAGE_MAX_LENGTH);
}

export function buildMaintenanceState(
  active: boolean,
  message: unknown,
  startedBy: string,
  nowIso: string
): MaintenanceState {
  return {
    active,
    message: normalizeMaintenanceMessage(message),
    startedAt: nowIso,
    startedBy,
  };
}

export function toPublicMaintenanceInfo(
  state: MaintenanceState | null | undefined
): PublicMaintenanceInfo | null {
  if (!state?.active) return null;
  return {
    active: true,
    message: normalizeMaintenanceMessage(state.message),
    startedAt: state.startedAt,
  };
}

/**
 * Bila server berjalan lebih dari satu salinan (instance), status yang dinyalakan di satu salinan
 * dibagikan lewat catatan kecil di cloud. Status yang paling baru diubah (startedAt) yang dipakai.
 * Mengembalikan status baru bila harus diganti, atau null bila status lokal sudah yang terbaru.
 */
export function pickNewerMaintenance(
  local: MaintenanceState | null | undefined,
  remote: MaintenanceState | null | undefined
): MaintenanceState | null {
  if (!remote || typeof remote.startedAt !== 'string' || typeof remote.active !== 'boolean') return null;
  const remoteMs = Date.parse(remote.startedAt);
  if (!Number.isFinite(remoteMs)) return null;
  const localMs = local?.startedAt ? Date.parse(local.startedAt) : NaN;
  if (Number.isFinite(localMs) && localMs >= remoteMs) return null;
  return {
    active: remote.active,
    message: normalizeMaintenanceMessage(remote.message),
    startedAt: remote.startedAt,
    startedBy: typeof remote.startedBy === 'string' ? remote.startedBy : '',
  };
}

/** Isi respons 503 yang dikirim ke pengguna yang ditahan. */
export function buildMaintenanceErrorBody(state: MaintenanceState | null | undefined) {
  const info = toPublicMaintenanceInfo(state);
  return {
    error: `Mode Pemeliharaan: ${info?.message ?? DEFAULT_MAINTENANCE_MESSAGE}`,
    code: MAINTENANCE_ERROR_CODE,
    maintenance: info,
  };
}

/** Jalur API publik yang menyimpan data baru (pendaftaran, lupa sandi) dan ditutup selama pemeliharaan. */
export const MAINTENANCE_BLOCKED_PUBLIC_PATHS: readonly string[] = ['/auth/register', '/auth/forgot-password'];

/** Jalur API yang menerbitkan sesi login; hanya Super Admin yang diizinkan selama pemeliharaan. */
export const MAINTENANCE_LOGIN_PATHS: readonly string[] = ['/auth/login', '/auth/demo-login', '/auth/firebase-exchange'];
