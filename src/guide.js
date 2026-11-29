// On-screen pointer the copilot uses to show where something is: it moves to a tab, opens it,
// scrolls to a card and a row inside it, and highlights them. It only reads and clicks the
// navigation; it never saves anything.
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
function clear() { for (const el of lit) el.classList.remove('guide-hl', 'guide-val'); lit = []; }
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
function cancel() { run++; hush(); clearTimeout(hideTimer); clear(); caption(''); ptr?.classList.remove('on'); hush(); }
// The user always wins: any real click, key or scroll stops the pointer and the voice.
if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(ev, (e) => { if (e.isTrusted && run && document.querySelector('.guide-ptr.on, .guide-cap.on')) cancel(); }, { capture: true, passive: true });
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
const autoLine = ({ tab, section, row, value, selector }) => (selector || !tab ? '' : `${row ? `Here is ${row}` : `This is ${section || 'the page'}`}${row && section ? ` in ${section}` : ''} on the ${TAB_LABEL[tab] || tab} tab${value ? `: ${value}` : ''}.`);
// Speaks a few lines one after another with matching subtitles, with no cursor movement.
export async function narrate(list) {
  const id = ++run; clearTimeout(hideTimer); clear();
  for (const line of list) { if (id !== run) return; await speak(line, { queue: true, onStart: () => { if (id === run) caption(line); } }); }
  if (id === run) hideTimer = setTimeout(() => { if (id === run) caption(''); }, 900);
}
async function stepCore({ tab, section, row, selector, value }, id, hook) {
  let here = false; const arrive = async () => { if (here) return; here = true; if (hook) await hook(); };
  if (tab && TAB_LABEL[tab]) {
    const btn = [...document.querySelectorAll('.tab')].find((b) => b.textContent.trim().startsWith(TAB_LABEL[tab]));
    if (btn && !btn.classList.contains('on')) { if (hook && document.querySelector('.guide-cap.on')) caption(`Opening ${TAB_LABEL[tab]}…`); if (btn.getBoundingClientRect().left >= 0) { await moveTo(btn, 'center'); if (id !== run) return; await click(); } btn.click(); await sleep(380); }
  }
  if (id !== run) return;
  let scope = null;
  if (section) { scope = best(sectionsOn(), section, titleOf); if (scope) { await bringIntoView(scope); if (id !== run) return; await moveTo(scope); await arrive(); if (id !== run) return; light(scope); } }
  if (row) {
    const rows = [...(scope || document.querySelector('.content') || document).querySelectorAll('tbody tr, .pl-row, .tl-row, .funnel-row, .sharelist > div, .brief')];
    let hit = best(rows, row, (el) => el.textContent.slice(0, 400));
    if (!hit && scope) hit = best([...document.querySelectorAll('.content tbody tr, .content .pl-row, .content .tl-row, .content .funnel-row')], row, (el) => el.textContent.slice(0, 400));
    if (hit) { await bringIntoView(hit); if (id !== run) return; await moveTo(hit); await arrive(); if (id !== run) return; light(hit); scope = hit; }
  }
  if (value) { // the exact figure the answer quotes, inside the row or section just found
    const want = digits(value); const root = scope || document.querySelector('.content');
    const els = want && root ? [...root.querySelectorAll('td, dd, b, strong, .tile-v, .tk-v, em')].filter((el) => digits(el.textContent).includes(want)) : [];
    const cell = els.sort((a, b) => a.textContent.length - b.textContent.length)[0];
    if (cell) { if (!scope) await bringIntoView(cell); if (id !== run) return; await moveTo(cell, 'center'); await arrive(); if (id !== run) return; cell.classList.add('guide-val'); lit.push(cell); }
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
  const id = ++run; clearTimeout(hideTimer); clear(); const prev = [];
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
  if (animate && id === run) hideTimer = setTimeout(() => { if (id !== run) return; ptr?.classList.remove('on'); caption(''); setTimeout(() => id === run && clear(), 2500); }, 1800);
  return prev;
}

// Runs one or more { tab, section, row } stops in order. A new call cancels the one in progress.
export async function guide(stops, { before, intro } = {}) {
  const hasBrief = typeof document !== 'undefined' && [...document.querySelectorAll('.tab')].some((b) => b.textContent.trim().startsWith('Brief'));
  const list = (Array.isArray(stops) ? stops : [stops]).filter((x) => x && (x.tab !== 'brief' || hasBrief)); // the classic layout has no Brief
  if (!list.length || typeof document === 'undefined') return;
  const id = ++run; clearTimeout(hideTimer); clear();
  try {
    if (before) await before({ moveTo, click, sleep });
    const lead = intro ? speak(intro, { queue: true, onStart: () => { if (id === run) caption(intro); } }) : null; // said while the cursor travels to the first stop
    for (let i = 0; i < list.length && id === run; i++) { if (i) { clear(); } await step(list[i], id, i ? null : lead); }
  } catch { /* the pointer is decoration; never let it break the chat */ }
  if (id === run) hideTimer = setTimeout(() => { if (id !== run) return; ptr?.classList.remove('on'); caption(''); setTimeout(() => id === run && clear(), 2500); }, 2600);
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
