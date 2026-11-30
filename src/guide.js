// On-screen pointer the copilot uses to show where something is: it moves to a tab, opens it,
// scrolls to a card and a row inside it, and highlights them. It only reads and clicks the
// navigation; it never saves anything.
import { Chart as ChartJS } from 'chart.js';
import { speak, hush } from './voice.js';

const TAB_LABEL = { brief: 'Brief', overview: 'Overview', campaigns: 'Campaigns', diagnose: 'Diagnose', decide: 'Decide', manage: 'Manage', data: 'Data' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9₹%]+/g, ' ').trim();
let run = 0; let ptr = null; let hideTimer = null; let lit = [];

function pointer() {
  if (ptr && document.body.contains(ptr)) return ptr;
  ptr = document.createElement('div'); ptr.className = 'guide-ptr'; ptr.setAttribute('aria-hidden', 'true');
  ptr.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-3 7z" /></svg><span>Agentic Copilot</span>';
  const chat = document.querySelector('.copilot')?.getBoundingClientRect();
  ptr.style.transform = `translate(${chat ? chat.left + 40 : window.innerWidth - 80}px, ${chat ? chat.top + 120 : 120}px)`;
  document.body.appendChild(ptr); return ptr;
}
async function moveTo(el, where = 'head') {
  const p = pointer(); const r = el.getBoundingClientRect();
  const x = Math.max(8, Math.min(window.innerWidth - 30, where === 'center' ? r.left + r.width / 2 : r.left + Math.min(r.width * 0.5, 140)));
  const y = Math.max(8, Math.min(window.innerHeight - 30, where === 'center' ? r.top + r.height / 2 : r.top + Math.min(r.height / 2, 26)));
  p.classList.add('on'); void p.offsetWidth; p.style.transform = `translate(${x}px, ${y}px)`; await sleep(520);
}
async function click() { const p = pointer(); p.classList.add('click'); await sleep(220); p.classList.remove('click'); }
function light(el) { el.classList.add('guide-hl'); lit.push(el); }
function clear() { for (const el of lit) el.classList.remove('guide-hl', 'guide-val', 'guide-soft'); lit = []; for (const { dot, ch } of dots) { dot.remove(); try { ch.setActiveElements([]); ch.tooltip?.setActiveElements([], { x: 0, y: 0 }); ch.update('none'); } catch { /* chart gone */ } } dots = []; }
const digits = (s) => String(s || '').replace(/[^0-9.%]/g, '');
async function bringIntoView(el) { for (let d = el.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) d.open = true; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); await sleep(440); }

// Best matching element by how many of the wanted words its text holds.
function best(els, want, textOf) {
  const words = norm(want).split(' ').filter(Boolean); if (!words.length) return null;
  let top = null; let score = 0;
  for (const el of els) { const t = norm(textOf(el)); if (!t) continue; let s = words.filter((w) => t.includes(w)).length / words.length; if (t === norm(want)) s += 1; else if (t.includes(norm(want))) s += 0.5; if (s > score) { score = s; top = el; } }
  return score >= 0.5 ? top : null;
}
const sectionsOn = () => [...document.querySelectorAll('.content .card, .content .ticket, .content .tile, .content .strip > div')];
const titleOf = (el) => el.querySelector('h3, .tile-l, span')?.textContent || '';

function caption(text) {
  let c = document.querySelector('.guide-cap'); if (!text) { c?.classList.remove('on'); return; }
  if (!c) { c = document.createElement('div'); c.className = 'guide-cap'; c.setAttribute('role', 'status'); document.body.appendChild(c); }
  const m = document.querySelector('.content')?.getBoundingClientRect(); // centred under the canvas, so it never covers the chat box
  if (m && m.width > 320) { c.style.left = `${m.left + m.width / 2}px`; c.style.maxWidth = `${Math.min(760, m.width - 32)}px`; c.style.width = 'max-content'; } else { c.style.left = ''; c.style.maxWidth = ''; c.style.width = ''; }
  c.textContent = text; c.classList.add('on');
}
function cancel() { mark(false); run++; hush(); clearTimeout(hideTimer); clear(); caption(''); ptr?.classList.remove('on'); hush(); }
// The user always wins: any real click, key or scroll stops the pointer and the voice.
// Only the Stop button in the copilot ends a narration: clicks, keys and scrolling elsewhere leave it running.
const mark = (on) => { try { window.dispatchEvent(new CustomEvent('gc-guide', { detail: !!on })); } catch { /* ignore */ } };
export const stopGuide = cancel;

