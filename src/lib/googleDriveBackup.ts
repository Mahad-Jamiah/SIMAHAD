import type { SimahadDataset } from '../types/simahad';

export const DRIVE_BACKUP_FOLDER_NAME = 'SIMAHAD_Auto_Backups_UIN_Kendari';
export const DRIVE_BACKUP_FILE_PREFIX = 'SIMAHAD_AutoBackup_';

export interface DriveBackupFileItem {
  id: string;
  name: string;
  createdTime: string;
  modifiedTime: string;
  sizeBytes: number;
  webViewLink?: string;
}

export interface DriveBackupUploadResult {
  fileId: string;
  fileName: string;
  folderId: string;
  uploadedAt: string;
  sizeBytes: number;
  webViewLink?: string;
}

export interface ParsedDriveBackupResult {
  ok: boolean;
  dataset?: Partial<SimahadDataset>;
  /** Hash kata sandi yang ikut dicadangkan (bila ada). */
  credentials?: unknown;
  exportedAt?: string;
  summary?: {
    users: number;
    students: number;
    attendances: number;
  };
  error?: string;
}

const NON_MUTATING_OR_EXCLUDED_PATHS = [
  '/api/auth/',
  '/api/public/',
  '/api/state',
  '/api/admin/export-backup',
  '/api/admin/cloud-push-all',
];

/**
 * Pure helper: determines whether an API request performed by an authenticated
 * Super Admin should trigger a debounced automatic Google Drive snapshot backup.
 */
export function shouldTriggerAutoDriveBackup(url: string, method?: string): boolean {
  const normalizedMethod = (method || 'GET').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(normalizedMethod)) {
    return false;
  }
  const cleanPath = url.split('?')[0].trim();
  if (!cleanPath.startsWith('/api/')) {
    return false;
  }
  for (const excluded of NON_MUTATING_OR_EXCLUDED_PATHS) {
    if (cleanPath === excluded || cleanPath.startsWith(excluded)) {
      return false;
    }
  }
  return true;
}

/**
 * Pure helper: generates a deterministic, non-destructive timestamped JSON
 * filename so automatic backups create a fresh snapshot without silently
 * overwriting existing Drive files.
 */
export function buildDriveBackupFileName(isoTimestamp: string, triggerTag: 'AUTO' | 'MANUAL' = 'AUTO'): string {
  const d = new Date(isoTimestamp);
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${safeDate.getUTCFullYear()}-${pad(safeDate.getUTCMonth() + 1)}-${pad(safeDate.getUTCDate())}_${pad(
    safeDate.getUTCHours()
  )}-${pad(safeDate.getUTCMinutes())}-${pad(safeDate.getUTCSeconds())}UTC`;
  const suffix = triggerTag === 'MANUAL' ? '_Manual' : '';
  return `${DRIVE_BACKUP_FILE_PREFIX}${stamp}${suffix}.json`;
}

/**
 * Pure helper: formats RFC 2046 multipart/related payload for Google Drive v3
 * upload endpoint (`uploadType=multipart`).
 */
export function buildDriveMultipartBody(
  metadata: Record<string, unknown>,
  jsonContent: string,
  boundary = 'simahad_drive_boundary_v1'
): { contentType: string; body: string } {
  const delimiter = `--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;
  const body =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    '\r\n' +
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    jsonContent +
    closeDelimiter;

  return {
    contentType: `multipart/related; boundary=${boundary}`,
    body,
  };
}

/**
 * Pure helper: validates downloaded Google Drive backup JSON payload before
 * submitting to `/api/admin/restore-backup`.
 */
export function parseDriveBackupPayload(rawText: string): ParsedDriveBackupResult {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const candidate = (parsed?.dataset ?? parsed) as Partial<SimahadDataset> | undefined;
    if (
      !candidate ||
      typeof candidate !== 'object' ||
      !candidate.institution ||
      !Array.isArray(candidate.users) ||
      !Array.isArray(candidate.students)
    ) {
      return {
        ok: false,
        error: 'Berkas cadangan Google Drive tidak memiliki struktur dataset SIMA’HAD yang valid.',
      };
    }
    return {
      ok: true,
      dataset: candidate,
      credentials: parsed?.credentials,
      exportedAt: typeof parsed?.exportedAt === 'string' ? parsed.exportedAt : undefined,
      summary: {
        users: candidate.users.length,
        students: candidate.students.length,
        attendances: Array.isArray(candidate.attendances) ? candidate.attendances.length : 0,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Gagal membaca berkas JSON cadangan dari Google Drive.',
    };
  }
}

/**
 * Pure helper: selects older snapshot files beyond the desired retention count
 * (used only when the user explicitly confirms cleanup of old Drive backups).
 */
export function selectDriveRetentionToPrune(
  files: DriveBackupFileItem[],
  keepLatestCount = 10
): DriveBackupFileItem[] {
  const safeKeep = Math.max(1, keepLatestCount);
  const sorted = [...files].sort(
    (a, b) => Date.parse(b.modifiedTime || b.createdTime) - Date.parse(a.modifiedTime || a.createdTime)
  );
  return sorted.slice(safeKeep);
}

