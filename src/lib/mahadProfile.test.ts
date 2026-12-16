import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultOrgChartNodes,
  buildOfficialLockedOrgChartNodes,
  buildOrgChartTree,
  buildPublicGovernanceDirectory,
  deleteOrgChartNode,
  getDescendantIds,
  governanceDirectoryToEntries,
  MAHAD_COACHING_PILLARS,
  MAHAD_DAILY_SCHEDULE,
  MAHAD_MISSIONS,
  MAHAD_VISION,
  reorderOrgChartSibling,
  resolveMahadProfileContent,
  resolveOrgChartNodes,
  sanitizeMahadProfilePayload,
  sanitizeOrgPhotoDataUrl,
} from './mahadProfile';
import { buildFirestoreMahadProfilePayload } from './featureHelpers';
import { mergeInstitutionWithCloudFields, mergeMahadProfileWithCloudFields } from '../../server/store';
import { createInitialInstitution } from '../../server/demoSeed';
import type { Dormitory, Floor, UserAccount } from '../types/simahad';

const sampleDormitories: Dormitory[] = [
  { id: 'dorm_putra', code: 'MPA', name: 'Ma’had Putra', category: 'PUTRA', addressNote: 'Kompleks Putra', status: 'AKTIF', imageUrl: '' },
  { id: 'dorm_putri', code: 'MPI', name: 'Ma’had Putri', category: 'PUTRI', addressNote: 'Kompleks Putri', status: 'AKTIF', imageUrl: '' },
];

const sampleFloors: Floor[] = [
  { id: 'fl_p2', dormitoryId: 'dorm_putra', floorNumber: 2, name: 'Lantai 2 Putra' },
  { id: 'fl_p1', dormitoryId: 'dorm_putra', floorNumber: 1, name: 'Lantai 1 Putra' },
  { id: 'fl_i1', dormitoryId: 'dorm_putri', floorNumber: 1, name: 'Lantai 1 Putri' },
];

