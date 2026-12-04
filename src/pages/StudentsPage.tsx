import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, Eye, Plus, Search, Upload } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { EmptyState, LoadingSkeleton, Modal, PaginationBar, StatusText } from '../components/UiPrimitives';
import { validateStudentImportRows, type StudentImportRow } from '../lib/domainLogic';
import type { CoachingStatus, Student } from '../types/simahad';

const PAGE_SIZE = 12;

export default function StudentsPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [search, setSearch] = useState('');
  const [dormFilter, setDormFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'name' | 'nim'>('nim');
  const [page, setPage] = useState(1);

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  // Add Student Form state
  const [form, setForm] = useState({
    nim: '',
    fullName: '',
    gender: 'PUTRA',
    facultyId: 'fac_ftik',
    studyProgramId: 'prodi_pai',
    cohort: '2025',
    phone: '',
    email: '',
    roomId: '',
    address: '',
  });

  // Bulk Import Preview state
  const [importRows, setImportRows] = useState<StudentImportRow[]>([]);
  const [importValidation, setImportValidation] = useState<ReturnType<typeof validateStudentImportRows> | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canManage = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_OPERATOR';

  const filtered = useMemo(() => {
    if (!dataset) return [];
    const q = search.trim().toLowerCase();
    return dataset.students
      .filter((s) => {
        if (dormFilter !== 'ALL' && s.dormitoryId !== dormFilter) return false;
        if (statusFilter !== 'ALL' && s.coachingStatus !== statusFilter) return false;
        if (facultyFilter !== 'ALL' && s.facultyId !== facultyFilter) return false;
        if (q && !s.fullName.toLowerCase().includes(q) && !s.nim.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (sortBy === 'nim' ? a.nim.localeCompare(b.nim) : a.fullName.localeCompare(b.fullName)));
  }, [dataset, search, dormFilter, statusFilter, facultyFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading || !dataset) return <LoadingSkeleton rows={8} />;

  const availableRoomsForGender = dataset.rooms.filter((r) => {
    const d = dataset.dormitories.find((dm) => dm.id === r.dormitoryId);
    return d?.category === form.gender && r.status === 'AKTIF' && r.occupiedCount < r.capacity;
  });

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/students', { method: 'POST', body: JSON.stringify(form) });
      await refreshState();
      setAddModalOpen(false);
      setForm({
        nim: '',
        fullName: '',
        gender: 'PUTRA',
        facultyId: 'fac_ftik',
        studyProgramId: 'prodi_pai',
        cohort: '2025',
        phone: '',
        email: '',
        roomId: '',
        address: '',
      });
      pushToast('success', 'Data mahasantri berhasil ditambahkan dan ditempatkan ke kamar.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menambah mahasantri.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateStatus(stu: Student, coachingStatus: CoachingStatus) {
    try {
      await apiFetch(`/api/students/${stu.id}`, {
        method: 'PUT',
        body: JSON.stringify({ coachingStatus }),
      });
      await refreshState();
      setSelectedStudent((prev) => (prev ? { ...prev, coachingStatus } : null));
      pushToast('success', `Status pembinaan ${stu.fullName} diubah menjadi ${coachingStatus}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengubah status.');
    }
  }

  function handleExportExcel() {
    const rows = filtered.map((s) => {
      const fac = dataset?.faculties.find((f) => f.id === s.facultyId);
      const prodi = dataset?.studyPrograms.find((p) => p.id === s.studyProgramId);
      const dorm = dataset?.dormitories.find((d) => d.id === s.dormitoryId);
      const room = dataset?.rooms.find((r) => r.id === s.roomId);
      return {
        NIM: s.nim,
        'Nama Lengkap': s.fullName,
        'Jenis Kelamin': s.gender,
        Fakultas: fac?.code || '-',
        'Program Studi': prodi?.name || '-',
        Angkatan: s.cohort,
        'Status KIP': s.kipStatus,
        'Status Pembinaan': s.coachingStatus,
        Asrama: dorm?.name || '-',
        Kamar: room?.roomNumber || '-',
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Mahasantri');
    XLSX.writeFile(wb, `SIMAHAD_Mahasantri_${new Date().toISOString().slice(0, 10)}.xlsx`);
    void apiFetch('/api/audit/export', {
      method: 'POST',
      body: JSON.stringify({ reportName: 'Master Data Mahasantri', format: 'XLSX' }),
    }).catch(() => {});
    pushToast('success', 'Berhasil mengekspor data mahasantri ke Excel (.xlsx).');
  }

  function handleDownloadTemplate() {
    const template = [
      {
        nim: '2025019001',
        fullName: 'Contoh Mahasantri Putra',
        gender: 'PUTRA',
        facultyCode: 'FTIK',
        studyProgramName: 'Pendidikan Agama Islam',
        cohort: '2025',
        phone: '085241009001',
        email: 'contoh.putra@simahad.uinkendari.test',
      },
      {
        nim: '2025029002',
        fullName: 'Contoh Mahasantri Putri',
        gender: 'PUTRI',
        facultyCode: 'FEBI',
        studyProgramName: 'Perbankan Syariah',
        cohort: '2025',
        phone: '085241009002',
        email: 'contoh.putri@simahad.uinkendari.test',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Import');
    XLSX.writeFile(wb, 'Template_Import_Mahasantri_SIMAHAD.xlsx');
  }

  function handleFileParse(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !dataset) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const wb = XLSX.read(ev.target?.result, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const parsed: StudentImportRow[] = raw.map((r) => ({
        nim: String(r.nim ?? r.NIM ?? '').trim(),
        fullName: String(r.fullName ?? r['Nama Lengkap'] ?? r.nama ?? '').trim(),
        gender: String(r.gender ?? r['Jenis Kelamin'] ?? '').trim().toUpperCase(),
        facultyCode: String(r.facultyCode ?? r.Fakultas ?? 'FTIK').trim(),
        studyProgramName: String(r.studyProgramName ?? r['Program Studi'] ?? 'PAI').trim(),
        cohort: String(r.cohort ?? r.Angkatan ?? '2025').trim(),
        phone: String(r.phone ?? r.Telepon ?? '').trim(),
        email: String(r.email ?? r.Email ?? '').trim(),
      }));
      const existingNims = new Set(dataset.students.map((s) => s.nim));
      setImportRows(parsed);
      setImportValidation(validateStudentImportRows(parsed, existingNims));
    };
    reader.readAsArrayBuffer(file);
  }

  async function handleCommitImport() {
    if (!importValidation || importValidation.validRows.length === 0) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ importedCount: number; errors: { message: string }[] }>('/api/students/import', {
        method: 'POST',
        body: JSON.stringify({ rows: importRows }),
      });
      await refreshState();
      setImportModalOpen(false);
      setImportRows([]);
      setImportValidation(null);
      pushToast('success', `Impor selesai: ${res.importedCount} mahasantri ditambahkan (${res.errors.length} baris dilewati).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memproses impor.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Master Data Mahasantri</h1>
          <p className="text-xs text-[#64748B]">
            Database terpusat mahasantri penerima Beasiswa KIP Kuliah beserta penempatan asrama dan pembina.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E293B] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Excel / CSV
              </button>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Mahasantri
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama mahasantri atau NIM..."
            aria-label="Cari nama atau NIM mahasantri"
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
          />
        </div>
        <select
          value={dormFilter}
          onChange={(e) => {
            setDormFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter gedung asrama"
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Gedung Asrama</option>
          {dataset.dormitories.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          value={facultyFilter}
          onChange={(e) => {
            setFacultyFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter fakultas"
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">Semua Fakultas</option>
          {dataset.faculties.map((f) => (
            <option key={f.id} value={f.id}>
              {f.code} — {f.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter status pembinaan"
            className="flex-1 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Status</option>
            <option value="AKTIF">Aktif</option>
            <option value="CUTI">Cuti</option>
            <option value="SELESAI">Selesai</option>
            <option value="NONAKTIF">Nonaktif</option>
          </select>
          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'nim' ? 'name' : 'nim'))}
            className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Urut: {sortBy === 'nim' ? 'NIM' : 'Nama'}
          </button>
        </div>
      </div>

      {/* Data Table */}
      {paginated.length === 0 ? (
        <EmptyState
          title="Tidak ada data mahasantri yang sesuai"
          description="Ubah kata kunci pencarian atau filter untuk melihat daftar mahasantri dalam wilayah kewenangan Anda."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-[#64748B]">
                <th className="py-2.5 px-3">NIM</th>
                <th className="py-2.5 px-3">Nama Mahasantri</th>
                <th className="py-2.5 px-3">Fakultas / Prodi</th>
                <th className="py-2.5 px-3">Asrama &amp; Kamar</th>
                <th className="py-2.5 px-3">KIP Kuliah</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginated.map((stu) => {
                const fac = dataset.faculties.find((f) => f.id === stu.facultyId);
                const prodi = dataset.studyPrograms.find((p) => p.id === stu.studyProgramId);
                const dorm = dataset.dormitories.find((d) => d.id === stu.dormitoryId);
                const room = dataset.rooms.find((r) => r.id === stu.roomId);
                return (
                  <tr key={stu.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#1E293B]">{stu.nim}</td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#1E293B]">{stu.fullName}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {stu.gender} · Angkatan {stu.cohort}
                      </p>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="text-[#1E293B]">{fac?.code}</p>
                      <p className="text-[11px] text-[#64748B] truncate max-w-[180px]">{prodi?.name}</p>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="text-[#1E293B]">{room?.roomNumber || '-'}</p>
                      <p className="text-[11px] text-[#64748B] truncate max-w-[170px]">{dorm?.name}</p>
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusText status={stu.kipStatus} />
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusText status={stu.coachingStatus} />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedStudent(stu)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#005F99] border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detail
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <PaginationBar page={page} totalPages={totalPages} totalItems={filtered.length} onPageChange={setPage} />
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        open={Boolean(selectedStudent)}
        title={selectedStudent?.fullName || ''}
        subtitle={selectedStudent ? `NIM ${selectedStudent.nim} · ${selectedStudent.email}` : ''}
        onClose={() => setSelectedStudent(null)}
      >
        {selectedStudent && (
          <div className="space-y-5 text-xs">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 border-b border-slate-200 pb-4">
              <div>
                <dt className="text-[#64748B]">Jenis Kelamin &amp; TTL</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {selectedStudent.gender} · {selectedStudent.birthPlaceDate}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Fakultas / Program Studi</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {dataset.faculties.find((f) => f.id === selectedStudent.facultyId)?.name} —{' '}
                  {dataset.studyPrograms.find((p) => p.id === selectedStudent.studyProgramId)?.name}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Penempatan Asrama</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {dataset.dormitories.find((d) => d.id === selectedStudent.dormitoryId)?.name} · Kamar{' '}
                  {dataset.rooms.find((r) => r.id === selectedStudent.roomId)?.roomNumber}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Pengasuh &amp; Mudabbir/ah</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {dataset.users.find((u) => u.id === selectedStudent.mentorId)?.fullName || '-'} /{' '}
                  {dataset.users.find((u) => u.id === selectedStudent.floorLeaderId)?.fullName || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Kontak Telepon &amp; Wali</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5 font-mono">
                  {selectedStudent.phone} · Wali: {selectedStudent.guardianContact}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Alamat Asal</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">{selectedStudent.address}</dd>
              </div>
            </dl>

            {canManage && (
              <div className="space-y-2">
                <p className="font-semibold text-[#1E293B]">Ubah Status Pembinaan (Data Historis Tetap Terjaga)</p>
                <div className="flex flex-wrap gap-2">
                  {(['AKTIF', 'CUTI', 'SELESAI', 'NONAKTIF', 'MENGUNDURKAN_DIRI'] as CoachingStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void handleUpdateStatus(selectedStudent, st)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                        selectedStudent.coachingStatus === st
                          ? 'bg-[#005F99] text-white border-[#005F99]'
                          : 'bg-white text-[#1E293B] border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Add Student Modal */}
      <Modal
        open={addModalOpen}
        title="Tambah Data Mahasantri Baru"
        subtitle="Sistem memvalidasi duplikasi NIM, kapasitas kamar, serta kesesuaian asrama Putra/Putri."
        onClose={() => setAddModalOpen(false)}
      >
        <form onSubmit={handleCreateStudent} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">NIM</label>
              <input
                type="text"
                required
                value={form.nim}
                onChange={(e) => setForm({ ...form, nim: e.target.value })}
                placeholder="Contoh: 2025010501"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Nama Lengkap</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Jenis Kelamin</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value, roomId: '' })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="PUTRA">PUTRA</option>
                <option value="PUTRI">PUTRI</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Kamar Tersedia ({form.gender})</label>
              <select
                required
                value={form.roomId}
                onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Pilih Kamar --</option>
                {availableRoomsForGender.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.roomNumber} ({r.occupiedCount}/{r.capacity} terisi)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Fakultas</label>
              <select
                value={form.facultyId}
                onChange={(e) => {
                  const firstProdi = dataset.studyPrograms.find((p) => p.facultyId === e.target.value)?.id || '';
                  setForm({ ...form, facultyId: e.target.value, studyProgramId: firstProdi });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {dataset.faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code} — {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Program Studi</label>
              <select
                value={form.studyProgramId}
                onChange={(e) => setForm({ ...form, studyProgramId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {dataset.studyPrograms
                  .filter((p) => p.facultyId === form.facultyId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="opsional"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">No. Telepon</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Mahasantri'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Import Excel/CSV Modal with Validation Preview */}
      <Modal
        open={importModalOpen}
        title="Import Massal Mahasantri (Excel / CSV)"
        subtitle="Pratinjau otomatis memeriksa duplikasi NIM dan format jenis kelamin sebelum disimpan."
        onClose={() => setImportModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <p className="text-[#64748B]">Gunakan format kolom standar template SIMA’HAD (.xlsx atau .csv).</p>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-[#005F99] bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Template (.xlsx)
            </button>
          </div>

          <div>
            <label className="block font-medium mb-1">Pilih Berkas Excel (.xlsx) atau CSV (.csv)</label>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileParse}
              className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#005F99] file:text-white file:font-semibold"
            />
          </div>

          {importValidation && (
            <div className="space-y-3">
              <div className="flex items-center gap-4 text-xs font-semibold tabular-nums">
                <span className="text-[#16A34A]">Baris Valid: {importValidation.validRows.length}</span>
                <span className="text-[#DC2626]">Baris Ditolak: {importValidation.errors.length}</span>
              </div>

              {importValidation.errors.length > 0 && (
                <div className="max-h-32 overflow-y-auto p-3 rounded-lg bg-red-50 border border-red-200 space-y-1 text-[#DC2626]">
                  {importValidation.errors.map((err, i) => (
                    <p key={i}>
                      Baris {err.rowNumber} ({err.nim || '-'}): {err.message}
                    </p>
                  ))}
                </div>
              )}

              {importValidation.validRows.length > 0 && (
                <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-[#64748B]">
                      <tr>
                        <th className="p-2">NIM</th>
                        <th className="p-2">Nama</th>
                        <th className="p-2">Gender</th>
                        <th className="p-2">Fakultas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importValidation.validRows.slice(0, 10).map((r) => (
                        <tr key={r.nim}>
                          <td className="p-2 font-mono">{r.nim}</td>
                          <td className="p-2">{r.fullName}</td>
                          <td className="p-2">{r.gender}</td>
                          <td className="p-2">{r.facultyCode}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={submitting || !importValidation || importValidation.validRows.length === 0}
              onClick={handleCommitImport}
              className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-40"
            >
              {submitting ? 'Mengimpor...' : `Impor ${importValidation?.validRows.length ?? 0} Data Valid`}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