async function step(stop, id, after) {
  const line = stop.say || autoLine(stop);
  if (!line) return stepCore(stop, id);
  // The cursor travels first, in silence or under the sentence before. The sentence, its subtitle and the highlight then start at the same instant,
  // and the step ends only when the sentence has finished.
  let talk = null;
  const arrive = async () => { if (after) await after; if (id !== run) return; let go; const started = new Promise((r) => { go = r; }); talk = speak(line, { queue: true, onStart: () => { if (id === run) caption(line); go(); } }); await started; };
  await stepCore(stop, id, arrive);
  if (id === run && talk) await talk;
}
const autoLine = ({ tab, section, row, value, point, selector }) => (selector || !tab ? '' : `${row || point ? `Here is ${row || point}` : `This is ${section || 'the page'}`}${(row || point) && section ? ` in ${section}` : ''} on the ${TAB_LABEL[tab] || tab} tab${value ? `: ${value}` : ''}.`);
// Speaks a few lines one after another with matching subtitles, with no cursor movement.
export async function narrate(list) {
  const id = ++run; clearTimeout(hideTimer); clear(); mark(true);
  for (const line of list) { if (id !== run) return; await speak(line, { queue: true, onStart: () => { if (id === run) caption(line); } }); }
  if (id === run) { mark(false); hideTimer = setTimeout(() => { if (id === run) caption(''); }, 900); }
}
// --- Finding the exact thing an answer is about: a figure, a row, a point on a chart, or a filter to set first. ---
const num = (v) => { const m = String(v ?? '').replace(/[,\s]/g, '').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : null; };
const textOf = (el) => (el.tagName === 'INPUT' || el.tagName === 'SELECT' ? String(el.value) : el.textContent || '').trim();
const unit = (t) => (/%/.test(t) ? '%' : /₹/.test(t) ? '₹' : '');
// The element showing a figure: the same digits first; failing that the same number as the screen rounds it (₹55.71 is shown as ₹56).
function figureIn(root, value, fuzzy = true) {
  const want = digits(value).replace(/^\.+$/, ''); const n = num(value); if (!root) return null;
  if (!want) { const w = norm(value); if (!w) return null; const tx = [...root.querySelectorAll('td, b, strong, em, span, .pill, .badge')].filter((el) => !el.closest('.guide-cap, .guide-ptr') && el.textContent.length <= 40 && norm(el.textContent).split(' ').join(' ').includes(w) && norm(el.textContent).length <= w.length + 6); return tx.sort((a, b) => a.textContent.length - b.textContent.length)[0] || null; } // a word such as a signal: Fix, Scale
  const els = [...root.querySelectorAll('td, th, dd, b, strong, em, span, input, .tile-v, .tk-v, p, li, div')].filter((el) => { if (el.closest('.guide-cap, .guide-ptr, button, select')) return false; const t = textOf(el); return t && t.length <= 48 && (el.tagName === 'INPUT' || ![...el.children].some((c) => digits(c.textContent) === digits(t))); });
  const short = (list) => list.sort((a, b) => textOf(a).length - textOf(b).length)[0] || null;
  let hit = short(els.filter((el) => digits(textOf(el)) === want));
  if (!hit && want.length >= 3) hit = short(els.filter((el) => digits(textOf(el)).includes(want)));
  if (!hit && fuzzy && n != null) hit = short(els.filter((el) => { const t = textOf(el); if (t.length > 18 || unit(t) !== unit(String(value))) return false; const m = num(t); if (m == null || (m === 0) !== (n === 0)) return false; const dec = (t.replace(/,/g, '').match(/\.(\d+)/) || [0, ''])[1].length; const wd = (String(value).replace(/,/g, '').match(/\.(\d+)/) || [0, ''])[1].length; return Math.abs(m - n) <= 0.5 / 10 ** Math.min(dec, wd) + 1e-9 && Math.abs(m - n) <= Math.max(0.5, Math.abs(n) * 0.02); }));
  return hit;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayKey = (v) => { const t = String(v || ''); let m = t.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return `${+m[3]} ${MON[+m[2] - 1]}`.toLowerCase(); m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})/); if (m) return `${+m[1]} ${m[2]}`.toLowerCase(); m = t.match(/\b([A-Za-z]{3})[a-z]*\s+(\d{1,2})\b/); return m ? `${+m[2]} ${m[1]}`.toLowerCase() : ''; };
