import React, { useState } from 'react';
import { CheckCircle2, MessageCircle, PhoneOff } from 'lucide-react';
import { Modal } from './UiPrimitives';
import { buildPermitWaMessage, buildWhatsappLink, type PermitWaPlan } from '../lib/whatsapp';
import type { PermissionRequest } from '../types/simahad';

const EVENT_TITLES: Record<PermitWaPlan['event'], string> = {
  DIAJUKAN: 'Kabari Pengasuh/Musyrif(ah) lewat WhatsApp',
  REKOMENDASI: 'Kabari Mudir & Sekretaris lewat WhatsApp',
  DISETUJUI: 'Kabari persetujuan lewat WhatsApp',
  DITOLAK: 'Kabari penolakan lewat WhatsApp',
};

/**
 * Tombol "Kirim via WhatsApp": membuka WhatsApp di perangkat pengguna dengan nomor tujuan
 * dan pesan yang sudah terisi. Pengguna tinggal menekan Kirim di WhatsApp.
 */
export function WhatsAppNotifyModal({
  perm,
  plan,
  onClose,
}: {
  perm: PermissionRequest | null;
  plan: PermitWaPlan | null;
  onClose: () => void;
}) {
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [previewId, setPreviewId] = useState<string | null>(null);
  const open = Boolean(perm && plan);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <Modal
      open={open}
      title={plan ? EVENT_TITLES[plan.event] : 'WhatsApp'}
      subtitle="Pemberitahuan di aplikasi sudah terkirim otomatis."
      onClose={() => {
        setOpened({});
        setPreviewId(null);
        onClose();
      }}
    >
      {perm && plan && (
        <div className="space-y-3 text-xs">
          <p className="text-[#475569]">
            Tekan <strong>Kirim via WhatsApp</strong>: WhatsApp akan terbuka dengan nomor dan pesan yang sudah terisi. Tekan
            tombol kirim di WhatsApp untuk mengirimkannya dari nomor Anda.
          </p>
          <ul className="space-y-2">
            {plan.recipients.map((r) => {
              const message = buildPermitWaMessage(perm, plan, r, origin);
              return (
                <li key={r.userId} className="border border-slate-200 rounded-lg p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#1E293B]">{r.name}</p>
                      <p className="text-[#64748B]">
                        {r.roleLabel}
                        {r.phone ? ` · +${r.phone}` : ''}
                      </p>
                    </div>
                    {r.phone ? (
                      <a
                        href={buildWhatsappLink(r.phone, message)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpened((prev) => ({ ...prev, [r.userId]: true }))}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D]"
                      >
                        {opened[r.userId] ? <CheckCircle2 className="w-3.5 h-3.5" /> : <MessageCircle className="w-3.5 h-3.5" />}
                        {opened[r.userId] ? 'Buka lagi di WhatsApp' : 'Kirim via WhatsApp'}
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                        <PhoneOff className="w-3.5 h-3.5" /> Nomor WA belum diisi di profil
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewId(previewId === r.userId ? null : r.userId)}
                    className="text-[#0075BA] font-medium hover:underline"
                  >
                    {previewId === r.userId ? 'Sembunyikan isi pesan' : 'Lihat isi pesan'}
                  </button>
                  {previewId === r.userId && (
                    <pre className="whitespace-pre-wrap font-sans bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[#334155]">{message}</pre>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Modal>
  );
}
