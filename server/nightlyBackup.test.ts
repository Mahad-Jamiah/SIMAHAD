import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { isBackupDue, NightlyBackupService, nextBackupRunMs, nightlyFileName, selectOldBackups } from './nightlyBackup.ts';

const at = (iso: string) => Date.parse(iso);

test('schedule: once per WITA day after the configured hour, retry after an hour', () => {
  assert.equal(isBackupDue(at('2026-12-05T00:30:00+08:00'), 1, null, null), false, 'before 01.00 WITA');
  assert.equal(isBackupDue(at('2026-12-05T01:10:00+08:00'), 1, null, null), true);
  assert.equal(isBackupDue(at('2026-12-05T09:00:00+08:00'), 1, '2026-12-04T17:05:00Z', null), false, 'done today (01.05 WITA)');
  assert.equal(isBackupDue(at('2026-12-06T01:10:00+08:00'), 1, '2026-12-04T17:05:00Z', null), true, 'next day');
  assert.equal(isBackupDue(at('2026-12-05T01:30:00+08:00'), 1, null, '2026-12-04T17:10:00Z'), false, 'failed 20 min ago');
  assert.equal(new Date(nextBackupRunMs(at('2026-12-05T00:30:00+08:00'), 1, null)).toISOString(), '2026-12-04T17:00:00.000Z');
  assert.equal(nightlyFileName(at('2026-12-05T01:02:00+08:00')), 'SIMAHAD_Nightly_2026-12-05_0102WITA.json.gz');
  const names = ['a.txt', 'SIMAHAD_Nightly_2026-12-01_0100WITA.json.gz', 'SIMAHAD_Nightly_2026-12-03_0100WITA.json.gz', 'SIMAHAD_Nightly_2026-12-02_0100WITA.json.gz'];
  assert.deepEqual(selectOldBackups(names, 2), ['SIMAHAD_Nightly_2026-12-01_0100WITA.json.gz']);
});

test('backup to a folder (e.g. campus NAS) keeps only the newest copies and never runs while data is not ready', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'simahad-nightly-'));
  try {
    let now = at('2026-12-01T01:05:00+08:00');
    let ready = false;
    const svc = new NightlyBackupService({
      env: { BACKUP_COPY_DIR: path.join(dir, 'nas'), BACKUP_KEEP: '3' },
      statusFile: path.join(dir, 'status.json'),
      buildBackup: () => ({ format: 'SIMAHAD_BACKUP_V2', dataset: { users: [{ id: 'u1' }] } }),
      isDataReady: () => ready,
      now: () => now,
      log: () => undefined,
    });
    await svc.tick();
    assert.equal(fs.existsSync(path.join(dir, 'nas')), false, 'no backup of empty/unready data');
    ready = true;
    for (let d = 0; d < 5; d++) {
      now = at(`2026-12-0${d + 1}T01:05:00+08:00`);
      await svc.tick();
      await svc.tick(); // kedua kali di hari yang sama: tidak dijalankan lagi
    }
    const files = fs.readdirSync(path.join(dir, 'nas')).sort();
    assert.deepEqual(files, [
      'SIMAHAD_Nightly_2026-12-03_0105WITA.json.gz',
      'SIMAHAD_Nightly_2026-12-04_0105WITA.json.gz',
      'SIMAHAD_Nightly_2026-12-05_0105WITA.json.gz',
    ]);
    const content = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, 'nas', files[2]))).toString('utf-8'));
    assert.equal(content.dataset.users[0].id, 'u1');
    // Riwayat status bertahan setelah server dinyalakan ulang.
    const again = new NightlyBackupService({ env: { BACKUP_COPY_DIR: path.join(dir, 'nas') }, statusFile: path.join(dir, 'status.json'), buildBackup: () => ({}), log: () => undefined });
    assert.equal(again.status.lastFileName, files[2]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('backup to Google Drive uploads, then prunes old copies', async () => {
  const files = new Map<string, { name: string; size: number }>([
    ['old1', { name: 'SIMAHAD_Nightly_2026-11-01_0100WITA.json.gz', size: 1 }],
    ['old2', { name: 'SIMAHAD_Nightly_2026-11-02_0100WITA.json.gz', size: 1 }],
    ['other', { name: 'catatan.docx', size: 1 }],
  ]);
  let pendingName = '';
  const server = http.createServer((req, res) => {
    let body: Buffer[] = [];
    req.on('data', (c) => body.push(c));
    req.on('end', () => {
      const url = req.url ?? '';
      if (url === '/token') return void res.writeHead(200, { 'content-type': 'application/json' }).end('{"access_token":"t","expires_in":3600}');
      if (req.headers.authorization !== undefined && req.headers.authorization !== 'Bearer t') return void res.writeHead(401).end();
      if (url.startsWith('/upload/drive/v3/files?uploadType=resumable')) {
        const meta = JSON.parse(Buffer.concat(body).toString());
        assert.deepEqual(meta.parents, ['FOLDER1']);
        pendingName = meta.name;
        const { port } = server.address() as AddressInfo;
        return void res.writeHead(200, { location: `http://127.0.0.1:${port}/session/1` }).end();
      }
      if (url === '/session/1') {
        const size = Buffer.concat(body).length;
        files.set('new', { name: pendingName, size });
        return void res.writeHead(200, { 'content-type': 'application/json' }).end('{"id":"new"}');
      }
      if (url.startsWith('/drive/v3/files?q=')) {
        const list = [...files].filter(([, f]) => f.name.includes('SIMAHAD_Nightly_')).map(([id, f]) => ({ id, name: f.name }));
        return void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ files: list }));
      }
      if (req.method === 'DELETE' && url.startsWith('/drive/v3/files/')) {
        files.delete(decodeURIComponent(url.split('/').pop()!.split('?')[0]));
        return void res.writeHead(204).end();
      }
      res.writeHead(404).end();
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'simahad-drive-'));
  try {
    const { port } = server.address() as AddressInfo;
    const svc = new NightlyBackupService({
      env: {
        DRIVE_API_BASE_FOR_TESTS: `http://127.0.0.1:${port}`,
        DRIVE_BACKUP_FOLDER_ID: 'FOLDER1',
        GOOGLE_DRIVE_CLIENT_ID: 'id',
        GOOGLE_DRIVE_CLIENT_SECRET: 'secret',
        GOOGLE_DRIVE_REFRESH_TOKEN: 'refresh',
        BACKUP_KEEP: '3',
      },
      statusFile: path.join(dir, 'status.json'),
      buildBackup: () => ({ dataset: { users: [] } }),
      now: () => at('2026-12-05T01:05:00+08:00'),
      log: () => undefined,
    });
    assert.equal(svc.status.targets.drive, 'OAUTH');
    const status = await svc.runNow();
    assert.deepEqual(status.lastResults.map((r) => r.ok), [true], status.lastResults[0]?.message);
    assert.ok(files.has('new') && files.get('new')!.size > 10);
    assert.ok(files.has('other'), 'files that are not nightly backups are never touched');
    assert.equal([...files.values()].filter((f) => f.name.startsWith('SIMAHAD_Nightly_')).length, 3);
    // Pengaturan tidak lengkap dilaporkan dengan jelas.
    const partial = new NightlyBackupService({ env: { DRIVE_BACKUP_FOLDER_ID: 'X', GOOGLE_DRIVE_CLIENT_ID: 'id' }, statusFile: path.join(dir, 's2.json'), buildBackup: () => ({}) });
    assert.equal(partial.status.configured, false);
    assert.match(partial.status.configProblems.join(' '), /ketiganya/);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