let dots = [];
// A point on a chart inside the section: by its label on the axis (a date or a name), or by the value plotted. Shows the chart's own tooltip there and rings the point.
function chartPoint(scope, { label, value }) {
  for (const cv of scope ? scope.querySelectorAll('canvas') : []) {
    const ch = ChartJS.getChart(cv); if (!ch) continue; const labels = (ch.data.labels || []).map((x) => String(x)); let idx = -1;
    if (label) { const w = norm(label); const dk = dayKey(label); idx = labels.findIndex((l) => norm(l) === w); if (idx < 0 && dk) idx = labels.findIndex((l) => dayKey(l) === dk || norm(l) === dk); if (idx < 0 && w.length > 3) idx = labels.findIndex((l) => norm(l).includes(w) || (norm(l).length > 3 && w.includes(norm(l)))); }
    if (idx < 0 && value != null && !label) { const n = num(value); if (n != null) for (const ds of ch.data.datasets) { const k = (ds.data || []).findIndex((d) => d != null && Math.abs(Number(d) - n) < 0.5 + 1e-9 && Number(d) !== 0); if (k >= 0) { idx = k; break; } } }
    if (idx < 0) continue;
    try {
      const act = ch.data.datasets.map((_, d) => ({ datasetIndex: d, index: idx })).filter((a) => ch.isDatasetVisible(a.datasetIndex) && ch.getDatasetMeta(a.datasetIndex).data[a.index]);
      if (!act.length) continue; const el = ch.getDatasetMeta(act[0].datasetIndex).data[act[0].index];
      ch.setActiveElements(act); ch.tooltip?.setActiveElements(act, { x: el.x, y: el.y }); ch.update('none');
      const host = cv.parentElement; if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      const dot = document.createElement('i'); dot.className = 'guide-dot'; dot.style.left = `${cv.offsetLeft + el.x}px`; dot.style.top = `${cv.offsetTop + el.y}px`; host.appendChild(dot); dots.push({ dot, ch });
      return { el: cv, x: el.x, y: el.y, label: labels[idx] };
    } catch { /* a chart that cannot be driven is skipped */ }
  }
  return null;
}
async function moveToXY(cv, x, y) { const p = pointer(); const r = cv.getBoundingClientRect(); p.classList.add('on'); void p.offsetWidth; p.style.transform = `translate(${r.left + x}px, ${r.top + y}px)`; await sleep(520); }
const ROWS = 'tbody tr, li, .pl-row, .tl-row, .funnel-row, .sharelist > div, .brief, .mt-node, .trk-i';
const controlsIn = (scope) => [...scope.querySelectorAll('input:not([type=file]):not([disabled]), select, textarea')];
const soften = (el) => { if (el && el.classList.contains('guide-hl') && el.matches('.card')) { el.classList.remove('guide-hl'); el.classList.add('guide-soft'); } };

