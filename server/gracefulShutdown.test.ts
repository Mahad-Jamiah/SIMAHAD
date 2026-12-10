import test from 'node:test';
import assert from 'node:assert/strict';
import { createGracefulShutdownController } from './gracefulShutdown.ts';

test('graceful shutdown executes steps in strict safe order and prevents duplicate execution', async () => {
  const events: string[] = [];
  const exitCodes: number[] = [];

  const controller = createGracefulShutdownController({
    totalTimeoutMs: 5000,
    httpDrainTimeoutMs: 2000,
    backgroundWaitTimeoutMs: 1000,
    stopBackgroundSchedulers: () => {
      events.push('stop-schedulers');
    },
    drainHttpServer: async () => {
      events.push('drain-http-start');
      await new Promise((r) => setTimeout(r, 30));
      events.push('drain-http-done');
      return { drained: true, forcedConnections: 0 };
    },
    waitForBackgroundJobs: async () => {
      events.push('wait-bg-done');
      return true;
    },
    persistLocalFinal: () => {
      events.push('persist-local');
      return { ok: true };
    },
    flushCloudSnapshot: async () => {
      events.push('flush-cloud');
      return true;
    },
    closeExtraResources: async () => {
      events.push('close-extra');
    },
    exit: (code) => {
      exitCodes.push(code);
    },
    log: () => {},
    logError: () => {},
  });

  // Trigger two concurrent signals (SIGTERM + SIGINT)
  const [res1, res2] = await Promise.all([controller.shutdown('SIGTERM'), controller.shutdown('SIGINT')]);

  assert.equal(controller.isShuttingDown, true);
  assert.equal(res1.clean, true);
  assert.equal(res1.exitCode, 0);
  assert.deepEqual(res2, res1);
  assert.deepEqual(exitCodes, [0]);
  assert.deepEqual(events, [
    'stop-schedulers',
    'drain-http-start',
    'drain-http-done',
    'wait-bg-done',
    'persist-local',
    'flush-cloud',
    'close-extra',
  ]);
});

test('graceful shutdown logs explicit error and exits with code 1 when final local persistence fails', async () => {
  const errorLogs: string[] = [];
  const exitCodes: number[] = [];

  const controller = createGracefulShutdownController({
    totalTimeoutMs: 3000,
    stopBackgroundSchedulers: () => {},
    drainHttpServer: async () => ({ drained: true, forcedConnections: 0 }),
    persistLocalFinal: () => ({ ok: false, error: 'ENOSPC: no space left on device' }),
    flushCloudSnapshot: async () => true,
    exit: (code) => exitCodes.push(code),
    log: () => {},
    logError: (m) => errorLogs.push(m),
  });

  const outcome = await controller.shutdown('SIGTERM');
  assert.equal(outcome.clean, false);
  assert.equal(outcome.exitCode, 1);
  assert.deepEqual(exitCodes, [1]);
  assert.ok(errorLogs.some((m) => m.includes('ENOSPC')));
});

test('graceful shutdown enforces grace-period budget and reports timeout explicitly', async () => {
  const errorLogs: string[] = [];
  const exitCodes: number[] = [];

  const controller = createGracefulShutdownController({
    totalTimeoutMs: 600,
    httpDrainTimeoutMs: 200,
    stopBackgroundSchedulers: () => {},
    drainHttpServer: async () => ({ drained: false, forcedConnections: 2 }),
    persistLocalFinal: () => ({ ok: true }),
    flushCloudSnapshot: async () => {
      // Simulate stalled network call exceeding remaining grace budget
      await new Promise((r) => setTimeout(r, 1500));
      return false;
    },
    exit: (code) => exitCodes.push(code),
    log: () => {},
    logError: (m) => errorLogs.push(m),
  });

  const outcome = await controller.shutdown('SIGTERM');
  assert.equal(outcome.clean, false);
  assert.equal(outcome.exitCode, 1);
  assert.equal(exitCodes[0], 1);
  assert.ok(errorLogs.some((m) => m.includes('koneksi sisa ditutup paksa')));
  assert.ok(errorLogs.some((m) => m.includes('Cloud Snapshot')));
});
