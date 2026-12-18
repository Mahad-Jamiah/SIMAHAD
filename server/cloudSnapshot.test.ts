import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { CloudSnapshotService, decodeSnapshot, encodeSnapshot, nextQuotaResetMs } from './cloudSnapshot.ts';
import { assignSeqs, BLOB_PART_CHARS, flattenPayload, partitionOf, unflattenEntries } from './snapshotEntries.ts';

/** Tiruan kecil Firestore REST: GET/PATCH/DELETE dokumen di memori, mencatat byte yang ditulis. */
function startMockFirestore() {
  const docs = new Map<string, unknown>();
  const state = { forbid: false, quota: false, bytesWritten: 0 };
  const server = http.createServer((req, res) => {
    if (state.forbid) return void res.writeHead(403).end('{}');
    if (state.quota) return void res.writeHead(429).end('{"error":{"code":429,"message":"Quota limit exceeded."}}');
    const id = decodeURIComponent((req.url ?? '').split('/').pop() ?? '');
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (req.method === 'GET') {
        if (!docs.has(id)) return void res.writeHead(404).end('{}');
        return void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(docs.get(id)));
      }
      if (req.method === 'PATCH') {
        state.bytesWritten += body.length;
        docs.set(id, JSON.parse(body));
        return void res.writeHead(200).end('{}');
      }
      if (req.method === 'DELETE') {
        docs.delete(id);
        return void res.writeHead(200).end('{}');
      }
      res.writeHead(405).end();
    });
  });
  return new Promise<{ host: string; docs: Map<string, unknown>; state: typeof state; close: () => void }>((resolve) =>
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ host: `127.0.0.1:${port}`, docs, state, close: () => server.close() });
    })
  );
}

const target = { projectId: 'demo', databaseId: '(default)' };
const quiet = () => undefined;
const photo = () => `data:image/jpeg;base64,${crypto.randomBytes(300_000).toString('base64')}`;

function samplePayload() {
  return {
    version: 2,
    dataset: {
      institution: { name: 'Ma’had', logoDataUrl: photo(), heroBannerDataUrl: `data:image/png;base64,${crypto.randomBytes(1_000_000).toString('base64')}` },
      users: Array.from({ length: 300 }, (_, i) => ({ id: `usr_${i}`, fullName: `Pengguna ${i}`, photo: i < 3 ? photo() : null })),
      notifications: [] as Array<{ id: string; title: string }>,
      demoSeeded: false,
    },
    userPasswordRecords: { usr_1: { salt: 'aa', hash: 'bb' } },
    pendingRegistrationPasswords: {},
    adminPasscodeRecord: null,
  };
}

test('encode/decode round-trips and detects corruption', () => {
  const payload = { image: photo(), rows: [1, 2, 3] };
  const enc = encodeSnapshot(payload);
  assert.deepEqual(decodeSnapshot(enc.chunks, enc.sha256), payload);
  assert.throws(() => decodeSnapshot(['x', ...enc.chunks], enc.sha256), /rusak/);
});

test('entries keep list order and survive a round trip', () => {
  const payload = samplePayload();
  const flat = flattenPayload(payload, new Map());
  assert.ok(flat.blobs.size >= 4, 'images are stored separately');
  const { payload: back } = unflattenEntries(flat.entries);
  assert.deepEqual((back.dataset as typeof payload.dataset).users.map((u) => u.id), payload.dataset.users.map((u) => u.id));
  assert.deepEqual(back.userPasswordRecords, payload.userPasswordRecords);
  // Rekaman baru di depan dan di belakang tidak mengubah nomor urut rekaman lama.
  const prev = new Map([['a', 0], ['b', 1]]);
  assert.deepEqual(assignSeqs(['x', 'a', 'y', 'b', 'z'], prev), [-1, 0, 0.5, 1, 2]);
  assert.deepEqual(assignSeqs(['b', 'a'], prev), [0, 1], 'reordering renumbers');
});

