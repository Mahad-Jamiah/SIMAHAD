import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CreditCard, Download, Eye, FileSpreadsheet, FileText, Pencil, Plus, Search, Upload } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { EmptyState, LoadingSkeleton, Modal, PaginationBar, StatusText } from '../components/UiPrimitives';
import { StudentIdCardModal } from '../components/StudentIdCardModal';
import { validateStudentImportRows, type StudentImportRow } from '../lib/domainLogic';
import {
  formatForeignLanguages,
  formatHadithMemorization,
  formatQuranMemorization,
} from '../lib/studentCoachingHelpers';
import {
  exportStyledExcelWorkbook,
  exportStyledTemplateExcel,
  type ExcelColumnSpec,
  type ExcelSheetSpec,
} from '../lib/excelExport';
import type { CoachingStatus, Student } from '../types/simahad';

const PAGE_SIZE = 12;

type GenderScopeFilter = 'ALL' | 'PUTRA' | 'PUTRI';
type ExportGenderChoice = 'PUTRA' | 'PUTRI' | 'BOTH_SEPARATED';

export default function StudentsPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [search, setSearch] = useState('');
  const [genderTab, setGenderTab] = useState<GenderScopeFilter>('ALL');
  const [floorFilter, setFloorFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'name' | 'nim'>('nim');
  const [page, setPage] = useState(1);

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [cardStudent, setCardStudent] = useState<Student | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportChoice, setExportChoice] = useState<ExportGenderChoice>('PUTRA');
  const [exportFloorId, setExportFloorId] = useState('ALL');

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

  // Edit identitas mahasantri (Admin/Super Admin)
  const [identityForm, setIdentityForm] = useState<{
    studentId: string;
    nim: string;
    fullName: string;
    email: string;
    phone: string;
    facultyId: string;
    studyProgramId: string;
  } | null>(null);
  const [identityOriginalNim, setIdentityOriginalNim] = useState('');

  const canManage = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_OPERATOR';
  const showGenderSwitch =
    user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_OPERATOR' || user?.role === 'PIMPINAN';

  const putraCount = useMemo(
    () => (dataset ? dataset.students.filter((s) => s.gender === 'PUTRA').length : 0),
    [dataset]
  );
  const putriCount = useMemo(
    () => (dataset ? dataset.students.filter((s) => s.gender === 'PUTRI').length : 0),
    [dataset]
  );

  const floorsForFilter = useMemo(() => {
    if (!dataset) return [];
    const list = dataset.floors.filter((f) => {
      if (user?.role === 'MUDABBIR' && user.scopeFloorId) return f.id === user.scopeFloorId;
      if (user?.role === 'PENGASUH' && user.scopeDormitoryId) return f.dormitoryId === user.scopeDormitoryId;
      if (genderTab === 'PUTRA') return f.dormitoryId === 'dorm_putra';
      if (genderTab === 'PUTRI') return f.dormitoryId === 'dorm_putri';
      return true;
    });
    return list.sort((a, b) => a.dormitoryId.localeCompare(b.dormitoryId) || a.floorNumber - b.floorNumber);
  }, [dataset, genderTab, user?.role, user?.scopeFloorId, user?.scopeDormitoryId]);

  const floorsForExport = useMemo(() => {
    if (!dataset) return [];
    const list = dataset.floors.filter((f) => {
      if (user?.role === 'MUDABBIR' && user.scopeFloorId) return f.id === user.scopeFloorId;
      if (user?.role === 'PENGASUH' && user.scopeDormitoryId) return f.dormitoryId === user.scopeDormitoryId;
      if (exportChoice === 'PUTRA') return f.dormitoryId === 'dorm_putra';
      if (exportChoice === 'PUTRI') return f.dormitoryId === 'dorm_putri';
      return true;
    });
    return list.sort((a, b) => a.dormitoryId.localeCompare(b.dormitoryId) || a.floorNumber - b.floorNumber);
  }, [dataset, exportChoice, user?.role, user?.scopeFloorId, user?.scopeDormitoryId]);

  const filtered = useMemo(() => {
    if (!dataset) return [];
    const q = search.trim().toLowerCase();
    return dataset.students
      .filter((s) => {
        if (genderTab !== 'ALL' && s.gender !== genderTab) return false;
        if (floorFilter !== 'ALL' && s.floorId !== floorFilter) return false;
        if (statusFilter !== 'ALL' && s.coachingStatus !== statusFilter) return false;
        if (facultyFilter !== 'ALL' && s.facultyId !== facultyFilter) return false;
        if (q && !s.fullName.toLowerCase().includes(q) && !s.nim.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (sortBy === 'nim' ? a.nim.localeCompare(b.nim) : a.fullName.localeCompare(b.fullName)));
  }, [dataset, search, genderTab, floorFilter, statusFilter, facultyFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading || !dataset) return <LoadingSkeleton rows={8} />;

  const availableRoomsForGender = dataset.rooms
    .filter((r) => {
      const d = dataset.dormitories.find((dm) => dm.id === r.dormitoryId);
      return d?.category === form.gender && r.status === 'AKTIF' && r.occupiedCount < r.capacity;
    })
    .sort((a, b) => Number(a.roomNumber) - Number(b.roomNumber));

  function buildFullIdentityRows(studentsList: Student[]) {
    return studentsList
      .slice()
      .sort((a, b) => a.nim.localeCompare(b.nim))
      .map((s, idx) => {
        const fac = dataset?.faculties.find((f) => f.id === s.facultyId);
        const prodi = dataset?.studyPrograms.find((p) => p.id === s.studyProgramId);
        const dorm = dataset?.dormitories.find((d) => d.id === s.dormitoryId);
        const floor = dataset?.floors.find((fl) => fl.id === s.floorId);
        const room = dataset?.rooms.find((r) => r.id === s.roomId);
        const mudabbir = dataset?.users.find((u) => u.id === s.floorLeaderId);
        const pengasuh = dataset?.users.find((u) => u.id === s.mentorId);
        return {
          No: idx + 1,
          NIM: s.nim,
          'Nama Lengkap': s.fullName,
          'Jenis Kelamin': s.gender === 'PUTRA' ? 'Laki-laki (Putra)' : 'Perempuan (Putri)',
          NIK: s.nik || '-',
          'Tempat, Tanggal Lahir': s.birthPlaceDate || '-',
          Agama: s.religion || 'Islam',
          Kewarganegaraan: s.citizenship || 'WNI (Indonesia)',
          'Gol. Darah': s.bloodType || '-',
          Fakultas: fac ? `${fac.code} — ${fac.name}` : '-',
          'Program Studi': prodi?.name || '-',
          Angkatan: s.cohort,
          'Status KIP': s.kipStatus,
          'Status Pembinaan': s.coachingStatus,
          'Kelengkapan Profil': s.profileCompleted === false ? 'Belum Lengkap' : 'Lengkap',
          'Gedung Asrama': dorm?.name || '-',
          Lantai: floor?.name || 'Belum Memilih Lantai',
          'Nomor Kamar': room?.roomNumber || 'Belum Memilih Kamar',
          'Mudabbir / Mudabbirah': mudabbir?.fullName || '-',
          Pengasuh: pengasuh?.fullName || '-',
          'No. HP / WhatsApp': s.phone || '-',
          Email: s.email || '-',
          'Alamat Jalan': s.address || '-',
          'RT / RW': s.rtRw || '-',
          'Kelurahan / Desa': s.village || '-',
          Kecamatan: s.district || '-',
          'Kabupaten / Kota': s.city || '-',
          Provinsi: s.province || '-',
          'Kode Pos': s.postalCode || '-',
          'Nama Ayah': s.fatherName || '-',
          'Pekerjaan Ayah': s.fatherOccupation || '-',
          'No. HP Ayah': s.fatherPhone || '-',
          'Nama Ibu': s.motherName || '-',
          'Pekerjaan Ibu': s.motherOccupation || '-',
          'No. HP Ibu': s.motherPhone || '-',
          'Nama Wali': s.guardianName || '-',
          'Hubungan Wali': s.guardianRelation || '-',
          'No. HP Wali': s.guardianPhone || '-',
          'Kontak Darurat': s.emergencyContact || '-',
          'Hafalan Al-Qur’an': formatQuranMemorization(s.quranMemorizationCategory, s.quranMemorizationCustom),
          'Hafalan Hadits': formatHadithMemorization(s.hadithMemorizationCategory, s.hadithMemorizationCustom),
          'Penguasaan Bahasa Asing': formatForeignLanguages(s.foreignLanguages, s.foreignLanguageCustom),
          'Minat Olahraga': s.sportsInterest || '-',
        };
      });
  }

  function getExportTargetList(gender: 'PUTRA' | 'PUTRI') {
    return (dataset?.students ?? []).filter((s) => {
      if (s.gender !== gender) return false;
      if (exportFloorId !== 'ALL' && s.floorId !== exportFloorId) return false;
      return true;
    });
  }

  const IDENTITY_EXCEL_COLUMNS: ExcelColumnSpec[] = [
    { header: 'No.', key: 'No', width: 6, align: 'center' },
    { header: 'NIM', key: 'NIM', width: 15, align: 'center' },
    { header: 'Nama Lengkap', key: 'Nama Lengkap', minWidth: 24, maxWidth: 34 },
    { header: 'Jenis Kelamin', key: 'Jenis Kelamin', width: 18, align: 'center' },
    { header: 'NIK', key: 'NIK', width: 19, align: 'center' },
    { header: 'Tempat, Tanggal Lahir', key: 'Tempat, Tanggal Lahir', minWidth: 24, maxWidth: 34 },
    { header: 'Agama', key: 'Agama', width: 10, align: 'center' },
    { header: 'Kewarganegaraan', key: 'Kewarganegaraan', width: 18, align: 'center' },
    { header: 'Gol. Darah', key: 'Gol. Darah', width: 11, align: 'center' },
    { header: 'Fakultas', key: 'Fakultas', minWidth: 24, maxWidth: 36 },
    { header: 'Program Studi', key: 'Program Studi', minWidth: 22, maxWidth: 32 },
    { header: 'Angkatan', key: 'Angkatan', width: 11, align: 'center' },
    { header: 'Status KIP', key: 'Status KIP', width: 14, align: 'center' },
    { header: 'Status Pembinaan', key: 'Status Pembinaan', width: 16, align: 'center' },
    { header: 'Kelengkapan Profil', key: 'Kelengkapan Profil', width: 17, align: 'center' },
    { header: 'Gedung Asrama', key: 'Gedung Asrama', width: 18 },
    { header: 'Lantai', key: 'Lantai', width: 18 },
    { header: 'Nomor Kamar', key: 'Nomor Kamar', width: 13, align: 'center' },
    { header: 'Mudabbir / Mudabbirah', key: 'Mudabbir / Mudabbirah', minWidth: 20, maxWidth: 30 },
    { header: 'Pengasuh', key: 'Pengasuh', minWidth: 20, maxWidth: 30 },
    { header: 'No. HP / WhatsApp', key: 'No. HP / WhatsApp', width: 17, align: 'center' },
    { header: 'Email', key: 'Email', minWidth: 24, maxWidth: 34 },
    { header: 'Alamat Jalan', key: 'Alamat Jalan', minWidth: 24, maxWidth: 38 },
    { header: 'RT / RW', key: 'RT / RW', width: 11, align: 'center' },
    { header: 'Kelurahan / Desa', key: 'Kelurahan / Desa', width: 18 },
    { header: 'Kecamatan', key: 'Kecamatan', width: 18 },
    { header: 'Kabupaten / Kota', key: 'Kabupaten / Kota', width: 20 },
    { header: 'Provinsi', key: 'Provinsi', width: 18 },
    { header: 'Kode Pos', key: 'Kode Pos', width: 11, align: 'center' },
    { header: 'Nama Ayah', key: 'Nama Ayah', minWidth: 18, maxWidth: 28 },
    { header: 'Pekerjaan Ayah', key: 'Pekerjaan Ayah', width: 18 },
    { header: 'No. HP Ayah', key: 'No. HP Ayah', width: 17, align: 'center' },
    { header: 'Nama Ibu', key: 'Nama Ibu', minWidth: 18, maxWidth: 28 },
    { header: 'Pekerjaan Ibu', key: 'Pekerjaan Ibu', width: 18 },
    { header: 'No. HP Ibu', key: 'No. HP Ibu', width: 17, align: 'center' },
    { header: 'Nama Wali', key: 'Nama Wali', minWidth: 18, maxWidth: 28 },
    { header: 'Hubungan Wali', key: 'Hubungan Wali', width: 18 },
    { header: 'No. HP Wali', key: 'No. HP Wali', width: 17, align: 'center' },
    { header: 'Kontak Darurat', key: 'Kontak Darurat', minWidth: 22, maxWidth: 34 },
    { header: 'Hafalan Al-Qur’an', key: 'Hafalan Al-Qur’an', width: 20, align: 'center' },
    { header: 'Hafalan Hadits', key: 'Hafalan Hadits', width: 18, align: 'center' },
    { header: 'Penguasaan Bahasa Asing', key: 'Penguasaan Bahasa Asing', minWidth: 22, maxWidth: 34 },
    { header: 'Minat Olahraga', key: 'Minat Olahraga', minWidth: 20, maxWidth: 32 },
  ];

  async function handleDownloadIdentityExcel() {
    if (!dataset) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    let fileName = `SIMAHAD_Identitas_Mahasantri_${dateStamp}.xlsx`;
    let reportLabel = 'Data Identitas Mahasantri (Putra & Putri Terpisah)';
    const sheets: ExcelSheetSpec[] = [];

    if (exportChoice === 'PUTRA') {
      const putraList = getExportTargetList('PUTRA');
      if (putraList.length === 0) {
        pushToast('error', 'Tidak ada data Mahasantri Putra yang sesuai filter unduhan.');
        return;
      }
      sheets.push({
        name: 'Mahasantri Putra',
        title: 'DATA IDENTITAS LENGKAP MAHASANTRI PUTRA UPT. MA’HAD AL-JAMI’AH',
        subtitle: `Total Data: ${putraList.length} Mahasantri Putra · Periode: ${dataset.institution.activePeriod}`,
        columns: IDENTITY_EXCEL_COLUMNS,
        rows: buildFullIdentityRows(putraList),
      });
      fileName = `SIMAHAD_Identitas_Mahasantri_Putra_${dateStamp}.xlsx`;
      reportLabel = 'Data Identitas Mahasantri Laki-laki (Putra)';
    } else if (exportChoice === 'PUTRI') {
      const putriList = getExportTargetList('PUTRI');
      if (putriList.length === 0) {
        pushToast('error', 'Tidak ada data Mahasantri Putri yang sesuai filter unduhan.');
        return;
      }
      sheets.push({
        name: 'Mahasantri Putri',
        title: 'DATA IDENTITAS LENGKAP MAHASANTRI PUTRI UPT. MA’HAD AL-JAMI’AH',
        subtitle: `Total Data: ${putriList.length} Mahasantri Putri · Periode: ${dataset.institution.activePeriod}`,
        columns: IDENTITY_EXCEL_COLUMNS,
        rows: buildFullIdentityRows(putriList),
      });
      fileName = `SIMAHAD_Identitas_Mahasantri_Putri_${dateStamp}.xlsx`;
      reportLabel = 'Data Identitas Mahasantri Perempuan (Putri)';
    } else {
      const putraList = getExportTargetList('PUTRA');
      const putriList = getExportTargetList('PUTRI');
      if (putraList.length === 0 && putriList.length === 0) {
        pushToast('error', 'Tidak ada data mahasantri untuk diunduh.');
        return;
      }
      sheets.push({
        name: 'Mahasantri Putra',
        title: 'DATA IDENTITAS LENGKAP MAHASANTRI PUTRA UPT. MA’HAD AL-JAMI’AH',
        subtitle: `Total Data: ${putraList.length} Mahasantri Putra · Periode: ${dataset.institution.activePeriod}`,
        columns: IDENTITY_EXCEL_COLUMNS,
        rows: buildFullIdentityRows(putraList),
      });
      sheets.push({
        name: 'Mahasantri Putri',
        title: 'DATA IDENTITAS LENGKAP MAHASANTRI PUTRI UPT. MA’HAD AL-JAMI’AH',
        subtitle: `Total Data: ${putriList.length} Mahasantri Putri · Periode: ${dataset.institution.activePeriod}`,
        columns: IDENTITY_EXCEL_COLUMNS,
        rows: buildFullIdentityRows(putriList),
      });
      fileName = `SIMAHAD_Identitas_Mahasantri_Putra_Putri_${dateStamp}.xlsx`;
    }

    await exportStyledExcelWorkbook({ fileName, sheets });
    void apiFetch('/api/audit/export', {
      method: 'POST',
      body: JSON.stringify({ reportName: reportLabel, format: 'XLSX' }),
    }).catch(() => {});
    setExportModalOpen(false);
    pushToast('success', `Berhasil mengunduh ${reportLabel} dalam format Excel rapi (.xlsx).`);
  }

  function handleDownloadIdentityPdf() {
    if (!dataset) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

    const renderSection = (title: string, studentsList: Student[], isFirstPage: boolean) => {
      if (!isFirstPage) {
        doc.addPage();
      }
      doc.setFont('times', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(9, 63, 105);
      doc.text('UPT. MA’HAD AL-JAMI’AH — UIN KENDARI', 14, 14);
      doc.setFont('times', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      doc.text(title, 14, 20);
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Periode: ${dataset.institution.activePeriod} · Total: ${studentsList.length} Mahasantri · Tanggal Unduh: ${dateStamp}`,
        14,
        25
      );

      const bodyRows = studentsList
        .slice()
        .sort((a, b) => a.nim.localeCompare(b.nim))
        .map((s, idx) => {
          const fac = dataset.faculties.find((f) => f.id === s.facultyId);
          const prodi = dataset.studyPrograms.find((p) => p.id === s.studyProgramId);
          const floor = dataset.floors.find((fl) => fl.id === s.floorId);
          const room = dataset.rooms.find((r) => r.id === s.roomId);
          return [
            String(idx + 1),
            s.nim,
            s.fullName,
            `${s.nik || '-'}\n${s.birthPlaceDate || '-'}`,
            `${fac?.code || '-'} / ${prodi?.name || '-'}`,
            `${floor?.name || 'Belum Pilih'}\nKamar ${room?.roomNumber || '-'}`,
            `${s.phone || '-'}\n${[s.city, s.province].filter(Boolean).join(', ') || s.address || '-'}`,
            `Ayah: ${s.fatherName || '-'}\nWali: ${s.guardianContact || s.guardianName || '-'}`,
          ];
        });

      autoTable(doc, {
        startY: 29,
        head: [['No', 'NIM', 'Nama Lengkap', 'NIK / TTL', 'Fakultas / Prodi', 'Lantai & Kamar', 'HP & Domisili', 'Orang Tua / Wali']],
        body: bodyRows.length > 0 ? bodyRows : [['-', '-', 'Tidak ada data pada kategori ini', '-', '-', '-', '-', '-']],
        styles: { font: 'times', fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [9, 63, 105], textColor: 255 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });
    };

    let fileName = `SIMAHAD_Identitas_Mahasantri_${dateStamp}.pdf`;
    let reportLabel = 'Data Identitas Mahasantri (Putra & Putri Terpisah)';

    if (exportChoice === 'PUTRA') {
      const list = getExportTargetList('PUTRA');
      if (list.length === 0) {
        pushToast('error', 'Tidak ada data Mahasantri Putra yang sesuai filter unduhan.');
        return;
      }
      renderSection('DAFTAR IDENTITAS MAHASANTRI LAKI-LAKI (MA’HAD PUTRA)', list, true);
      fileName = `SIMAHAD_Identitas_Mahasantri_Putra_${dateStamp}.pdf`;
      reportLabel = 'Data Identitas Mahasantri Laki-laki (Putra)';
    } else if (exportChoice === 'PUTRI') {
      const list = getExportTargetList('PUTRI');
      if (list.length === 0) {
        pushToast('error', 'Tidak ada data Mahasantri Putri yang sesuai filter unduhan.');
        return;
      }
      renderSection('DAFTAR IDENTITAS MAHASANTRI PEREMPUAN (MA’HAD PUTRI)', list, true);
      fileName = `SIMAHAD_Identitas_Mahasantri_Putri_${dateStamp}.pdf`;
      reportLabel = 'Data Identitas Mahasantri Perempuan (Putri)';
    } else {
      const putraList = getExportTargetList('PUTRA');
      const putriList = getExportTargetList('PUTRI');
      if (putraList.length === 0 && putriList.length === 0) {
        pushToast('error', 'Tidak ada data mahasantri untuk diunduh.');
        return;
      }
      renderSection('BAGIAN A — IDENTITAS MAHASANTRI LAKI-LAKI (MA’HAD PUTRA)', putraList, true);
      renderSection('BAGIAN B — IDENTITAS MAHASANTRI PEREMPUAN (MA’HAD PUTRI)', putriList, false);
      fileName = `SIMAHAD_Identitas_Mahasantri_Putra_Putri_${dateStamp}.pdf`;
    }

    doc.save(fileName);
    void apiFetch('/api/audit/export', {
      method: 'POST',
      body: JSON.stringify({ reportName: reportLabel, format: 'PDF' }),
    }).catch(() => {});
    setExportModalOpen(false);
    pushToast('success', `Berhasil mengunduh ${reportLabel} dalam format PDF resmi.`);
  }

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

  async function handleUpdateKip(stu: Student, kipStatus: Student['kipStatus']) {
    try {
      await apiFetch(`/api/students/${stu.id}`, {
        method: 'PUT',
        body: JSON.stringify({ kipStatus }),
      });
      await refreshState();
      setSelectedStudent((prev) => (prev ? { ...prev, kipStatus } : null));
      pushToast('success', `Status beasiswa ${stu.fullName} diubah menjadi ${kipStatus === 'AKTIF_KIP' ? 'Penerima KIP Kuliah' : 'Non KIP'}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengubah status beasiswa.');
    }
  }

  function openIdentityEditor(stu: Student) {
    setIdentityOriginalNim(stu.nim);
    setIdentityForm({
      studentId: stu.id,
      nim: stu.nim,
      fullName: stu.fullName,
      email: stu.email || '',
      phone: stu.phone || '',
      facultyId: stu.facultyId,
      studyProgramId: stu.studyProgramId,
    });
  }

  async function handleSaveIdentity(e: React.FormEvent) {
    e.preventDefault();
    if (!identityForm) return;
    setSubmitting(true);
    try {
      const { studentId, ...payload } = identityForm;
      const res = await apiFetch<{ student: Student; changes: string[] }>(`/api/students/${studentId}/identity`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      await refreshState();
      setSelectedStudent(res.student);
      setIdentityForm(null);
      if (res.changes.length === 0) {
        pushToast('info', 'Tidak ada data yang berubah.');
      } else if (res.student.nim !== identityOriginalNim) {
        pushToast('success', `Data tersimpan. Mahasantri kini masuk dengan NIM ${res.student.nim} (kata sandi tetap sama).`);
      } else {
        pushToast('success', 'Data mahasantri berhasil diperbarui.');
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan data mahasantri.');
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

  async function handleDownloadTemplate() {
    const columns: ExcelColumnSpec[] = [
      { header: 'nim', key: 'nim', width: 16, align: 'center' },
      { header: 'fullName', key: 'fullName', width: 28 },
      { header: 'gender', key: 'gender', width: 12, align: 'center' },
      { header: 'facultyCode', key: 'facultyCode', width: 14, align: 'center' },
      { header: 'studyProgramName', key: 'studyProgramName', width: 26 },
      { header: 'cohort', key: 'cohort', width: 11, align: 'center' },
      { header: 'phone', key: 'phone', width: 18, align: 'center' },
      { header: 'email', key: 'email', width: 34 },
    ];
    const template = [
      {
        nim: '2025019001',
        fullName: 'Contoh Mahasantri Putra',
        gender: 'PUTRA',
        facultyCode: 'FATIK',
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
    await exportStyledTemplateExcel({
      fileName: 'Template_Import_Mahasantri_SIMAHAD.xlsx',
      sheetName: 'Template Import',
      columns,
      rows: template,
    });
    pushToast('success', 'Template Import Mahasantri (Excel rapi .xlsx) berhasil diunduh.');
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
        facultyCode: String(r.facultyCode ?? r.Fakultas ?? 'FATIK').trim(),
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

  const exportPreviewCount =
    exportChoice === 'PUTRA'
      ? getExportTargetList('PUTRA').length
      : exportChoice === 'PUTRI'
        ? getExportTargetList('PUTRI').length
        : getExportTargetList('PUTRA').length + getExportTargetList('PUTRI').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#093F69]">Master Data Mahasantri</h1>
          <p className="text-xs text-[#64748B]">
            Database identitas mahasantri terintegrasi otomatis dengan formulir biodata, penempatan lantai, dan pembina asrama.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (genderTab === 'PUTRA') setExportChoice('PUTRA');
              else if (genderTab === 'PUTRI') setExportChoice('PUTRI');
              else if (user?.scopeDormitoryId === 'dorm_putri') setExportChoice('PUTRI');
              else if (user?.scopeDormitoryId === 'dorm_putra') setExportChoice('PUTRA');
              else setExportChoice('PUTRA');
              setExportFloorId(floorFilter);
              setExportModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-[#157a37] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Data Identitas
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

      {/* Separated Putra / Putri Switcher */}
      {showGenderSwitch && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {[
            { key: 'ALL' as GenderScopeFilter, label: 'Semua Mahasantri', count: dataset.students.length },
            { key: 'PUTRA' as GenderScopeFilter, label: 'Mahasantri Laki-laki (Ma’had Putra)', count: putraCount },
            { key: 'PUTRI' as GenderScopeFilter, label: 'Mahasantri Perempuan (Ma’had Putri)', count: putriCount },
          ].map((tab) => {
            const active = genderTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                data-testid={`gender-tab-${tab.key.toLowerCase()}`}
                onClick={() => {
                  setGenderTab(tab.key);
                  setFloorFilter('ALL');
                  setPage(1);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#093F69] text-white border-[#093F69]'
                    : 'bg-white text-[#1E293B] border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label} <span className="tabular-nums opacity-85">({tab.count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        <div className={`relative ${user?.role === 'MUDABBIR' ? 'lg:col-span-5' : 'lg:col-span-4'}`}>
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
        {user?.role !== 'MUDABBIR' && (
          <select
            value={floorFilter}
            onChange={(e) => {
              setFloorFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter lantai asrama"
            className="lg:col-span-2 w-full min-w-0 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">Semua Lantai ({floorsForFilter.length})</option>
            {floorsForFilter.map((fl) => (
              <option key={fl.id} value={fl.id}>
                {fl.name}
              </option>
            ))}
          </select>
        )}
        <select
          value={facultyFilter}
          onChange={(e) => {
            setFacultyFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter fakultas"
          className={`${user?.role === 'MUDABBIR' ? 'lg:col-span-3' : 'lg:col-span-2'} w-full min-w-0 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white`}
        >
          <option value="ALL">Semua Fakultas</option>
          {dataset.faculties.map((f) => (
            <option key={f.id} value={f.id}>
              {f.code} — {f.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter status pembinaan"
          className="lg:col-span-2 w-full min-w-0 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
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
          className="lg:col-span-2 w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap text-center"
        >
          Urut: {sortBy === 'nim' ? 'NIM' : 'Nama'}
        </button>
      </div>

      {/* Data Table */}
      {paginated.length === 0 ? (
        <EmptyState
          title="Tidak ada data mahasantri yang sesuai"
          description="Ubah kata kunci pencarian atau filter untuk melihat daftar mahasantri dalam wilayah kewenangan Anda."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-[#64748B]">
                <th className="py-2.5 px-3">NIM</th>
                <th className="py-2.5 px-3">Nama Mahasantri</th>
                <th className="py-2.5 px-3">Fakultas / Prodi</th>
                <th className="py-2.5 px-3">Asrama, Lantai &amp; Kamar</th>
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
                const floor = dataset.floors.find((fl) => fl.id === stu.floorId);
                const room = dataset.rooms.find((r) => r.id === stu.roomId);
                const needsOnboarding = stu.profileCompleted === false || !stu.roomId;
                return (
                  <tr key={stu.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#1E293B]">{stu.nim}</td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#1E293B]">{stu.fullName}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {stu.gender === 'PUTRA' ? 'Laki-laki (Putra)' : 'Perempuan (Putri)'} · Angkatan {stu.cohort}
                      </p>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="text-[#1E293B]">{fac?.code}</p>
                      <p className="text-[11px] text-[#64748B] truncate max-w-[180px]">{prodi?.name}</p>
                    </td>
                    <td className="py-2.5 px-3">
                      {needsOnboarding ? (
                        <div>
                          <p className="text-[#B45309] font-medium">Menunggu Isi Profil &amp; Kamar</p>
                          <p className="text-[11px] text-[#64748B]">{dorm?.name || '-'}</p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-[#1E293B] font-medium">
                            {floor?.name || '-'} · Kamar {room?.roomNumber || '-'}
                          </p>
                          <p className="text-[11px] text-[#64748B] truncate max-w-[190px]">{dorm?.name}</p>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusText status={stu.kipStatus} />
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusText status={stu.coachingStatus} />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setCardStudent(stu)}
                          title="Cetak atau unduh Kartu Identitas & QR Mahasantri"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#093F69] border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Kartu QR
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(stu)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#005F99] border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <PaginationBar page={page} totalPages={totalPages} totalItems={filtered.length} onPageChange={setPage} />
        </div>
      )}

      {/* Download Identity Modal (Separated Putra / Putri) */}
      <Modal
        open={exportModalOpen}
        title="Unduh Data Identitas Lengkap Mahasantri"
        subtitle="Pilih kategori Mahasantri Laki-laki (Putra) atau Perempuan (Putri) untuk mengunduh biodata lengkap profil pengguna."
        onClose={() => setExportModalOpen(false)}
        maxWidth="max-w-xl"
      >
        <div className="space-y-4 text-xs">
          <div className="space-y-2">
            <p className="font-semibold text-[#093F69]">1. Pilih Kategori Data Mahasantri</p>
            <div className="grid grid-cols-1 gap-2">
              {[
                {
                  key: 'PUTRA' as ExportGenderChoice,
                  title: 'Mahasantri Laki-laki (Ma’had Putra)',
                  desc: `Hanya data identitas lengkap mahasantri Putra (${putraCount} data tersedia).`,
                  disabled: user?.scopeDormitoryId === 'dorm_putri',
                },
                {
                  key: 'PUTRI' as ExportGenderChoice,
                  title: 'Mahasantri Perempuan (Ma’had Putri)',
                  desc: `Hanya data identitas lengkap mahasantri Putri (${putriCount} data tersedia).`,
                  disabled: user?.scopeDormitoryId === 'dorm_putra',
                },
                {
                  key: 'BOTH_SEPARATED' as ExportGenderChoice,
                  title: 'Semua Mahasantri (Dipisah 2 Sheet/Bagian: Putra & Putri)',
                  desc: 'Menghasilkan 2 sheet terpisah di Excel atau 2 bagian halaman terpisah di PDF.',
                  disabled: Boolean(user?.scopeDormitoryId),
                },
              ]
                .filter((opt) => !opt.disabled)
                .map((opt) => {
                  const selected = exportChoice === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      data-testid={`export-choice-${opt.key.toLowerCase()}`}
                      onClick={() => {
                        setExportChoice(opt.key);
                        setExportFloorId('ALL');
                      }}
                      className={`text-left p-3.5 rounded-xl border-2 transition-colors ${
                        selected
                          ? 'border-[#005F99] bg-[#005F99]/[0.05]'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <p className="font-semibold text-[#093F69]">{opt.title}</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">{opt.desc}</p>
                    </button>
                  );
                })}
            </div>
          </div>

          {exportChoice !== 'BOTH_SEPARATED' && (
            <div>
              <label htmlFor="export-floor-select" className="block font-semibold text-[#093F69] mb-1">
                2. Filter Lantai (Opsional)
              </label>
              <select
                id="export-floor-select"
                value={exportFloorId}
                onChange={(e) => setExportFloorId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Seluruh Lantai pada Gedung Pilihan</option>
                {floorsForExport.map((fl) => (
                  <option key={fl.id} value={fl.id}>
                    {fl.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="p-3 bg-[#F8FAFC] border border-slate-200 rounded-lg text-[11px] text-[#64748B] leading-relaxed">
            <strong className="text-[#1E293B]">Kolom Identitas Termasuk:</strong> NIM, Nama, Gender, NIK, TTL, Gol.
            Darah, Fakultas/Prodi, Gedung/Lantai/Kamar, Mudabbir/ah, Pengasuh, No. HP, Email, Alamat Domisili Lengkap,
            Data Ayah &amp; Ibu, serta Wali &amp; Kontak Darurat ({exportPreviewCount} data siap diunduh).
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExportModalOpen(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg font-medium"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleDownloadIdentityPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-[#093F69] bg-white border border-[#093F69] rounded-lg hover:bg-slate-50"
            >
              <FileText className="w-3.5 h-3.5" />
              Unduh PDF Resmi
            </button>
            <button
              type="button"
              onClick={handleDownloadIdentityExcel}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-[#157a37]"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Unduh Excel Lengkap (.xlsx)
            </button>
          </div>
        </div>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(selectedStudent)}
        title={selectedStudent?.fullName || ''}
        subtitle={selectedStudent ? `NIM ${selectedStudent.nim} · ${selectedStudent.email}` : ''}
        onClose={() => setSelectedStudent(null)}
        maxWidth="max-w-2xl"
      >
        {selectedStudent && (
          <div className="space-y-5 text-xs">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 border-b border-slate-200 pb-4">
              <div>
                <dt className="text-[#64748B]">Jenis Kelamin &amp; TTL</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {selectedStudent.gender === 'PUTRA' ? 'Laki-laki (Putra)' : 'Perempuan (Putri)'} ·{' '}
                  {selectedStudent.birthPlaceDate || 'Belum diisi'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">NIK &amp; Golongan Darah</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5 font-mono">
                  {selectedStudent.nik || 'Belum diisi'} · Gol. {selectedStudent.bloodType || '-'}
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
                <dt className="text-[#64748B]">Penempatan Asrama, Lantai &amp; Kamar</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {dataset.dormitories.find((d) => d.id === selectedStudent.dormitoryId)?.name || '-'} ·{' '}
                  {dataset.floors.find((fl) => fl.id === selectedStudent.floorId)?.name || 'Belum Memilih Lantai'} ·
                  Kamar {dataset.rooms.find((r) => r.id === selectedStudent.roomId)?.roomNumber || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Pengasuh &amp; Mudabbir/ah Lantai</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {dataset.users.find((u) => u.id === selectedStudent.mentorId)?.fullName || '-'} /{' '}
                  {dataset.users.find((u) => u.id === selectedStudent.floorLeaderId)?.fullName || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Kontak HP &amp; Kontak Darurat</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5 font-mono">
                  {selectedStudent.phone || '-'} · Darurat: {selectedStudent.emergencyContact || '-'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[#64748B]">Alamat Domisili Asal</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {[
                    selectedStudent.address,
                    selectedStudent.rtRw ? `RT/RW ${selectedStudent.rtRw}` : '',
                    selectedStudent.village ? `Kel/Desa ${selectedStudent.village}` : '',
                    selectedStudent.district ? `Kec. ${selectedStudent.district}` : '',
                    selectedStudent.city,
                    selectedStudent.province,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'Belum diisi'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Data Orang Tua (Ayah &amp; Ibu)</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  Ayah: {selectedStudent.fatherName || '-'} ({selectedStudent.fatherPhone || '-'})
                  <br />
                  Ibu: {selectedStudent.motherName || '-'} ({selectedStudent.motherPhone || '-'})
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Data Wali Mahasantri</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {selectedStudent.guardianName || selectedStudent.guardianContact || '-'}
                  {selectedStudent.guardianRelation ? ` (${selectedStudent.guardianRelation})` : ''}
                  {selectedStudent.guardianPhone ? ` · ${selectedStudent.guardianPhone}` : ''}
                </dd>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                <dt className="text-[#093F69] font-semibold">Identifikasi Minat &amp; Bakat (Keagamaan, Bahasa &amp; Olahraga)</dt>
                <dd className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#1E293B]">
                  <p>
                    <span className="text-[#64748B]">Hafalan Al-Qur’an:</span>{' '}
                    <span className="font-medium">
                      {formatQuranMemorization(selectedStudent.quranMemorizationCategory, selectedStudent.quranMemorizationCustom)}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#64748B]">Hafalan Hadits:</span>{' '}
                    <span className="font-medium">
                      {formatHadithMemorization(selectedStudent.hadithMemorizationCategory, selectedStudent.hadithMemorizationCustom)}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#64748B]">Bahasa Asing:</span>{' '}
                    <span className="font-medium">
                      {formatForeignLanguages(selectedStudent.foreignLanguages, selectedStudent.foreignLanguageCustom)}
                    </span>
                  </p>
                  <p>
                    <span className="text-[#64748B]">Olahraga:</span>{' '}
                    <span className="font-medium">{selectedStudent.sportsInterest || '-'}</span>
                  </p>
                </dd>
              </div>
            </dl>

            {canManage && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-sky-50 border border-sky-200 rounded-lg">
                  <p className="text-[#093F69]">
                    Salah ketik NIM, nama, email, atau prodi? Perbaiki di sini. NIM baru langsung menjadi username login.
                  </p>
                  <button
                    type="button"
                    onClick={() => openIdentityEditor(selectedStudent)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Data
                  </button>
                </div>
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
                <p className="font-semibold text-[#1E293B] pt-2">Ubah Status Beasiswa KIP Kuliah</p>
                <div className="flex flex-wrap gap-2">
                  {([
                    ['AKTIF_KIP', 'Penerima KIP Kuliah'],
                    ['NON_KIP', 'Non KIP'],
                  ] as [Student['kipStatus'], string][]).map(([kip, label]) => (
                    <button
                      key={kip}
                      type="button"
                      onClick={() => void handleUpdateKip(selectedStudent, kip)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                        selectedStudent.kipStatus === kip
                          ? 'bg-[#005F99] text-white border-[#005F99]'
                          : 'bg-white text-[#1E293B] border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Edit Identitas Mahasantri Modal (Admin/Super Admin) */}
      <Modal
        open={Boolean(identityForm) && canManage}
        title="Edit Data Mahasantri"
        subtitle="Perbaiki data yang salah ketik. Jika NIM diubah, mahasantri masuk memakai NIM baru dengan kata sandi yang sama."
        onClose={() => {
          if (!submitting) setIdentityForm(null);
        }}
        maxWidth="max-w-lg"
      >
        {identityForm && (
          <form onSubmit={handleSaveIdentity} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="identity-nim" className="block font-medium mb-1">NIM (username login)</label>
                <input
                  id="identity-nim"
                  type="text"
                  required
                  value={identityForm.nim}
                  onChange={(e) => setIdentityForm({ ...identityForm, nim: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label htmlFor="identity-phone" className="block font-medium mb-1">No. HP / WhatsApp</label>
                <input
                  id="identity-phone"
                  type="text"
                  required
                  value={identityForm.phone}
                  onChange={(e) => setIdentityForm({ ...identityForm, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            {identityForm.nim.trim() !== identityOriginalNim && (
              <p className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-[#92400E]">
                NIM akan diganti dari <strong className="font-mono">{identityOriginalNim}</strong> menjadi{' '}
                <strong className="font-mono">{identityForm.nim.trim() || '-'}</strong>. NIM lama tidak bisa dipakai login lagi.
              </p>
            )}
            <div>
              <label htmlFor="identity-name" className="block font-medium mb-1">Nama Lengkap</label>
              <input
                id="identity-name"
                type="text"
                required
                value={identityForm.fullName}
                onChange={(e) => setIdentityForm({ ...identityForm, fullName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="identity-email" className="block font-medium mb-1">Email (juga untuk Masuk dengan Google)</label>
              <input
                id="identity-email"
                type="email"
                required
                value={identityForm.email}
                onChange={(e) => setIdentityForm({ ...identityForm, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="identity-faculty" className="block font-medium mb-1">Fakultas</label>
                <select
                  id="identity-faculty"
                  value={identityForm.facultyId}
                  onChange={(e) => {
                    const facultyId = e.target.value;
                    const firstProdi = dataset.studyPrograms.find((p) => p.facultyId === facultyId);
                    setIdentityForm({ ...identityForm, facultyId, studyProgramId: firstProdi?.id || '' });
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {dataset.faculties.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="identity-prodi" className="block font-medium mb-1">Program Studi</label>
                <select
                  id="identity-prodi"
                  required
                  value={identityForm.studyProgramId}
                  onChange={(e) => setIdentityForm({ ...identityForm, studyProgramId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {dataset.studyPrograms
                    .filter((p) => p.facultyId === identityForm.facultyId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setIdentityForm(null)} className="px-4 py-2 border border-slate-200 rounded-lg">
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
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
                <option value="PUTRA">PUTRA (Laki-laki)</option>
                <option value="PUTRI">PUTRI (Perempuan)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Lantai &amp; Kamar Tersedia ({form.gender})</label>
              <select
                required
                value={form.roomId}
                onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Pilih Kamar --</option>
                {availableRoomsForGender.map((r) => {
                  const fl = dataset.floors.find((f) => f.id === r.floorId);
                  return (
                    <option key={r.id} value={r.id}>
                      {fl?.name || '-'} · Kamar {r.roomNumber} ({r.occupiedCount}/{r.capacity} terisi)
                    </option>
                  );
                })}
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
                      {importValidation.validRows.slice(0, 10).map((r, idx) => (
                        <tr key={`${r.nim}-${idx}`}>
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

      <StudentIdCardModal
        open={Boolean(cardStudent)}
        data={
          cardStudent
            ? {
                student: cardStudent,
                photoDataUrl: dataset.users.find((u) => u.id === cardStudent.userId)?.photoDataUrl || null,
                facultyName: dataset.faculties.find((f) => f.id === cardStudent.facultyId)?.code || '-',
                studyProgramName: dataset.studyPrograms.find((p) => p.id === cardStudent.studyProgramId)?.name || '-',
                dormitoryName: dataset.dormitories.find((d) => d.id === cardStudent.dormitoryId)?.name || '-',
                floorName: dataset.floors.find((fl) => fl.id === cardStudent.floorId)?.name || '-',
                roomNumber: dataset.rooms.find((r) => r.id === cardStudent.roomId)?.roomNumber || '-',
                institution: dataset.institution,
              }
            : null
        }
        onClose={() => setCardStudent(null)}
        onDownloaded={() => pushToast('success', 'Kartu Identitas Mahasantri & QR (PDF) berhasil diunduh.')}
      />
    </div>
  );
}
