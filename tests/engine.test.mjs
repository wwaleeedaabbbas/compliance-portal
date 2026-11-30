import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, TYPES, TODAY, newPortal, open, view, visibleRequests, act, classify, itemState, requestStatus, expiryBoard, retentionCheck, daysUntil, runStep, SCENARIOS } from '../public/engine.js';

const M = ROLES.meridian, O = ROLES.oakridge, REV = ROLES.reviewer, ADM = ROLES.admin;
const item = (s, rid, iid) => s.requests.find((r) => r.id === rid).items.find((i) => i.id === iid);
const up = (s, role, rid, iid, name, extra = {}) => act(s, role, 'upload', { requestId: rid, itemId: iid, name, sizeMb: 1, ...extra });

test('documents are recognised by their file names, and unknown names are not guessed', () => {
  assert.equal(classify('Utility-bill-Nov.pdf').type, 'address');
  assert.equal(classify('Director-passport.pdf').type, 'id');
  assert.equal(classify('Pinewood-business-licence.pdf').type, 'licence');
  assert.equal(classify('Insurance-certificate-2027.pdf').type, 'insurance');
  assert.equal(classify('Meridian-certificate-of-incorporation.pdf').type, 'incorporation');
  assert.equal(classify('scan0001.pdf').type, null);
  assert.match(classify('Bank-statement.pdf').why, /"bank"/);
  for (const [k, t] of Object.entries(TYPES)) assert.ok(t.years > 0 && t.label, k);
});

test('file checks reject unsafe, oversized or badly named files and record the failed attempt', () => {
  const s = newPortal(); const before = item(s, 'r1', 'c2').versions.length;
  for (const name of ['setup.exe', 'run.js', 'noextension', '../x.pdf', '', 'a'.repeat(70) + '.pdf', 'photos.zip']) assert.equal(up(s, M, 'r1', 'c2', name, { issueDate: '2026-11-10' }).ok, false, name);
  assert.match(up(s, M, 'r1', 'c2', 'big.pdf', { sizeMb: 25 }).reason, /over the 10 MB limit/);
  assert.equal(up(s, M, 'r1', 'c2', 'x.pdf', { sizeMb: 0 }).ok, false);
  assert.equal(item(s, 'r1', 'c2').versions.length, before, 'nothing was stored');
  assert.ok(view(s, M, 'r1').audit.some((e) => /File check failed: setup.exe/.test(e.text)), 'the client can see their own failed check');
});

test('dates are validated: real dates, not in the future, expiry after issue', () => {
  const s = newPortal();
  for (const extra of [{ issueDate: '2026-13-40' }, { issueDate: 'yesterday' }, { issueDate: '2027-01-01' }, { issueDate: '2026-11-10', expiryDate: '2026-11-01' }, { expiryDate: '31/12/2030' }]) assert.equal(up(s, M, 'r1', 'c2', 'Utility-bill.pdf', extra).ok, false, JSON.stringify(extra));
  assert.equal(up(s, M, 'r1', 'c2', 'Utility-bill.pdf', { issueDate: '2026-11-10' }).ok, true);
});

test('uploads are flagged for the reviewer: wrong type, missing dates, old, expiring, expired', () => {
  const s = newPortal();
  let r = up(s, M, 'r1', 'c3', 'Bank-statement-Nov.pdf', { expiryDate: '2031-05-01' });
  assert.match(r.flags.join('|'), /Looks like a bank letter, but this item expects a director ID/);
  r = up(s, M, 'r1', 'c3', 'Director-passport-v2.pdf'); assert.deepEqual(r.flags, ['Missing expiry date']);
  r = up(s, M, 'r1', 'c2', 'Utility-bill-Aug.pdf', { issueDate: '2026-08-01' }); assert.match(r.flags.join('|'), /Older than 90 days/);
  r = up(s, M, 'r1', 'c2', 'Utility-bill.pdf'); assert.match(r.flags.join('|'), /Missing issue date/);
  r = up(s, M, 'r1', 'c3', 'Director-passport-x.pdf', { expiryDate: '2026-12-10' }); assert.match(r.flags.join('|'), /Expires in 9 days/);
  r = up(s, M, 'r1', 'c3', 'Director-passport-y.pdf', { expiryDate: '2026-11-15' }); assert.match(r.flags.join('|'), /Already expired/);
  r = up(s, M, 'r1', 'c3', 'scan0001.pdf', { expiryDate: '2030-01-01' }); assert.match(r.flags.join('|'), /Could not recognise/);
  r = up(s, M, 'r1', 'c2', 'Utility-bill-Nov.pdf', { issueDate: '2026-11-10' }); assert.deepEqual(r.flags, []);
});