function makeUser(partial: Partial<UserAccount> & Pick<UserAccount, 'id' | 'fullName' | 'role'>): UserAccount {
  return {
    uid: partial.id,
    email: `${partial.id}@simahad.test`,
    roleLabel: partial.role,
    gender: 'PUTRA',
    phone: '',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

test('buildPublicGovernanceDirectory orders Mudir before Sekretaris, groups Putra/Putri, sorts floors, and strips PII', () => {
  const users: UserAccount[] = [
    makeUser({ id: 'usr_super', fullName: 'Super Admin Rahasia', role: 'SUPER_ADMIN', phone: '0811111111' }),
    makeUser({
      id: 'usr_sek',
      fullName: 'Dr. Sekretaris Contoh, M.Pd.',
      role: 'PIMPINAN',
      staffCategory: 'SEKRETARIS',
      roleLabel: 'Sekretaris UPT. Ma’had Al-Jami’ah',
      phone: '0822222222',
    }),
    makeUser({
      id: 'usr_mudir',
      fullName: 'Dr. Mudir Contoh, M.Ag.',
      role: 'PIMPINAN',
      staffCategory: 'MUDIR',
      roleLabel: 'Mudir (Kepala UPT. Ma’had Al-Jami’ah)',
      nip: '190001012000011001',
    }),
    makeUser({
      id: 'usr_musyrif',
      fullName: 'Ust. Ahmad Syafii',
      role: 'PENGASUH',
      staffCategory: 'MUSYRIF',
      roleLabel: 'Musyrif',
      gender: 'PUTRA',
      scopeDormitoryId: 'dorm_putra',
    }),
    makeUser({
      id: 'usr_musyrifah',
      fullName: 'Ustzh. Rahmawati',
      role: 'PENGASUH',
      staffCategory: 'MUSYRIFAH',
      roleLabel: 'Musyrifah',
      gender: 'PUTRI',
      scopeDormitoryId: 'dorm_putri',
    }),
    makeUser({
      id: 'usr_mud2',
      fullName: 'Mudabbir Lantai 2',
      role: 'MUDABBIR',
      gender: 'PUTRA',
      scopeDormitoryId: 'dorm_putra',
      scopeFloorId: 'fl_p2',
    }),
    makeUser({
      id: 'usr_mud1',
      fullName: 'Mudabbir Lantai 1',
      role: 'MUDABBIR',
      gender: 'PUTRA',
      scopeDormitoryId: 'dorm_putra',
      scopeFloorId: 'fl_p1',
    }),
    makeUser({
      id: 'usr_mudi1',
      fullName: 'Mudabbirah Lantai 1',
      role: 'MUDABBIR',
      gender: 'PUTRI',
      scopeDormitoryId: 'dorm_putri',
      scopeFloorId: 'fl_i1',
    }),
    makeUser({
      id: 'usr_op',
      fullName: 'Operator Contoh, S.Kom.',
      role: 'ADMIN_OPERATOR',
      roleLabel: 'Administrator / Operator',
    }),
    makeUser({
      id: 'usr_inactive',
      fullName: 'Pengasuh Nonaktif',
      role: 'PENGASUH',
      status: 'INACTIVE',
    }),
    makeUser({
      id: 'usr_mhs',
      fullName: 'Rizky Mahasantri',
      role: 'MAHASANTRI',
    }),
  ];

  const dir = buildPublicGovernanceDirectory(
    {
      leaderName: 'Dr. Mudir Contoh, M.Ag.',
      leaderTitle: 'Kepala UPT. Ma’had Al-Jami’ah',
      unitName: 'UPT. Ma’had Al-Jami’ah',
    },
    users,
    sampleDormitories,
    sampleFloors
  );

  assert.equal(dir.leaders.length, 2);
  assert.equal(dir.leaders[0].fullName, 'Dr. Mudir Contoh, M.Ag.');
  assert.equal(dir.leaders[0].tier, 'MUDIR');
  assert.equal(dir.leaders[1].fullName, 'Dr. Sekretaris Contoh, M.Pd.');
  assert.equal(dir.leaders[1].tier, 'SEKRETARIS');
  assert.equal(dir.mentorsPutra.length, 1);
  assert.equal(dir.mentorsPutri.length, 1);
  assert.equal(dir.floorLeadersPutra.map((m) => m.fullName).join(','), 'Mudabbir Lantai 1,Mudabbir Lantai 2');
  assert.equal(dir.floorLeadersPutri.length, 1);
  assert.equal(dir.operators.length, 1);

  const serialized = JSON.stringify(dir);
  assert.equal(serialized.includes('0811111111'), false);
  assert.equal(serialized.includes('0822222222'), false);
  assert.equal(serialized.includes('190001012000011001'), false);
  assert.equal(serialized.includes('Super Admin Rahasia'), false);
  assert.equal(serialized.includes('Pengasuh Nonaktif'), false);
  assert.equal(serialized.includes('Rizky Mahasantri'), false);
});

test('buildPublicGovernanceDirectory falls back to institution leaderName and supports custom editable org chart', () => {
  const dir = buildPublicGovernanceDirectory(
    {
      leaderName: 'Dr. Mudir Contoh, M.Ag.',
      leaderTitle: 'Kepala UPT. Ma’had Al-Jami’ah',
      unitName: 'UPT. Ma’had Al-Jami’ah',
    },
    [],
    sampleDormitories,
    sampleFloors
  );

  assert.equal(dir.leaders.length, 1);
  assert.equal(dir.leaders[0].fullName, 'Dr. Mudir Contoh, M.Ag.');
  assert.equal(dir.leaders[0].positionLabel, 'Kepala UPT. Ma’had Al-Jami’ah');
  assert.ok(MAHAD_VISION.length > 30);
  assert.ok(MAHAD_MISSIONS.length >= 4);
  assert.equal(MAHAD_COACHING_PILLARS.length, 6);
  assert.ok(MAHAD_DAILY_SCHEDULE.length >= 4);

  const sanitized = sanitizeMahadProfilePayload(
    {
      vision: 'Visi Baru Ma’had UIN Kendari',
      missions: ['Misi Pertama', 'Misi Kedua'],
      useCustomGovernance: true,
      customGovernance: [
        { id: 'g1', fullName: 'Prof. Dr. Pimpinan Baru', positionLabel: 'Mudir', scopeLabel: 'UPT. Ma’had', tier: 'MUDIR' },
        { id: 'g2', fullName: 'Sekretaris Baru, M.Pd.', positionLabel: 'Sekretaris', scopeLabel: 'UPT. Ma’had', tier: 'SEKRETARIS' },
        { id: 'g3', fullName: 'Ust. Pembina Putra', positionLabel: 'Pengasuh Putra', scopeLabel: 'Ma’had Putra', tier: 'PENGASUH_PUTRA' },
      ],
    },
    'Super Admin'
  );
  const customDir = buildPublicGovernanceDirectory(
    {
      leaderName: 'Prof. Dr. Pimpinan Baru',
      leaderTitle: 'Mudir',
      unitName: 'UPT. Ma’had Al-Jami’ah',
      mahadProfile: sanitized,
    },
    [],
    sampleDormitories,
    sampleFloors
  );
  assert.equal(customDir.isCustom, true);
  assert.equal(customDir.leaders[0].fullName, 'Prof. Dr. Pimpinan Baru');
  assert.equal(customDir.leaders[1].fullName, 'Sekretaris Baru, M.Pd.');
  assert.equal(customDir.mentorsPutra[0].fullName, 'Ust. Pembina Putra');
  assert.equal(governanceDirectoryToEntries(customDir).length, 3);

  const resolved = resolveMahadProfileContent({ mahadProfile: sanitized });
  assert.equal(resolved.vision, 'Visi Baru Ma’had UIN Kendari');
  assert.deepEqual(resolved.missions, ['Misi Pertama', 'Misi Kedua']);
});

test('mergeInstitutionWithCloudFields always restores real admin leaderName, phone, leaderNip, website, and media over default seed', () => {
  const seed = createInitialInstitution();
  assert.equal(seed.updatedAt, '1970-01-01T00:00:00.000Z');

  // Legacy container that accidentally wrote a fresh updatedAt onto old fictional demo seed values must still restore cloud data
  const legacyDemoWithFreshTimestamp = {
    ...seed,
    leaderName: 'Dr. H. Muh. Ikhsan, M.Ag.',
    phone: '(0401) 3193710',
    email: 'mahad@iainkendari.ac.id',
    updatedAt: '2026-12-15T10:00:00.000Z',
  };

  const cloudFields = {
    leaderName: { stringValue: 'Dr. H. Pimpinan Resmi, M.Ag.' },
    leaderTitle: { stringValue: 'Mudir UPT. Ma’had Al-Jami’ah' },
    leaderNip: { stringValue: '198001012008011001' },
    phone: { stringValue: '081245678900' },
    email: { stringValue: 'mahad@uinkendari.ac.id' },
    website: { stringValue: 'mahad.uinkendari.ac.id' },
    heroBannerDataUrl: { stringValue: 'data:image/jpeg;base64,QUJDREVGRw==' },
    updatedAt: { timestampValue: '2026-12-10T08:00:00.000Z' },
  };

  const fromEpochSeed = mergeInstitutionWithCloudFields(seed, cloudFields);
  assert.equal(fromEpochSeed.merged, true);
  assert.equal(fromEpochSeed.institution.leaderName, 'Dr. H. Pimpinan Resmi, M.Ag.');

  const result = mergeInstitutionWithCloudFields(legacyDemoWithFreshTimestamp, cloudFields);
  assert.equal(result.merged, true);
  assert.equal(result.institution.leaderName, 'Dr. H. Pimpinan Resmi, M.Ag.');
  assert.equal(result.institution.leaderNip, '198001012008011001');
  assert.equal(result.institution.phone, '081245678900');
  assert.equal(result.institution.email, 'mahad@uinkendari.ac.id');
  assert.equal(result.institution.heroBannerDataUrl, 'data:image/jpeg;base64,QUJDREVGRw==');
});

test('buildDefaultOrgChartNodes matches reference hierarchy, excludes individual Mudabbir names, omits bureaucratic labels, and places Mahasantri at bottom', () => {
  const users: UserAccount[] = [
    makeUser({ id: 'u_mudir', fullName: 'Dr. H. Danial, Lc., M.Th.I.', role: 'PIMPINAN', staffCategory: 'MUDIR', roleLabel: 'Mudir' }),
    makeUser({ id: 'u_sek', fullName: 'Dr. Abdul Gaffar, M.Th.I.', role: 'PIMPINAN', staffCategory: 'SEKRETARIS', roleLabel: 'Sekretaris' }),
    makeUser({ id: 'u_p1', fullName: 'Masyhuri Rifa’i, M.Ag.', role: 'PENGASUH', staffCategory: 'PENGASUH', roleLabel: 'Murabbi', gender: 'PUTRA', scopeDormitoryId: 'dorm_putra' }),
    makeUser({ id: 'u_p2', fullName: 'Nina Ayunia Salbiyah, M.Pd.', role: 'PENGASUH', staffCategory: 'PENGASUH', roleLabel: 'Murabbiyah', gender: 'PUTRI', scopeDormitoryId: 'dorm_putri' }),
    makeUser({ id: 'u_m1', fullName: 'Abid Muhaimin, M.Ag.', role: 'PENGASUH', staffCategory: 'MUSYRIF', roleLabel: 'Musyrif', gender: 'PUTRA', scopeDormitoryId: 'dorm_putra' }),
    makeUser({ id: 'u_m2', fullName: 'Rizka Khusnul Khotimah, S.Pd.', role: 'PENGASUH', staffCategory: 'MUSYRIFAH', roleLabel: 'Musyrifah', gender: 'PUTRI', scopeDormitoryId: 'dorm_putri' }),
    makeUser({ id: 'u_mud_putra', fullName: 'Mudabbir Contoh Lantai 1 Putra', role: 'MUDABBIR', gender: 'PUTRA', scopeDormitoryId: 'dorm_putra', scopeFloorId: 'fl_p1' }),
    makeUser({ id: 'u_mud_putri', fullName: 'Mudabbirah Contoh Lantai 1 Putri', role: 'MUDABBIR', gender: 'PUTRI', scopeDormitoryId: 'dorm_putri', scopeFloorId: 'fl_i1' }),
  ];

  const dir = buildPublicGovernanceDirectory(
    { leaderName: 'Dr. H. Danial, Lc., M.Th.I.', leaderTitle: 'Kepala UPT. Ma’had Al-Jami’ah', unitName: 'UPT. Ma’had Al-Jami’ah' },
    users,
    sampleDormitories,
    sampleFloors
  );

  const defaultNodes = buildDefaultOrgChartNodes(dir, 'UPT. Ma’had Al-Jami’ah');
  const tree = buildOrgChartTree(defaultNodes);

  // Level 1 -> Level 2 -> Level 3 (+ horizontal side Sekretaris) -> Murabbi row -> Musyrif grid -> Mudabbir
  assert.equal(tree.roots.length, 1);
  assert.equal(tree.roots[0].node.id, 'node_rektor');
  const warek = tree.roots[0].children[0];
  assert.equal(warek.node.id, 'node_warek3');
  const mudir = warek.children[0];
  assert.equal(mudir.node.id, 'node_mudir');
  assert.deepEqual(mudir.node.holders, ['Dr. H. Danial, Lc., M.Th.I.']);

  assert.equal(mudir.sideAssistants.length, 1);
  assert.equal(mudir.sideAssistants[0].node.id, 'node_sekretaris');
  assert.equal(mudir.sideAssistants[0].node.layout, 'SIDE_ASSISTANT');
  assert.deepEqual(mudir.sideAssistants[0].node.holders, ['Dr. Abdul Gaffar, M.Th.I.']);

  const murabbi = mudir.children[0];
  assert.equal(murabbi.node.id, 'node_murabbi');
  assert.equal(murabbi.node.layout, 'GROUP_ROW');
  assert.equal(murabbi.node.members?.length, 2);

  const musyrif = murabbi.children[0];
  assert.equal(musyrif.node.id, 'node_musyrif');
  assert.equal(musyrif.node.layout, 'GROUP_GRID');
  assert.equal(musyrif.node.members?.length, 2);

  const mudabbir = musyrif.children[0];
  assert.equal(mudabbir.node.id, 'node_mudabbir');
  assert.equal(mudabbir.node.nodeKind, 'SUPPORT_NON_SK');
  assert.equal(mudabbir.node.linkStyle, 'COORDINATION');
  assert.equal(mudabbir.node.showHolderNames, false);
  assert.deepEqual(mudabbir.node.holders, []);
  assert.deepEqual(mudabbir.node.members, []);

  // Ensure individual Mudabbir/Mudabbirah names never leak and bureaucratic SK text is absent from card titles/subtitles
  const serialized = JSON.stringify(defaultNodes);
  assert.equal(serialized.includes('Mudabbir Contoh Lantai 1 Putra'), false);
  assert.equal(serialized.includes('Mudabbirah Contoh Lantai 1 Putri'), false);
  for (const n of defaultNodes) {
    assert.equal(/SK Rektor|Unsur Pimpinan|Unsur Pendukung/i.test(`${n.title} ${n.subtitle || ''}`), false);
  }

  // Bottom foundation node must be Mahasantri / Mahasantriwati
  assert.equal(tree.bottomObjects.length, 1);
  assert.equal(tree.bottomObjects[0].nodeKind, 'COACHING_OBJECT');
  assert.match(tree.bottomObjects[0].title, /Mahasantri/i);
});

test('dynamic org chart supports adding, deleting (with child promotion), reordering, cycle recovery, and photo sanitization', () => {
  const dir = buildPublicGovernanceDirectory(
    { leaderName: 'Dr. H. Danial, Lc., M.Th.I.', leaderTitle: 'Kepala UPT. Ma’had Al-Jami’ah', unitName: 'UPT. Ma’had Al-Jami’ah' },
    [],
    sampleDormitories,
    sampleFloors
  );
  const nodes = buildDefaultOrgChartNodes(dir);

  // Photo URL sanitization accepts valid base64 JPEG/PNG/WEBP and rejects SVG/script/oversized URLs
  const validJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
  assert.equal(sanitizeOrgPhotoDataUrl(validJpeg), validJpeg);
  assert.equal(sanitizeOrgPhotoDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), null);
  assert.equal(sanitizeOrgPhotoDataUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeOrgPhotoDataUrl(`data:image/jpeg;base64,${'A'.repeat(170000)}`), null);

  // Add a custom position under Kepala UPT alongside Murabbi
  const withNew = [
    ...nodes,
    {
      id: 'node_tahfidz',
      parentId: 'node_mudir',
      title: 'Koordinator Bidang Tahfidz',
      subtitle: '',
      nodeKind: 'OFFICIAL_SK' as const,
      linkStyle: 'COMMAND' as const,
      layout: 'STANDARD' as const,
      showHolderNames: true,
      holders: ['Ust. H. Syahruddin, M.Ag.'],
      members: [
        {
          id: 'mem_tahfidz_1',
          name: 'Ust. H. Syahruddin, M.Ag.',
          roleTitle: 'Koordinator Tahfidz',
          photoDataUrl: validJpeg,
        },
      ],
      order: 3,
    },
  ];

  // Reorder sibling UP moves node_tahfidz ahead of node_murabbi under node_mudir
  const reordered = reorderOrgChartSibling(withNew, 'node_tahfidz', 'UP');
  const tree1 = buildOrgChartTree(reordered);
  const mudirNode = tree1.roots[0].children[0].children[0];
  assert.equal(mudirNode.node.id, 'node_mudir');
  assert.deepEqual(
    mudirNode.children.map((c) => c.node.id),
    ['node_tahfidz', 'node_murabbi']
  );

  // Descendant lookup protects against cycles
  const mudirDescendants = getDescendantIds(reordered, 'node_mudir');
  assert.equal(mudirDescendants.has('node_sekretaris'), true);
  assert.equal(mudirDescendants.has('node_mudabbir'), true);
  assert.equal(mudirDescendants.has('node_mudir'), false);

  // Deleting Murabbi safely promotes Musyrif directly under Kepala UPT
  const afterDelete = deleteOrgChartNode(reordered, 'node_murabbi');
  const tree2 = buildOrgChartTree(afterDelete);
  const mudirAfter = tree2.roots[0].children[0].children[0];
  assert.equal(mudirAfter.children.some((c) => c.node.id === 'node_musyrif'), true);
  assert.equal(afterDelete.some((n) => n.id === 'node_murabbi'), false);

  // Cycle recovery handles malformed circular parentId safely without throwing
  const cyclicTree = buildOrgChartTree([
    { id: 'a', parentId: 'b', title: 'Node A', nodeKind: 'OFFICIAL_SK', linkStyle: 'COMMAND', showHolderNames: true, holders: [], order: 1 },
    { id: 'b', parentId: 'a', title: 'Node B', nodeKind: 'OFFICIAL_SK', linkStyle: 'COMMAND', showHolderNames: true, holders: [], order: 2 },
  ]);
  assert.equal(cyclicTree.flatHierarchy.length, 2);

  // sanitizeMahadProfilePayload & resolveOrgChartNodes preserve custom orgChartNodes and sanitized photos
  const sanitizedProfile = sanitizeMahadProfilePayload({ orgChartNodes: reordered }, 'Super Admin');
  const resolved = resolveOrgChartNodes({ unitName: 'UPT. Ma’had Al-Jami’ah', mahadProfile: sanitizedProfile }, dir);
  assert.equal(resolved.isCustomTree, true);
  const savedTahfidz = resolved.nodes.find((n) => n.id === 'node_tahfidz');
  assert.ok(savedTahfidz);
  assert.equal(savedTahfidz.members?.[0]?.photoDataUrl, validJpeg);
});

test('createInitialInstitution locks all 15 official UPT. Ma’had names and mergeMahadProfileWithCloudFields restores newer Firestore cloud edits', () => {
  const seed = createInitialInstitution();
  assert.equal(seed.leaderName, 'Dr. H. Danial, Lc., M.Th.I.');
  assert.equal(seed.phone, '085287671947');
  assert.ok(seed.mahadProfile);
  assert.equal(seed.mahadProfile.orgChartNodes?.length, 8);

  const lockedSerialized = JSON.stringify(seed.mahadProfile.orgChartNodes);
  const requiredOfficialNames = [
    'Prof. Dr. Husain Insawan, M.Ag.',
    'Dr. Sitti Fauziah M, S.Pd.I., M.Pd.',
    'Dr. H. Danial, Lc., M.Th.I.',
    'Dr. Abdul Gaffar, M.Th.I.',
    "Masyhuri Rifa'i, M.Ag.",
    'Nina Ayunia Salbiyah, M.Pd.',
    'Hastuti Hardiana Putri, M.Ag.',
    'Abid Muhaimin, M.Ag.',
    'Muhammad Susen Latujajuli, S.Pd.',
    'Rafli Rahman, S.Ag.',
    'Rizka Khusnul Khotimah, S.Pd.',
    'Bariya Zuhratum Marasa, S.E.',
    'Zunnuraini, S.Pd.',
    'Nur Ilmi Amaliah Putri Utami, S.Pd.',
    'Nurul Qalby, S.Pd.',
  ];
  for (const officialName of requiredOfficialNames) {
    assert.equal(lockedSerialized.includes(officialName), true, `Missing locked official name: ${officialName}`);
  }
  assert.equal(lockedSerialized.includes('Mudir Contoh'), false);
  assert.equal(lockedSerialized.includes('Sekretaris Contoh'), false);

  // Firestore payload mapper emits native Maps & Lists matching blueprint
  const fsPayload = buildFirestoreMahadProfilePayload(seed.mahadProfile);
  assert.equal(Array.isArray(fsPayload.orgChartNodes), true);
  assert.equal(fsPayload.orgChartNodes.length, buildOfficialLockedOrgChartNodes().length);

  // Cloud Firestore hydration restores newer native MahadProfile over epoch-seeded default
  const validPhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
  const cloudProfileRes = mergeMahadProfileWithCloudFields(seed, {
    overviewHeading: { stringValue: 'Profil Resmi Ma’had UIN Kendari' },
    overviewParagraphs: { arrayValue: { values: [{ stringValue: 'Paragraf resmi dari cloud.' }] } },
    vision: { stringValue: 'Visi terbaru dari cloud.' },
    missions: { arrayValue: { values: [{ stringValue: 'Misi cloud 1' }] } },
    coachingPillars: { arrayValue: { values: [] } },
    dailySchedule: { arrayValue: { values: [] } },
    serviceHours: { stringValue: 'Senin - Jumat 08:00 - 16:00 WITA' },
    serviceHoursNote: { stringValue: 'Layanan 24 jam' },
    useCustomGovernance: { booleanValue: false },
    customGovernance: { arrayValue: { values: [] } },
    orgChartNodes: {
      arrayValue: {
        values: [
          {
            mapValue: {
              fields: {
                id: { stringValue: 'node_rektor' },
                parentId: { nullValue: null },
                title: { stringValue: 'Rektor UIN Kendari' },
                subtitle: { stringValue: '' },
                nodeKind: { stringValue: 'OFFICIAL_SK' },
                linkStyle: { stringValue: 'COMMAND' },
                layout: { stringValue: 'STANDARD' },
                showHolderNames: { booleanValue: true },
                holders: { arrayValue: { values: [{ stringValue: 'Prof. Dr. Husain Insawan, M.Ag.' }] } },
                members: {
                  arrayValue: {
                    values: [
                      {
                        mapValue: {
                          fields: {
                            id: { stringValue: 'm_rektor_1' },
                            name: { stringValue: 'Prof. Dr. Husain Insawan, M.Ag.' },
                            roleTitle: { stringValue: 'Rektor UIN Kendari' },
                            photoDataUrl: { stringValue: validPhoto },
                          },
                        },
                      },
                    ],
                  },
                },
                order: { integerValue: '1' },
              },
            },
          },
        ],
      },
    },
    updatedBy: { stringValue: 'Muhammad Susen Latujajuli' },
    updatedAt: { timestampValue: '2026-12-15T12:25:00.000Z' },
  });

  assert.equal(cloudProfileRes.merged, true);
  assert.equal(cloudProfileRes.institution.mahadProfile?.vision, 'Visi terbaru dari cloud.');
  assert.equal(
    cloudProfileRes.institution.mahadProfile?.orgChartNodes?.[0]?.members?.[0]?.photoDataUrl,
    validPhoto
  );
});
