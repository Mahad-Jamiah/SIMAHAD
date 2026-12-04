import test from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../../netlify/functions/api';
import { issueSessionToken, verifySessionToken } from '../../server';

function makeNetlifyEvent(path: string, method = 'GET', headers: Record<string, string> = {}) {
  return {
    httpMethod: method,
    path,
    headers: { host: 'simahad.netlify.app', ...headers },
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    body: null,
    isBase64Encoded: false,
  };
}

test('Netlify Function handler serves /.netlify/functions/api/public/overview with 200 JSON', async () => {
  const res = (await handler(
    makeNetlifyEvent('/.netlify/functions/api/public/overview'),
    {}
  )) as { statusCode: number; body: string };

  assert.equal(res.statusCode, 200);
  const parsed = JSON.parse(res.body);
  assert.equal(parsed.institution.appName, 'SIMA’HAD');
  assert.equal(parsed.timezone, 'Asia/Makassar');
  assert.ok(Array.isArray(parsed.faculties) && parsed.faculties.length >= 4);
});

test('Netlify Function handler serves direct /api/auth/bootstrap-status and stripped /auth/bootstrap-status paths', async () => {
  for (const testPath of ['/api/auth/bootstrap-status', '/auth/bootstrap-status', '/.netlify/functions/api/auth/bootstrap-status']) {
    const res = (await handler(makeNetlifyEvent(testPath), {})) as {
      statusCode: number;
      body: string;
    };
    assert.equal(res.statusCode, 200, `Expected 200 for ${testPath}`);
    const parsed = JSON.parse(res.body);
    assert.equal(typeof parsed.bootstrapRequired, 'boolean');
    assert.equal(typeof parsed.superAdminEmail, 'string');
  }
});

test('Netlify Function handler routes stripped POST /auth/login without 404', async () => {
  const res = (await handler(
    {
      ...makeNetlifyEvent('/auth/login', 'POST', { 'content-type': 'application/json' }),
      body: JSON.stringify({ identifier: 'susenlatu971@gmail.com', password: 'wrongpassword' }),
    },
    {}
  )) as { statusCode: number; body: string };

  assert.notEqual(res.statusCode, 404);
  const parsed = JSON.parse(res.body);
  assert.equal(typeof parsed.error, 'string');
});

test('Stateless HMAC-SHA256 session tokens verify validly, reject tampering, and authorize /api/auth/me', async () => {
  const token = issueSessionToken('usr_super_admin', 'BOOTSTRAP_DEV');
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.userId, 'usr_super_admin');
  assert.equal(verified.authMode, 'BOOTSTRAP_DEV');

  // Tampered signature must be rejected
  assert.equal(verifySessionToken(`${token}tampered`), null);

  // Valid Bearer token authenticates through Netlify Function
  const meRes = (await handler(
    makeNetlifyEvent('/.netlify/functions/api/auth/me', 'GET', {
      authorization: `Bearer ${token}`,
    }),
    {}
  )) as { statusCode: number; body: string };
  assert.equal(meRes.statusCode, 200);
  const meBody = JSON.parse(meRes.body);
  assert.equal(meBody.user.role, 'SUPER_ADMIN');

  // Missing token is rejected with 401
  const unauthRes = (await handler(makeNetlifyEvent('/.netlify/functions/api/auth/me'), {})) as {
    statusCode: number;
  };
  assert.equal(unauthRes.statusCode, 401);
});
