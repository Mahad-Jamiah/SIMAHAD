import React, { useMemo, useState } from 'react';
import { CalendarDays, ClipboardList, Pencil, Plus, UserRound, Users } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { EmptyState, LoadingSkeleton, Modal } from '../components/UiPrimitives';
import {
  Field,
  formatShortDate,
  inputClass,
  PageHeader,
  primaryButtonClass,
  ScoreText,
  secondaryButtonClass,
  StatCard,
  TabBar,
  TableShell,
} from '../components/ReligiousUi';
import {
  canManageHalaqahGroup,
  canRecordHalaqahMeeting,
  HALAQAH_PROGRAM_LABELS,
  summarizeHalaqahForStudent,
  todayWitaDate,
} from '../lib/religiousCoaching';
import { deduplicateUsers } from '../lib/dataProtection';
import type { HalaqahAttendance, HalaqahGroup, HalaqahProgramType } from '../types/simahad';

const ATTENDANCE_OPTIONS: HalaqahAttendance[] = ['HADIR', 'IZIN', 'SAKIT', 'ALPA'];
const ATTENDANCE_TONE: Record<HalaqahAttendance, string> = {
  HADIR: 'text-[#16A34A]',
  IZIN: 'text-[#0075BA]',
  SAKIT: 'text-[#0075BA]',
  ALPA: 'text-[#DC2626]',
};

interface GroupForm {
  name: string;
  programType: HalaqahProgramType;
  subject: string;
  dormitoryId: string;
  teacherId: string;
  schedule: string;
  memberStudentIds: string[];
  active: boolean;
}

interface MeetingRow {
  attendance: HalaqahAttendance;
  score: string;
  note: string;
}

