import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyDataset } from '../../server/demoSeed.ts';
import {
  reconcileEditedActivitySchedule,
  removeActivityFromDataset,
  syncScheduledActivitiesAndSessions,
} from './activitySchedule.ts';
import type { Activity } from '../types/simahad.ts';

const TEST_SECRET = 'simahad-activity-test-secret';

function makeActivity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 'act_test_1',
    title: 'Kajian Maghrib',
    categoryId: 'cat_kajian',
    description: 'Kajian kitab rutin',
    date: '2026-12-16',
    startTime: '18:30',
    endTime: '20:00',
    location: 'Masjid Baitul Hikmah',
    picName: 'Admin',
    targetScope: 'SEMUA',
    mandatory: true,
    recurrence: 'TUNGGAL',
    attendanceMethod: 'QR_DINAMIS',
    status: 'TERJADWAL',
    createdAt: '2026-12-16T00:00:00.000Z',
    ...overrides,
  };
}

test('auto-starts TERJADWAL activity at WITA startTime and auto-completes TUNGGAL at endTime', () => {
  const dataset = createEmptyDataset();
  const act = makeActivity();
  dataset.activities.push(act);

  const beforeStart = Date.parse('2026-12-16T18:29:00+08:00');
  const atStart = Date.parse('2026-12-16T18:30:00+08:00');
  const atEnd = Date.parse('2026-12-16T20:00:00+08:00');

  assert.equal(syncScheduledActivitiesAndSessions(dataset, TEST_SECRET, beforeStart), false);
  assert.equal(act.status, 'TERJADWAL');
  assert.equal(dataset.attendanceSessions.length, 0);

  assert.equal(syncScheduledActivitiesAndSessions(dataset, TEST_SECRET, atStart), true);
  assert.equal(act.status, 'BERLANGSUNG');
  assert.equal(dataset.attendanceSessions.length, 1);
  assert.equal(dataset.attendanceSessions[0].status, 'OPEN');

  assert.equal(syncScheduledActivitiesAndSessions(dataset, TEST_SECRET, atEnd), true);
  assert.equal(act.status, 'SELESAI');
  assert.equal(dataset.attendanceSessions[0].status, 'RECONCILED'); // ditutup & direkap otomatis
});

test('recurring HARIAN activity auto-starts during window and resets to TERJADWAL after endTime', () => {
  const dataset = createEmptyDataset();
  const act = makeActivity({ recurrence: 'HARIAN' });
  dataset.activities.push(act);

  const during = Date.parse('2026-12-16T19:00:00+08:00');
  const afterEnd = Date.parse('2026-12-16T20:05:00+08:00');

  assert.equal(syncScheduledActivitiesAndSessions(dataset, TEST_SECRET, during), true);
  assert.equal(act.status, 'BERLANGSUNG');

  assert.equal(syncScheduledActivitiesAndSessions(dataset, TEST_SECRET, afterEnd), true);
  assert.equal(act.status, 'TERJADWAL');
});

test('reconcileEditedActivitySchedule recalculates status and closes premature auto QR when moved to future', () => {
  const dataset = createEmptyDataset();
  const act = makeActivity();
  dataset.activities.push(act);

  const atStart = Date.parse('2026-12-16T18:35:00+08:00');
  syncScheduledActivitiesAndSessions(dataset, TEST_SECRET, atStart);
  assert.equal(act.status, 'BERLANGSUNG');
  assert.equal(dataset.attendanceSessions[0].status, 'OPEN');

  // Admin edits startTime forward because of mistyped hour
  act.title = 'Kajian Isya (Revisi)';
  act.startTime = '20:00';
  act.endTime = '21:30';
  reconcileEditedActivitySchedule(dataset, act, TEST_SECRET, atStart);

  assert.equal(act.status, 'TERJADWAL');
  assert.equal(dataset.attendanceSessions[0].status, 'CLOSED');
  assert.equal(dataset.attendanceSessions[0].activityTitle, 'Kajian Isya (Revisi)');
});

test('removeActivityFromDataset removes activity and unused sessions while preserving scanned historical sessions', () => {
  const dataset = createEmptyDataset();
  const act = makeActivity();
  dataset.activities.push(act);

  const atStart = Date.parse('2026-12-16T18:35:00+08:00');
  syncScheduledActivitiesAndSessions(dataset, TEST_SECRET, atStart);
  const autoSessId = dataset.attendanceSessions[0].id;

  const summary = removeActivityFromDataset(dataset, act.id);
  assert.ok(summary);
  assert.equal(summary.deletedActivity.id, act.id);
  assert.deepEqual(summary.removedSessionIds, [autoSessId]);
  assert.equal(dataset.activities.length, 0);
  assert.equal(dataset.attendanceSessions.length, 0);
});