test('first save writes everything once; later changes write only a few KB; restore is exact', async () => {
  const mock = await startMockFirestore();
  try {
    const env = { FIRESTORE_EMULATOR_HOST: mock.host };
    const first = new CloudSnapshotService({ target, env, debounceMs: 10, log: quiet });
    assert.equal(await first.loadAtBoot(), null);
    let payload = samplePayload();
    first.attach(() => payload);
    assert.equal(await first.saveNow(), true);
    const afterFirst = mock.state.bytesWritten;
    assert.ok(afterFirst > 1_500_000, 'images uploaded once');

    // Satu perubahan kecil (notifikasi baru + ubah nama) hanya menulis beberapa KB.
    payload = structuredClone(payload);
    payload.dataset.notifications.unshift({ id: 'ntf_1', title: 'Izin disetujui' });
    payload.dataset.users[5].fullName = 'Nama Baru';
    mock.state.bytesWritten = 0;
    assert.equal(await first.saveNow(), true);
    assert.ok(mock.state.bytesWritten < 5_000, `small delta, wrote ${mock.state.bytesWritten} bytes`);

    // Tidak ada perubahan → tidak menulis apa pun.
    mock.state.bytesWritten = 0;
    assert.equal(await first.saveNow(), true);
    assert.equal(mock.state.bytesWritten, 0);

    // Server baru (setelah deploy) memulihkan data persis sama, termasuk gambar dan urutan.
    const second = new CloudSnapshotService({ target, env, log: quiet });
    const restored = await second.loadAtBoot<typeof payload>();
    assert.deepEqual(restored?.payload, payload);
    assert.equal(second.status.restoredFromCloud, true);
  } finally {
    mock.close();
  }
});

test('many small saves trigger compaction and old pieces are cleaned up', async () => {
  const mock = await startMockFirestore();
  try {
    const env = { FIRESTORE_EMULATOR_HOST: mock.host };
    const svc = new CloudSnapshotService({ target, env, log: quiet });
    await svc.loadAtBoot();
    let payload = samplePayload();
    svc.attach(() => payload);
    for (let i = 0; i < 160; i++) {
      payload = structuredClone(payload);
      payload.dataset.notifications.unshift({ id: `ntf_${i}`, title: `Pemberitahuan ${i}` });
      assert.equal(await svc.saveNow(), true);
    }
    const deltas = [...mock.docs.keys()].filter((k) => k.startsWith('d_'));
    assert.ok(deltas.length < 150, `deltas compacted (${deltas.length})`);
    // Ganti logo: gambar lama terhapus pada pemadatan berikutnya.
    payload = structuredClone(payload);
    payload.dataset.institution.logoDataUrl = photo();
    payload.dataset.users = payload.dataset.users.map((u) => ({ ...u, photo: null }));
    for (let i = 0; i < 160; i++) {
      payload = structuredClone(payload);
      payload.dataset.notifications.unshift({ id: `ntf_b${i}`, title: 'x' });
      await svc.saveNow();
    }
    const blobs = new Set([...mock.docs.keys()].filter((k) => k.startsWith('x_')).map((k) => k.split('_')[1]));
    assert.equal(blobs.size, 2, 'only logo + banner images remain');
    const again = new CloudSnapshotService({ target, env, log: quiet });
    assert.deepEqual((await again.loadAtBoot<typeof payload>())?.payload, payload);
  } finally {
    mock.close();
  }
});

test('reads the previous (v2) format and migrates it', async () => {
  const mock = await startMockFirestore();
  try {
    const payload = samplePayload();
    const enc = encodeSnapshot(payload);
    const put = (id: string, fields: Record<string, unknown>) => mock.docs.set(id, { fields });
    enc.chunks.forEach((c, i) => put(`gold_${i}`, { data: { stringValue: c } }));
    put('pointer', {
      generation: { stringValue: 'gold' },
      chunkCount: { integerValue: String(enc.chunks.length) },
      sha256: { stringValue: enc.sha256 },
      savedAt: { stringValue: '2026-12-06T01:00:00.000Z' },
    });
    const env = { FIRESTORE_EMULATOR_HOST: mock.host };
    const svc = new CloudSnapshotService({ target, env, debounceMs: 10, log: quiet });
    const restored = await svc.loadAtBoot<typeof payload>();
    assert.deepEqual(restored?.payload, payload);
    svc.attach(() => payload);
    await new Promise((r) => setTimeout(r, 200));
    await svc.flush();
    assert.ok(![...mock.docs.keys()].some((k) => k.startsWith('gold_')), 'old chunks removed');
    const fresh = new CloudSnapshotService({ target, env, log: quiet });
    assert.deepEqual((await fresh.loadAtBoot<typeof payload>())?.payload, payload);
  } finally {
    mock.close();
  }
});

