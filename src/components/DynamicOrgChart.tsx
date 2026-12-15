import React, { useMemo } from 'react';
import { ArrowDown } from 'lucide-react';
import {
  buildOrgChartTree,
  resolveNodeMembers,
  type OrgChartTreeNode,
} from '../lib/mahadProfile';
import type { MahadOrgMember, MahadOrgNode } from '../types/simahad';

interface DynamicOrgChartProps {
  nodes: MahadOrgNode[];
  compact?: boolean;
  ariaLabel?: string;
}

const HONORIFIC_PREFIXES = new Set([
  'prof',
  'dr',
  'dra',
  'drs',
  'h',
  'hj',
  'kh',
  'ust',
  'ustadz',
  'ustzh',
  'ustadzah',
  'ir',
  'tgk',
  'ny',
  'tn',
]);

function getPersonInitials(fullName: string): string {
  const beforeDegree = fullName.split(',')[0].split('—')[0].trim();
  const words = beforeDegree
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ']/g, ''))
    .filter((w) => w.length > 0);

  const coreWords = words.filter((w) => !HONORIFIC_PREFIXES.has(w.toLowerCase()));
  const source = coreWords.length > 0 ? coreWords : words;

  if (source.length === 0) return 'MH';
  if (source.length === 1) return source[0][0].toUpperCase();
  return `${source[0][0]}${source[1][0]}`.toUpperCase();
}

type CardTone = 'leadership' | 'standard';