export default function HalaqahPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();
  const [programFilter, setProgramFilter] = useState<'ALL' | HalaqahProgramType>('ALL');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [groupFormOpen, setGroupFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [groupForm, setGroupForm] = useState<GroupForm | null>(null);
  const [memberQuery, setMemberQuery] = useState('');
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [meetingForm, setMeetingForm] = useState({ date: todayWitaDate(), material: '', generalNote: '' });
  const [meetingRows, setMeetingRows] = useState<Record<string, MeetingRow>>({});
  const [submitting, setSubmitting] = useState(false);

  const meetingsByGroup = useMemo(() => {
    const map = new Map<string, NonNullable<typeof dataset>['halaqahMeetings']>();
    for (const m of dataset?.halaqahMeetings ?? []) {
      const list = map.get(m.groupId) ?? [];
      list.push(m);
      map.set(m.groupId, list);
    }
    for (const list of map.values()) list.sort((a, b) => b.meetingNumber - a.meetingNumber);
    return map;
  }, [dataset?.halaqahMeetings]);

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const isStudent = user.role === 'MAHASANTRI';
  const ownStudentId = isStudent ? dataset.students.find((s) => s.id === user.studentId || s.userId === user.id)?.id : undefined;
  const manageableDorms = dataset.dormitories.filter((d) => canManageHalaqahGroup(user, d.id));
  const canCreate = !isStudent && manageableDorms.length > 0 && ['SUPER_ADMIN', 'ADMIN_OPERATOR', 'PENGASUH'].includes(user.role);
  const teachers = deduplicateUsers(dataset.users).filter(
    (u) => u.status === 'ACTIVE' && (u.role === 'PENGASUH' || u.role === 'MUDABBIR')
  );

  const groups = dataset.halaqahGroups.filter((g) => programFilter === 'ALL' || g.programType === programFilter);
  const detail = detailId ? dataset.halaqahGroups.find((g) => g.id === detailId) ?? null : null;
  const detailMeetings = detail ? meetingsByGroup.get(detail.id) ?? [] : [];

  function openCreate() {
    const dormId = manageableDorms[0]?.id ?? '';
    setEditingId(null);
    setGroupForm({
      name: '',
      programType: 'TAHSIN',
      subject: '',
      dormitoryId: dormId,
      teacherId: user!.role === 'PENGASUH' ? user!.id : '',
      schedule: '',
      memberStudentIds: [],
      active: true,
    });
    setMemberQuery('');
    setGroupFormOpen(true);
  }

  function openEdit(g: HalaqahGroup) {
    setEditingId(g.id);
    setGroupForm({
      name: g.name,
      programType: g.programType,
      subject: g.subject,
      dormitoryId: g.dormitoryId,
      teacherId: g.teacherId,
      schedule: g.schedule,
      memberStudentIds: g.members.map((m) => m.studentId),
      active: g.active,
    });
    setMemberQuery('');
    setGroupFormOpen(true);
  }

  function openMeeting(g: HalaqahGroup) {
    setMeetingForm({ date: todayWitaDate(), material: '', generalNote: '' });
    setMeetingRows(Object.fromEntries(g.members.map((m) => [m.studentId, { attendance: 'HADIR' as HalaqahAttendance, score: '', note: '' }])));
    setMeetingOpen(true);
  }

  async function handleSaveGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!groupForm) return;
    setSubmitting(true);
    try {
      await apiFetch(editingId ? `/api/halaqah/groups/${editingId}` : '/api/halaqah/groups', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify(groupForm),
      });
      await refreshState();
      setGroupFormOpen(false);
      pushToast('success', editingId ? 'Halaqah diperbarui.' : 'Halaqah baru berhasil dibentuk.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan halaqah.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveMeeting(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/halaqah/groups/${detail.id}/meetings`, {
        method: 'POST',
        body: JSON.stringify({
          ...meetingForm,
          entries: Object.entries(meetingRows).map(([studentId, row]) => ({
            studentId,
            attendance: row.attendance,
            score: row.attendance === 'HADIR' && row.score !== '' ? Number(row.score) : null,
            note: row.note,
          })),
        }),
      });
      await refreshState();
      setMeetingOpen(false);
      pushToast('success', 'Pertemuan halaqah berhasil dicatat.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mencatat pertemuan.');
    } finally {
      setSubmitting(false);
    }
  }

  const candidateStudents = groupForm
    ? dataset.students
        .filter((s) => s.dormitoryId === groupForm.dormitoryId && s.coachingStatus === 'AKTIF')
        .filter((s) => {
          const q = memberQuery.trim().toLowerCase();
          return !q || s.fullName.toLowerCase().includes(q) || s.nim.includes(q) || groupForm.memberStudentIds.includes(s.id);
        })
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Halaqah Tahsin & Kajian Kitab"
        description={
          isStudent
            ? 'Kelompok halaqah yang Anda ikuti, beserta kehadiran dan nilai Anda di setiap pertemuan.'
            : 'Bentuk kelompok halaqah tahsin Al-Qur’an atau kajian kitab, tetapkan pengampu, lalu catat materi, kehadiran, dan nilai setiap pertemuan.'
        }
        actions={
          canCreate ? (
            <button type="button" className={primaryButtonClass} onClick={openCreate}>
              <Plus className="w-3.5 h-3.5" /> Bentuk Halaqah
            </button>
          ) : undefined
        }
      />

      <TabBar
        tabs={[
          { id: 'ALL', label: `Semua (${dataset.halaqahGroups.length})` },
          { id: 'TAHSIN', label: HALAQAH_PROGRAM_LABELS.TAHSIN },
          { id: 'KAJIAN_KITAB', label: HALAQAH_PROGRAM_LABELS.KAJIAN_KITAB },
        ] as const}
        value={programFilter}
        onChange={setProgramFilter}
      />

      {groups.length === 0 ? (
        <EmptyState
          title="Belum ada halaqah"
          description={isStudent ? 'Anda belum terdaftar dalam halaqah mana pun.' : 'Bentuk halaqah pertama untuk mulai mencatat pertemuan.'}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {groups.map((g) => {
            const meetings = meetingsByGroup.get(g.id) ?? [];
            const own = ownStudentId ? summarizeHalaqahForStudent(meetings, ownStudentId) : null;
            return (
              <article key={g.id} className={`bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3 ${g.active ? '' : 'opacity-60'}`}>
                <div>
                  <p className="text-[11px] font-semibold text-[#0075BA]">
                    {HALAQAH_PROGRAM_LABELS[g.programType]}
                    {!g.active && <span className="ml-2 text-[#DC2626]">Nonaktif</span>}
                  </p>
                  <h2 className="text-sm font-bold text-[#1E293B] mt-0.5">{g.name}</h2>
                  <p className="text-xs text-[#64748B] mt-0.5">{g.subject}</p>
                </div>
                <ul className="space-y-1 text-xs text-[#64748B]">
                  <li className="flex items-center gap-1.5"><UserRound className="w-3.5 h-3.5" /> {g.teacherName}</li>
                  {g.schedule && <li className="flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" /> {g.schedule}</li>}
                  {!isStudent && <li className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> {g.members.length} anggota · {meetings.length} pertemuan</li>}
                </ul>
                {own && (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-slate-50 rounded-lg p-2">
                      <p className="text-[#64748B]">Kehadiran</p>
                      <p className="font-bold text-[#1E293B] tabular-nums">{own.attendanceRate !== null ? `${own.attendanceRate}%` : '—'}</p>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2">
                      <p className="text-[#64748B]">Rata-rata nilai</p>
                      <p className="font-bold tabular-nums"><ScoreText score={own.averageScore} /></p>
                    </div>
                  </div>
                )}
                <div className="mt-auto pt-2 flex gap-2">
                  <button type="button" className={secondaryButtonClass} onClick={() => setDetailId(g.id)}>
                    <ClipboardList className="w-3.5 h-3.5" /> {isStudent ? 'Lihat Pertemuan' : 'Detail & Rekap'}
                  </button>
                  {!isStudent && canManageHalaqahGroup(user, g.dormitoryId) && user.role !== 'MUDABBIR' && (
                    <button type="button" className="p-2 text-slate-500 hover:text-[#005F99]" onClick={() => openEdit(g)} aria-label={`Ubah ${g.name}`}>
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detail halaqah: rekap anggota + riwayat pertemuan */}
      <Modal
        open={Boolean(detail)}
        title={detail?.name ?? ''}
        subtitle={detail ? `${HALAQAH_PROGRAM_LABELS[detail.programType]} · ${detail.subject} · Pengampu ${detail.teacherName}` : undefined}
        onClose={() => setDetailId(null)}
        maxWidth="max-w-4xl"
      >
        {detail && (
          <div className="space-y-5">
            {!isStudent && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="grid grid-cols-2 gap-3 flex-1 min-w-[260px]">
                    <StatCard label="Anggota" value={detail.members.length} />
                    <StatCard label="Pertemuan" value={detailMeetings.length} />
                  </div>
                  {canRecordHalaqahMeeting(user, detail) && detail.active && (
                    <button type="button" className={primaryButtonClass} onClick={() => openMeeting(detail)}>
                      <Plus className="w-3.5 h-3.5" /> Catat Pertemuan
                    </button>
                  )}
                </div>
                <section className="space-y-2">
                  <h3 className="text-xs font-bold text-[#1E293B]">Rekap Anggota</h3>
                  <TableShell minWidth="min-w-[520px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-[#64748B]">
                        <th className="py-2 px-3">Mahasantri</th>
                        <th className="py-2 px-3 text-right">Hadir</th>
                        <th className="py-2 px-3 text-right">Kehadiran</th>
                        <th className="py-2 px-3 text-right">Rata-rata Nilai</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.members.map((m) => {
                        const r = summarizeHalaqahForStudent(detailMeetings, m.studentId);
                        return (
                          <tr key={m.studentId}>
                            <td className="py-2 px-3">
                              <span className="font-semibold text-[#1E293B]">{m.studentName}</span>{' '}
                              <span className="text-[#64748B] tabular-nums">{m.nim}</span>
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums">{r.present}/{r.meetings}</td>
                            <td className="py-2 px-3 text-right tabular-nums">{r.attendanceRate !== null ? `${r.attendanceRate}%` : '—'}</td>
                            <td className="py-2 px-3 text-right"><ScoreText score={r.averageScore} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </TableShell>
                </section>
              </>
            )}

            <section className="space-y-2">
              <h3 className="text-xs font-bold text-[#1E293B]">Riwayat Pertemuan</h3>
              {detailMeetings.length === 0 ? (
                <p className="text-xs text-[#64748B]">Belum ada pertemuan tercatat.</p>
              ) : (
                <div className="space-y-2">
                  {detailMeetings.map((m) => {
                    const present = m.entries.filter((e) => e.attendance === 'HADIR').length;
                    const own = ownStudentId ? m.entries.find((e) => e.studentId === ownStudentId) : undefined;
                    return (
                      <details key={m.id} className="border border-slate-200 rounded-lg">
                        <summary className="cursor-pointer px-4 py-2.5 text-xs flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-semibold text-[#1E293B]">Pertemuan {m.meetingNumber}</span>
                          <span className="text-[#64748B] tabular-nums">{formatShortDate(m.date)}</span>
                          <span className="text-[#1E293B]">{m.material}</span>
                          {own ? (
                            <span className="ml-auto">
                              <span className={`font-semibold ${ATTENDANCE_TONE[own.attendance]}`}>{own.attendance}</span>
                              {own.score !== null && <> · Nilai <ScoreText score={own.score} /></>}
                            </span>
                          ) : (
                            <span className="ml-auto text-[#64748B] tabular-nums">{present}/{m.entries.length} hadir</span>
                          )}
                        </summary>
                        <div className="px-4 pb-3 text-xs space-y-2">
                          {m.generalNote && <p className="text-[#64748B] italic">“{m.generalNote}” — {m.recordedByName}</p>}
                          {!isStudent && (
                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                              {m.entries.map((e) => (
                                <li key={e.studentId} className="flex justify-between gap-2">
                                  <span className="truncate">{e.studentName}</span>
                                  <span className="whitespace-nowrap">
                                    <span className={`font-semibold ${ATTENDANCE_TONE[e.attendance]}`}>{e.attendance}</span>
                                    {e.score !== null && <> · <ScoreText score={e.score} /></>}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {own?.note && <p className="text-[#1E293B]">Catatan pengampu: {own.note}</p>}
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </Modal>

      {/* Form bentuk / ubah halaqah */}
      <Modal open={groupFormOpen} title={editingId ? 'Ubah Halaqah' : 'Bentuk Halaqah Baru'} onClose={() => setGroupFormOpen(false)} maxWidth="max-w-2xl">
        {groupForm && (
          <form onSubmit={handleSaveGroup} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Nama halaqah">
                <input required minLength={3} maxLength={120} value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} className={inputClass} placeholder="Halaqah Tahsin Putra B" />
              </Field>
              <Field label="Program">
                <select value={groupForm.programType} onChange={(e) => setGroupForm({ ...groupForm, programType: e.target.value as HalaqahProgramType })} className={inputClass}>
                  <option value="TAHSIN">{HALAQAH_PROGRAM_LABELS.TAHSIN}</option>
                  <option value="KAJIAN_KITAB">{HALAQAH_PROGRAM_LABELS.KAJIAN_KITAB}</option>
                </select>
              </Field>
            </div>
            <Field label={groupForm.programType === 'TAHSIN' ? 'Jilid / materi tahsin' : 'Nama kitab & pengarang'}>
              <input required minLength={3} maxLength={160} value={groupForm.subject} onChange={(e) => setGroupForm({ ...groupForm, subject: e.target.value })} className={inputClass} placeholder={groupForm.programType === 'TAHSIN' ? 'Tahsin Jilid 2 — Makharijul Huruf' : 'Al-Arba’in an-Nawawiyah — Imam an-Nawawi'} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Asrama">
                <select
                  value={groupForm.dormitoryId}
                  disabled={Boolean(editingId) || manageableDorms.length < 2}
                  onChange={(e) => setGroupForm({ ...groupForm, dormitoryId: e.target.value, memberStudentIds: [] })}
                  className={inputClass}
                >
                  {dataset.dormitories.filter((d) => canManageHalaqahGroup(user, d.id)).map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Pengampu">
                <select required value={groupForm.teacherId} onChange={(e) => setGroupForm({ ...groupForm, teacherId: e.target.value })} className={inputClass}>
                  <option value="">— Pilih pengampu —</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.fullName} ({t.roleLabel})</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Jadwal (opsional)">
              <input maxLength={160} value={groupForm.schedule} onChange={(e) => setGroupForm({ ...groupForm, schedule: e.target.value })} className={inputClass} placeholder="Senin & Kamis, ba’da Subuh" />
            </Field>
            <Field label={`Anggota (${groupForm.memberStudentIds.length} dipilih)`}>
              <input type="search" value={memberQuery} onChange={(e) => setMemberQuery(e.target.value)} placeholder="Cari nama atau NIM…" className={`${inputClass} mb-2`} aria-label="Cari anggota" />
              <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                {candidateStudents.length === 0 ? (
                  <p className="p-3 text-[#64748B]">Tidak ada mahasantri aktif di asrama ini.</p>
                ) : (
                  candidateStudents.map((s) => {
                    const checked = groupForm.memberStudentIds.includes(s.id);
                    return (
                      <label key={s.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50">
                        <input
                          type="checkbox"
                          className="accent-[#005F99]"
                          checked={checked}
                          onChange={() =>
                            setGroupForm({
                              ...groupForm,
                              memberStudentIds: checked
                                ? groupForm.memberStudentIds.filter((id) => id !== s.id)
                                : [...groupForm.memberStudentIds, s.id],
                            })
                          }
                        />
                        <span className="flex-1">{s.fullName}</span>
                        <span className="text-[#64748B] tabular-nums">{s.nim}</span>
                        <span className="text-[#94A3B8] hidden sm:inline">{dataset.floors.find((f) => f.id === s.floorId)?.name}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </Field>
            {editingId && (
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-[#005F99]" checked={groupForm.active} onChange={(e) => setGroupForm({ ...groupForm, active: e.target.checked })} />
                Halaqah aktif (nonaktifkan bila program telah selesai)
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setGroupFormOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
              <button type="submit" disabled={submitting} className={primaryButtonClass}>{editingId ? 'Simpan Perubahan' : 'Bentuk Halaqah'}</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Form catat pertemuan */}
      <Modal
        open={meetingOpen && Boolean(detail)}
        title={`Catat Pertemuan ${(detailMeetings.length || 0) + 1}`}
        subtitle={detail?.name}
        onClose={() => setMeetingOpen(false)}
        maxWidth="max-w-3xl"
      >
        {detail && (
          <form onSubmit={handleSaveMeeting} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Tanggal">
                <input type="date" required max={todayWitaDate()} value={meetingForm.date} onChange={(e) => setMeetingForm({ ...meetingForm, date: e.target.value })} className={inputClass} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Materi / bab yang dikaji">
                  <input required minLength={3} maxLength={200} value={meetingForm.material} onChange={(e) => setMeetingForm({ ...meetingForm, material: e.target.value })} className={inputClass} />
                </Field>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <p className="font-medium text-[#1E293B]">Kehadiran &amp; nilai (nilai hanya untuk yang hadir, boleh dikosongkan)</p>
              <button
                type="button"
                className="text-[#005F99] font-semibold hover:underline"
                onClick={() => setMeetingRows(Object.fromEntries(Object.entries(meetingRows).map(([id, r]) => [id, { ...r, attendance: 'HADIR' as HalaqahAttendance }])))}
              >
                Tandai semua hadir
              </button>
            </div>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[45vh] overflow-y-auto">
              {detail.members.map((m) => {
                const row = meetingRows[m.studentId] ?? { attendance: 'HADIR' as HalaqahAttendance, score: '', note: '' };
                const update = (patch: Partial<MeetingRow>) => setMeetingRows({ ...meetingRows, [m.studentId]: { ...row, ...patch } });
                return (
                  <div key={m.studentId} className="grid grid-cols-1 sm:grid-cols-[1fr_auto_80px_1fr] gap-2 items-center px-3 py-2">
                    <span className="font-medium text-[#1E293B]">{m.studentName}</span>
                    <div className="flex gap-1" role="radiogroup" aria-label={`Kehadiran ${m.studentName}`}>
                      {ATTENDANCE_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          role="radio"
                          aria-checked={row.attendance === opt}
                          onClick={() => update({ attendance: opt, score: opt === 'HADIR' ? row.score : '' })}
                          className={`px-2 py-1 text-[10px] font-semibold rounded border ${
                            row.attendance === opt ? 'bg-[#005F99] text-white border-[#005F99]' : 'bg-white text-[#64748B] border-slate-200'
                          }`}
                        >
                          {opt[0] + opt.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Nilai"
                      disabled={row.attendance !== 'HADIR'}
                      value={row.score}
                      onChange={(e) => update({ score: e.target.value })}
                      className={`${inputClass} disabled:bg-slate-50`}
                      aria-label={`Nilai ${m.studentName}`}
                    />
                    <input placeholder="Catatan (opsional)" maxLength={200} value={row.note} onChange={(e) => update({ note: e.target.value })} className={inputClass} aria-label={`Catatan ${m.studentName}`} />
                  </div>
                );
              })}
            </div>
            <Field label="Catatan umum pertemuan (opsional)">
              <textarea rows={2} maxLength={400} value={meetingForm.generalNote} onChange={(e) => setMeetingForm({ ...meetingForm, generalNote: e.target.value })} className={inputClass} />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMeetingOpen(false)} className="px-4 py-2 border border-slate-200 rounded-lg">Batal</button>
              <button type="submit" disabled={submitting} className={primaryButtonClass}>Simpan Pertemuan</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