test('every upload is a new version, earlier versions are kept, and the item follows the latest', () => {
  const s = newPortal(); const c3 = item(s, 'r1', 'c3');
  assert.equal(c3.versions.length, 1); assert.equal(itemState(c3).status, 'in_review');
  const r = up(s, M, 'r1', 'c3', 'Director-passport-new.pdf', { expiryDate: '2031-09-30' });
  assert.equal(r.version, 2); assert.equal(c3.versions.length, 2); assert.equal(c3.versions[0].status, 'superseded', 'the v1 that was never decided is kept, marked superseded');
  assert.equal(c3.versions[0].name, 'Director-passport.pdf');
  act(s, REV, 'review', { requestId: 'r1', itemId: 'c3', decision: 'accept' });
  up(s, M, 'r1', 'c3', 'Director-passport-3.pdf', { expiryDate: '2032-01-01' });
  assert.equal(c3.versions[1].status, 'replaced', 'an accepted version is kept as replaced');
  assert.ok(c3.versions.every((v) => v.encrypted));
});

test('only a reviewer can decide; rejection needs a reason; expired files cannot be accepted', () => {
  const s = newPortal();
  const denied = act(s, M, 'review', { requestId: 'r1', itemId: 'c3', decision: 'accept' });
  assert.equal(denied.ok, false); assert.match(denied.reason, /Only a reviewer/);
  assert.equal(item(s, 'r1', 'c3').versions[0].status, 'in_review');
  assert.equal(act(s, REV, 'review', { requestId: 'r1', itemId: 'c3', decision: 'reject', reason: '' }).ok, false);
  assert.equal(act(s, REV, 'review', { requestId: 'r1', itemId: 'c3', decision: 'maybe' }).ok, false);
  assert.equal(act(s, REV, 'review', { requestId: 'r1', itemId: 'c2', decision: 'accept' }).ok, false, 'nothing uploaded yet');
  up(s, M, 'r1', 'c3', 'Director-passport-old.pdf', { expiryDate: '2026-11-15' });
  assert.match(act(s, REV, 'review', { requestId: 'r1', itemId: 'c3', decision: 'accept' }).reason, /already expired/);
  assert.equal(act(s, REV, 'review', { requestId: 'r1', itemId: 'c3', decision: 'reject', reason: 'Expired passport' }).ok, true);
  assert.equal(act(s, REV, 'review', { requestId: 'r1', itemId: 'c3', decision: 'reject', reason: 'again' }).ok, false, 'already decided');
  assert.match(view(s, M, 'r1').items[2].versions.at(-1).reason, /Expired passport/);
});

test('accepting a flagged document is allowed, and the flags are written to the record', () => {
  const s = newPortal();
  assert.equal(act(s, REV, 'review', { requestId: 'r1', itemId: 'c3', decision: 'accept' }).ok, true);
  assert.match(s.audit[0].text, /Accepted Director-passport\.pdf.*with flags: Expires in 17 days/);
});

test('request status follows the checklist and the due date', () => {
  const s = newPortal(); const st = (id) => requestStatus(s.requests.find((r) => r.id === id));
  assert.equal(st('r1').status, 'Action needed'); assert.equal(st('r1').counts.missing, 1);
  assert.equal(st('r2').status, 'Action needed'); assert.equal(st('r2').counts.expired, 1);
  assert.equal(st('r3').status, 'Overdue', 'due date passed and not complete');
  up(s, M, 'r1', 'c2', 'Utility-bill-Nov.pdf', { issueDate: '2026-11-10' });
  assert.equal(st('r1').status, 'In review');
  act(s, REV, 'review', { requestId: 'r1', itemId: 'c2', decision: 'accept' }); act(s, REV, 'review', { requestId: 'r1', itemId: 'c3', decision: 'accept' });
  assert.equal(st('r1').status, 'Complete'); assert.equal(st('r1').done, 3);
});

test('the expiry board answers "which file expires next?" in date order and respects access', () => {
  const s = newPortal(); const b = expiryBoard(s, REV);
  assert.equal(b[0].item, 'Insurance certificate'); assert.equal(b[0].state, 'expired'); assert.equal(b[0].days, -11);
  assert.deepEqual(b.slice(1, 3).map((x) => x.item), ['Director ID', 'Tax registration']);
  assert.deepEqual(b.map((x) => x.days), [...b.map((x) => x.days)].sort((a, c) => a - c));
  assert.equal(daysUntil(TODAY), 0);
  assert.ok(expiryBoard(s, M).every((x) => x.client === 'Meridian Trading'), 'a client only sees their own');
});

