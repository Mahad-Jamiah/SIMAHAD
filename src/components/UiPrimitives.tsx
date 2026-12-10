import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info, X } from 'lucide-react';
import type { ToastItem } from '../context/SimahadContext';

export function InstitutionLogo({
  logoDataUrl,
  size = 'md',
}: {
  logoDataUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims = size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-14 h-14 text-lg' : 'w-10 h-10 text-sm';

  if (logoDataUrl) {
    return (
      <img
        src={logoDataUrl}
        alt="Logo Resmi UPT. Ma’had Al-Jami’ah UIN Kendari"
        referrerPolicy="no-referrer"
        className={`${dims} object-contain rounded-lg bg-white p-1 border border-slate-200 shrink-0`}
      />
    );
  }

  // Non-fictional geometric monogram frame until official logo is uploaded by Super Admin
  return (
    <div
      className={`${dims} rounded-lg bg-[#005F99] text-[#EDC72A] border border-[#EDC72A]/40 flex items-center justify-center font-bold tracking-tight shrink-0 select-none`}
      aria-label="Monogram SIMA’HAD"
    >
      SH
    </div>
  );
}

/**
 * Clean unboxed semantic status text (follows zero-pill discipline — never color-only, always explicit text).
 */
export function StatusText({
  status,
  tone,
  label,
}: {
  status: string;
  tone?: 'success' | 'warning' | 'danger' | 'neutral' | 'primary';
  /** Teks tampilan khusus; bawaan: kode status tanpa garis bawah. */
  label?: string;
}) {
  const autoTone = (): 'success' | 'warning' | 'danger' | 'neutral' | 'primary' => {
    if (tone) return tone;
    const s = status.toUpperCase();
    if (['AKTIF', 'ACTIVE', 'HADIR', 'DISETUJUI', 'SELESAI', 'DIPUBLIKASIKAN', 'DITERBITKAN', 'TERSEDIA', 'OPEN'].includes(s)) {
      return 'success';
    }
    if (['TERLAMBAT', 'MENUNGGU', 'MENUNGGU_VERIFIKASI', 'MENUNGGU_PERSETUJUAN', 'PERLU_REVISI', 'HAMPIR_PENUH', 'KLARIFIKASI', 'PEMBINAAN', 'BERLANGSUNG', 'TERVERIFIKASI', 'DIVERIFIKASI', 'CUTI', 'DIPROSES'].includes(s)) {
      return 'warning';
    }
    if (['ALPA', 'DITOLAK', 'PENUH', 'NONAKTIF', 'INACTIVE', 'SUSPENDED', 'BERAT', 'DIBATALKAN', 'MENGUNDURKAN_DIRI'].includes(s)) {
      return 'danger';
    }
    if (['FINAL', 'IZIN', 'SAKIT', 'TERJADWAL'].includes(s)) {
      return 'primary';
    }
    return 'neutral';
  };

  const t = autoTone();
  const colorMap = {
    success: 'text-[#16A34A]',
    warning: 'text-[#D97706]',
    danger: 'text-[#DC2626]',
    primary: 'text-[#0075BA]',
    neutral: 'text-[#64748B]',
  };

  return (
    <span className={`text-xs font-semibold tracking-tight whitespace-nowrap ${colorMap[t]}`}>
      {label ?? status.replace(/_/g, ' ')}
    </span>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`bg-white border border-slate-200 rounded-xl w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden`}>
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-[#1E293B]">{title}</h2>
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Konfirmasi',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm text-[#64748B] leading-relaxed">{message}</p>
      <div className="flex items-center justify-end gap-3 mt-6">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium text-[#1E293B] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          Batal
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap ${
            danger ? 'bg-[#DC2626] hover:bg-red-700' : 'bg-[#005F99] hover:bg-[#0075BA]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
      <p className="text-sm font-semibold text-[#1E293B]">{title}</p>
      <p className="text-xs text-[#64748B] max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="pt-3">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-9 bg-slate-100 rounded-lg animate-pulse" />
      ))}
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => {
        const Icon = t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
        const iconColor =
          t.type === 'success' ? 'text-[#16A34A]' : t.type === 'error' ? 'text-[#DC2626]' : 'text-[#0075BA]';
        return (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto bg-white border border-slate-200 shadow-lg rounded-xl px-4 py-3 flex items-start gap-3"
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
            <p className="text-xs text-[#1E293B] leading-relaxed flex-1">{t.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Tutup notifikasi"
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) {
    return (
      <div className="flex items-center justify-between pt-3 text-xs text-[#64748B] tabular-nums">
        <span>Total {totalItems} data</span>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between pt-3 border-t border-slate-200 text-xs text-[#64748B] tabular-nums">
      <span>
        Halaman {page} dari {totalPages} · {totalItems} data
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-3 py-1.5 border border-slate-200 rounded-lg text-[#1E293B] hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
        >
          Sebelumnya
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="px-3 py-1.5 border border-slate-200 rounded-lg text-[#1E293B] hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
        >
          Berikutnya
        </button>
      </div>
    </div>
  );
}

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  leadingIcon?: React.ReactNode;
  inputClassName?: string;
}

export function PasswordInput({
  leadingIcon,
  inputClassName = '',
  className = '',
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`relative ${className}`}>
      {leadingIcon && (
        <span
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 flex items-center"
          aria-hidden="true"
        >
          {leadingIcon}
        </span>
      )}
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={`w-full ${leadingIcon ? 'pl-9' : 'pl-3'} pr-10 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#005F99]/20 focus:border-[#005F99] ${inputClassName}`}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded-md text-[#64748B] hover:text-[#093F69] hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99]"
      >
        {visible ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

