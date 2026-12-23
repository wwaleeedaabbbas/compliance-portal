import { FIRM, TODAY, ROLES, TYPES, SCENARIOS, ALLOWED_EXT, MAX_MB, newPortal, view, visibleRequests, act, open, expiryBoard, retentionCheck, fmtDate, runStep } from './engine.js';
import { aiStatus, aiCall } from './ai-client.js';
import { checkedReading } from './ai-rules.js';
import { readFileText } from './read-file.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

// tiny DOM builder: text always goes in as text, never as HTML
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); }
  return e;
};

const COLOURS = [['#c62828', '#fdecec', 'Red'], ['#1f5fbf', '#e8f0fc', 'Blue'], ['#1f7a5a', '#e5f4ee', 'Green']];
let S = newPortal(), who = 'meridian', sel = 'r1', tab = 'checklist', toast = null, accent = 0, upItem = null, rejecting = null, showVers = {}, filter = 'all';
let token = 0, drafts = {}, focusKey = null;
const role = () => ROLES[who];

// ---- left column
function renderControls() {
  $('roles').replaceChildren(...Object.entries(ROLES).map(([id, r]) => h('button', { type: 'button', class: 'pxd-role', 'aria-pressed': String(who === id), onclick: () => { stopWalk(); who = id; tab = 'checklist'; toast = null; upItem = rejecting = null; render(); } },
    h('strong', null, r.label), h('span', null, { client: 'Uploads for their own requests only', reviewer: 'Reviews and decides', admin: 'Retention, holds and the full audit' }[r.type]))));
  $('role-note').textContent = { client: 'A client sees only their own requests, and never internal notes.', reviewer: 'A reviewer sees every request and decides on documents. They cannot delete anything.', admin: 'The admin can also set legal holds and delete documents past retention.' }[role().type];
  $('swatches').replaceChildren(...COLOURS.map(([c, , name], i) => h('button', { type: 'button', class: 'pxd-sw', style: `background:${c}`, 'aria-label': name + ' brand colour', 'aria-pressed': String(accent === i), onclick: () => { accent = i; render(); } })));
  $('scenarios').replaceChildren(...SCENARIOS.map((sc) => h('button', { type: 'button', class: 'pxd-record', onclick: () => walk(sc) }, h('strong', null, sc.title), h('span', null, sc.blurb))));
}