test('clients can only reach their own request, and blocked attempts are recorded for staff only', () => {
  const s = newPortal();
  assert.equal(open(s, M, 'r1').ok, true);
  const denied = open(s, M, 'r2'); assert.equal(denied.ok, false); assert.match(denied.reason, /only open your own requests/);
  assert.equal(act(s, M, 'upload', { requestId: 'r2', itemId: 'o3', name: 'x.pdf' }).ok, false);
  assert.deepEqual(visibleRequests(s, M).map((r) => r.id), ['r1']); assert.equal(visibleRequests(s, REV).length, 3);
  assert.ok(view(s, REV, 'r2').audit.some((e) => e.kind === 'blocked' && /Meridian|Layla/.test(e.text)));
  assert.equal(view(s, O, 'r2').audit.some((e) => e.kind === 'blocked'), false, 'the other client never sees it');
});

test('internal notes, archives and internal log lines never reach a client', () => {
  const s = newPortal(); act(s, REV, 'note', { requestId: 'r1', text: 'Do not chase before Friday.' });
  const c = view(s, M, 'r1'), t = view(s, REV, 'r1');
  assert.equal(c.internalNotes, undefined); assert.equal(JSON.stringify(c).includes('Do not chase'), false); assert.deepEqual(c.archive, []);
  assert.equal(t.internalNotes[0].text, 'Do not chase before Friday.'); assert.equal(t.archive.length, 1);
  assert.equal(c.audit.some((e) => e.internal), false);
  assert.equal(act(s, M, 'note', { requestId: 'r1', text: 'hi' }).ok, false);
});

test('reminders list what is outstanding, and say so when nothing is', () => {
  const s = newPortal();
  const r = act(s, REV, 'remind', { requestId: 'r1' }); assert.equal(r.ok, true); assert.match(s.audit[0].text, /Reminder sent to Layla Haddad \(sample email\): Proof of address/);
  assert.match(act(s, REV, 'remind', { requestId: 'r2' }).message, /1 item/); assert.match(s.audit[0].text, /Insurance certificate/);
  assert.equal(act(s, M, 'remind', { requestId: 'r1' }).ok, false);
  const done = newPortal(); for (const st of SCENARIOS[1].steps) runStep(done, st);
  assert.match(act(done, REV, 'remind', { requestId: 'r1' }).reason, /Nothing is outstanding/);
});

test('retention: only an admin can delete, legal holds are honoured, and only a record of the deletion remains', () => {
  const s = newPortal(); const rc = retentionCheck(s);
  assert.deepEqual(rc.eligible.map((a) => a.id), ['x1']); assert.deepEqual(rc.held.map((a) => a.id), ['x2']);
  assert.match(act(s, REV, 'purge').reason, /Only a compliance admin/); assert.equal(s.archive.length, 2);
  const p = act(s, ADM, 'purge'); assert.equal(p.ok, true); assert.equal(p.deleted, 1); assert.deepEqual(s.archive.map((a) => a.id), ['x2']);
  assert.match(s.audit[0].text, /Deleted Meridian-2019-onboarding-form\.pdf under the retention rule/); assert.equal(s.audit[0].internal, true);
  assert.match(act(s, ADM, 'purge').reason, /legal hold/);
  assert.equal(act(s, REV, 'hold', { requestId: 'r3' }).ok, false);
  assert.equal(act(s, ADM, 'hold', { requestId: 'r3' }).ok, true);
  assert.equal(act(s, ADM, 'purge').deleted, 1); assert.deepEqual(s.archive, []);
  assert.match(act(s, ADM, 'purge').reason, /Nothing has passed its retention date/);
});

test('portal-wide blocked attempts are visible to staff in each request\'s activity', () => {
  const s = newPortal(); act(s, REV, 'purge');
  assert.ok(view(s, ADM, 'r1').audit.some((e) => /tried to delete documents/.test(e.text)));
  assert.equal(view(s, M, 'r1').audit.some((e) => /tried to delete/.test(e.text)), false);
});

test('reviewers cannot upload on behalf of a client', () => {
  const s = newPortal(); assert.match(up(s, REV, 'r1', 'c2', 'Utility-bill.pdf', { issueDate: '2026-11-10' }).reason, /Only the client uploads/);
});

test('every guided walk-through runs and ends as described', () => {
  for (const sc of SCENARIOS) {
    const s = newPortal();
    for (const step of sc.steps) { const r = runStep(s, step); assert.equal(r.ok !== false, !step.expectFail, `${sc.id}: ${step.caption} -> ${r.reason || r.message}`); }
  }
  const a = newPortal(); for (const st of SCENARIOS[1].steps) runStep(a, st); assert.equal(requestStatus(a.requests[0]).status, 'Complete');
  const b = newPortal(); for (const st of SCENARIOS[2].steps) runStep(b, st); assert.equal(requestStatus(b.requests[1]).status, 'Complete');
  const c = newPortal(); for (const st of SCENARIOS[4].steps) runStep(c, st); assert.deepEqual(c.archive, []);
});