async function stepCore({ tab, section, row, selector, value, point, set }, id, hook) {
  let here = false; const arrive = async () => { if (here) return; here = true; if (hook) await hook(); };
  const got = { tab: null, section: null, row: null, value: null, point: null, set: null }; try { (window.__gcLog = window.__gcLog || []).push({ ask: { tab, section, row, value, point, set }, got }); } catch { /* ignore */ }
  if (tab && TAB_LABEL[tab]) {
    const btn = [...document.querySelectorAll('.tab')].find((b) => b.textContent.trim().startsWith(TAB_LABEL[tab]));
    if (btn && !btn.classList.contains('on')) { if (hook && document.querySelector('.guide-cap.on')) caption(`Opening ${TAB_LABEL[tab]}…`); if (btn.getBoundingClientRect().left >= 0) { await moveTo(btn, 'center'); if (id !== run) return; await click(); } btn.click(); await sleep(380); }
  }
  got.tab = [...document.querySelectorAll('.tab.on')].map((b) => b.textContent.trim())[0] || null;
  if (id !== run) return;
  let scope = null; let card = null;
  if (section) { scope = best(sectionsOn(), section, titleOf); if (scope) { card = scope; got.section = titleOf(scope).trim(); await bringIntoView(scope); if (id !== run) return; await moveTo(scope); } }
  // Filters first, like a person would: pick the metric or the campaign, then read the result.
  if (card && Array.isArray(set) && set.length) {
    const done = [];
    for (const f of set) { const el = best(controlsIn(card), f.label, labelOf); if (!el) continue; let v = f.value; if (el.tagName === 'SELECT') { const o = best([...el.options], String(v), (x) => x.textContent) || [...el.options].find((x) => x.value === String(v)); if (!o) continue; v = o.value; } await moveTo(el, 'center'); if (id !== run) return; await click(); setNative(el, el.type === 'checkbox' ? v : String(v)); done.push(`${labelOf(el)}: ${f.value}`); await sleep(350); }
    if (done.length) got.set = done.join(', ');
  }
  if (card) { await arrive(); if (id !== run) return; light(card); }
  if (row) {
    const pool = scope || document.querySelector('.content') || document;
    let hit = best([...pool.querySelectorAll(ROWS)], row, (el) => el.textContent.slice(0, 400));
    if (hit) { await bringIntoView(hit); if (id !== run) return; await moveTo(hit); await arrive(); if (id !== run) return; soften(card); light(hit); scope = hit; got.row = hit.textContent.trim().slice(0, 60); }
    else if (card) { // not a row here: it may be a filter on this section (a campaign picker) or a bar on its chart
      const inp = best(controlsIn(card).filter((el) => el.tagName !== 'SELECT'), row, labelOf);
      if (inp) { await bringIntoView(inp); if (id !== run) return; await moveTo(inp, 'center'); await arrive(); if (id !== run) return; soften(card); light(inp); got.row = `input: ${labelOf(inp)}`; if (value) { got.value = `input shows ${inp.value}`; value = ''; } }
      const sel = [...card.querySelectorAll('select')].map((el) => ({ el, o: best([...el.options], row, (x) => x.textContent) })).find((x) => x.o);
      if (inp) { /* done */ } else if (sel) { await moveTo(sel.el, 'center'); if (id !== run) return; await click(); setNative(sel.el, sel.o.value); light(sel.el); got.row = `filter: ${sel.o.textContent.trim()}`; await sleep(400); }
      else if (!point) point = row;
    }
  }
  if (point && card) {
    const isDay = /\d{4}-\d{2}-\d{2}/.test(point) || !!dayKey(point); let pt = null;
    if (isDay) { const wk = controlsIn(card).find((el) => el.type === 'checkbox' && el.checked && /week/i.test(`${labelOf(el)} ${el.closest('label')?.textContent || ''}`)); if (wk) { await moveTo(wk, 'center'); if (id !== run) return; await click(); wk.click(); await sleep(450); } } // a single day needs the daily view
    pt = chartPoint(card, { label: point });
    if (pt) { await bringIntoView(pt.el); if (id !== run) return; await moveToXY(pt.el, pt.x, pt.y); await arrive(); soften(card); got.point = pt.label; if (!got.row && row && norm(pt.label) === norm(row)) got.row = `bar: ${pt.label}`; }
  }
  if (value) { // the exact figure the answer quotes: inside the row or section just found, else as a plotted point, else wherever this page shows that same figure
    const root = scope || document.querySelector('.content');
    let cell = figureIn(root, value); let far = false;
    if (!cell && card && !got.point) { const pt = chartPoint(card, { value }); if (pt) { await bringIntoView(pt.el); if (id !== run) return; await moveToXY(pt.el, pt.x, pt.y); await arrive(); soften(card); got.point = pt.label; got.value = `plotted at ${pt.label}`; } }
    if (!cell && !got.value && card && scope !== card) cell = figureIn(card, value);
    if (!cell && !got.value && !got.row && !got.point) { cell = figureIn(document.querySelector('.content'), value, false); far = !!cell; }
    if (cell) { if (!scope || far || scope === card) await bringIntoView(cell); else { const r = cell.getBoundingClientRect(); const w = cell.closest('.table-wrap')?.getBoundingClientRect(); if (w && (r.left < w.left || r.right > w.right)) { cell.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); await sleep(420); } } // a column scrolled out of the table's view
    if (id !== run) return; await moveTo(cell, 'center'); await arrive(); if (id !== run) return; soften(card); cell.classList.add('guide-val'); lit.push(cell); got.value = `${textOf(cell).slice(0, 30)}${far ? ' (elsewhere on the page)' : ''}`; }
  }
  if (selector) { const el = document.querySelector(selector); if (el) { await moveTo(el, 'center'); await arrive(); if (id !== run) return; light(el); } }
  if (!section && !row && !selector && !value) { const h = document.querySelector('.page-h h1'); if (h) { document.querySelector('.content')?.scrollTo({ top: 0, behavior: 'smooth' }); await sleep(300); await moveTo(h); } }
  await arrive();
}

