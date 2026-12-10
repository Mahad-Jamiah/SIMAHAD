import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, MessageCircle, PhoneOff } from 'lucide-react';
import { Modal } from './UiPrimitives';
import {
  buildParentCoachingWaMessage,
  buildWhatsappLink,
  type ParentCoachingWaPlan,
} from '../lib/whatsapp';

const CATEGORY_TITLES: Record<ParentCoachingWaPlan['category'], string> = {
  JURNAL: 'Kirim Catatan Pembinaan ke Orang Tua (WhatsApp)',
  EVALUASI: 'Kirim Laporan Evaluasi Akhir ke Orang Tua (WhatsApp)',
  KEDISIPLINAN: 'Kirim Catatan Kedisiplinan ke Orang Tua (WhatsApp)',
  PRESTASI: 'Kabar Prestasi Mahasantri ke Orang Tua (WhatsApp)',
  SURAT_PEMBINAAN: 'Kirim Surat Resmi Pembinaan ke Orang Tua (WhatsApp)',
};

export function ParentWhatsAppRecipientsPanel({
  plan,
}: {
  plan: ParentCoachingWaPlan;
}) {
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [draftMessages, setDraftMessages] = useState<Record<string, string>>({});
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  useEffect(() => {
    setOpened({});
    setPreviewKey(null);
    setDraftMessages({});
  }, [plan]);

  const isLetter = plan.category === 'SURAT_PEMBINAAN';

  return (
    <div className="space-y-4 text-xs">
      <div className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-[#093F69] inline-flex items-center gap-1.5">
            {isLetter && <FileText className="w-3.5 h-3.5 text-[#005F99]" />}
            {isLetter ? 'Ringkasan Surat Pembinaan Diterbitkan' : 'Ringkasan Catatan Pembinaan'}
          </p>
          {plan.letterNumber && (
            <span className="font-mono text-[11px] font-semibold text-[#005F99]">
              No. {plan.letterNumber}
            </span>
          )}
        </div>
        {plan.letterType && (
          <p className="text-[11px] font-medium text-[#1E293B]">
            {plan.letterType} — {plan.title}
          </p>
        )}
        {(!isLetter || (plan.note && plan.note.trim() !== plan.title.trim())) && (
          <p className="text-[#334155] leading-relaxed whitespace-pre-line">{plan.note || '-'}</p>
        )}
        {plan.recommendation && plan.recommendation.trim() !== '-' && (
          <p className="text-[#005F99]">
            <strong>Rekomendasi / Tindak Lanjut:</strong> {plan.recommendation}
          </p>
        )}
      </div>

      <p className="text-[#475569]">
        Klik <strong>Kirim via WhatsApp</strong> untuk mengirim pemberitahuan ke nomor WhatsApp orang tua (Ayah / Ibu Kandung) yang diisi mahasantri pada formulir profil awal.
      </p>

      <ul className="space-y-2.5">
        {plan.recipients.map((r) => {
          const key = r.relation;
          const defaultMessage = buildParentCoachingWaMessage(plan, r, origin);
          const message = draftMessages[key] ?? defaultMessage;
          return (
            <li key={key} className="border border-slate-200 rounded-lg p-3.5 space-y-2.5 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#1E293B]">{r.name}</p>
                  <p className="text-[#64748B] tabular-nums">
                    {r.roleLabel}
                    {r.phone ? ` · +${r.phone}` : ''}
                  </p>
                </div>
                {r.phone ? (
                  <a
                    href={buildWhatsappLink(r.phone, message)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpened((prev) => ({ ...prev, [key]: true }))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D] whitespace-nowrap"
                  >
                    {opened[key] ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <MessageCircle className="w-3.5 h-3.5" />
                    )}
                    {opened[key] ? 'Buka Lagi di WhatsApp' : 'Kirim via WhatsApp'}
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                    <PhoneOff className="w-3.5 h-3.5" /> Nomor WA belum diisi pada profil mahasantri
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPreviewKey(previewKey === key ? null : key)}
                  className="text-[#0075BA] font-medium hover:underline"
                >
                  {previewKey === key ? 'Sembunyikan & tutup editor pesan' : 'Lihat / edit isi pesan'}
                </button>
                {draftMessages[key] !== undefined && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraftMessages((prev) => {
                        const next = { ...prev };
                        delete next[key];
                        return next;
                      })
                    }
                    className="text-[#64748B] hover:text-[#1E293B]"
                  >
                    Reset teks standar
                  </button>
                )}
              </div>

              {previewKey === key && (
                <textarea
                  rows={9}
                  value={message}
                  onChange={(e) => setDraftMessages((prev) => ({ ...prev, [key]: e.target.value }))}
                  aria-label={`Isi pesan WhatsApp untuk ${r.roleLabel}`}
                  className="w-full font-sans bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[#334155] leading-relaxed"
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ParentWhatsAppNotifyModal({
  plan,
  onClose,
}: {
  plan: ParentCoachingWaPlan | null;
  onClose: () => void;
}) {
  return (
    <Modal
      open={Boolean(plan)}
      title={plan ? CATEGORY_TITLES[plan.category] : 'Laporan WhatsApp Orang Tua'}
      subtitle={
        plan
          ? `Mahasantri: ${plan.studentName} (${plan.nim}) · ${plan.letterType || plan.title}`
          : undefined
      }
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      {plan && <ParentWhatsAppRecipientsPanel plan={plan} />}
    </Modal>
  );
}
