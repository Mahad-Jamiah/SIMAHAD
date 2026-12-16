import crypto from 'node:crypto';
import type { AttendanceRecord, AttendanceSession, AttendanceStatus, Student } from '../types/simahad';

export const QR_ROTATION_TTL_MS = 20 * 60 * 1000; // 20 menit tepat

export interface SignedQrPayload {
  v: 1;
  tid: string; // unique random token id
  sid: string; // session id
  aid: string; // activity id
  fid: string; // scope floor id
  iat: number; // issued at ms
  exp: number; // expires at ms (clamped <= session closesAt)
}

export interface QrValidationInput {
  rawToken: string;
  student: Student;
  session: AttendanceSession;
  existingAttendances: AttendanceRecord[];
  activityStartIso: string;
  lateThresholdMinutes: number;
  nowMs: number;
  secret: string;
}

export interface QrValidationOutcome {
  ok: boolean;
  code:
    | 'VALID'
    | 'MALFORMED_TOKEN'
    | 'INVALID_SIGNATURE'
    | 'TOKEN_EXPIRED'
    | 'TOKEN_SUPERSEDED'
    | 'SESSION_CLOSED'
    | 'SCOPE_MISMATCH'
    | 'STUDENT_INACTIVE'
    | 'DUPLICATE_ATTENDANCE';
  message: string;
  status?: AttendanceStatus;
}

function toBase64Url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function fromBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signData(encodedPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

/**
 * Generates an HMAC-SHA256 signed dynamic QR token bound strictly to session, activity, and floor scope.
 * Never embeds NIM or any personal data.
 */
export function generateDynamicQrToken(params: {
  sessionId: string;
  activityId: string;
  scopeFloorId: string;
  sessionClosesAtMs: number;
  nowMs?: number;
  rotationTtlMs?: number;
  secret: string;
}): {
  tokenId: string;
  token: string;
  issuedAt: string;
  expiresAt: string;
} {
  const nowMs = params.nowMs ?? Date.now();
  const ttlMs = params.rotationTtlMs ?? QR_ROTATION_TTL_MS;
  const clampedExp = Math.min(nowMs + ttlMs, params.sessionClosesAtMs);
  const tokenId = `qr_${crypto.randomBytes(12).toString('hex')}`;

  const payload: SignedQrPayload = {
    v: 1,
    tid: tokenId,
    sid: params.sessionId,
    aid: params.activityId,
    fid: params.scopeFloorId,
    iat: nowMs,
    exp: clampedExp,
  };

  const encoded = toBase64Url(JSON.stringify(payload));
  const sig = signData(encoded, params.secret);
  const token = `SMH1.${encoded}.${sig}`;

  return {
    tokenId,
    token,
    issuedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(clampedExp).toISOString(),
  };
}

/**
 * Turunan token khusus satu lantai untuk sesi lingkup seluruh mahasantri/asrama (scopeFloorId 'ALL').
 * Memakai tid/iat/exp yang sama dengan token aktif sesi sehingga ikut kedaluwarsa saat sesi dirotasi,
 * namun fid terkunci pada lantai Mudabbir/Mudabbirah sehingga hanya mahasantri lantai itu yang diterima.
 * Deterministik: masukan yang sama menghasilkan token yang sama (QR tidak berubah setiap muat ulang).
 */
export function deriveFloorBoundQrToken(
  session: Pick<AttendanceSession, 'id' | 'activityId' | 'activeTokenId' | 'tokenIssuedAt' | 'tokenExpiresAt'>,
  floorId: string,
  secret: string
): string {
  const payload: SignedQrPayload = {
    v: 1,
    tid: session.activeTokenId,
    sid: session.id,
    aid: session.activityId,
    fid: floorId,
    iat: Date.parse(session.tokenIssuedAt),
    exp: Date.parse(session.tokenExpiresAt),
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  return `SMH1.${encoded}.${signData(encoded, secret)}`;
}

export function verifyAndParseQrToken(
  rawToken: string,
  secret: string
): { valid: true; payload: SignedQrPayload } | { valid: false; code: 'MALFORMED_TOKEN' | 'INVALID_SIGNATURE' } {
  const parts = String(rawToken ?? '').trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'SMH1') {
    return { valid: false, code: 'MALFORMED_TOKEN' };
  }
  const [, encoded, providedSig] = parts;
  const expectedSig = signData(encoded, secret);

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, code: 'INVALID_SIGNATURE' };
  }

  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as SignedQrPayload;
    if (!parsed.tid || !parsed.sid || !parsed.aid || !parsed.fid || typeof parsed.exp !== 'number') {
      return { valid: false, code: 'MALFORMED_TOKEN' };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, code: 'MALFORMED_TOKEN' };
  }
}

