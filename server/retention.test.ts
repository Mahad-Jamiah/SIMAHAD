import test from 'node:test';
import assert from 'node:assert/strict';
import { pruneOldNotifications } from './retention.ts';

test('notifications older than 90 days are pruned; others and undated ones are kept', () => {
  const now = Date.parse('2026-12-05T00:00:00Z');
  const list = [
    { id: 'a', createdAt: '2026-12-01T00:00:00Z' },
    { id: 'b', createdAt: '2026-09-07T00:00:00Z' },
    { id: 'c', createdAt: '2026-09-05T00:00:00Z' },
    { id: 'd', createdAt: '' },
  ];
  const { kept, removed } = pruneOldNotifications(list, now);
  assert.deepEqual(kept.map((n) => n.id), ['a', 'b', 'd']);
  assert.equal(removed, 1);
});