// --- Operating the screen: the pointer goes to a field and types into it, like a person would. ---
const labelOf = (el) => el.closest('.field')?.querySelector('span')?.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '';
function setNative(el, v) {
  if (el.type === 'checkbox') { const want = v === true || /^(true|yes|on|1|checked)$/i.test(String(v)); if (el.checked !== want) el.click(); return; }
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}
// fields: [{ label, value }]. Returns what each field held before, so the change can be reverted.
export async function operate({ tab, section, fields }, { animate = true, intro } = {}) {
  const id = ++run; clearTimeout(hideTimer); clear(); const prev = []; if (animate) mark(true);
  const lead = animate && intro ? speak(intro, { queue: true, onStart: () => { if (id === run) caption(intro); } }) : null; // said while the cursor travels to the form
  try {
    if (animate) await stepCore({ tab, section }, id); else if (tab && TAB_LABEL[tab]) { const btn = [...document.querySelectorAll('.tab')].find((b) => b.textContent.trim().startsWith(TAB_LABEL[tab])); if (btn && !btn.classList.contains('on')) { btn.click(); await sleep(350); } }
    if (id !== run) return prev;
    if (lead) await lead; if (id !== run) return prev;
    const scope = (section && best(sectionsOn(), section, titleOf)) || document.querySelector('.content');
    for (const f of fields || []) {
      const els = [...scope.querySelectorAll('input:not([type=file]):not([disabled]), select, textarea')];
      const el = best(els, f.label, labelOf) || best([...document.querySelectorAll('.content input:not([type=file]):not([disabled]), .content select, .content textarea')], f.label, labelOf);
      if (!el) { prev.push({ label: f.label, missing: true }); continue; }
      prev.push({ label: labelOf(el), value: el.type === 'checkbox' ? el.checked : el.value });
      let v = f.value; if (el.tagName === 'SELECT') { const o = best([...el.options], String(v), (x) => x.textContent) || [...el.options].find((x) => x.value === String(v)); if (!o) continue; v = o.value; }
      let talk = null; if (animate) { const line = `Setting ${labelOf(el)} to ${f.value}.`; let go; const started = new Promise((r) => { go = r; }); await bringIntoView(el); if (id !== run) return prev; await moveTo(el, 'center'); talk = speak(line, { queue: true, onStart: () => { if (id === run) caption(line); go(); } }); await started; if (id !== run) return prev; light(el); await click(); }
      if (animate && el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'date') { const s = String(v); for (let i = 1; i <= s.length; i++) { if (id !== run) break; setNative(el, s.slice(0, i)); await sleep(70); } }
      setNative(el, el.type === 'checkbox' ? v : String(v));
      if (animate) { await talk; await sleep(150); }
    }
  } catch { /* never let the pointer break the chat */ }
  if (animate && id === run) { mark(false); hideTimer = setTimeout(() => { if (id !== run) return; ptr?.classList.remove('on'); caption(''); setTimeout(() => id === run && clear(), 2500); }, 1800); }
  return prev;
}

