/**
 * Aturan sapaan bersama untuk seluruh pesan WhatsApp SIMA'HAD yang ditujukan kepada pengguna.
 *
 *  - Musyrif/ah, Pengasuh, Pimpinan (Mudir/Sekretaris), Admin → "Ustadz" (laki-laki) / "Ustadzah" (perempuan)
 *  - Mudabbir/Mudabbirah, bila pengirimnya mahasantri       → "Kak"
 *  - Mahasantri, Alumni, atau Mudabbir dari pengurus        → nama saja
 *
 * Sapaan orang tua (Bapak/Ibu) diatur terpisah pada pesan untuk orang tua.
 */
import type { GenderType, SystemRole } from '../types/simahad.ts';

export const WA_SALAM_OPEN = 'Assalamu’alaikum Warahmatullahi Wabarakatuh';
export const WA_SALAM_CLOSE = 'Wassalamu’alaikum Warahmatullahi Wabarakatuh.';

const USTADZ_ROLES: SystemRole[] = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH', 'PIMPINAN'];

export interface GreetingRecipient {
  name: string;
  role?: SystemRole | null;
  gender?: GenderType | null;
}

/** Sapaan untuk penerima ("Ustadz", "Ustadzah", "Ustadz/Ustadzah", "Kak", atau "" bila tanpa sapaan). */
export function honorificFor(recipient: Pick<GreetingRecipient, 'role' | 'gender'>, senderRole?: SystemRole | null): string {
  const role = recipient.role;
  if (role && USTADZ_ROLES.includes(role)) {
    if (recipient.gender === 'PUTRA') return 'Ustadz';
    if (recipient.gender === 'PUTRI') return 'Ustadzah';
    return 'Ustadz/Ustadzah';
  }
  if (role === 'MUDABBIR' && senderRole === 'MAHASANTRI') return 'Kak';
  return '';
}

/** Sapaan yang sudah tertulis di depan nama akun (mis. "Ust.", "Ustadzah", "Kak"), agar tidak tertulis ganda. */
const LEADING_HONORIFIC = /^(?:ustadzah|ustadz|ustazah|ustaz|ustdz\.?|ustz\.?|ust\.?|kak)\s+/i;

/** Nama penerima beserta sapaannya, mis. "Ustadzah Siti Aminah" atau "Kak Rizky". */
export function addressRecipient(recipient: GreetingRecipient, senderRole?: SystemRole | null): string {
  const honorific = honorificFor(recipient, senderRole);
  const name = recipient.name.trim();
  if (!honorific) return name;
  return `${honorific} ${name.replace(LEADING_HONORIFIC, '').trim()}`;
}

/** Baris pembuka: "Assalamu’alaikum Warahmatullahi Wabarakatuh, Ustadz Ahmad". */
export function waGreetingLine(recipient: GreetingRecipient, senderRole?: SystemRole | null): string {
  return `${WA_SALAM_OPEN}, ${addressRecipient(recipient, senderRole)}`;
}

/**
 * Sebutan orang kedua di dalam isi pesan untuk penerima bergelar ("Ustadz"/"Ustadzah"),
 * atau fallback (mis. "Anda") bila penerima tidak bergelar Ustadz/Ustadzah.
 */
export function secondPersonFor(
  recipient: Pick<GreetingRecipient, 'role' | 'gender'>,
  senderRole: SystemRole | null | undefined,
  fallback: string
): string {
  const honorific = honorificFor(recipient, senderRole);
  return honorific && honorific !== 'Kak' ? honorific : honorific === 'Kak' ? 'Kakak' : fallback;
}
