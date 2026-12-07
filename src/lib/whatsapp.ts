/**
 * Pemberitahuan WhatsApp perizinan dengan tombol "Kirim via WhatsApp" (wa.me).
 *
 * SIMA'HAD tidak mengirim pesan sendiri: pengguna yang bertindak menekan tombol,
 * WhatsApp terbuka di perangkatnya dengan nomor tujuan dan pesan yang sudah terisi,
 * lalu ia menekan Kirim. Pesan terkirim dari nomor WA pribadi pengguna tersebut.
 *
 * Matriks penerima WA (pengurus lain cukup pemberitahuan di aplikasi):
 *  - Mahasantri mengajukan          → Pengasuh/Musyrif(ah) yang dituju
 *  - Pengasuh menyetujui/menolak    → Mahasantri
 *  - Pengasuh merekomendasikan      → Mudir & Sekretaris (mahasantri cukup di aplikasi)
 *  - Pimpinan menyetujui/menolak    → Mahasantri & Pengasuh perekomendasi
 */
import type { PermissionRequest, Student } from '../types/simahad.ts';
import { formatDateTimeWita, formatDateWita } from './domainLogic.ts';

export type PermitWaEvent = 'DIAJUKAN' | 'REKOMENDASI' | 'DISETUJUI' | 'DITOLAK';
export type PermitWaRecipientKind = 'PENGASUH' | 'PIMPINAN' | 'MAHASANTRI';

export interface PermitWaRecipient {
  userId: string;
  name: string;
  roleLabel: string;
  kind: PermitWaRecipientKind;
  /** Nomor WA ternormalisasi (62…), atau null bila belum diisi/tidak valid. */
  phone: string | null;
}

export interface PermitWaPlan {
  event: PermitWaEvent;
  actorName: string;
  recipients: PermitWaRecipient[];
}

/** Ubah nomor Indonesia ke format internasional tanpa "+": 0812… / +62 812… / 812… → 62812… */
export function normalizeWhatsappNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = String(raw).replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  if (!/^\d{10,15}$/.test(digits)) return null;
  if (digits.startsWith('62') && !digits.startsWith('628')) return null;
  return digits;
}