test('reads the delta-v3 format and migrates it to partitions', async () => {
  const mock = await startMockFirestore();
  try {
    const payload = samplePayload();
    const flat = flattenPayload(payload, new Map());
    const enc = encodeSnapshot(Object.fromEntries(flat.entries));
    const put = (id: string, fields: Record<string, unknown>) => mock.docs.set(id, { fields });
    enc.chunks.forEach((c, i) => put(`b_old_${i}`, { data: { stringValue: c } }));
    for (const [id, data] of flat.blobs) {
      for (let i = 0; i * BLOB_PART_CHARS < data.length; i++) put(`x_${id}_${i}`, { data: { stringValue: data.slice(i * BLOB_PART_CHARS, (i + 1) * BLOB_PART_CHARS) } });
    }
    put('pointer', {
      format: { stringValue: 'delta-v3' },
      baseGen: { stringValue: 'old' },
      baseChunks: { integerValue: String(enc.chunks.length) },
      baseSha: { stringValue: enc.sha256 },
      deltaSeq: { integerValue: '0' },
      savedAt: { stringValue: '2026-12-06T01:00:00.000Z' },
    });
    const env = { FIRESTORE_EMULATOR_HOST: mock.host };
    const svc = new CloudSnapshotService({ target, env, debounceMs: 10, log: quiet });
    assert.deepEqual((await svc.loadAtBoot<typeof payload>())?.payload, payload);
    svc.attach(() => payload);
    await new Promise((r) => setTimeout(r, 200));
    await svc.flush();
    assert.ok(![...mock.docs.keys()].some((k) => k.startsWith('b_old_')), 'old base removed');
    assert.ok([...mock.docs.keys()].some((k) => k.startsWith('p_')), 'partitions written');
    const fresh = new CloudSnapshotService({ target, env, log: quiet });
    assert.deepEqual((await fresh.loadAtBoot<typeof payload>())?.payload, payload);
  } finally {
    mock.close();
  }
});

test('partitions: attendance of past days is never rewritten (350 mahasantri x 4 presensi/hari)', async () => {
  const mock = await startMockFirestore();
  try {
    const env = { FIRESTORE_EMULATOR_HOST: mock.host };
    const svc = new CloudSnapshotService({ target, env, log: quiet });
    await svc.loadAtBoot();
    const att = (day: number, i: number) => ({
      id: `att_${day}_${i}`,
      sessionId: `sess_${day}_${i % 4}`,
      activityId: `act_${i % 4}`,
      studentId: `stu_${i % 350}`,
      userId: `usr_${i % 350}`,
      studentName: `Mahasantri Nomor ${i % 350}`,
      nim: `2026${String(i % 350).padStart(5, '0')}`,
      floorId: `flr_${i % 6}`,
      status: 'HADIR',
      method: 'QR_DINAMIS',
      recordedAt: new Date(Date.UTC(2026, 9, 1 + day, 1 + (i % 4) * 3, i % 60)).toISOString(),
      recordedBy: 'usr_mudabbir',
    });
    const payload = samplePayload() as ReturnType<typeof samplePayload> & { dataset: { attendances: unknown[] } };
    payload.dataset.attendances = [];
    for (let d = 0; d < 30; d++) for (let i = 0; i < 1400; i++) payload.dataset.attendances.unshift(att(d, i));
    svc.attach(() => payload);
    assert.equal(await svc.saveNow(), true);
    const firstBytes = mock.state.bytesWritten;

    // Hari ke-31: 1.400 presensi dicatat bertahap (100 penyimpanan).
    mock.state.bytesWritten = 0;
    // Seperti server: data diubah langsung di memori.
    for (let batch = 0; batch < 100; batch++) {
      for (let i = 0; i < 14; i++) payload.dataset.attendances.unshift(att(30, batch * 14 + i));
      assert.equal(await svc.saveNow(), true);
    }
    const dayBytes = mock.state.bytesWritten;
    if (process.env.SHOW_BYTES) console.log({ firstBytes, dayBytes });
    assert.ok(dayBytes < firstBytes / 4, `a day of attendance wrote ${dayBytes} bytes vs ${firstBytes} total`);
    const oldDay = partitionOf('R:attendances\u0001att_0_0', { v: att(0, 0) });
    assert.equal(oldDay, 'c:attendances@2026-10-01');

    const fresh = new CloudSnapshotService({ target, env, log: quiet });
    const restored = await fresh.loadAtBoot<typeof payload>();
    assert.equal(restored?.payload.dataset.attendances.length, 31 * 1400);
    assert.deepEqual(restored?.payload, payload);
  } finally {
    mock.close();
  }
});

