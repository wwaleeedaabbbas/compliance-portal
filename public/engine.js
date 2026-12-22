// Pixel AI Solutions: document and compliance portal demo engine.
// Fixed rules on invented data (Harbor Compliance Partners and three fictional clients). No server, accounts, storage or network.
// "Encrypted" and "classified" are simulated: the demo shows where those checks sit, it does not store or encrypt any file.

export const FIRM = 'Harbor Compliance Partners';
export const TODAY = '2026-12-01';              // a fixed sample date, so the demo always shows the same expiries
export const ALLOWED_EXT = ['pdf', 'png', 'jpg', 'jpeg', 'docx'];
export const MAX_MB = 10;
export const EXPIRY_WARNING_DAYS = 30;

const DAY = 86400000;
const toMs = (iso) => Date.parse(iso + 'T00:00:00Z');
export const daysUntil = (iso) => Math.round((toMs(iso) - toMs(TODAY)) / DAY);
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toMs(s)) && new Date(toMs(s)).toISOString().slice(0, 10) === s;
export const fmtDate = (iso) => new Date(toMs(iso)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// ---- roles
export const ROLES = {
  meridian: { type: 'client', clientId: 'meridian', name: 'Layla Haddad', label: 'Client: Meridian Trading' },
  oakridge: { type: 'client', clientId: 'oakridge', name: 'Tom Becker', label: 'Client: Oakridge Holdings' },
  reviewer: { type: 'reviewer', name: 'Sam (reviewer)', label: 'Reviewer' },
  admin: { type: 'admin', name: 'Priya (admin)', label: 'Compliance admin' },
};
const lc = (label) => label.toLowerCase().replace(/\bid\b/g, 'ID');
const isStaff = (role) => role.type === 'reviewer' || role.type === 'admin';

// ---- document types: how files are recognised, and how long they are kept
export const TYPES = {
  incorporation: { label: 'Certificate of incorporation', keys: ['incorporation', 'articles of'], years: 7 },
  address: { label: 'Proof of address', keys: ['utility', 'address', 'lease', 'council tax', 'bill'], years: 2 },
  id: { label: 'Director ID', keys: ['passport', 'director', 'national id', 'id-card', 'driving'], years: 5 },
  tax: { label: 'Tax registration', keys: ['tax', 'vat'], years: 6 },
  insurance: { label: 'Insurance certificate', keys: ['insurance', 'policy'], years: 7 },
  financials: { label: 'Financial statements', keys: ['financial', 'accounts', 'balance sheet'], years: 7 },
  bank: { label: 'Bank letter', keys: ['bank'], years: 5 },
  licence: { label: 'Business licence', keys: ['licence', 'license'], years: 6 },
};
export function classify(fileName) {
  const low = String(fileName).toLowerCase(); let best = null;
  for (const [type, t] of Object.entries(TYPES)) for (const k of t.keys) if (low.includes(k) && (!best || k.length > best.key.length)) best = { type, key: k };
  return best ? { type: best.type, why: `file name contains "${best.key}"` } : { type: null, why: 'no known document words in the file name' };
}

const V = (n, name, extra) => ({ n, name, sizeMb: 1.2, issueDate: null, expiryDate: null, by: 'client', when: 'Nov 14', status: 'accepted', reviewer: 'Sam (reviewer)', reason: '', flags: [], classified: null, encrypted: true, ...extra });
const I = (id, type, needs, versions = [], maxAgeDays = null) => ({ id, type, label: TYPES[type].label, needs, maxAgeDays, versions });

const SEED = () => ({
  requests: [
    { id: 'r1', clientId: 'meridian', title: 'Onboarding pack', client: 'Meridian Trading', contact: 'Layla Haddad', owner: 'Sam', due: '2026-12-12', legalHold: false,
      internalNotes: [{ text: 'Layla travels this week. Expect uploads in the evening.', who: 'Sam', when: 'Mon' }],
      items: [
        I('c1', 'incorporation', { issueDate: true }, [V(1, 'Meridian-certificate-of-incorporation.pdf', { issueDate: '2019-04-03', classified: { type: 'incorporation', why: 'file name contains "incorporation"' } })]),
        I('c2', 'address', { issueDate: true }, [], 90),
        I('c3', 'id', { expiryDate: true }, [V(1, 'Director-passport.pdf', { expiryDate: '2026-12-18', status: 'in_review', reviewer: '', when: 'Today 09:20', flags: ['Expires in 17 days'], classified: { type: 'id', why: 'file name contains "passport"' } })]),
      ] },
    { id: 'r2', clientId: 'oakridge', title: 'Annual filing pack', client: 'Oakridge Holdings', contact: 'Tom Becker', owner: 'Maya', due: '2026-12-05', legalHold: false, internalNotes: [],
      items: [
        I('o1', 'financials', { issueDate: true }, [V(1, 'Oakridge-FY2025-financial-statements.pdf', { issueDate: '2026-03-31', classified: { type: 'financials', why: 'file name contains "financial"' } })]),
        I('o2', 'tax', { expiryDate: true }, [V(1, 'Oakridge-tax-registration.pdf', { expiryDate: '2026-12-20', classified: { type: 'tax', why: 'file name contains "tax"' } })]),
        I('o3', 'insurance', { expiryDate: true }, [V(1, 'Oakridge-insurance-certificate.pdf', { expiryDate: '2026-11-20', classified: { type: 'insurance', why: 'file name contains "insurance"' } })]),
      ] },
    { id: 'r3', clientId: 'pinewood', title: 'Vendor due diligence', client: 'Pinewood Supply', contact: 'Ana Costa', owner: 'Sam', due: '2026-11-28', legalHold: true,
      internalNotes: [{ text: 'Legal hold in place while the contract dispute is open. Do not delete anything.', who: 'Priya (admin)', when: 'Last month' }],
      items: [
        I('p1', 'licence', { expiryDate: true }, [V(1, 'Pinewood-business-licence.pdf', { expiryDate: '2027-06-30', classified: { type: 'licence', why: 'file name contains "licence"' } })]),
        I('p2', 'bank', { issueDate: true }, [V(1, 'Pinewood-bank-letter.pdf', { status: 'in_review', reviewer: '', when: 'Yesterday', flags: ['Missing issue date'], classified: { type: 'bank', why: 'file name contains "bank"' } })]),
      ] },
  ],
  archive: [
    { id: 'x1', requestId: 'r1', name: 'Meridian-2019-onboarding-form.pdf', typeLabel: 'Onboarding form', retainUntil: '2024-09-01' },
    { id: 'x2', requestId: 'r3', name: 'Pinewood-2018-agreement.pdf', typeLabel: 'Agreement', retainUntil: '2023-03-01' },
  ],
  audit: [
    { requestId: 'r1', who: 'Layla Haddad', role: 'client', text: 'Uploaded Director-passport.pdf (Director ID, v1)', kind: 'upload', internal: false, t: 'Today 09:20' },
    { requestId: 'r3', who: 'Priya (admin)', role: 'admin', text: 'Placed a legal hold on Vendor due diligence', kind: 'retention', internal: true, t: 'Last month' },
  ],
  clock: 40, seq: 100,
});
export const newPortal = () => SEED();

const stamp = (s) => { s.clock += 1 + (s.seq % 2); return `Today ${10 + Math.floor(s.clock / 60)}:${String(s.clock % 60).padStart(2, '0')}`; };
const ok = (message, extra) => ({ ok: true, message, ...extra });
const no = (reason) => ({ ok: false, reason });
const req = (s, id) => s.requests.find((r) => r.id === id);
function log(s, requestId, role, text, kind = 'info', internal = false) { s.seq++; s.audit.unshift({ requestId, who: role.name, role: role.type, text, kind, internal, t: stamp(s) }); }

// ---- derived state
export const latest = (item) => item.versions.at(-1) || null;
export function itemState(item) {
  const v = latest(item); if (!v) return { status: 'missing', expiry: null };
  let expiry = null;
  if (v.expiryDate) { const d = daysUntil(v.expiryDate); expiry = { days: d, state: d < 0 ? 'expired' : d <= EXPIRY_WARNING_DAYS ? 'soon' : 'ok' }; }
  const status = v.status === 'accepted' && expiry?.state === 'expired' ? 'expired' : v.status;
  return { status, expiry };
}
export function requestStatus(r) {
  const st = r.items.map(itemState); const overdue = daysUntil(r.due) < 0;
  const counts = { accepted: 0, in_review: 0, missing: 0, rejected: 0, expired: 0 };
  st.forEach((x) => { counts[x.status]++; });
  const complete = counts.accepted === r.items.length;
  const status = complete ? 'Complete' : counts.missing || counts.rejected || counts.expired ? (overdue ? 'Overdue' : 'Action needed') : (overdue ? 'Overdue' : 'In review');
  return { status, counts, total: r.items.length, done: counts.accepted, overdue: overdue && !complete };
}
export function expiryBoard(s, role) {
  const out = [];
  for (const r of s.requests) { if (!canOpen(role, r)) continue;
    for (const it of r.items) { const v = latest(it); if (!v?.expiryDate || v.status === 'rejected') continue; const d = daysUntil(v.expiryDate); out.push({ requestId: r.id, request: r.title, client: r.client, item: it.label, expiry: v.expiryDate, days: d, state: d < 0 ? 'expired' : d <= EXPIRY_WARNING_DAYS ? 'soon' : 'ok' }); } }
  return out.sort((a, b) => a.days - b.days);
}

// ---- access
export function canOpen(role, request) { return isStaff(role) || (role.type === 'client' && role.clientId === request.clientId); }
export function open(s, role, requestId) {
  const r = req(s, requestId); if (!r) return no('That request does not exist.');
  if (!canOpen(role, r)) { log(s, requestId, role, `Blocked: ${role.name} tried to open the ${r.client} request`, 'blocked', true); return no('Access denied. You can only open your own requests. The attempt was recorded.'); }
  return { ok: true, data: view(s, role, requestId) };
}
export function view(s, role, requestId) {
  const r = JSON.parse(JSON.stringify(req(s, requestId))); const staff = isStaff(role);
  if (!staff) delete r.internalNotes;
  r.items = r.items.map((it) => ({ ...it, state: itemState(it) }));
  r.summary = requestStatus(req(s, requestId));
  r.audit = s.audit.filter((e) => (e.requestId === requestId || (staff && e.requestId === null)) && (staff || !e.internal));  // staff also see portal-wide events, such as a blocked delete
  r.archive = staff ? s.archive.filter((a) => a.requestId === requestId) : [];
  return r;
}
export function visibleRequests(s, role) { return s.requests.filter((r) => canOpen(role, r)).map((r) => ({ id: r.id, title: r.title, client: r.client, owner: r.owner, due: r.due, legalHold: r.legalHold, summary: requestStatus(r) })); }

// ---- actions
export function act(s, role, action, p = {}) {
  const r = p.requestId ? req(s, p.requestId) : null;
  if (p.requestId && !r) return no('That request does not exist.');
  if (r && !canOpen(role, r)) { open(s, role, r.id); return no('Access denied. You can only act on your own requests. The attempt was recorded.'); }
  const block = (what, who) => { log(s, r?.id ?? null, role, `Blocked: ${role.name} tried to ${what}`, 'blocked', true); return no(`${who} The attempt was recorded.`); };

  switch (action) {
    case 'upload': {
      if (role.type !== 'client') return block('upload a document for a client', 'Only the client uploads documents in this portal.');
      const item = r.items.find((x) => x.id === p.itemId); if (!item) return no('That checklist item does not exist.');
      const name = String(p.name || '').trim();
      if (!name || name.length > 60 || /[\\/:*?"<>|]/.test(name)) return no('Give a file name of up to 60 characters, without slashes or special characters.');
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!name.includes('.') || !ALLOWED_EXT.includes(ext)) { log(s, r.id, role, `File check failed: ${name} (type not allowed)`, 'blocked', false); return no(`File check failed: .${ext} is not an allowed type. Allowed: ${ALLOWED_EXT.join(', ')}.`); }
      const mb = Number(p.sizeMb ?? 1); if (!Number.isFinite(mb) || mb <= 0) return no('Enter the file size in MB.');
      if (mb > MAX_MB) { log(s, r.id, role, `File check failed: ${name} is ${mb} MB (limit ${MAX_MB} MB)`, 'blocked', false); return no(`File check failed: ${mb} MB is over the ${MAX_MB} MB limit.`); }
      const issue = String(p.issueDate || '').trim(), expiry = String(p.expiryDate || '').trim();
      if (issue && !validDate(issue)) return no('Issue date must be a real date, as YYYY-MM-DD.');
      if (expiry && !validDate(expiry)) return no('Expiry date must be a real date, as YYYY-MM-DD.');
      if (issue && daysUntil(issue) > 0) return no('The issue date cannot be in the future.');
      if (issue && expiry && toMs(expiry) <= toMs(issue)) return no('The expiry date must be after the issue date.');
      const c = Object.hasOwn(TYPES, p.readType ?? '') ? { type: p.readType, why: 'read from the document text' } : classify(name), flags = [];
      if (c.type && c.type !== item.type) flags.push(`Looks like a ${lc(TYPES[c.type].label)}, but this item expects a ${lc(item.label)}`);
      if (!c.type) flags.push('Could not recognise the document type from the file name');
      if (item.needs.issueDate && !issue) flags.push('Missing issue date');
      if (item.needs.expiryDate && !expiry) flags.push('Missing expiry date');
      if (issue && item.maxAgeDays && -daysUntil(issue) > item.maxAgeDays) flags.push(`Older than ${item.maxAgeDays} days`);
      if (expiry) { const d = daysUntil(expiry); if (d < 0) flags.push('Already expired'); else if (d <= EXPIRY_WARNING_DAYS) flags.push(`Expires in ${d} day${d === 1 ? '' : 's'}`); }
      const prev = latest(item);
      if (prev && prev.status !== 'accepted') prev.status = 'superseded'; else if (prev) prev.status = 'replaced';
      const n = (prev?.n || 0) + 1;
      item.versions.push({ n, name, sizeMb: mb, issueDate: issue || null, expiryDate: expiry || null, by: 'client', when: stamp(s), status: 'in_review', reviewer: '', reason: '', flags, classified: { type: c.type, why: c.why }, encrypted: true });
      log(s, r.id, role, `Uploaded ${name} (${item.label}, v${n})${flags.length ? ` with ${flags.length} flag${flags.length > 1 ? 's' : ''} for review` : ''}`, 'upload', false);
      return ok(`${name} received as version ${n}. File checked and stored encrypted (sample). ${flags.length ? 'Flagged for the reviewer: ' + flags.join('; ') + '.' : 'No flags.'}`, { flags, version: n });
    }
    case 'review': {
      if (!isStaff(role)) return block('review a document', 'Only a reviewer can accept or reject documents.');
      const item = r.items.find((x) => x.id === p.itemId); const v = item && latest(item); if (!v) return no('There is no uploaded document to review.');
      if (v.status !== 'in_review') return no('That document has already been decided.');
      if (p.decision === 'accept') {
        if (v.expiryDate && daysUntil(v.expiryDate) < 0) return no('This document has already expired and cannot be accepted. Ask the client for a current one.');
        v.status = 'accepted'; v.reviewer = role.name;
        log(s, r.id, role, `Accepted ${v.name} (${item.label}, v${v.n})${v.flags.length ? ` with flags: ${v.flags.join('; ')}` : ''}`, 'review', false); return ok(`Accepted ${item.label}.`);
      }
      if (p.decision === 'reject') {
        const reason = String(p.reason || '').trim(); if (reason.length < 3) return no('Give the client a short reason for rejecting.');
        v.status = 'rejected'; v.reviewer = role.name; v.reason = reason.slice(0, 200);
        log(s, r.id, role, `Rejected ${v.name} (${item.label}, v${v.n}): ${v.reason}`, 'review', false); return ok(`Rejected ${item.label}. The client will see the reason.`);
      }
      return no('Choose accept or reject.');
    }
    case 'remind': {
      if (!isStaff(role)) return block('send a reminder', 'Only a reviewer can send reminders.');
      const todo = r.items.filter((it) => ['missing', 'rejected', 'expired'].includes(itemState(it).status)); if (!todo.length) return no('Nothing is outstanding on this request.');
      log(s, r.id, role, `Reminder sent to ${r.contact} (sample email): ${todo.map((t) => t.label).join(', ')}`, 'reminder', false);
      return ok(`Reminder sent to ${r.contact} for ${todo.length} item${todo.length > 1 ? 's' : ''} (sample, no email was sent).`);
    }
    case 'note': {
      if (!isStaff(role)) return block('add an internal note', 'Internal notes are for the team only.');
      const text = String(p.text || '').trim(); if (!text) return no('Write a note first.'); if (text.length > 300) return no('Notes can be up to 300 characters.');
      r.internalNotes.unshift({ text, who: role.name, when: stamp(s) }); log(s, r.id, role, 'Added an internal note (not visible to the client)', 'info', true); return ok('Internal note saved. The client cannot see it.');
    }
    case 'hold': {
      if (role.type !== 'admin') return block('change a legal hold', 'Only a compliance admin can place or lift a legal hold.');
      r.legalHold = !r.legalHold; log(s, r.id, role, `${r.legalHold ? 'Placed' : 'Lifted'} a legal hold on ${r.title}`, 'retention', true);
      return ok(r.legalHold ? 'Legal hold placed. Nothing on this request can be deleted.' : 'Legal hold lifted. Retention rules apply again.');
    }
    case 'purge': {
      if (role.type !== 'admin') return block('delete documents under the retention rules', 'Only a compliance admin can delete documents.');
      const { eligible, held } = retentionCheck(s); if (!eligible.length) return no(held.length ? `Nothing can be deleted: ${held.length} document${held.length > 1 ? 's are' : ' is'} on legal hold.` : 'Nothing has passed its retention date.');
      for (const a of eligible) { s.archive = s.archive.filter((x) => x.id !== a.id); log(s, a.requestId, role, `Deleted ${a.name} under the retention rule (kept until ${fmtDate(a.retainUntil)}). Only this record of the deletion remains.`, 'retention', true); }
      return ok(`Deleted ${eligible.length} document${eligible.length > 1 ? 's' : ''} past retention. ${held.length ? held.length + ' kept because of a legal hold.' : ''}`.trim(), { deleted: eligible.length });
    }
    default: return no('Unknown action.');
  }
}
export function retentionCheck(s) {
  const eligible = [], held = [];
  for (const a of s.archive) { if (daysUntil(a.retainUntil) >= 0) continue; (req(s, a.requestId)?.legalHold ? held : eligible).push({ ...a, request: req(s, a.requestId)?.client }); }
  return { eligible, held };
}

// ---- guided walk-throughs: every step runs through the same rules as a click
export const SCENARIOS = [
  { id: 'upload', title: 'A client uploads documents', blurb: 'File checks, classification and flags.', steps: [
    { as: 'meridian', select: 'r1', tab: 'checklist', caption: 'Layla opens her request: a checklist with an owner, a due date and what is still missing.' },
    { as: 'meridian', select: 'r1', tab: 'checklist', action: 'upload', payload: { requestId: 'r1', itemId: 'c2', name: 'Setup-bill.exe', sizeMb: 1 }, expectFail: true, caption: 'She tries a file type the portal does not accept. The file check stops it.' },
    { as: 'meridian', select: 'r1', tab: 'checklist', action: 'upload', payload: { requestId: 'r1', itemId: 'c2', name: 'Utility-bill-Nov.pdf', sizeMb: 1.2, issueDate: '2026-11-10' }, caption: 'A utility bill passes. It is recognised as a proof of address and stored encrypted (sample).' },
    { as: 'meridian', select: 'r1', tab: 'checklist', action: 'upload', payload: { requestId: 'r1', itemId: 'c3', name: 'Bank-statement-Nov.pdf', sizeMb: 0.9, issueDate: '2026-11-12', expiryDate: '2031-05-01' }, caption: 'A replacement for the director ID is uploaded as version 2. It looks like a bank document, so it is flagged for the reviewer.' },
  ] },
  { id: 'review', title: 'Review and decide', blurb: 'Accept, reject with a reason, re-upload.', steps: [
    { as: 'meridian', select: 'r1', tab: 'checklist', action: 'upload', payload: { requestId: 'r1', itemId: 'c2', name: 'Utility-bill-Nov.pdf', sizeMb: 1.2, issueDate: '2026-11-10' }, caption: 'Layla uploads a proof of address.' },
    { as: 'reviewer', select: 'r1', tab: 'checklist', action: 'review', payload: { requestId: 'r1', itemId: 'c2', decision: 'accept' }, caption: 'Sam, the reviewer, accepts it. The decision and who made it are recorded.' },
    { as: 'reviewer', select: 'r1', tab: 'checklist', action: 'review', payload: { requestId: 'r1', itemId: 'c3', decision: 'reject', reason: 'Passport expires within 30 days. Please upload one with longer validity.' }, caption: 'The director ID expires on 18 Dec. Sam rejects it and tells the client why.' },
    { as: 'meridian', select: 'r1', tab: 'checklist', action: 'upload', payload: { requestId: 'r1', itemId: 'c3', name: 'Director-passport-new.pdf', sizeMb: 1.4, expiryDate: '2031-09-30' }, caption: 'Layla uploads a new passport. The old one stays as version 1 in the history.' },
    { as: 'reviewer', select: 'r1', tab: 'checklist', action: 'review', payload: { requestId: 'r1', itemId: 'c3', decision: 'accept' }, caption: 'Sam accepts version 2. Every item is accepted, so the request is complete.' },
  ] },
  { id: 'expiry', title: 'Expiry and reminders', blurb: 'Which file expires next? Chase what is missing.', steps: [
    { as: 'reviewer', select: 'r2', tab: 'checklist', caption: 'The expiry board answers "which file expires next?" Oakridge\'s insurance has already expired.' },
    { as: 'reviewer', select: 'r2', tab: 'activity', action: 'remind', payload: { requestId: 'r2' }, caption: 'Sam sends a reminder for the expired item. No more chasing by email.' },
    { as: 'oakridge', select: 'r2', tab: 'checklist', action: 'upload', payload: { requestId: 'r2', itemId: 'o3', name: 'Insurance-certificate-2027.pdf', sizeMb: 0.8, issueDate: '2026-11-28', expiryDate: '2027-11-30' }, caption: 'Tom uploads the renewed certificate as version 2.' },
    { as: 'reviewer', select: 'r2', tab: 'checklist', action: 'review', payload: { requestId: 'r2', itemId: 'o3', decision: 'accept' }, caption: 'Accepted. The request is complete, with the tax registration still flagged to renew by 20 Dec.' },
  ] },
  { id: 'access', title: 'Permissions in action', blurb: 'Each role sees and does only what it should.', steps: [
    { as: 'meridian', select: 'r1', tab: 'checklist', open: 'r2', expectFail: true, caption: 'A Meridian user tries to open Oakridge\'s request. Access is denied.' },
    { as: 'meridian', select: 'r1', tab: 'checklist', action: 'review', payload: { requestId: 'r1', itemId: 'c3', decision: 'accept' }, expectFail: true, caption: 'A client tries to accept their own document. Only a reviewer can.' },
    { as: 'reviewer', select: 'r1', tab: 'checklist', action: 'purge', payload: {}, expectFail: true, caption: 'Even a reviewer cannot delete documents. That is for a compliance admin.' },
    { as: 'admin', select: 'r1', tab: 'activity', caption: 'The admin sees every blocked attempt in the activity record. The client never does.' },
  ] },
  { id: 'retention', title: 'Retention and legal hold', blurb: 'Delete what is due. Keep what is on hold.', steps: [
    { as: 'admin', select: 'r1', tab: 'retention', caption: 'The retention rules say how long each document type is kept. Two archived documents are past their date.' },
    { as: 'admin', select: 'r1', tab: 'retention', action: 'purge', payload: {}, caption: 'The admin deletes what is due. The Pinewood file is on legal hold, so it stays.' },
    { as: 'admin', select: 'r3', tab: 'retention', action: 'hold', payload: { requestId: 'r3' }, caption: 'The dispute ends and the admin lifts the hold. Retention rules apply again.' },
    { as: 'admin', select: 'r3', tab: 'retention', action: 'purge', payload: {}, caption: 'Now the second document can be deleted. Only a record of each deletion remains in the activity log.' },
  ] },
];
export function runStep(s, step) {
  const role = ROLES[step.as];
  if (step.open) return open(s, role, step.open);
  if (!step.action) return ok('');
  return act(s, role, step.action, step.payload || {});
}
