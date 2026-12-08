import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

let tmpDataDir = '';
let server: http.Server | null = null;
let baseUrl = '';

before(async () => {
  tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simahad-pimpinan-test-'));
  process.env.SIMAHAD_DATA_DIR = tmpDataDir;
  process.env.SIMAHAD_NO_LISTEN = '1';
  process.env.SIMAHAD_DEMO_DATA = '0';
  process.env.FIREBASE_API_KEY = '';

  const { createApiApp } = await import('../server.ts');
  const app = createApiApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server!.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  if (tmpDataDir && fs.existsSync(tmpDataDir)) {
    fs.rmSync(tmpDataDir, { recursive: true, force: true });
  }
});

async function apiJson(route: string, init: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${route}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body };
}

test('GET /api/health responds immediately with UP status', async () => {
  const { status, body } = await apiJson('/api/health');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.status, 'UP');
});

test('Pimpinan registration with formatted NIP, approval, and NIP login (plus Admin creation) succeed end-to-end', async () => {
  // 1. Register Pimpinan publicly using dotted NIP
  const reg = await apiJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      requestedRole: 'PIMPINAN',
      fullName: 'Dr. H. Pimpinan Penguji, M.Ag.',
      nip: '19760512.200501.1.004',
      email: 'pimpinan.uji@uinkendari.ac.id',
      phone: '085241009911',
      gender: 'PUTRA',
      password: 'PimpinanPassword123!',
    }),
  });
  assert.equal(reg.status, 201);
  assert.ok(typeof reg.body.ticketCode === 'string');

  // 2. Logging in before approval yields 403 pending message
  const pendingLogin = await apiJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: '197605122005011004',
      password: 'PimpinanPassword123!',
    }),
  });
  assert.equal(pendingLogin.status, 403);
  assert.match(String(pendingLogin.body.error), /menunggu verifikasi/i);

  // 3. Bootstrap Super Admin to approve registration
  const boot = await apiJson('/api/auth/bootstrap', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Super Admin Penguji',
      password: 'SuperAdminPassword123!',
    }),
  });
  assert.equal(boot.status, 200);
  const adminToken = String(boot.body.token);

  const stateRes = await apiJson('/api/state', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(stateRes.status, 200);
  const registrations = stateRes.body.registrationRequests as Array<{ id: string; requestedRole: string }>;
  const targetReg = registrations.find((r) => r.requestedRole === 'PIMPINAN');
  assert.ok(targetReg);

  // 4. Approve Pimpinan registration
  const approveRes = await apiJson(`/api/admin/registrations/${targetReg.id}/resolve`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ approve: true }),
  });
  assert.equal(approveRes.status, 200);
  const approvedUser = approveRes.body.user as Record<string, unknown>;
  assert.equal(approvedUser.role, 'PIMPINAN');
  assert.equal(approvedUser.nip, '197605122005011004');
  assert.equal(approvedUser.scopeDormitoryId, undefined);

  // 5. Pimpinan logs in with raw digits, dotted NIP, hyphenated NIP, and email
  for (const ident of [
    '197605122005011004',
    '19760512.200501.1.004',
    '19760512-200501-1-004',
    'pimpinan.uji@uinkendari.ac.id',
  ]) {
    const loginRes = await apiJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: ident,
        password: 'PimpinanPassword123!',
      }),
    });
    assert.equal(loginRes.status, 200, `Login failed for identifier ${ident}`);
    const u = loginRes.body.user as Record<string, unknown>;
    assert.equal(u.role, 'PIMPINAN');
    assert.equal(u.nip, '197605122005011004');
  }

  // 6. Admin directly creates MUDIR with spaced NIP and Mudir logs in using NIP
  const createMudir = await apiJson('/api/users', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      staffCategory: 'MUDIR',
      role: 'PIMPINAN',
      fullName: 'Dr. Mudir Langsung',
      nip: '19800202 200801 1 002',
      phone: '085241009922',
      gender: 'PUTRA',
      employmentStatus: 'ASN',
      password: 'MudirPassword123!',
    }),
  });
  assert.equal(createMudir.status, 201);

  const mudirLogin = await apiJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: '198002022008011002',
      password: 'MudirPassword123!',
    }),
  });
  assert.equal(mudirLogin.status, 200);
  assert.equal((mudirLogin.body.user as Record<string, unknown>).role, 'PIMPINAN');
  assert.equal(mudirLogin.body.firebaseAuthEmail, undefined);
  assert.equal(boot.body.firebaseAuthEmail, undefined);

  const afterState = await apiJson('/api/state', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(afterState.status, 200);
  const stateUsers = afterState.body.users as Array<{ id: string }>;
  assert.equal(new Set(stateUsers.map((u) => u.id)).size, stateUsers.length);
});

test('Rejected registration yields clear rejection status on login attempt', async () => {
  const reg = await apiJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      requestedRole: 'PIMPINAN',
      fullName: 'Pendaftar Ditolak',
      nip: '199001012015011009',
      email: 'ditolak.pimpinan@uinkendari.ac.id',
      phone: '085241009933',
      gender: 'PUTRA',
      password: 'PasswordDitolak123!',
    }),
  });
  assert.equal(reg.status, 201);

  const adminLogin = await apiJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: 'susenlatu971@gmail.com',
      password: 'SuperAdminPassword123!',
    }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = String(adminLogin.body.token);

  const stateRes = await apiJson('/api/state', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const regs = stateRes.body.registrationRequests as Array<{ id: string; nip?: string }>;
  const target = regs.find((r) => r.nip === '199001012015011009');
  assert.ok(target);

  const rejRes = await apiJson(`/api/admin/registrations/${target.id}/resolve`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ approve: false, reviewNote: 'NIP tidak sesuai SK.' }),
  });
  assert.equal(rejRes.status, 200);

  const loginAttempt = await apiJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      identifier: '199001012015011009',
      password: 'PasswordDitolak123!',
    }),
  });
  assert.equal(loginAttempt.status, 403);
  assert.match(String(loginAttempt.body.error), /ditolak/i);
});