// Runs one or more { tab, section, row } stops in order. A new call cancels the one in progress.
export async function guide(stops, { before, intro } = {}) {
  const hasBrief = typeof document !== 'undefined' && [...document.querySelectorAll('.tab')].some((b) => b.textContent.trim().startsWith('Brief'));
  const list = (Array.isArray(stops) ? stops : [stops]).filter((x) => x && (x.tab !== 'brief' || hasBrief)); // the classic layout has no Brief
  if (!list.length || typeof document === 'undefined') return;
  const id = ++run; clearTimeout(hideTimer); clear(); mark(true);
  try {
    if (before) await before({ moveTo, click, sleep });
    const lead = intro ? speak(intro, { queue: true, onStart: () => { if (id === run) caption(intro); } }) : null; // said while the cursor travels to the first stop
    for (let i = 0; i < list.length && id === run; i++) { if (i && list[i].tab !== list[i - 1].tab) clear(); await step(list[i], id, i ? null : lead); }
  } catch { /* the pointer is decoration; never let it break the chat */ }
  if (id === run) { mark(false); hideTimer = setTimeout(() => { if (id !== run) return; ptr?.classList.remove('on'); caption(''); setTimeout(() => id === run && clear(), 2500); }, 2600); }
}

// A spoken walk through the app for a first-time user. The lines describe the interface only; no data is quoted.
export const TOUR = [
  { tab: 'brief', section: 'Will we hit the goal?', say: 'Welcome. This is the brief. It answers three questions from the data: will we hit the goal, what is holding us back, and what to do next.' },
  { tab: 'overview', section: 'Verified attendees', say: 'This is the overview, with every metric behind the brief. The black ticket is the number that matters: people who actually attended, against the goal.' },
  { selector: '.asof', say: 'This date is a time machine. Every chart, signal and answer is computed as of the day you pick here.' },
  { tab: 'campaigns', section: 'Campaign performance', say: 'Campaigns shows spend, conversions and cost for every campaign, with a scale, fix or stop signal. Click a row for its detail.' },
  { tab: 'diagnose', section: 'Biggest bottlenecks', say: 'Diagnose ranks where people drop out of the funnel, so you know what to fix first.' },
  { tab: 'decide', section: 'Scale, fix or stop', say: 'Decide gives the evidence behind each signal. Below it you can change the thresholds and plan a budget move.' },
  { tab: 'manage', section: 'Tasks and action items', say: 'Manage holds tasks, owners and deadlines, and lets you edit campaigns and log daily results. Saved changes update every chart.' },
  { tab: 'data', section: 'Dataset in use', say: 'Data lets you edit any record or upload a new workbook. Everything recalculates from it.' },
  { selector: '.cp-in', say: 'And this is me. Ask anything about the data, ask me to show you something, or describe a plan and I will set it up for you to confirm.' },
];