function PersonBoxCard({
  roleTitle,
  personName,
  photoDataUrl,
  tone,
  compact,
  className = '',
}: {
  roleTitle: string;
  personName?: string;
  photoDataUrl?: string | null;
  tone: CardTone;
  compact: boolean;
  className?: string;
}) {
  const isLeadership = tone === 'leadership';
  const avatarSize = compact ? 'w-10 h-10 text-xs' : isLeadership ? 'w-12 h-12 text-sm' : 'w-11 h-11 text-xs';
  const initials = getPersonInitials(personName || roleTitle);

  return (
    <div
      className={`rounded-xl overflow-hidden transition-shadow ${
        isLeadership
          ? 'border border-[#093F69] bg-gradient-to-b from-[#093F69] to-[#063254] text-white shadow-sm'
          : 'border border-slate-200 bg-white text-[#093F69] shadow-[0_1px_3px_rgba(9,63,105,0.06)]'
      } ${className}`}
    >
      <div
        className={isLeadership ? 'h-1.5 bg-[#EDC72A]' : 'h-1 bg-[#005F99]'}
        aria-hidden="true"
      />
      <div
        className={`flex items-center gap-3 ${
          compact ? 'px-3 py-2.5' : isLeadership ? 'px-4 py-3.5' : 'px-3.5 py-3'
        }`}
      >
        {/* Left: Photo or Initials Monogram */}
        <div
          className={`${avatarSize} rounded-lg shrink-0 overflow-hidden flex items-center justify-center font-bold select-none ${
            isLeadership
              ? 'bg-white/12 border border-[#EDC72A]/70 text-[#F4D654]'
              : 'bg-[#093F69]/[0.06] border border-[#005F99]/25 text-[#093F69]'
          }`}
        >
          {photoDataUrl ? (
            <img
              src={photoDataUrl}
              alt={personName || roleTitle}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <span aria-hidden="true">{initials}</span>
          )}
        </div>

        {/* Right: Jabatan (top) -> Nama Lengkap (bottom) */}
        <div className="min-w-0 flex-1 text-left space-y-0.5">
          <p
            className={`${
              compact ? 'text-[10px]' : 'text-[11px]'
            } font-bold tracking-wide leading-tight break-words ${
              isLeadership ? 'text-[#F4D654]' : 'text-[#005F99]'
            }`}
          >
            {roleTitle}
          </p>
          {personName ? (
            <p
              className={`${
                compact ? 'text-xs' : isLeadership ? 'text-[13.5px]' : 'text-[12.5px]'
              } font-semibold leading-snug break-words ${
                isLeadership ? 'text-white' : 'text-[#0F172A]'
              }`}
            >
              {personName}
            </p>
          ) : (
            <p
              className={`text-[11px] italic ${
                isLeadership ? 'text-sky-100/75' : 'text-[#64748B]'
              }`}
            >
              Belum diisi
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function OrgNodeBlock({
  node,
  depth,
  compact,
  hasDownwardChildren,
}: {
  node: MahadOrgNode;
  depth: number;
  compact: boolean;
  hasDownwardChildren: boolean;
}) {
  const isSupport = node.nodeKind === 'SUPPORT_NON_SK';
  const layout = node.layout ?? 'STANDARD';
  const members: MahadOrgMember[] = node.showHolderNames ? resolveNodeMembers(node) : [];

  // 1. Nameless support tier (e.g. Mudabbir / Mudabbirah - Non-SK Rektor without individual names)
  if (isSupport && (!node.showHolderNames || members.length === 0)) {
    return (
      <div
        className={`${
          compact ? 'w-[228px]' : 'w-[280px]'
        } rounded-xl border border-dashed border-[#005F99]/55 bg-[#F8FAFC] overflow-hidden`}
      >
        <div className={`${compact ? 'px-3.5 py-2.5' : 'px-5 py-3.5'} text-center space-y-1`}>
          <h4 className={`${compact ? 'text-xs' : 'text-sm'} font-bold text-[#093F69] leading-snug`}>
            {node.title}
          </h4>
          {node.subtitle && (
            <p className="text-[11px] text-[#64748B] leading-relaxed">{node.subtitle}</p>
          )}
        </div>
      </div>
    );
  }

  // 2. Horizontal Row of Individual Member Boxes (e.g. Murabbi & Murabbiyah)
  if (layout === 'GROUP_ROW' && members.length > 0) {
    const cardWidth = compact ? 'w-[214px]' : 'w-[258px]';
    const isEvenCount = members.length > 1 && members.length % 2 === 0;

    return (
      <div className="flex flex-col items-center">
        {members.length === 1 ? (
          <PersonBoxCard
            roleTitle={members[0].roleTitle || node.title}
            personName={members[0].name}
            photoDataUrl={members[0].photoDataUrl}
            tone="standard"
            compact={compact}
            className={cardWidth}
          />
        ) : (
          <div className="flex items-stretch justify-center">
            {members.map((member, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === members.length - 1;
              return (
                <div
                  key={member.id || `${node.id}_${idx}`}
                  className={`relative flex flex-col items-center ${
                    compact ? 'px-1.5 pt-4' : 'px-2.5 pt-5'
                  } ${hasDownwardChildren && isEvenCount ? (compact ? 'pb-4' : 'pb-5') : ''}`}
                >
                  {/* Top horizontal bus linking first member center to last member center */}
                  <div
                    aria-hidden="true"
                    className={`absolute top-0 h-0.5 bg-slate-300 ${
                      isFirst
                        ? 'left-1/2 right-0'
                        : isLast
                          ? 'left-0 right-1/2'
                          : 'left-0 right-0'
                    }`}
                  />
                  {/* Top vertical stem into card */}
                  <div
                    aria-hidden="true"
                    className={`absolute top-0 left-1/2 -translate-x-1/2 ${
                      compact ? 'h-4' : 'h-5'
                    } w-0.5 bg-slate-300`}
                  />

                  <PersonBoxCard
                    roleTitle={member.roleTitle || node.title}
                    personName={member.name}
                    photoDataUrl={member.photoDataUrl}
                    tone="standard"
                    compact={compact}
                    className={`${cardWidth} h-full`}
                  />

                  {/* Bottom merge bus when member count is even and children follow below */}
                  {hasDownwardChildren && isEvenCount && (
                    <>
                      <div
                        aria-hidden="true"
                        className={`absolute bottom-0 left-1/2 -translate-x-1/2 ${
                          compact ? 'h-4' : 'h-5'
                        } w-0.5 bg-slate-300`}
                      />
                      <div
                        aria-hidden="true"
                        className={`absolute bottom-0 h-0.5 bg-slate-300 ${
                          isFirst
                            ? 'left-1/2 right-0'
                            : isLast
                              ? 'left-0 right-1/2'
                              : 'left-0 right-0'
                        }`}
                      />
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 3. Bordered 3-Column Grid Panel of Individual Member Boxes (e.g. Musyrif & Musyrifah)
  if (layout === 'GROUP_GRID' && members.length > 0) {
    const gridColsClass =
      members.length === 1
        ? 'grid-cols-1'
        : members.length === 2
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
    const cardWidth = compact ? 'w-[214px]' : 'w-[258px]';

    return (
      <div
        className={`rounded-xl border border-slate-200 bg-[#F8FAFC]/80 ${
          compact ? 'p-3' : 'p-4 sm:p-5'
        }`}
      >
        <div className={`grid ${gridColsClass} ${compact ? 'gap-2.5' : 'gap-3'}`}>
          {members.map((member, idx) => (
            <PersonBoxCard
              key={member.id || `${node.id}_${idx}`}
              roleTitle={member.roleTitle || node.title}
              personName={member.name}
              photoDataUrl={member.photoDataUrl}
              tone="standard"
              compact={compact}
              className={cardWidth}
            />
          ))}
        </div>
      </div>
    );
  }

  // 4. Standard / Side Assistant Single Position Box (Rektor, Wakil Rektor III, Kepala UPT, Sekretaris, or custom role)
  const isLeadershipCard =
    node.nodeKind === 'OFFICIAL_SK' && layout === 'STANDARD' && depth <= 2;
  const cardWidth =
    layout === 'SIDE_ASSISTANT'
      ? compact
        ? 'w-[210px]'
        : 'w-[250px]'
      : compact
        ? 'w-[232px]'
        : 'w-[280px]';

  if (members.length <= 1) {
    const single = members[0];
    return (
      <PersonBoxCard
        roleTitle={single?.roleTitle || node.title}
        personName={single?.name}
        photoDataUrl={single?.photoDataUrl}
        tone={isLeadershipCard ? 'leadership' : 'standard'}
        compact={compact}
        className={cardWidth}
      />
    );
  }

  // Standard node with multiple assigned members -> clean stacked list inside one rectangular box
  return (
    <div
      className={`${cardWidth} rounded-xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(9,63,105,0.06)] overflow-hidden`}
    >
      <div className="h-1 bg-[#005F99]" aria-hidden="true" />
      <div className={`${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'} divide-y divide-slate-200/80`}>
        {members.map((member, idx) => {
          const initials = getPersonInitials(member.name);
          return (
            <div key={member.id || `${node.id}_${idx}`} className="py-2 first:pt-0.5 last:pb-0.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#093F69]/[0.06] border border-[#005F99]/25 text-[#093F69] font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                {member.photoDataUrl ? (
                  <img
                    src={member.photoDataUrl}
                    alt={member.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span aria-hidden="true">{initials}</span>
                )}
              </div>
              <div className="min-w-0 flex-1 text-left space-y-0.5">
                <p className="text-[11px] font-bold text-[#005F99] leading-tight break-words">
                  {member.roleTitle || node.title}
                </p>
                <p className="text-xs font-semibold text-[#0F172A] leading-snug break-words">
                  {member.name}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function OrgTreeBranch({
  treeNode,
  compact,
}: {
  treeNode: OrgChartTreeNode;
  compact: boolean;
}) {
  const { node, depth, sideAssistants, children } = treeNode;
  const hasSideAssistants = sideAssistants.length > 0;
  const hasChildren = children.length > 0;

  const allChildrenCoordination =
    hasChildren &&
    children.every(
      (c) => c.node.linkStyle === 'COORDINATION' || c.node.nodeKind === 'SUPPORT_NON_SK'
    );

  // When a single child is GROUP_ROW with multiple members, shorten stem slightly because GROUP_ROW renders its own top bus + drop stems
  const singleChildIsMultiGroupRow =
    children.length === 1 &&
    children[0].node.layout === 'GROUP_ROW' &&
    children[0].node.showHolderNames &&
    resolveNodeMembers(children[0].node).length > 1;

  return (
    <div className="flex flex-col items-center">
      {hasSideAssistants ? (
        /* Balanced 3-column grid keeps the main node dead-center on the vertical spine while side assistant(s) branch horizontally to the right */
        <div className="flex flex-col items-center md:grid md:grid-cols-[1fr_auto_1fr] md:items-center">
          <div className="hidden md:block" aria-hidden="true" />
          <div className="flex justify-center">
            <OrgNodeBlock
              node={node}
              depth={depth}
              compact={compact}
              hasDownwardChildren={hasChildren}
            />
          </div>
          <div className="flex flex-col md:flex-row items-center justify-start">
            {/* Connector from parent to side assistant(s) */}
            <div
              aria-hidden="true"
              className={`${compact ? 'h-5 md:h-0.5 md:w-5' : 'h-6 md:h-0.5 md:w-7'} w-0.5 bg-slate-300 shrink-0`}
            />
            <div className="flex flex-col gap-3 items-center md:items-start">
              {sideAssistants.map((assistant) => (
                <OrgTreeBranch key={assistant.node.id} treeNode={assistant} compact={compact} />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <OrgNodeBlock
          node={node}
          depth={depth}
          compact={compact}
          hasDownwardChildren={hasChildren}
        />
      )}

      {children.length === 1 && (() => {
        const onlyChild = children[0];
        const isOnlyDashed =
          onlyChild.node.linkStyle === 'COORDINATION' ||
          onlyChild.node.nodeKind === 'SUPPORT_NON_SK';
        const stemHeight = singleChildIsMultiGroupRow
          ? compact
            ? 'h-4'
            : 'h-5'
          : compact
            ? 'h-5'
            : 'h-7';

        return (
          <>
            <div
              aria-hidden="true"
              className={
                isOnlyDashed
                  ? `${stemHeight} border-l-2 border-dashed border-[#0075BA]/60`
                  : `${stemHeight} w-0.5 bg-slate-300`
              }
            />
            <OrgTreeBranch treeNode={onlyChild} compact={compact} />
          </>
        );
      })()}

      {children.length > 1 && (
        <>
          <div
            aria-hidden="true"
            className={
              allChildrenCoordination
                ? `${compact ? 'h-4' : 'h-5'} border-l-2 border-dashed border-[#0075BA]/60`
                : `${compact ? 'h-4' : 'h-5'} w-0.5 bg-slate-300`
            }
          />

          <div className="flex items-start justify-center">
            {children.map((child, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === children.length - 1;
              const isChildDashed =
                child.node.linkStyle === 'COORDINATION' ||
                child.node.nodeKind === 'SUPPORT_NON_SK';

              return (
                <div
                  key={child.node.id}
                  className={`relative flex flex-col items-center ${
                    compact ? 'px-2 pt-4' : 'px-3 pt-5'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute top-0 h-0.5 bg-slate-300 ${
                      isFirst
                        ? 'left-1/2 right-0'
                        : isLast
                          ? 'left-0 right-1/2'
                          : 'left-0 right-0'
                    }`}
                  />
                  <div
                    aria-hidden="true"
                    className={`absolute top-0 left-1/2 -translate-x-1/2 ${
                      compact ? 'h-4' : 'h-5'
                    } ${
                      isChildDashed
                        ? 'border-l-2 border-dashed border-[#0075BA]/60'
                        : 'w-0.5 bg-slate-300'
                    }`}
                  />
                  <OrgTreeBranch treeNode={child} compact={compact} />
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function DynamicOrgChart({
  nodes,
  compact = false,
  ariaLabel = 'Bagan Struktur Organisasi UPT. Ma’had Al-Jami’ah',
}: DynamicOrgChartProps) {
  const { roots, bottomObjects } = useMemo(() => buildOrgChartTree(nodes), [nodes]);

  return (
    <div
      aria-label={ariaLabel}
      className={`bg-white border border-slate-200 rounded-xl ${compact ? 'p-4' : 'p-5 sm:p-8'}`}
    >
      {roots.length === 0 && bottomObjects.length === 0 ? (
        <p className="text-xs text-[#64748B] text-center py-8">
          Bagan struktur kepengurusan belum memiliki jabatan. Tambahkan jabatan melalui menu Kelola Jabatan &amp; Bagan.
        </p>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div className="min-w-max mx-auto flex flex-col items-center">
            {roots.length > 0 && (
              <div className="flex items-start justify-center gap-8">
                {roots.map((root) => (
                  <OrgTreeBranch key={root.node.id} treeNode={root} compact={compact} />
                ))}
              </div>
            )}

            {/* Bottom Foundation Tier: Mahasantri / Mahasantriwati */}
            {bottomObjects.length > 0 && (
              <div className="w-full flex flex-col items-center mt-1">
                {roots.length > 0 && (
                  <div className="flex flex-col items-center" aria-hidden="true">
                    <div className="w-px h-6 border-l-2 border-dashed border-[#005F99]/50" />
                    <div className="w-5 h-5 rounded-full bg-[#005F99]/10 text-[#005F99] flex items-center justify-center -mt-1 mb-1">
                      <ArrowDown className="w-3 h-3" />
                    </div>
                  </div>
                )}

                <div
                  className={`w-full ${
                    bottomObjects.length === 1
                      ? compact
                        ? 'max-w-lg'
                        : 'max-w-2xl'
                      : 'grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl'
                  }`}
                >
                  {bottomObjects.map((obj) => (
                    <div
                      key={obj.id}
                      className="w-full rounded-xl border border-[#093F69]/25 bg-gradient-to-r from-[#F4F8FC] via-white to-[#F4F8FC] overflow-hidden text-center"
                    >
                      <div className={`${compact ? 'px-4 py-2.5' : 'px-6 py-3.5'} space-y-0.5`}>
                        <h4
                          className={`font-display ${
                            compact ? 'text-sm' : 'text-base'
                          } font-bold text-[#093F69]`}
                        >
                          {obj.title}
                        </h4>
                        {obj.subtitle && (
                          <p className="text-xs text-[#64748B]">{obj.subtitle}</p>
                        )}
                      </div>
                      <div className="h-1 bg-[#EDC72A]" aria-hidden="true" />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Minimal Legend */}
      <div className="mt-6 pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] text-[#64748B]">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-6 h-0.5 bg-slate-400" aria-hidden="true" />
          <span>Garis Komando</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-6 border-t-2 border-dashed border-[#0075BA]" aria-hidden="true" />
          <span>Garis Koordinasi</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <ArrowDown className="w-3.5 h-3.5 text-[#005F99]" aria-hidden="true" />
          <span>Objek Pembinaan</span>
        </span>
      </div>
    </div>
  );
}