test('quota exhaustion pauses saving instead of retrying, and boot refuses to overwrite cloud data', async () => {
  const mock = await startMockFirestore();
  try {
    const env = { FIRESTORE_EMULATOR_HOST: mock.host };
    const svc = new CloudSnapshotService({ target, env, log: quiet });
    await svc.loadAtBoot();
    let payload = samplePayload();
    svc.attach(() => payload);
    await svc.saveNow();

    mock.state.quota = true;
    payload = structuredClone(payload);
    payload.dataset.users[0].fullName = 'Berubah';
    assert.equal(await svc.saveNow(), false);
    assert.ok(svc.status.quotaPausedUntil, 'paused until quota reset');
    assert.match(svc.status.lastError ?? '', /Kuota harian/);
    svc.schedule();
    assert.equal(await svc.flush(), false, 'automatic saving waits for the reset');
    mock.state.quota = false;
    assert.equal(await svc.saveNow(), true, 'manual save retries immediately');
    assert.equal(svc.status.quotaPausedUntil, null);
    mock.state.quota = true;

    // Server baru saat kuota habis: tidak memakai data kosong dan menolak perubahan.
    const boot = new CloudSnapshotService({ target, env, log: quiet });
    assert.equal(await boot.loadAtBoot(), null);
    assert.equal(boot.status.mode, 'UNAVAILABLE');
    assert.equal(boot.blocksWrites, true);
    assert.equal(boot.enabled, false);
  } finally {
    mock.close();
  }
});

test('without permission the server stays local; without credentials it explains why', async () => {
  const mock = await startMockFirestore();
  mock.state.forbid = true;
  try {
    const svc = new CloudSnapshotService({ target, env: { FIRESTORE_EMULATOR_HOST: mock.host }, log: quiet });
    assert.equal(await svc.loadAtBoot(), null);
    assert.equal(svc.status.mode, 'LOCAL_ONLY');
    assert.equal(svc.blocksWrites, false);
  } finally {
    mock.close();
  }
  const none = new CloudSnapshotService({ target, env: {}, log: quiet });
  assert.equal(await none.loadAtBoot(), null);
  assert.match(none.status.reason ?? '', /kredensial/);
  const bad = new CloudSnapshotService({ target, env: { FIREBASE_SERVICE_ACCOUNT: 'not-json' }, log: quiet });
  assert.match(bad.status.lastError ?? '', /FIREBASE_SERVICE_ACCOUNT/);
});

test('quota resets at midnight Pacific time', () => {
  const now = Date.parse('2026-12-06T01:50:00+08:00'); // 05 Des 09:50 PST
  const reset = new Date(nextQuotaResetMs(now));
  assert.equal(reset.toISOString(), '2026-12-06T08:05:00.000Z'); // 00:05 PST = 16:05 WITA
});

test('catatan kecil (flag) dibagikan antar salinan server dan tidak ikut terhapus saat penyimpanan', async () => {
  const mock = await startMockFirestore();
  try {
    const env = { FIRESTORE_EMULATOR_HOST: mock.host };
    const serverA = new CloudSnapshotService({ target, env, debounceMs: 10, log: quiet });
    const serverB = new CloudSnapshotService({ target, env, debounceMs: 10, log: quiet });
    assert.equal(await serverB.readFlag('maintenance'), null);
    const state = JSON.stringify({ active: true, message: 'Sedang diperbarui', startedAt: '2026-12-19T02:00:00.000Z', startedBy: 'SA' });
    assert.equal(await serverA.writeFlag('maintenance', state), true);
    assert.equal(await serverB.readFlag('maintenance'), state);

    // Penyimpanan data penuh (termasuk pembersihan dokumen lama) tidak menghapus catatan ini.
    assert.equal(await serverA.loadAtBoot(), null);
    let payload = samplePayload();
    serverA.attach(() => payload);
    assert.equal(await serverA.saveNow(), true);
    payload = { ...payload, dataset: { ...payload.dataset, notifications: [{ id: 'n1', title: 'Baru' }] } };
    assert.equal(await serverA.saveNow(), true);
    assert.equal(await serverB.readFlag('maintenance'), state);

    // Cloud tidak dapat dihubungi: hasilnya "tidak diketahui", bukan "tidak aktif".
    mock.state.forbid = true;
    assert.equal(await serverB.readFlag('maintenance'), undefined);
  } finally {
    mock.close();
  }
});