/**
 * Authoritative server-side QR attendance validation enforcing:
 * 1. Signature integrity
 * 2. Session OPEN & within close window
 * 3. Active (non-superseded) token & 20-min expiry
 * 4. Student active status & floor scope matching (blocks cross-floor scans)
 * 5. Atomic duplicate prevention (1 valid record per student per session)
 * 6. Server timestamp late calculation
 */
export function validateQrAttendanceScan(input: QrValidationInput): QrValidationOutcome {
  const parsed = verifyAndParseQrToken(input.rawToken, input.secret);
  if (!parsed.valid) {
    return {
      ok: false,
      code: parsed.code,
      message:
        parsed.code === 'INVALID_SIGNATURE'
          ? 'Tanda tangan QR Code tidak valid atau telah dimodifikasi.'
          : 'Format QR Code presensi tidak dikenali.',
    };
  }

  const { payload } = parsed;

  if (input.session.status !== 'OPEN') {
    return {
      ok: false,
      code: 'SESSION_CLOSED',
      message: 'Sesi presensi telah ditutup oleh petugas.',
    };
  }

  const sessionClosesMs = new Date(input.session.closesAt).getTime();
  if (input.nowMs > sessionClosesMs) {
    return {
      ok: false,
      code: 'SESSION_CLOSED',
      message: 'Waktu sesi presensi telah berakhir.',
    };
  }

  if (payload.sid !== input.session.id || payload.tid !== input.session.activeTokenId) {
    return {
      ok: false,
      code: 'TOKEN_SUPERSEDED',
      message: 'QR Code ini sudah kedaluwarsa karena telah diperbarui dengan token terbaru.',
    };
  }

  if (input.nowMs > payload.exp) {
    return {
      ok: false,
      code: 'TOKEN_EXPIRED',
      message: 'Masa berlaku QR Code (20 menit) telah habis. Minta Mudabbir/Mudabbirah memperbarui QR.',
    };
  }

  if (input.student.coachingStatus !== 'AKTIF') {
    return {
      ok: false,
      code: 'STUDENT_INACTIVE',
      message: 'Status pembinaan mahasantri tidak aktif untuk presensi sesi ini.',
    };
  }

  const isAllStudentsScope = payload.fid === 'ALL' && input.session.scopeFloorId === 'ALL';
  // Token khusus lantai dari sesi seluruh asrama (ditampilkan Mudabbir/Mudabbirah): hanya mahasantri lantai tersebut
  const isFloorBoundFromBroadSession = payload.fid !== 'ALL' && input.session.scopeFloorId === 'ALL';
  if (
    (isAllStudentsScope || isFloorBoundFromBroadSession) &&
    input.session.scopeDormitoryId &&
    input.session.scopeDormitoryId !== 'ALL' &&
    input.student.dormitoryId !== input.session.scopeDormitoryId
  ) {
    return {
      ok: false,
      code: 'SCOPE_MISMATCH',
      message: 'Presensi ditolak: QR Code ini khusus untuk gedung asrama lain.',
    };
  }
  if (
    !isAllStudentsScope &&
    (input.student.floorId !== payload.fid ||
      (!isFloorBoundFromBroadSession && input.student.floorId !== input.session.scopeFloorId))
  ) {
    return {
      ok: false,
      code: 'SCOPE_MISMATCH',
      message: 'Presensi ditolak: QR Code ini khusus untuk lantai penugasan lain.',
    };
  }

  const duplicate = input.existingAttendances.find(
    (att) => att.sessionId === input.session.id && att.studentId === input.student.id && att.status !== 'BELUM_TERCATAT'
  );
  if (duplicate) {
    return {
      ok: false,
      code: 'DUPLICATE_ATTENDANCE',
      message: `Presensi ganda ditolak: kehadiran Anda pada sesi ini sudah tercatat (${duplicate.status}).`,
    };
  }

  const activityStartMs = new Date(input.activityStartIso).getTime();
  const lateCutoffMs = activityStartMs + input.lateThresholdMinutes * 60 * 1000;
  const computedStatus: AttendanceStatus =
    !Number.isNaN(activityStartMs) && input.nowMs > lateCutoffMs ? 'TERLAMBAT' : 'HADIR';

  return {
    ok: true,
    code: 'VALID',
    status: computedStatus,
    message:
      computedStatus === 'TERLAMBAT'
        ? 'Presensi berhasil dicatat dengan status Terlambat.'
        : 'Presensi berhasil dicatat dengan status Hadir.',
  };
}
