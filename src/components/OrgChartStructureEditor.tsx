import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GitBranchPlus,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { DynamicOrgChart } from './DynamicOrgChart';
import {
  ORG_LAYOUT_LABELS,
  ORG_LINK_STYLE_LABELS,
  ORG_NODE_KIND_LABELS,
  buildOrgChartTree,
  deleteOrgChartNode,
  getDescendantIds,
  reorderOrgChartSibling,
  resolveNodeMembers,
} from '../lib/mahadProfile';
import type {
  MahadOrgLayout,
  MahadOrgLinkStyle,
  MahadOrgMember,
  MahadOrgNode,
  MahadOrgNodeKind,
} from '../types/simahad';

interface OrgChartStructureEditorProps {
  nodes: MahadOrgNode[];
  onChange: (nextNodes: MahadOrgNode[]) => void;
  onResetFromLiveStaff: () => void;
}

function compressOrgPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Format foto harus JPG, PNG, atau WEBP.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas foto.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Berkas gambar tidak valid.'));
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan foto.'));
          return;
        }
        // Center-crop to 1:1 square for crisp portrait avatar framing
        const minDim = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minDim) / 2);
        const sy = Math.max(0, (img.height - minDim) / 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function syncMembersToHolders(members: MahadOrgMember[], nodeTitle: string): string[] {
  return members.map((m) => {
    const cleanName = m.name.trim();
    const cleanRole = (m.roleTitle || '').trim();
    if (!cleanName) return '';
    return cleanRole && cleanRole !== nodeTitle ? `${cleanName} — ${cleanRole}` : cleanName;
  });
}

export function OrgChartStructureEditor({
  nodes,
  onChange,
  onResetFromLiveStaff,
}: OrgChartStructureEditorProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState<boolean>(true);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const tree = useMemo(
    () => buildOrgChartTree(nodes, { preserveDrafts: true }),
    [nodes]
  );

  const structuralCount = useMemo(
    () => nodes.filter((n) => n.nodeKind !== 'COACHING_OBJECT').length,
    [nodes]
  );

  function updateNode(id: string, patch: Partial<MahadOrgNode>) {
    onChange(nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  }

  function updateNodeMembers(node: MahadOrgNode, nextMembers: MahadOrgMember[]) {
    updateNode(node.id, {
      members: nextMembers,
      holders: syncMembersToHolders(nextMembers, node.title),
    });
  }

  async function handleMemberPhotoUpload(
    node: MahadOrgNode,
    memberIdx: number,
    file: File | undefined
  ) {
    if (!file) return;
    setPhotoError(null);
    try {
      const compressed = await compressOrgPhotoFile(file);
      const currentMembers = resolveNodeMembers(node);
      const nextMembers = currentMembers.map((m, idx) =>
        idx === memberIdx ? { ...m, photoDataUrl: compressed } : m
      );
      updateNodeMembers(node, nextMembers);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    }
  }

  function handleKindChange(node: MahadOrgNode, nextKind: MahadOrgNodeKind) {
    if (nextKind === 'COACHING_OBJECT') {
      updateNode(node.id, {
        nodeKind: 'COACHING_OBJECT',
        parentId: null,
        linkStyle: 'COORDINATION',
        layout: 'STANDARD',
        showHolderNames: false,
        holders: [],
        members: [],
      });
      return;
    }
    if (nextKind === 'SUPPORT_NON_SK') {
      updateNode(node.id, {
        nodeKind: 'SUPPORT_NON_SK',
        linkStyle: 'COORDINATION',
        showHolderNames: false,
      });
      return;
    }
    updateNode(node.id, {
      nodeKind: 'OFFICIAL_SK',
      linkStyle: 'COMMAND',
      showHolderNames: true,
    });
  }

  function handleAddPosition(parentId: string | null, kind: MahadOrgNodeKind = 'OFFICIAL_SK') {
    const newId = `org_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const siblingCount = nodes.filter((n) =>
      kind === 'COACHING_OBJECT'
        ? n.nodeKind === 'COACHING_OBJECT'
        : n.nodeKind !== 'COACHING_OBJECT' && (n.parentId ?? null) === parentId
    ).length;

    const newNode: MahadOrgNode = {
      id: newId,
      parentId: kind === 'COACHING_OBJECT' ? null : parentId,
      title:
        kind === 'COACHING_OBJECT'
          ? 'Mahasantri / Mahasantriwati'
          : kind === 'SUPPORT_NON_SK'
            ? 'Mudabbir / Mudabbirah'
            : 'Jabatan Baru',
      subtitle: kind === 'COACHING_OBJECT' ? 'Objek Pembinaan' : '',
      nodeKind: kind,
      linkStyle: kind === 'OFFICIAL_SK' ? 'COMMAND' : 'COORDINATION',
      layout: 'STANDARD',
      showHolderNames: kind === 'OFFICIAL_SK',
      holders: [],
      members: [],
      order: siblingCount + 1,
    };
    onChange([...nodes, newNode]);
    setExpandedId(newId);
  }

  function handleDeletePosition(node: MahadOrgNode) {
    if (node.nodeKind !== 'COACHING_OBJECT' && structuralCount <= 1) return;
    const next = deleteOrgChartNode(nodes, node.id);
    onChange(next);
    if (expandedId === node.id) {
      setExpandedId(null);
    }
  }

  function handleMoveSibling(id: string, direction: 'UP' | 'DOWN') {
    onChange(reorderOrgChartSibling(nodes, id, direction));
  }

  function renderNodeRow(node: MahadOrgNode, depth: number, isBottomSection = false) {
    const isExpanded = expandedId === node.id;
    const descendants = isExpanded ? getDescendantIds(nodes, node.id) : new Set<string>();
    const validParentOptions = isExpanded
      ? tree.flatHierarchy.filter(
          (item) => item.node.id !== node.id && !descendants.has(item.node.id)
        )
      : [];

    const members = resolveNodeMembers(node);
    const namedMembers = members.filter((m) => m.name.trim().length > 0);
    const layout = node.layout ?? 'STANDARD';

    const layoutShort =
      layout === 'SIDE_ASSISTANT'
        ? 'Samping Kanan'
        : layout === 'GROUP_ROW'
          ? 'Baris Sejajar'
          : layout === 'GROUP_GRID'
            ? 'Grid 3 Kolom'
            : 'Kotak Tunggal';

    const holderSummary =
      node.nodeKind === 'COACHING_OBJECT'
        ? 'Dasar Bagan'
        : !node.showHolderNames
          ? 'Tanpa nama individu'
          : namedMembers.length > 0
            ? `${namedMembers.length} personel`
            : 'Belum ada nama';

    const canDelete = node.nodeKind === 'COACHING_OBJECT' || structuralCount > 1;

    return (
      <div
        key={node.id}
        className="border border-slate-200 rounded-xl bg-white overflow-hidden"
        style={
          !isBottomSection && depth > 0
            ? { marginLeft: `${Math.min(depth, 4) * 18}px` }
            : undefined
        }
      >
        <div className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-[#F8FAFC]/80">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[10px] font-bold text-[#005F99] tabular-nums shrink-0">
                {isBottomSection ? 'DASAR' : `L${depth + 1}`}
              </span>
              <p className="text-xs font-bold text-[#093F69] truncate">{node.title}</p>
            </div>
            <p className="text-[11px] text-[#64748B] truncate mt-0.5">
              {!isBottomSection && (
                <>
                  <span>{layoutShort}</span>
                  <span aria-hidden="true"> · </span>
                </>
              )}
              <span>{holderSummary}</span>
              {namedMembers.length > 0 && node.showHolderNames && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-[#334155]">{namedMembers[0].name}</span>
                  {namedMembers.length > 1 ? ` (+${namedMembers.length - 1})` : ''}
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isBottomSection && (
              <button
                type="button"
                title="Tambah jabatan bawahan di bawah posisi ini"
                onClick={() => handleAddPosition(node.id, 'OFFICIAL_SK')}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#005F99] bg-white border border-slate-200 rounded-md hover:border-[#005F99] hover:bg-sky-50 whitespace-nowrap"
              >
                <GitBranchPlus className="w-3 h-3" aria-hidden="true" />
                <span>Bawahan</span>
              </button>
            )}
            <button
              type="button"
              aria-label={`Geser kiri/atas ${node.title}`}
              title="Geser posisi ke kiri / atas"
              onClick={() => handleMoveSibling(node.id, 'UP')}
              className="p-1.5 text-[#475569] bg-white border border-slate-200 rounded-md hover:bg-slate-100"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              aria-label={`Geser kanan/bawah ${node.title}`}
              title="Geser posisi ke kanan / bawah"
              onClick={() => handleMoveSibling(node.id, 'DOWN')}
              className="p-1.5 text-[#475569] bg-white border border-slate-200 rounded-md hover:bg-slate-100"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              aria-label={`Edit jabatan ${node.title}`}
              onClick={() => setExpandedId(isExpanded ? null : node.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border whitespace-nowrap ${
                isExpanded
                  ? 'bg-[#005F99] text-white border-[#005F99]'
                  : 'bg-white text-[#093F69] border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>Edit</span>
              {isExpanded ? (
                <ChevronUp className="w-3 h-3" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3 h-3" aria-hidden="true" />
              )}
            </button>
            {canDelete && (
              <button
                type="button"
                aria-label={`Hapus jabatan ${node.title}`}
                title="Hapus jabatan (bawahan otomatis naik satu tingkat)"
                onClick={() => handleDeletePosition(node)}
                className="p-1.5 text-rose-600 bg-white border border-slate-200 rounded-md hover:bg-rose-50 hover:border-rose-200"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {isExpanded && (
          <div className="p-4 border-t border-slate-200 bg-white space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">
                  Nama Jabatan / Kelompok Posisi
                </label>
                <input
                  type="text"
                  value={node.title}
                  onChange={(e) => updateNode(node.id, { title: e.target.value })}
                  placeholder="Contoh: Kepala UPT. Ma’had Al-Jami’ah"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">
                  Kategori Posisi dalam Bagan
                </label>
                <select
                  value={node.nodeKind}
                  onChange={(e) => handleKindChange(node, e.target.value as MahadOrgNodeKind)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                >
                  {(Object.keys(ORG_NODE_KIND_LABELS) as MahadOrgNodeKind[]).map((k) => (
                    <option key={k} value={k}>
                      {ORG_NODE_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              {node.nodeKind !== 'COACHING_OBJECT' && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">
                      Atasan Langsung (Hierarki Induk)
                    </label>
                    <select
                      value={node.parentId ?? ''}
                      onChange={(e) =>
                        updateNode(node.id, { parentId: e.target.value || null })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                    >
                      <option value="">Puncak Struktur (Level Teratas)</option>
                      {validParentOptions.map((opt) => (
                        <option key={opt.node.id} value={opt.node.id}>
                          {'— '.repeat(opt.depth)}
                          {opt.node.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">
                      Tampilan Posisi di Bagan
                    </label>
                    <select
                      value={layout}
                      onChange={(e) =>
                        updateNode(node.id, { layout: e.target.value as MahadOrgLayout })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                    >
                      {(Object.keys(ORG_LAYOUT_LABELS) as MahadOrgLayout[]).map((key) => (
                        <option key={key} value={key}>
                          {ORG_LAYOUT_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">
                      Gaya Garis Hubung ke Atasan
                    </label>
                    <select
                      value={node.linkStyle}
                      onChange={(e) =>
                        updateNode(node.id, { linkStyle: e.target.value as MahadOrgLinkStyle })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                    >
                      {(Object.keys(ORG_LINK_STYLE_LABELS) as MahadOrgLinkStyle[]).map((style) => (
                        <option key={style} value={style}>
                          {ORG_LINK_STYLE_LABELS[style]}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className={node.nodeKind === 'COACHING_OBJECT' ? 'sm:col-span-2' : ''}>
                <label className="block text-[11px] font-semibold text-[#1E293B] mb-1">
                  Subjudul Singkat (Opsional)
                </label>
                <input
                  type="text"
                  value={node.subtitle ?? ''}
                  onChange={(e) => updateNode(node.id, { subtitle: e.target.value })}
                  placeholder={
                    node.nodeKind === 'COACHING_OBJECT'
                      ? 'Contoh: Objek Pembinaan'
                      : 'Biarkan kosong agar kotak bagan tetap ringkas'
                  }
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#005F99]"
                />
              </div>
            </div>

            {/* Incumbent Name, Role Label & Photo Editor */}
            {node.nodeKind !== 'COACHING_OBJECT' && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1E293B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={node.showHolderNames}
                      onChange={(e) =>
                        updateNode(node.id, { showHolderNames: e.target.checked })
                      }
                      className="accent-[#005F99]"
                    />
                    <span>Tampilkan nama &amp; foto pejabat pada bagan</span>
                  </label>

                  {node.showHolderNames && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextMembers: MahadOrgMember[] = [
                          ...members,
                          {
                            id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                            name: '',
                            roleTitle: node.title,
                            photoDataUrl: null,
                          },
                        ];
                        updateNodeMembers(node, nextMembers);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#005F99] rounded-md hover:bg-[#0075BA]"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Tambah Personel</span>
                    </button>
                  )}
                </div>

                {photoError && (
                  <p className="text-[11px] text-rose-600 font-medium">{photoError}</p>
                )}

                {!node.showHolderNames ? (
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    Nama individu tidak ditampilkan pada bagan (ideal untuk posisi seperti Mudabbir / Mudabbirah).
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {members.length === 0 ? (
                      <p className="text-[11px] text-[#64748B] italic">
                        Belum ada personel. Klik Tambah Personel untuk mengisi jabatan, nama, dan foto.
                      </p>
                    ) : (
                      members.map((member, idx) => (
                        <div
                          key={member.id || `${node.id}_mem_${idx}`}
                          className="p-2.5 border border-slate-200 rounded-lg bg-[#F8FAFC]/70 flex flex-col sm:flex-row sm:items-center gap-2.5"
                        >
                          {/* Photo Thumbnail + Upload Control */}
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="relative w-11 h-11 rounded-lg bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                              {member.photoDataUrl ? (
                                <img
                                  src={member.photoDataUrl}
                                  alt={member.name || 'Foto pejabat'}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Camera className="w-4 h-4 text-slate-400" aria-hidden="true" />
                              )}
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-[#005F99] bg-white border border-slate-200 rounded hover:bg-sky-50 cursor-pointer whitespace-nowrap">
                                <span>{member.photoDataUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    void handleMemberPhotoUpload(node, idx, file);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {member.photoDataUrl && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextMembers = members.map((m, i) =>
                                      i === idx ? { ...m, photoDataUrl: null } : m
                                    );
                                    updateNodeMembers(node, nextMembers);
                                  }}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-rose-600 hover:underline"
                                >
                                  <X className="w-2.5 h-2.5" aria-hidden="true" />
                                  <span>Hapus Foto</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Jabatan & Nama Lengkap Inputs */}
                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                            <input
                              type="text"
                              value={member.roleTitle ?? ''}
                              placeholder="Label Jabatan (mis. Murabbiyah / Musyrif)"
                              onChange={(e) => {
                                const nextMembers = members.map((m, i) =>
                                  i === idx ? { ...m, roleTitle: e.target.value } : m
                                );
                                updateNodeMembers(node, nextMembers);
                              }}
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#005F99]"
                            />
                            <input
                              type="text"
                              value={member.name}
                              placeholder="Nama Lengkap & Gelar"
                              onChange={(e) => {
                                const nextMembers = members.map((m, i) =>
                                  i === idx ? { ...m, name: e.target.value } : m
                                );
                                updateNodeMembers(node, nextMembers);
                              }}
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#005F99]"
                            />
                          </div>

                          <button
                            type="button"
                            aria-label={`Hapus personel ${idx + 1}`}
                            onClick={() => {
                              const nextMembers = members.filter((_, i) => i !== idx);
                              updateNodeMembers(node, nextMembers);
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md self-end sm:self-center shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const defaultParentId = tree.roots[0]?.node.id ?? null;

  return (
    <div className="space-y-4">
      {/* Control Strip */}
      <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-xl space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#093F69]">
              Manajemen Jabatan, Foto &amp; Hierarki Bagan Organisasi
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
              Tambah, edit, unggah foto pejabat, atur posisi (tunggal, samping kanan, baris sejajar, atau grid 3 kolom), atau hapus jabatan. Bagan otomatis menyesuaikan hierarki secara langsung.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#093F69] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
            >
              {showPreview ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{showPreview ? 'Sembunyikan Pratinjau' : 'Pratinjau Bagan'}</span>
            </button>
            <button
              type="button"
              onClick={onResetFromLiveStaff}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-sky-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sinkronkan Pengurus</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddPosition(defaultParentId, 'OFFICIAL_SK')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#093F69] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tambah Jabatan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Preview Panel */}
      {showPreview && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#0075BA]">
            Pratinjau Bagan Otomatis (Diperbarui Langsung)
          </p>
          <DynamicOrgChart
            nodes={nodes}
            compact
            ariaLabel="Pratinjau langsung bagan struktur organisasi"
          />
        </div>
      )}

      {/* Hierarchical Position Tree List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-[#093F69]">
            Struktur Jabatan &amp; Unsur Pendukung ({tree.flatHierarchy.length})
          </p>
          <button
            type="button"
            onClick={() => handleAddPosition(defaultParentId, 'SUPPORT_NON_SK')}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005F99] hover:underline"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Tambah Posisi Non-SK</span>
          </button>
        </div>

        <div className="space-y-2">
          {tree.flatHierarchy.map(({ node, depth }) => renderNodeRow(node, depth, false))}
        </div>
      </div>

      {/* Bottom Coaching Object Foundation Section */}
      <div className="space-y-2.5 pt-3 border-t border-slate-200">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-[#093F69]">
              Dasar Bagan — Objek Pembinaan ({tree.bottomObjects.length})
            </p>
            <p className="text-[11px] text-[#64748B]">
              Posisi paling bawah bagan sebagai sasaran pembinaan Ma’had (Mahasantri &amp; Mahasantriwati).
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleAddPosition(null, 'COACHING_OBJECT')}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005F99] hover:underline whitespace-nowrap"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Tambah Objek Pembinaan</span>
          </button>
        </div>

        {tree.bottomObjects.length === 0 ? (
          <p className="text-xs text-[#64748B] italic py-2">
            Belum ada blok Objek Pembinaan di bagian bawah bagan. Klik Tambah Objek Pembinaan untuk menampilkannya.
          </p>
        ) : (
          <div className="space-y-2">
            {tree.bottomObjects.map((node) => renderNodeRow(node, 0, true))}
          </div>
        )}
      </div>
    </div>
  );
}
