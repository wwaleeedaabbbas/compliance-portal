import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkedReading } from '../public/ai-rules.js';
import { newPortal, act, ROLES, latest } from '../public/engine.js';

test('dates need a real quote from the document', () => {
  const r = checkedReading({ type: 'address', issueDate: { date: '2026-11-10', evidence: 'Issued 10 November 2026' }, expiryDate: { date: '2030-01-01', evidence: 'valid until 2030' } }, 'Utility bill. Issued 10 November 2026.', ['address']);
  assert.equal(r.issue.value, '2026-11-10'); assert.equal(r.expiry, null); assert.equal(r.type, 'address');
  assert.equal(checkedReading({ type: 'nonsense', issueDate: { date: '2026-02-30', evidence: 'x 2026' } }, 'x 2026', ['address']).issue, null);
});
test('the type read from the text drives the reviewer flag', () => {
  const S = newPortal();
  act(S, ROLES.meridian, 'upload', { requestId: 'r1', itemId: 'c2', name: 'scan.pdf', sizeMb: 1, issueDate: '2026-11-10', readType: 'bank' });
  const v = latest(S.requests[0].items[1]);
  assert.equal(v.classified.type, 'bank'); assert.ok(v.flags.some((f) => f.startsWith('Looks like')));
});
