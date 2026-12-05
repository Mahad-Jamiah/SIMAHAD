import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { CloudSnapshotService, decodeSnapshot, encodeSnapshot } from './cloudSnapshot.ts';

/** Tiruan kecil Firestore REST: GET/PATCH/DELETE dokumen di memori. */
function startMockFirestore(opts: { forbid?: boolean } = {}) {
  const docs = new Map<string, unknown>();
  let writes = 0;
  const server = http.createServer((req, res) => {
    if (opts.forbid) {
      res.writeHead(403).end('{}');
      return;
    }
    const id = decodeURIComponent((req.url ?? '').split('/').pop() ?? '');
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (req.method === 'GET') {
        if (!docs.has(id)) return void res.writeHead(404).end('{}');
        return void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(docs.get(id)));
      }
      if (req.method === 'PATCH') {
        writes++;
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
  return new Promise<{ host: string; docs: Map<string, unknown>; writes: () => number; close: () => void }>((resolve) =>
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ host: `127.0.0.1:${port}`, docs, writes: () => writes, close: () => server.close() });
    })
  );
}

const target = { projectId: 'demo', databaseId: '(default)' };
const quiet = () => undefined;

test('encode/decode round-trips large payloads in several chunks', () => {
  const payload = { image: `data:image/jpeg;base64,${crypto.randomBytes(1_200_000).toString('base64')}`, rows: [1, 2, 3] };
  const enc = encodeSnapshot(payload);
  assert.ok(enc.chunks.length > 1);
  assert.deepEqual(decodeSnapshot(enc.chunks, enc.sha256), payload);
  assert.throws(() => decodeSnapshot(enc.chunks.slice(1), enc.sha256), /rusak/);
});

test('saves to cloud, restores after a "redeploy", skips unchanged data and cleans old chunks', async () => {
  const mock = await startMockFirestore();
  try {
    const env = { FIRESTORE_EMULATOR_HOST: mock.host };
    // Server pertama: cloud kosong → data awal disimpan.
    const first = new CloudSnapshotService({ target, env, debounceMs: 10, log: quiet });
    assert.equal(await first.loadAtBoot(), null);
    assert.equal(first.status.mode, 'CLOUD');
    let state = { users: ['admin'], logo: 'data:image/png;base64,AAAA' };
    first.attach(() => state);
    assert.equal(await first.saveNow(), true);
    const writesAfterFirst = mock.writes();
    assert.equal(await first.saveNow(), true);
    assert.equal(mock.writes(), writesAfterFirst, 'unchanged data is not written again');

    state = { ...state, users: ['admin', 'mahasantri baru'] };
    first.schedule();
    await new Promise((r) => setTimeout(r, 50));
    await first.flush();
    assert.equal([...mock.docs.keys()].filter((k) => k !== 'pointer').length, 1, 'old generation removed');

    // Server baru (setelah deploy): disk kosong, data dibaca dari cloud.
    const second = new CloudSnapshotService({ target, env, log: quiet });
    const restored = await second.loadAtBoot<typeof state>();
    assert.deepEqual(restored?.payload, state);
    assert.equal(second.status.restoredFromCloud, true);

    // Dua server menulis bergantian → peringatan instance ganda.
    first.attach(() => ({ ...state, from: 'first' }));
    second.attach(() => ({ ...state, from: 'second' }));
    assert.equal(await second.saveNow(), true);
    assert.equal(second.status.conflictDetectedAt, null);
    assert.equal(await first.saveNow(), true);
    assert.ok(first.status.conflictDetectedAt, 'first server notices the other writer');
  } finally {
    mock.close();
  }
});

test('without permission the server stays local and never writes to cloud', async () => {
  const mock = await startMockFirestore({ forbid: true });
  try {
    const svc = new CloudSnapshotService({ target, env: { FIRESTORE_EMULATOR_HOST: mock.host }, log: quiet });
    assert.equal(await svc.loadAtBoot(), null);
    assert.equal(svc.status.mode, 'LOCAL_ONLY');
    assert.match(svc.status.lastError ?? '', /izin/);
    svc.attach(() => ({ demo: true }));
    assert.equal(svc.enabled, false);
    assert.equal(await svc.saveNow(), false);
  } finally {
    mock.close();
  }
});

test('no credentials → local only with an explanation', async () => {
  const svc = new CloudSnapshotService({ target, env: {}, log: quiet });
  assert.equal(await svc.loadAtBoot(), null);
  assert.equal(svc.status.mode, 'LOCAL_ONLY');
  assert.equal(svc.status.credentialSource, null);
  assert.match(svc.status.reason ?? '', /kredensial/);
});

test('invalid service account secret is reported', () => {
  const svc = new CloudSnapshotService({ target, env: { FIREBASE_SERVICE_ACCOUNT: 'not-json' }, log: quiet });
  assert.match(svc.status.lastError ?? '', /FIREBASE_SERVICE_ACCOUNT/);
});