export function buildWhatsappLink(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** Peristiwa terakhir pada izin yang layak dikirimkan lewat WA, beserta pelakunya. */
export function lastPermitWaEvent(perm: PermissionRequest): { event: PermitWaEvent; actorId: string; actorName: string } | null {
  const last = perm.history[perm.history.length - 1];
  if (!last) return null;
  const map: Partial<Record<typeof last.decision, PermitWaEvent>> = {
    DIAJUKAN: 'DIAJUKAN',
    VERIFIKASI: 'REKOMENDASI',
    DISETUJUI: 'DISETUJUI',
    DITOLAK: 'DITOLAK',
  };
  const event = map[last.decision];
  if (!event) return null;
  return { event, actorId: last.actorId, actorName: last.actorName };
}

/** Siapa yang menerima WA untuk suatu peristiwa (tanpa nomor; nomor diisi server). */
export function permitWaRecipientIds(
  perm: PermissionRequest,
  event: PermitWaEvent,
  actorId: string,
  ctx: { pimpinanIds: string[]; dormPengasuhIds: string[] }
): Array<{ userId: string; kind: PermitWaRecipientKind }> {
  const out: Array<{ userId: string; kind: PermitWaRecipientKind }> = [];
  const add = (userId: string | undefined, kind: PermitWaRecipientKind) => {
    if (!userId || userId === actorId || out.some((r) => r.userId === userId)) return;
    out.push({ userId, kind });
  };
  if (event === 'DIAJUKAN') {
    if (perm.reviewerId) add(perm.reviewerId, 'PENGASUH');
    else ctx.dormPengasuhIds.forEach((id) => add(id, 'PENGASUH'));
  } else if (event === 'REKOMENDASI') {
    ctx.pimpinanIds.forEach((id) => add(id, 'PIMPINAN'));
  } else {
    add(perm.userId, 'MAHASANTRI');
    // Keputusan Pimpinan juga dikabarkan ke Pengasuh yang merekomendasikan/dituju.
    if (ctx.pimpinanIds.includes(actorId)) add(perm.recommendation?.byId ?? perm.reviewerId, 'PENGASUH');
  }
  return out;
}

/** Isi pesan WA; appOrigin dipakai untuk tautan ke SIMA'HAD. */
export function buildPermitWaMessage(
  perm: PermissionRequest,
  plan: Pick<PermitWaPlan, 'event' | 'actorName'>,
  recipient: PermitWaRecipient,
  appOrigin: string
): string {
  const period = `${formatDateTimeWita(perm.startTime)} s.d. ${formatDateTimeWita(perm.endTime)}`;
  const detail = [
    `• Mahasantri: ${perm.studentName} (${perm.nim})`,
    `• Jenis: ${perm.type}`,
    perm.destination ? `• Tujuan: ${perm.destination}` : null,
    `• Waktu: ${period}`,
    `• Kode: ${perm.code}`,
  ]
    .filter(Boolean)
    .join('\n');
  const link = `${appOrigin}/app/perizinan`;
  const lastNote = perm.history[perm.history.length - 1]?.note;
  const lines: Array<string | null> = [`Assalamu’alaikum, ${recipient.name}`, ''];

  switch (plan.event) {
    case 'DIAJUKAN':
      lines.push(`Saya mengajukan izin melalui SIMA’HAD dan memohon pertimbangan Ustadz/Ustadzah:`, detail, `• Alasan: ${perm.reason}`);
      break;
    case 'REKOMENDASI':
      lines.push(
        `Saya merekomendasikan pengajuan izin berikut untuk mendapat persetujuan Mudir/Sekretaris Ma’had:`,
        detail,
        perm.recommendation?.note ? `• Catatan: ${perm.recommendation.note}` : null
      );
      break;
    case 'DISETUJUI':
      if (recipient.kind === 'MAHASANTRI') {
        lines.push(`Pengajuan izin Anda telah DISETUJUI oleh ${plan.actorName}.`, detail);
      } else {
        lines.push(`Izin yang Ustadz/Ustadzah rekomendasikan telah DISETUJUI oleh ${plan.actorName}.`, detail);
      }
      if (perm.permitLetter) {
        lines.push(`• No. Surat Izin: ${perm.permitLetter.number}`, `Verifikasi surat: ${appOrigin}/verifikasi/${perm.permitLetter.verificationCode}`);
      }
      break;
    case 'DITOLAK':
      if (recipient.kind === 'MAHASANTRI') {
        lines.push(`Mohon maaf, pengajuan izin Anda DITOLAK oleh ${plan.actorName}.`, detail);
      } else {
        lines.push(`Izin yang Ustadz/Ustadzah rekomendasikan DITOLAK oleh ${plan.actorName}.`, detail);
      }
      if (lastNote) lines.push(`• Alasan: ${lastNote}`);
      break;
  }
  lines.push('', `Selengkapnya di SIMA’HAD: ${link}`, '', `— ${plan.actorName}`);
  return lines.filter((l): l is string => l !== null).join('\n');
}

export type ParentCoachingCategory = 'JURNAL' | 'EVALUASI' | 'KEDISIPLINAN' | 'PRESTASI';

export interface ParentWaRecipient {
  relation: 'AYAH' | 'IBU';
  name: string;
  roleLabel: string;
  phone: string | null;
}

export interface ParentCoachingWaPlan {
  category: ParentCoachingCategory;
  studentId: string;
  studentName: string;
  nim: string;
  actorName: string;
  actorRoleLabel: string;
  title: string;
  note: string;
  recommendation?: string;
  dateLabel: string;
  recipients: ParentWaRecipient[];
}

export function buildParentWaRecipientsFromStudent(
  student: Pick<Student, 'fatherName' | 'fatherPhone' | 'motherName' | 'motherPhone'>
): ParentWaRecipient[] {
  return [
    {
      relation: 'AYAH',
      name: student.fatherName?.trim() || 'Ayah Kandung',
      roleLabel: 'Ayah Kandung Mahasantri',
      phone: normalizeWhatsappNumber(student.fatherPhone),
    },
    {
      relation: 'IBU',
      name: student.motherName?.trim() || 'Ibu Kandung',
      roleLabel: 'Ibu Kandung Mahasantri',
      phone: normalizeWhatsappNumber(student.motherPhone),
    },
  ];
}

const PARENT_COACHING_HEADING: Record<ParentCoachingCategory, string> = {
  JURNAL: 'Laporan Catatan Pembinaan & Pengasuhan',
  EVALUASI: 'Laporan Evaluasi Pembinaan Mahasantri (LHPM)',
  KEDISIPLINAN: 'Laporan Pembinaan Kedisiplinan Edukatif',
  PRESTASI: 'Kabar Prestasi & Apresiasi Mahasantri',
};

export function buildParentCoachingWaMessage(
  plan: ParentCoachingWaPlan,
  recipient: ParentWaRecipient,
  appOrigin: string
): string {
  const greeting =
    recipient.relation === 'AYAH'
      ? `Assalamu’alaikum Warahmatullahi Wabarakatuh, Bapak ${recipient.name}`
      : `Assalamu’alaikum Warahmatullahi Wabarakatuh, Ibu ${recipient.name}`;
  const lines: Array<string | null> = [
    greeting,
    '',
    `Kami dari UPT. Ma’had Al-Jami’ah UIN Kendari menyampaikan *${PARENT_COACHING_HEADING[plan.category]}* ananda:`,
    `• Nama Mahasantri: ${plan.studentName}`,
    `• NIM: ${plan.nim}`,
    `• Tanggal: ${plan.dateLabel || formatDateWita(new Date().toISOString())}`,
    `• Topik / Agenda: ${plan.title}`,
    '',
    `*Catatan Pembina:*`,
    plan.note.trim() || '-',
    plan.recommendation && plan.recommendation.trim() && plan.recommendation.trim() !== '-'
      ? `\n*Rekomendasi / Tindak Lanjut:*\n${plan.recommendation.trim()}`
      : null,
    '',
    'Mohon doa, dukungan, serta pendampingan orang tua demi keberhasilan pembinaan ananda selama berada di asrama.',
    appOrigin ? `Portal SIMA’HAD: ${appOrigin}` : null,
    '',
    `Hormat kami,`,
    `${plan.actorName} (${plan.actorRoleLabel})`,
  ];
  return lines.filter((l): l is string => l !== null).join('\n');
}

