export const SIMAHAD_SESSION_COOKIE = 'simahad_session';
export const SESSION_COOKIE_MAX_AGE_SECONDS = 8 * 60 * 60;

export function parseCookieHeader(cookieHeader?: string | string[]): Record<string, string> {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader;
  if (!raw || typeof raw !== 'string') return {};
  const result: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function buildSessionSetCookieHeader(token: string, maxAgeSeconds = SESSION_COOKIE_MAX_AGE_SECONDS): string {
  const safeToken = encodeURIComponent(token);
  const maxAge = Math.max(0, Math.floor(maxAgeSeconds));
  return `${SIMAHAD_SESSION_COOKIE}=${safeToken}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`;
}

export function buildClearSessionCookieHeader(): string {
  return `${SIMAHAD_SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`;
}

export function isMutatingHttpMethod(method?: string): boolean {
  const upper = (method || 'GET').toUpperCase();
  return upper === 'POST' || upper === 'PUT' || upper === 'PATCH' || upper === 'DELETE';
}

export function hasTrustedCsrfSignal(headers: {
  'x-requested-with'?: string | string[];
  origin?: string | string[];
  'x-forwarded-host'?: string | string[];
  host?: string | string[];
}): boolean {
  const xrw = Array.isArray(headers['x-requested-with'])
    ? headers['x-requested-with'][0]
    : headers['x-requested-with'];
  if (xrw === 'SIMAHAD-SPA' || xrw === 'XMLHttpRequest') {
    return true;
  }

  const originRaw = Array.isArray(headers.origin) ? headers.origin[0] : headers.origin;
  if (!originRaw) return false;

  const fwdHostRaw = Array.isArray(headers['x-forwarded-host'])
    ? headers['x-forwarded-host'][0]
    : headers['x-forwarded-host'];
  const hostRaw = Array.isArray(headers.host) ? headers.host[0] : headers.host;
  const expectedHost = (fwdHostRaw?.split(',')[0] || hostRaw || '').trim().toLowerCase();
  if (!expectedHost) return false;

  try {
    const parsedOrigin = new URL(originRaw);
    return parsedOrigin.host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}
