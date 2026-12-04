import React, { useState } from 'react';
import jsPDF from 'jspdf';
import { Download, Eye, FileText, Plus, Printer, XCircle } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { InstitutionLogo, LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { formatDateWita } from '../lib/domainLogic';
import type { LetterRecord } from '../types/simahad';

const LETTER_TYPES = [
  'Surat Keterangan Tinggal di Asrama',
  'Surat Keterangan Aktif Pembinaan',
  'Surat Keterangan Selesai Pembinaan',
  'Surat Izin Resmi',
  'Surat Pembinaan / Peringatan',
  'Surat Masuk',
  'Surat Keluar',
];

export default function LettersPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [createOpen, setCreateOpen] = useState(false);
  const [previewLetter, setPreviewLetter] = useState<LetterRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    direction: user?.role === 'MAHASANTRI' ? 'PENGAJUAN_MAHASANTRI' : 'KELUAR',
    type: LETTER_TYPES[0],
    subject: '',
    letterNumber: '',
  });

  if (loading || !dataset || !user) return <LoadingSkeleton rows={5} />;

  const canProcess = ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PIMPINAN', 'PENGASUH'].includes(user.role);
  const inst = dataset.institution;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/letters', { method: 'POST', body: JSON.stringify(form) });
      await refreshState();
      setCreateOpen(false);
      setForm({ ...form, subject: '', letterNumber: '' });
      pushToast('success', 'Dokumen/pengajuan surat berhasil dicatat.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membuat surat.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatus(id: string, status: string, dispositionNote?: string) {
    try {
      await apiFetch(`/api/letters/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status, dispositionNote }),
      });
      await refreshState();
      pushToast('success', `Status dokumen surat diperbarui ke ${status}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui status surat.');
    }
  }

  function handleDownloadLetterPdf(letter: LetterRecord) {
    const docPdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = docPdf.internal.pageSize.getWidth();

    // Kop Surat Resmi
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(11);
    docPdf.text('KEMENTERIAN AGAMA REPUBLIK INDONESIA', pageW / 2, 18, { align: 'center' });
    docPdf.setFontSize(13);
    docPdf.text(inst.parentInstitution.toUpperCase(), pageW / 2, 24, { align: 'center' });
    docPdf.setFontSize(12);
    docPdf.text(inst.unitName.toUpperCase(), pageW / 2, 30, { align: 'center' });
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(9);
    docPdf.text(inst.address, pageW / 2, 35, { align: 'center' });
    docPdf.text(`Telp. ${inst.phone} | Email: ${inst.email} | Website: ${inst.website}`, pageW / 2, 39.5, { align: 'center' });
    docPdf.setLineWidth(0.7);
    docPdf.line(20, 43, pageW - 20, 43);
    docPdf.setLineWidth(0.2);
    docPdf.line(20, 44.2, pageW - 20, 44.2);

    // Judul & Nomor Surat
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(12);
    docPdf.text(letter.type.toUpperCase(), pageW / 2, 56, { align: 'center' });
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(10);
    docPdf.text(`Nomor: ${letter.letterNumber}`, pageW / 2, 62, { align: 'center' });

    // Isi Surat
    const bodyStartY = 76;
    docPdf.text('Yang bertanda tangan di bawah ini:', 24, bodyStartY);
    docPdf.text('Nama', 30, bodyStartY + 8);
    docPdf.text(`: ${inst.leaderName}`, 68, bodyStartY + 8);
    docPdf.text('Jabatan', 30, bodyStartY + 14);
    docPdf.text(`: ${inst.leaderTitle}`, 68, bodyStartY + 14);
    docPdf.text('NIP', 30, bodyStartY + 20);
    docPdf.text(`: ${inst.leaderNip}`, 68, bodyStartY + 20);

    docPdf.text('Dengan ini menerangkan bahwa dokumen administrasi resmi berikut:', 24, bodyStartY + 32);
    docPdf.text('Nama Pemohon / Pihak', 30, bodyStartY + 40);
    docPdf.text(`: ${letter.requesterName}`, 74, bodyStartY + 40);
    docPdf.text('Jenis / Kategori Surat', 30, bodyStartY + 46);
    docPdf.text(`: ${letter.type}`, 74, bodyStartY + 46);
    docPdf.text('Periode Pembinaan', 30, bodyStartY + 52);
    docPdf.text(`: ${inst.activePeriod}`, 74, bodyStartY + 52);

    const subjectLines = docPdf.splitTextToSize(`Perihal / Keperluan: ${letter.subject}`, pageW - 48);
    docPdf.text(subjectLines, 24, bodyStartY + 64);

    const closingY = bodyStartY + 72 + subjectLines.length * 5;
    const closingText = docPdf.splitTextToSize(
      'Demikian surat resmi ini diterbitkan melalui Sistem Informasi Ma’had Al-Jami’ah (SIMA’HAD) UIN Kendari untuk dipergunakan sebagaimana mestinya.',
      pageW - 48
    );
    docPdf.text(closingText, 24, closingY);

    // Blok Tanda Tangan
    const sigY = closingY + 24;
    const sigX = pageW - 85;
    docPdf.text(`Kendari, ${formatDateWita(letter.issuedAt || letter.createdAt)}`, sigX, sigY);
    docPdf.text(inst.leaderTitle, sigX, sigY + 6);
    docPdf.setFont('helvetica', 'bold');
    docPdf.text(inst.leaderName, sigX, sigY + 28);
    docPdf.setFont('helvetica', 'normal');
    docPdf.text(`NIP. ${inst.leaderNip}`, sigX, sigY + 33);

    const safeFileName = letter.letterNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    docPdf.save(`SIMAHAD_${safeFileName}.pdf`);
    void apiFetch('/api/audit/export', {
      method: 'POST',
      body: JSON.stringify({ reportName: `Surat Resmi ${letter.letterNumber}`, format: 'PDF' }),
    }).catch(() => {});
    pushToast('success', `Dokumen PDF ${letter.letterNumber} berhasil diunduh.`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Administrasi &amp; Persuratan Digital</h1>
          <p className="text-xs text-[#64748B]">
            Pengelolaan surat masuk, surat keluar, disposisi, serta pengajuan surat keterangan mahasantri. Dokumen resmi dapat diunduh dalam format PDF setelah diterbitkan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {user.role === 'MAHASANTRI' ? 'Ajukan Surat Keterangan' : 'Catat / Buat Surat'}
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[820px] text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[#64748B]">
              <th className="py-2.5 px-3">Nomor Surat</th>
              <th className="py-2.5 px-3">Kategori &amp; Jenis</th>
              <th className="py-2.5 px-3">Perihal &amp; Pemohon</th>
              <th className="py-2.5 px-3">Tanggal</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Aksi / Dokumen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dataset.letters.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 px-3 font-mono font-semibold text-[#005F99]">{l.letterNumber}</td>
                <td className="py-2.5 px-3">
                  <p className="font-medium text-[#1E293B]">{l.type}</p>
                  <p className="text-[11px] text-[#64748B]">{l.direction.replace(/_/g, ' ')}</p>
                </td>
                <td className="py-2.5 px-3 max-w-sm">
                  <p className="text-[#1E293B]">{l.subject}</p>
                  <p className="text-[11px] text-[#64748B]">Pemohon/Pengirim: {l.requesterName}</p>
                  {l.dispositionNote && <p className="text-[11px] text-[#0075BA]">Disposisi: {l.dispositionNote}</p>}
                </td>
                <td className="py-2.5 px-3 text-[#64748B] whitespace-nowrap">{formatDateWita(l.createdAt)}</td>
                <td className="py-2.5 px-3"><StatusText status={l.status} /></td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    {canProcess && l.status === 'DIAJUKAN' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleStatus(l.id, 'DIVERIFIKASI')}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#0075BA] rounded-md hover:bg-[#005F99]"
                        >
                          Verifikasi
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleStatus(l.id, 'DIBATALKAN', 'Ditolak / dibatalkan saat verifikasi')}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-md hover:bg-red-50"
                        >
                          <XCircle className="w-3 h-3" /> Tolak
                        </button>
                      </>
                    )}
                    {canProcess && l.status === 'DIVERIFIKASI' && (
                      <button
                        type="button"
                        onClick={() => void handleStatus(l.id, 'DISETUJUI')}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-[#005F99] rounded-md hover:bg-[#0075BA]"
                      >
                        Setujui
                      </button>
                    )}
                    {canProcess && l.status === 'DISETUJUI' && (
                      <button
                        type="button"
                        onClick={() => void handleStatus(l.id, 'DITERBITKAN')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#1A9343] rounded-md hover:bg-emerald-700"
                      >
                        <FileText className="w-3 h-3" /> Terbitkan
                      </button>
                    )}
                    {l.status === 'DITERBITKAN' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPreviewLetter(l)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#005F99] border border-[#005F99]/30 rounded-md hover:bg-sky-50"
                        >
                          <Eye className="w-3 h-3" /> Pratinjau
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadLetterPdf(l)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#005F99] rounded-md hover:bg-[#0075BA]"
                        >
                          <Download className="w-3 h-3" /> PDF
                        </button>
                      </>
                    )}
                    {!canProcess && l.status !== 'DITERBITKAN' && (
                      <span className="text-[11px] text-[#64748B]">Menunggu penerbitan</span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Official Letter Preview Modal */}
      <Modal
        open={Boolean(previewLetter)}
        title="Pratinjau Dokumen Surat Resmi"
        onClose={() => setPreviewLetter(null)}
        maxWidth="max-w-2xl"
      >
        {previewLetter && (
          <div className="space-y-4">
            <div className="flex items-center justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak A4
              </button>
              <button
                type="button"
                onClick={() => handleDownloadLetterPdf(previewLetter)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
              >
                <Download className="w-3.5 h-3.5" /> Unduh PDF Resmi
              </button>
            </div>

            <div className="border border-slate-300 rounded-lg p-6 sm:p-8 bg-white text-[#1E293B] space-y-5 text-xs leading-relaxed">
              {/* Kop Surat */}
              <div className="flex items-center gap-4 pb-4 border-b-2 border-[#093F69]">
                <InstitutionLogo logoDataUrl={inst.logoDataUrl} size="md" />
                <div className="flex-1 text-center">
                  <p className="font-bold text-[11px] tracking-wide">KEMENTERIAN AGAMA REPUBLIK INDONESIA</p>
                  <p className="font-bold text-sm text-[#093F69]">{inst.parentInstitution.toUpperCase()}</p>
                  <p className="font-bold text-xs">{inst.unitName.toUpperCase()}</p>
                  <p className="text-[10px] text-[#64748B]">{inst.address}</p>
                  <p className="text-[10px] text-[#64748B]">
                    Telp. {inst.phone} · {inst.email} · {inst.website}
                  </p>
                </div>
              </div>

              {/* Header Judul */}
              <div className="text-center space-y-1">
                <h3 className="text-sm font-bold uppercase underline">{previewLetter.type}</h3>
                <p className="font-mono text-xs">Nomor: {previewLetter.letterNumber}</p>
              </div>

              {/* Body */}
              <div className="space-y-3">
                <p>Yang bertanda tangan di bawah ini:</p>
                <div className="grid grid-cols-3 gap-1 pl-4 max-w-md">
                  <span className="text-[#64748B]">Nama</span>
                  <span className="col-span-2 font-medium">: {inst.leaderName}</span>
                  <span className="text-[#64748B]">Jabatan</span>
                  <span className="col-span-2">: {inst.leaderTitle}</span>
                  <span className="text-[#64748B]">NIP</span>
                  <span className="col-span-2 font-mono">: {inst.leaderNip}</span>
                </div>
                <p>Dengan ini menerangkan bahwa:</p>
                <div className="grid grid-cols-3 gap-1 pl-4 max-w-md">
                  <span className="text-[#64748B]">Pemohon / Pihak</span>
                  <span className="col-span-2 font-semibold">: {previewLetter.requesterName}</span>
                  <span className="text-[#64748B]">Periode Pembinaan</span>
                  <span className="col-span-2">: {inst.activePeriod}</span>
                </div>
                <p>
                  <strong>Perihal / Keperluan:</strong> {previewLetter.subject}
                </p>
                <p>
                  Demikian surat resmi ini diterbitkan melalui Sistem Informasi Ma’had Al-Jami’ah (SIMA’HAD) UIN Kendari untuk dipergunakan sebagaimana mestinya.
                </p>
              </div>

              {/* Signature */}
              <div className="pt-4 flex justify-end">
                <div className="w-60 space-y-1">
                  <p>Kendari, {formatDateWita(previewLetter.issuedAt || previewLetter.createdAt)}</p>
                  <p>{inst.leaderTitle}</p>
                  <div className="h-14" />
                  <p className="font-bold underline">{inst.leaderName}</p>
                  <p className="font-mono text-[11px]">NIP. {inst.leaderNip}</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={createOpen} title="Formulir Persuratan Digital" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          {user.role !== 'MAHASANTRI' && (
            <div>
              <label className="block font-medium mb-1">Arah Surat</label>
              <select
                value={form.direction}
                onChange={(e) => setForm({ ...form, direction: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="KELUAR">Surat Keluar</option>
                <option value="MASUK">Surat Masuk</option>
                <option value="PENGAJUAN_MAHASANTRI">Pengajuan Surat Mahasantri</option>
              </select>
            </div>
          )}
          <div>
            <label className="block font-medium mb-1">Jenis Surat</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              {LETTER_TYPES.slice(0, user.role === 'MAHASANTRI' ? 3 : LETTER_TYPES.length).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Perihal / Keperluan</label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="Tuliskan perihal atau keperluan surat..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