// ---- helpers
function field(key, props) {
  const el = h('input', { ...props, 'data-key': key, oninput: (e) => { drafts[key] = e.target.value; focusKey = key; }, onfocus: () => { focusKey = key; }, onblur: () => { if (focusKey === key) focusKey = null; } });
  el.value = drafts[key] ?? ''; return el;
}
function doAct(action, payload, after) {
  const r = act(S, role(), action, { requestId: sel, ...payload }); toast = { ok: r.ok, text: r.ok ? r.message : r.reason }; if (r.ok) after?.(); render(); return r;
}
let AI = { live: false }, readings = {};
async function readDocument(it, file) {
  if (!file) return; const k = (n) => `up:${it.id}:${n}`, state = S;
  Object.assign(drafts, { [k('name')]: file.name.replace(/[\\/:*?"<>|]/g, '-').slice(-60), [k('size')]: (Math.max(file.size, 104858) / 1048576).toFixed(1), [k('issue')]: '', [k('expiry')]: '' });
  readings[it.id] = { busy: true }; render();
  let out = { note: AI.live ? 'The AI could not read this file. Fill the dates in yourself.' : 'AI is off, so fill the dates in yourself.' };
  if (AI.live && /\.(pdf|docx)$/i.test(file.name)) {
    try {
      const text = (await readFileText(file)).slice(0, 6000); const r = await aiCall({ task: 'read', text, types: Object.entries(TYPES).map(([id, t]) => ({ id, label: t.label })) });
      const x = checkedReading(r.result, text, Object.keys(TYPES)); out = { ...x, by: r.provider };
      if (S === state) { drafts[k('issue')] = x.issue?.value || ''; drafts[k('expiry')] = x.expiry?.value || ''; }
    } catch { /* keep the note */ }
  } else if (AI.live) out = { note: 'The AI reads PDF and Word files. Fill the dates in yourself for images.' };
  if (S === state) readings[it.id] = out; render();
}
function readingNote(it) {
  const x = readings[it.id]; if (!x) return null;
  if (x.busy) return h('p', { class: 'cp-hint wide', role: 'status' }, 'Reading the document…');
  if (x.note) return h('p', { class: 'cp-hint wide' }, x.note);
  return h('p', { class: 'cp-hint wide', role: 'status' }, `${x.by} read this as: ${x.type ? TYPES[x.type].label : 'unknown type'}. ${x.issue ? `Issue date from “${x.issue.evidence}”. ` : ''}${x.expiry ? `Expiry date from “${x.expiry.evidence}”. ` : ''}Check before uploading.`);
}
const chip = (cls, text) => h('span', { class: 'cp-chip ' + cls }, text);
const STATUS = { missing: ['bad', 'Missing'], in_review: ['warn', 'In review'], accepted: ['ok', 'Accepted'], rejected: ['bad', 'Rejected'], expired: ['bad', 'Expired'] };
const SUMMARY_CLS = { Complete: 'ok', 'In review': 'warn', 'Action needed': 'bad', Overdue: 'bad' };
const expiryText = (e) => (e.state === 'expired' ? `Expired ${-e.days} day${e.days === -1 ? '' : 's'} ago` : e.state === 'soon' ? `Expires in ${e.days} day${e.days === 1 ? '' : 's'}` : `Valid for ${e.days} days`);

function sampleFor(item) {
  const presets = { c2: ['Utility-bill-Nov.pdf', '1.2', '2026-11-10', ''], c3: ['Director-passport-new.pdf', '1.4', '', '2031-09-30'], o3: ['Insurance-certificate-2027.pdf', '0.8', '2026-11-28', '2027-11-30'] };
  if (presets[item.id]) return presets[item.id];
  return [`${TYPES[item.type].label.replace(/\s+/g, '-')}-2026.pdf`, '1.0', item.needs.issueDate ? '2026-11-20' : '', item.needs.expiryDate ? '2030-01-01' : ''];
}

// ---- render
function render() {
  const r0 = role(); const vis = visibleRequests(S, r0); if (!vis.some((v) => v.id === sel)) sel = vis[0].id;
  const r = view(S, r0, sel); const board = expiryBoard(S, r0).slice(0, 4); const staff = r0.type !== 'client';
  const portal = $('portal'); portal.style.setProperty('--accent', COLOURS[accent][0]); portal.style.setProperty('--accent-soft', COLOURS[accent][1]);
  const tabs = [['checklist', 'Checklist'], ['activity', 'Activity']]; if (staff) tabs.push(['notes', 'Internal notes']); if (r0.type === 'admin') tabs.push(['retention', 'Retention']);
  if (!tabs.some(([k]) => k === tab)) tab = 'checklist';
  portal.replaceChildren(...[
    h('div', { class: 'cp-top' }, h('div', { class: 'cp-logo', 'aria-hidden': 'true' }, 'H'), h('div', { class: 'cp-brand' }, h('strong', null, FIRM), h('span', null, 'Document portal')),
      h('span', { style: 'font-size:12px;font-weight:600;padding:3px 9px;border-radius:99px;border:1px solid currentColor' }, AI.live ? `AI on · ${AI.label}` : 'AI off · built-in rules'),
      h('div', { class: 'cp-user' }, r0.name, h('br'), `${r0.type === 'client' ? 'Client' : r0.type === 'admin' ? 'Compliance admin' : 'Reviewer'} · sample date ${fmtDate(TODAY)}`)),
    h('div', { class: 'cp-section' }, h('h2', null, 'Which file expires next?'),
      board.length ? h('div', { class: 'cp-board' }, board.map((b) => h('button', { type: 'button', class: 'cp-exp', onclick: () => { if (vis.some((v) => v.id === b.requestId)) { sel = b.requestId; tab = 'checklist'; toast = null; render(); } } },
        h('span', { class: 'grow' }, h('strong', null, b.item), h('small', null, `${b.client} · ${fmtDate(b.expiry)}`)), chip(b.state === 'expired' ? 'bad' : b.state === 'soon' ? 'warn' : 'plain', expiryText(b))))) : h('p', { class: 'cp-empty' }, 'No expiry dates yet.')),
    h('div', { class: 'cp-reqs', role: 'list', 'aria-label': 'Requests' }, vis.map((v) => h('button', { type: 'button', class: 'cp-req', role: 'listitem', 'aria-pressed': String(sel === v.id), onclick: () => { sel = v.id; tab = 'checklist'; toast = null; upItem = rejecting = null; render(); } },
      h('strong', null, `${v.title}: ${v.client}`), h('small', null, `Owner ${v.owner} · due ${fmtDate(v.due)}`),
      h('div', { class: 'cp-bar', 'aria-hidden': 'true' }, h('i', { style: `width:${(v.summary.done / v.summary.total) * 100}%` })),
      h('small', null, `${v.summary.done} of ${v.summary.total} accepted`), ' ', chip(SUMMARY_CLS[v.summary.status], v.summary.status), staff && v.legalHold ? [' ', chip('plain', 'Legal hold')] : null))),
    h('div', { class: 'cp-detail' },
      h('div', { class: 'cp-dhead' }, h('div', { style: 'flex:1 1 240px' }, h('h2', null, `${r.title}: ${r.client}`), h('p', null, `Owner ${r.owner} · due ${fmtDate(r.due)} · ${r.summary.status}`)),
        staff ? h('button', { type: 'button', class: 'cp-btn ghost', onclick: () => doAct('remind') }, 'Send a reminder') : null),
      h('div', { class: 'cp-tabs', role: 'tablist' }, tabs.map(([k, label]) => h('button', { type: 'button', class: 'cp-tab', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; toast = null; render(); } }, label))),
      toast ? h('div', { class: 'cp-toast ' + (toast.ok ? 'ok' : 'bad'), role: 'status' }, toast.text) : null,
      h('div', { class: 'cp-body', role: 'tabpanel' }, panel(r, r0, staff))),
  ].filter(Boolean));
  renderControls();
  if (focusKey) { const el = document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`); if (el) { el.focus(); const n = el.value.length; el.setSelectionRange?.(n, n); } }
}

function panel(r, r0, staff) {
  if (tab === 'checklist') return [
    r.items.map((it) => itemCard(r, it, r0, staff)),
    !staff ? h('p', { class: 'cp-hint' }, `Files are checked on upload. Allowed: ${ALLOWED_EXT.join(', ')}, up to ${MAX_MB} MB. Try a file called "setup.exe" to see the check.`) : null,
  ];
  if (tab === 'activity') {
    const kinds = [['all', 'All'], ['upload', 'Uploads'], ['review', 'Reviews'], ['reminder', 'Reminders'], ...(staff ? [['blocked', 'Blocked'], ['retention', 'Retention']] : [['blocked', 'File checks']])];
    const list = r.audit.filter((e) => filter === 'all' || e.kind === filter);
    return [h('div', { class: 'cp-actions', style: 'margin:0 0 8px' }, kinds.map(([k, l]) => h('button', { type: 'button', class: 'cp-btn ' + (filter === k ? '' : 'ghost'), onclick: () => { filter = k; render(); } }, l))),
      list.length ? h('ul', { class: 'cp-log' }, list.map((e) => h('li', null, h('time', null, e.t), h('span', { class: e.kind }, h('strong', null, e.who + ': '), e.text, e.internal ? h('span', { class: 'cp-tag' }, 'Staff only') : null)))) : h('p', { class: 'cp-empty' }, 'Nothing here yet.'),
      h('p', { class: 'cp-hint' }, 'Every upload, decision, reminder, blocked attempt and deletion is recorded.')];
  }
  if (tab === 'notes') return [
    r.internalNotes.length ? r.internalNotes.map((n) => h('div', { class: 'cp-row' }, h('div', { class: 'grow' }, h('strong', null, n.text), h('small', null, `${n.who} · ${n.when}`)), chip('plain', 'Staff only'))) : h('p', { class: 'cp-empty' }, 'No notes yet.'),
    h('div', { class: 'cp-form-inline' }, field('note', { type: 'text', placeholder: 'Add an internal note', maxlength: 300, 'aria-label': 'Internal note' }), h('button', { type: 'button', class: 'cp-btn', onclick: () => { const v = (drafts.note || '').trim(); const res = act(S, role(), 'note', { requestId: sel, text: v }); toast = { ok: res.ok, text: res.ok ? res.message : res.reason }; if (res.ok) drafts.note = ''; render(); } }, 'Save note')),
    h('p', { class: 'cp-hint' }, 'Clients never see this tab or these notes.'),
  ];
  if (tab === 'retention') {
    const rc = retentionCheck(S); const mine = r.archive;
    return [
      h('div', { class: 'cp-card', style: 'margin-top:0' }, h('h3', null, 'Retention rules'), h('table', { class: 'cp-table' }, h('thead', null, h('tr', null, ['Document type', 'Kept for'].map((c) => h('th', null, c)))), h('tbody', null, Object.values(TYPES).map((t) => h('tr', null, h('td', null, t.label), h('td', null, `${t.years} years`)))))),
      h('div', { class: 'cp-card' }, h('h3', null, 'Archived documents'), mine.length ? mine.map((a) => { const held = r.legalHold; const due = a.retainUntil < TODAY; return h('div', { class: 'cp-row' }, h('div', { class: 'grow' }, h('strong', null, a.name), h('small', null, `${a.typeLabel} · keep until ${fmtDate(a.retainUntil)}`)), held ? chip('warn', 'On legal hold') : due ? chip('bad', 'Past retention') : chip('plain', 'Keep')); }) : h('p', { class: 'cp-empty' }, 'No archived documents on this request.'),
        h('div', { class: 'cp-actions' }, h('button', { type: 'button', class: 'cp-btn', onclick: () => doAct('purge') }, `Delete documents past retention (${rc.eligible.length} across all requests)`),
          h('button', { type: 'button', class: 'cp-btn ghost', onclick: () => doAct('hold') }, r.legalHold ? 'Lift the legal hold' : 'Place a legal hold')),
        h('p', { class: 'cp-hint' }, r.legalHold ? 'A legal hold is on: nothing on this request can be deleted.' : 'Without a hold, documents are deleted once their retention date passes. Only a record of each deletion is kept.')),
    ];
  }
  return null;
}

function itemCard(r, it, r0, staff) {
  const st = it.state, v = it.versions.at(-1); const [cls, text] = STATUS[st.status];
  const decide = staff && v && v.status === 'in_review'; const mine = !staff;
  return h('div', { class: 'cp-item', 'data-item': it.id },
    h('div', { class: 'cp-item-head' }, h('strong', null, it.label), chip(cls, text), st.expiry ? chip(st.expiry.state === 'expired' ? 'bad' : st.expiry.state === 'soon' ? 'warn' : 'plain', expiryText(st.expiry)) : null),
    v ? h('p', { class: 'cp-file' }, `${v.name} · version ${v.n} · ${v.sizeMb} MB · uploaded ${v.when}`, v.classified?.type ? ` · recognised as ${TYPES[v.classified.type].label}` : '') : h('p', { class: 'cp-file' }, `Nothing uploaded yet.${it.needs.expiryDate ? ' Needs an expiry date.' : ''}${it.needs.issueDate ? ' Needs an issue date.' : ''}`),
    v && v.flags.length ? h('ul', { class: 'cp-flags', 'aria-label': 'Flags for review' }, v.flags.map((f) => h('li', null, 'Flag: ' + f))) : null,
    v && v.status === 'rejected' ? h('p', { class: 'cp-reason' }, `Rejected by ${v.reviewer}: ${v.reason}`) : null,
    h('div', { class: 'cp-actions' },
      mine ? h('button', { type: 'button', class: 'cp-btn' + (v ? ' ghost' : ''), onclick: () => { upItem = upItem === it.id ? null : it.id; render(); } }, v ? 'Upload a new version' : 'Upload') : null,
      decide ? [h('button', { type: 'button', class: 'cp-btn', onclick: () => doAct('review', { itemId: it.id, decision: 'accept' }) }, 'Accept'),
        h('button', { type: 'button', class: 'cp-btn ghost', onclick: () => { rejecting = rejecting === it.id ? null : it.id; render(); } }, 'Reject')] : null,
      it.versions.length > 1 || (v && staff) ? h('button', { type: 'button', class: 'cp-btn ghost', onclick: () => { showVers[it.id] = !showVers[it.id]; render(); } }, showVers[it.id] ? 'Hide version history' : `Version history (${it.versions.length})`) : null),
    rejecting === it.id ? h('div', { class: 'cp-reject' }, field('reject', { type: 'text', placeholder: 'Reason for rejecting (the client will see it)', maxlength: 200, 'aria-label': 'Reason for rejecting' }),
      h('button', { type: 'button', class: 'cp-btn', onclick: () => doAct('review', { itemId: it.id, decision: 'reject', reason: (drafts.reject || '').trim() }, () => { rejecting = null; drafts.reject = ''; }) }, 'Reject')) : null,
    upItem === it.id ? uploadForm(it) : null,
    showVers[it.id] ? h('div', { class: 'cp-vers' }, [...it.versions].reverse().map((x) => h('div', null, h('strong', null, `Version ${x.n}: ${x.name}`), ' ', chip({ accepted: 'ok', in_review: 'warn', rejected: 'bad' }[x.status] || 'plain', { accepted: 'Accepted', in_review: 'In review', rejected: 'Rejected', replaced: 'Replaced', superseded: 'Superseded' }[x.status]),
      h('small', null, `Uploaded ${x.when} · ${x.sizeMb} MB · encrypted (sample)${x.issueDate ? ' · issued ' + fmtDate(x.issueDate) : ''}${x.expiryDate ? ' · expires ' + fmtDate(x.expiryDate) : ''}`),
      h('small', null, x.classified ? `Recognised as: ${x.classified.type ? TYPES[x.classified.type].label : 'unknown'} (${x.classified.why})` : null),
      x.status !== 'in_review' && x.reviewer ? h('small', null, `Decided by ${x.reviewer}${x.reason ? ': ' + x.reason : ''}`) : null,
      h('small', null, `Kept for ${TYPES[it.type].years} years under the ${TYPES[it.type].label.toLowerCase()} rule`)))) : null);
}

function uploadForm(it) {
  const k = (n) => `up:${it.id}:${n}`; const [name, size, issue, expiry] = sampleFor(it);
  const fill = () => { delete readings[it.id]; drafts[k('name')] = name; drafts[k('size')] = size; drafts[k('issue')] = issue; drafts[k('expiry')] = expiry; render(); };
  const lab = (text, input) => h('div', null, h('label', null, text), input);
  return h('div', { class: 'cp-form' },
    h('div', { class: 'wide' }, h('label', null, 'Choose a real PDF or Word file (read in your browser)'), h('input', { type: 'file', accept: '.pdf,.docx,.png,.jpg,.jpeg', 'aria-label': 'Choose a file', onchange: (e) => readDocument(it, e.target.files[0]) })),
    readingNote(it),
    h('div', { class: 'wide' }, h('label', null, 'File name'), field(k('name'), { type: 'text', maxlength: 70, placeholder: `e.g. ${name}`, 'aria-label': 'File name' })),
    lab('Size (MB)', field(k('size'), { type: 'text', inputmode: 'decimal', placeholder: '1.2', 'aria-label': 'File size in MB' })),
    lab(`Issue date${it.needs.issueDate ? ' (needed)' : ''}`, field(k('issue'), { type: 'date', 'aria-label': 'Issue date' })),
    lab(`Expiry date${it.needs.expiryDate ? ' (needed)' : ''}`, field(k('expiry'), { type: 'date', 'aria-label': 'Expiry date' })),
    h('div', { class: 'wide cp-actions', style: 'margin:0' },
      h('button', { type: 'button', class: 'cp-btn', onclick: () => doAct('upload', { itemId: it.id, name: drafts[k('name')], sizeMb: drafts[k('size')] || 1, issueDate: drafts[k('issue')], expiryDate: drafts[k('expiry')], readType: readings[it.id]?.type }, () => { delete readings[it.id]; for (const n of ['name', 'size', 'issue', 'expiry']) delete drafts[k(n)]; upItem = null; }) }, 'Upload (sample)'),
      h('button', { type: 'button', class: 'cp-btn ghost', onclick: fill }, 'Use a sample file')),
    h('p', { class: 'cp-hint wide', style: 'margin:0' }, AI.live ? 'The file is not stored or uploaded; only its text is sent to the AI. The portal checks' : 'Sample upload: no real file is sent. The portal checks the type, size and dates, recognises the document, and flags anything for the reviewer.'));
}

// ---- guided walk-throughs: each step runs through the same rules as a click
function stopWalk() { token++; $('caption').hidden = true; }
async function walk(sc) {
  token++; const my = token; S = newPortal(); readings = {}; drafts = {}; toast = null; upItem = rejecting = null; showVers = {}; filter = 'all';
  for (let i = 0; i < sc.steps.length; i++) {
    const st = sc.steps[i]; who = st.as; sel = st.select || sel; tab = st.tab || tab; toast = null; filter = 'all';
    // the form the step uses is open and filled in, as it would be for a person
    const p = st.payload || {}; drafts = {}; upItem = st.action === 'upload' ? p.itemId : null; rejecting = p.decision === 'reject' ? p.itemId : null;
    if (upItem) Object.assign(drafts, { [`up:${upItem}:size`]: String(p.sizeMb), [`up:${upItem}:issue`]: p.issueDate || '', [`up:${upItem}:expiry`]: p.expiryDate || '' });
    const cap = $('caption'); cap.hidden = false; cap.replaceChildren(h('small', null, `${sc.title} · step ${i + 1} of ${sc.steps.length}`), st.caption);
    render(); await PXT.lead(st); if (my !== token) return;
    const res = runStep(S, st); drafts = {}; upItem = rejecting = null; if (st.action || st.open) toast = { ok: res.ok, text: res.ok ? res.message : res.reason };
    render(); await PXT.hold(); if (my !== token) return;
  }
  const cap = $('caption'); cap.replaceChildren(h('small', null, 'Walk-through finished'), 'Now try it yourself: upload a file, switch roles, or open the retention tab as the admin.'); render();
}

$('reset').addEventListener('click', () => { stopWalk(); S = newPortal(); who = 'meridian'; sel = 'r1'; tab = 'checklist'; toast = null; upItem = rejecting = null; showVers = {}; drafts = {}; filter = 'all'; readings = {}; render(); });
render();
aiStatus().then((s) => { AI = s; render(); });
addEventListener('pxt:stop', stopWalk);