export function formatFileSizeShort(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ============================================================================
// GOOGLE DRIVE REST v3 CLIENT (Client-Side OAuth Bearer Token ONLY)
// ============================================================================

async function driveJsonFetch<T>(url: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 || res.status === 403) {
    throw new Error('DRIVE_AUTH_EXPIRED');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let cleanMsg = errText.replace(/\s+/g, ' ').trim();
    try {
      const parsed = JSON.parse(errText) as { error?: { message?: string } | string };
      if (typeof parsed?.error === 'string') cleanMsg = parsed.error;
      else if (parsed?.error?.message) cleanMsg = parsed.error.message;
    } catch {
      // keep flattened text
    }
    throw new Error(`Google Drive API gagal (${res.status}): ${cleanMsg.slice(0, 180)}`);
  }
  if (res.status === 204) {
    return {} as T;
  }
  return (await res.json()) as T;
}

/**
 * Finds or creates the dedicated SIMA’HAD backup folder in Google Drive
 * (within `drive.file` app-scoped permissions).
 */
export async function ensureSimahadDriveFolder(accessToken: string): Promise<string> {
  const q = encodeURIComponent(
    `name='${DRIVE_BACKUP_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const listRes = await driveJsonFetch<{ files?: Array<{ id: string; name: string }> }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`,
    accessToken
  );
  if (listRes.files && listRes.files.length > 0) {
    return listRes.files[0].id;
  }

  const created = await driveJsonFetch<{ id: string }>(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: DRIVE_BACKUP_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  return created.id;
}

/**
 * Creates a brand-new timestamped JSON backup snapshot inside the SIMA’HAD Drive folder.
 * Non-destructive: creates a new file without overwriting or deleting existing user files.
 */
export async function uploadBackupSnapshotToDrive(
  accessToken: string,
  backupPackage: Record<string, unknown>,
  triggerTag: 'AUTO' | 'MANUAL' = 'AUTO'
): Promise<DriveBackupUploadResult> {
  const folderId = await ensureSimahadDriveFolder(accessToken);
  const nowIso = new Date().toISOString();
  const fileName = buildDriveBackupFileName(nowIso, triggerTag);
  const jsonContent = JSON.stringify(backupPackage, null, 2);

  const boundary = `simahad_b_${Date.now().toString(36)}`;
  const { contentType, body } = buildDriveMultipartBody(
    {
      name: fileName,
      mimeType: 'application/json',
      parents: [folderId],
      description: 'Cadangan otomatis sistem SIMA’HAD UPT. Ma’had Al-Jami’ah UIN Kendari',
    },
    jsonContent,
    boundary
  );

  const uploaded = await driveJsonFetch<{ id: string; name: string; size?: string; webViewLink?: string }>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body,
    }
  );

  return {
    fileId: uploaded.id,
    fileName: uploaded.name || fileName,
    folderId,
    uploadedAt: nowIso,
    sizeBytes: uploaded.size ? Number(uploaded.size) : new Blob([jsonContent]).size,
    webViewLink: uploaded.webViewLink,
  };
}

/**
 * Lists all SIMA’HAD backup snapshots stored inside the dedicated Google Drive folder.
 */
export async function listDriveBackupSnapshots(accessToken: string): Promise<DriveBackupFileItem[]> {
  const folderId = await ensureSimahadDriveFolder(accessToken);
  const q = encodeURIComponent(
    `'${folderId}' in parents and mimeType='application/json' and trashed=false`
  );
  const res = await driveJsonFetch<{
    files?: Array<{
      id: string;
      name: string;
      createdTime?: string;
      modifiedTime?: string;
      size?: string;
      webViewLink?: string;
    }>;
  }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=25&fields=files(id,name,createdTime,modifiedTime,size,webViewLink)`,
    accessToken
  );

  return (res.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    createdTime: f.createdTime || f.modifiedTime || new Date().toISOString(),
    modifiedTime: f.modifiedTime || f.createdTime || new Date().toISOString(),
    sizeBytes: f.size ? Number(f.size) : 0,
    webViewLink: f.webViewLink,
  }));
}

/**
 * Downloads the raw JSON content of a specific SIMA’HAD backup file from Google Drive.
 */
export async function downloadDriveBackupSnapshot(
  accessToken: string,
  fileId: string
): Promise<ParsedDriveBackupResult> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401 || res.status === 403) {
    throw new Error('DRIVE_AUTH_EXPIRED');
  }
  if (!res.ok) {
    throw new Error(`Gagal mengunduh berkas dari Google Drive (${res.status}).`);
  }
  const rawText = await res.text();
  return parseDriveBackupPayload(rawText);
}

/**
 * Deletes a SIMA’HAD backup file from Google Drive.
 * MUST ONLY be called after an explicit user confirmation dialog.
 */
export async function deleteDriveBackupSnapshot(accessToken: string, fileId: string): Promise<void> {
  await driveJsonFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}
