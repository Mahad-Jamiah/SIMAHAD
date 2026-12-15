import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
  hasTrustedCsrfSignal,
  isMutatingHttpMethod,
  parseCookieHeader,
  SIMAHAD_SESSION_COOKIE,
} from './sessionCookie.ts';

test('parseCookieHeader extracts cookies safely including encoded tokens', () => {
  const parsed = parseCookieHeader(`foo=bar; ${SIMAHAD_SESSION_COOKIE}=abc.def%2B123; empty=`);
  assert.equal(parsed.foo, 'bar');
  assert.equal(parsed[SIMAHAD_SESSION_COOKIE], 'abc.def+123');
  assert.equal(parsed.empty, '');
  assert.deepEqual(parseCookieHeader(undefined), {});
});

test('buildSessionSetCookieHeader and buildClearSessionCookieHeader emit iframe-safe HttpOnly Partitioned attributes', () => {
  const setHeader = buildSessionSetCookieHeader('payload.signature', 3600);
  assert.match(setHeader, /^simahad_session=payload\.signature;/);
  assert.ok(setHeader.includes('HttpOnly'));
  assert.ok(setHeader.includes('Secure'));
  assert.ok(setHeader.includes('SameSite=None'));
  assert.ok(setHeader.includes('Partitioned'));
  assert.ok(setHeader.includes('Path=/'));
  assert.ok(setHeader.includes('Max-Age=3600'));

  const clearHeader = buildClearSessionCookieHeader();
  assert.ok(clearHeader.startsWith('simahad_session=;'));
  assert.ok(clearHeader.includes('Max-Age=0'));
  assert.ok(clearHeader.includes('HttpOnly'));
  assert.ok(clearHeader.includes('SameSite=None'));
  assert.ok(clearHeader.includes('Partitioned'));
});

test('hasTrustedCsrfSignal verifies custom header or matching Origin against Host / X-Forwarded-Host', () => {
  assert.equal(hasTrustedCsrfSignal({ 'x-requested-with': 'SIMAHAD-SPA' }), true);
  assert.equal(hasTrustedCsrfSignal({ 'x-requested-with': 'XMLHttpRequest' }), true);
  assert.equal(
    hasTrustedCsrfSignal({
      origin: 'https://ais-pre-example.asia-northeast1.run.app',
      'x-forwarded-host': 'ais-pre-example.asia-northeast1.run.app, proxy.internal',
      host: 'localhost:3000',
    }),
    true
  );
  assert.equal(
    hasTrustedCsrfSignal({
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
    }),
    true
  );
  assert.equal(
    hasTrustedCsrfSignal({
      origin: 'https://evil.example.com',
      host: 'localhost:3000',
    }),
    false
  );
  assert.equal(hasTrustedCsrfSignal({ host: 'localhost:3000' }), false);
});

test('isMutatingHttpMethod identifies state-changing verbs accurately', () => {
  assert.equal(isMutatingHttpMethod('GET'), false);
  assert.equal(isMutatingHttpMethod('HEAD'), false);
  assert.equal(isMutatingHttpMethod('POST'), true);
  assert.equal(isMutatingHttpMethod('PUT'), true);
  assert.equal(isMutatingHttpMethod('PATCH'), true);
  assert.equal(isMutatingHttpMethod('DELETE'), true);
});
