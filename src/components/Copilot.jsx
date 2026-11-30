import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { TOOL_DEFS, executeTool, systemPrompt } from '../engine/tools.js';
import { dfmt } from '../format.js';
import { guide, operate, narrate, stopGuide, TOUR } from '../guide.js';
import { diffUndo } from '../store.jsx';
import { speak, speakable, lines, voiceOn, setVoice, onVoiceChange, voiceSupported } from '../voice.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*(?!\s)([^*]+?)\*(?=[\s).,;:!?]|$)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
// Small markdown renderer (headings, lists, tables, bold, code). Input is escaped first.
// An answer may end with suggested questions on lines starting with ">> "; they become buttons.
export function splitSugg(text) { const sugg = []; const body = String(text || '').split('\n').filter((l) => { const m = l.match(/^\s*(?:>>|&gt;&gt;)\s+(.{3,140})$/); if (m) { sugg.push(m[1].trim()); return false; } return true; }).join('\n').trim(); return { body, sugg: sugg.slice(0, 4) }; }
export function md(src) {
  const lines = String(src || '').split('\n'); let html = ''; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] || '')) {
      const cells = (x) => x.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
      html += `<table><thead><tr>${cells(l).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>`; i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { html += `<tr>${cells(lines[i]).map((c) => `<td>${c}</td>`).join('')}</tr>`; i++; }
      html += '</tbody></table>'; continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
      const ord = /^\s*\d+[.)]\s+/.test(l); html += ord ? '<ol>' : '<ul>';
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) { html += `<li>${inline(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ''))}</li>`; i++; }
      html += ord ? '</ol>' : '</ul>'; continue;
    }
    const h = /^#{1,4}\s+(.*)$/.exec(l); if (h) { html += `<h4>${inline(h[1])}</h4>`; i++; continue; }
    if (l.trim() === '') { i++; continue; }
    html += `<p>${inline(l)}</p>`; i++;
  }
  return html;
}

const MAX_CHARS = 2000;
const TABS = { overview: 'Overview', campaigns: 'Campaigns', diagnose: 'Diagnose', decide: 'Decide', manage: 'Manage', data: 'Data' };
function clientId() { try { let id = localStorage.getItem('gc-client-id'); if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('gc-client-id', id); } return id; } catch { return ''; } }
// What the Agentic Copilot can do, each with an example that runs when clicked. `scratch` is the example used on a blank event.
// What the copilot is doing right now, in plain words, taken from the tool it has just called.
const cut = (v) => String(v || '').replace(/_/g, ' ').slice(0, 40);
function stepLine({ name, args = {} }) {
  const a = args || {};
  switch (name) {
    case 'get_overview': return 'Reading the funnel and the goal';
    case 'get_campaign_performance': return a.campaign ? `Pulling performance for ${cut(a.campaign)}` : 'Pulling campaign performance';
    case 'get_time_series': return `Reading the daily trend${a.metric ? ` for ${cut(a.metric)}` : ''}`;
    case 'query_data': return `Querying the ${a.table ? `${cut(a.table)} rows` : 'dataset'}`;
    case 'describe_data': return 'Checking what the data holds';
    case 'run_scenario': return 'Running a budget scenario';
    case 'calculate': return 'Doing the arithmetic';
    case 'get_tasks': return 'Reading the task board';
    case 'get_trackers': return 'Reading the live trackers';
    case 'explain_change': return `Comparing ${a.metric ? cut(a.metric) : 'the numbers'} against the prior period`;
    case 'experiment_math': return 'Sizing the experiment';
    case 'show_in_app': return 'Planning where to point on screen';
    case 'set_fields': case 'fill_form': return 'Preparing to fill in the form';
    case 'start_tour': return 'Setting up the tour';
    default: return /^propose/.test(name) ? 'Drafting a change for you to confirm' : `Using ${cut(name)}`;
  }
}
const VERBS = ['Thinking', 'Crunching', 'Tracing', 'Reconciling', 'Cross-checking', 'Weighing', 'Connecting'];
function Thinking({ steps, note }) {
  const [n, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN((v) => v + 1), 1900); return () => clearInterval(t); }, []);
  const list = steps.slice(-4);
  return (<div className="think" role="status" aria-live="polite">
    <div className="think-h"><svg className="think-ico" viewBox="0 0 32 32" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M5 10h22v3.5a2.5 2.5 0 0 0 0 5V22H5v-3.5a2.5 2.5 0 0 0 0-5z" /></svg><b key={n} className="think-verb">{VERBS[n % VERBS.length]}…</b></div>
    <ul>{list.map((t, i) => <li key={`${t}${i}`} className={i === list.length - 1 ? 'now' : ''}>{t}</li>)}</ul>
    {note && <div className="muted small">{note}</div>}
  </div>);
}
// Starter prompts, grouped by what the copilot does. Each one is a real request that runs on the loaded data.
const CAPS = [
  { cat: 'Ask the data', hint: 'Answers with the exact rows highlighted', icon: 'M4 19V5M4 19h16M8 16v-5M12 16V8M16 16v-7', qs: ['Are we on track for the attendee target?', 'What are the major drivers of our spend?', 'How much budget is left?'] },
  { cat: 'See a trend', hint: 'Opens Trend, sets the filters, rings the day', icon: 'M3 17l6-6 4 4 8-9M15 6h6v6', qs: ['What is the current spend trend?', 'Show me the clicks trend for Paid Social', 'Which day had the most registrations?'] },
  { cat: 'Find the cause', hint: 'Ranks the likely causes with evidence', icon: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', qs: ['Why did registrations dip in early March?', 'Where is the biggest drop in our funnel?', 'Is Creator Partners worth the money?'] },
  { cat: 'Decide', hint: 'Scale, fix or stop, and budget what-ifs', icon: 'M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z', qs: ['Which campaigns should we scale, fix or stop, and why?', 'If I move ₹20,000 from Paid Social to Student Referrals, what happens?'] },
  { cat: 'Do it for me', hint: 'Types into forms, drafts plans, adds trackers', icon: 'M13 2L4 14h7l-1 8 9-12h-7z', qs: ['Execute this plan: stop the weakest campaign, put its budget behind the two cheapest, and give each owner a task for this week', 'Fill in a task form for the Paid Social owner to bring the opt-out rate under the threshold', 'Track cost per registration for Paid Social with a target under ₹120', 'Put some example values in the metric tree'] },
];
const CAPS_BLANK = [
  { cat: 'Set up this event', hint: 'I guide you and build it with you', icon: 'M13 2L4 14h7l-1 8 9-12h-7z', qs: ['Guide me: build my strategy day by day', 'Suggest campaigns for my goal and budget, then set them up', 'Fill in a task form for my first launch step', 'Add trackers for registrations and cost per registration', 'What do I need to set up before the data can say anything?'] },
];
const CapIcon = ({ d }) => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const HIST_KEY = 'gc-chats-v1';
function loadHistory() { try { const j = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); return Array.isArray(j) ? j : []; } catch { return []; } }
function saveHistory(list) { let l = list.slice(0, 20); while (l.length) { try { localStorage.setItem(HIST_KEY, JSON.stringify(l)); return l; } catch { l = l.slice(0, -1); } } try { localStorage.removeItem(HIST_KEY); } catch { /* ignore */ } return l; }
const newId = () => `c${Date.now().toString(36)}`;
const LABEL = { plan: 'Plan', task: 'New task', task_update: 'Task update', campaign_change: 'Campaign change' };

// One model round trip with a client timeout and automatic retries. "Failed to fetch" (a dropped connection,
// for example while the site is redeploying) and busy/timeout statuses are retried; real errors are not.
async function callChat(payload, onRetry, stop) {
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) { onRetry?.(attempt); await new Promise((r) => setTimeout(r, 1200 * attempt)); }
    if (stop?.stopped) { const e = new Error('Stopped.'); e.stopped = true; throw e; }
    const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 58000); if (stop) stop.abort = () => ac.abort();
    try {
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client-id': clientId() }, body: JSON.stringify(payload), signal: ac.signal });
      let out; try { out = await res.json(); } catch { out = null; }
      if (res.ok && out && !out.error) return out;
      const err = new Error(out?.error || `The AI service returned an unreadable response (${res.status}).`); err.limit = out?.limit; err.status = res.status;
      if (![408, 429, 500, 502, 503, 504, 529].includes(res.status) || out?.limit) throw err;
      last = err;
    } catch (e) {
      if (stop?.stopped) { const x = new Error('Stopped.'); x.stopped = true; throw x; }
      if (e.status && ![408, 429, 500, 502, 503, 504, 529].includes(e.status)) throw e; if (e.limit) throw e;
      last = e.status ? e : new Error(e.name === 'AbortError' ? 'The AI service took too long to answer.' : 'The connection to the AI service dropped.');
    } finally { clearTimeout(timer); }
  }
  throw last;
}
const SAVE_KEY = 'gc-chat-v1';
function loadChat() { try { const j = JSON.parse(sessionStorage.getItem(SAVE_KEY) || 'null'); if (j && Array.isArray(j.items) && Array.isArray(j.convo)) return j; } catch { /* ignore */ } return { items: [], convo: [], pid: 0, id: newId() }; }

export default function Copilot({ onClose, goManage, openTask, hidden }) {
  const s = useStore();
  const saved = useRef(null); if (!saved.current) saved.current = loadChat();
  const [items, setItems] = useState(saved.current.items); // UI timeline: {type:'user'|'bot'|'proposal'|'error', ...}
  const [busy, setBusy] = useState(false); const [status, setStatus] = useState(''); const [steps, setSteps] = useState([]); const addStep = (t) => setSteps((p) => (p[p.length - 1] === t ? p : [...p, t])); const [input, setInput] = useState(''); const [left, setLeft] = useState(null); const [voice, setVoiceState] = useState(voiceOn());
  useEffect(() => onVoiceChange(setVoiceState), []);
  const [guiding, setGuiding] = useState(false);
  useEffect(() => { const h = (e) => setGuiding(!!e.detail); window.addEventListener('gc-guide', h); return () => window.removeEventListener('gc-guide', h); }, []);
  const acts = useRef({ show: null, ops: [] }); const stopper = useRef(null); const [editFrom, setEditFrom] = useState(null);
  const startTour = () => { if (voiceSupported()) setVoice(true); setTimeout(() => guide(TOUR), 150); };
  useEffect(() => { const h = () => startTour(); window.addEventListener('gc-tour', h); return () => window.removeEventListener('gc-tour', h); }, []);
  const convo = useRef(saved.current.convo); const events = useRef([]); const live = useRef(s); live.current = s; const end = useRef(); const pid = useRef(saved.current.pid || 0);
  // The conversation survives closing the panel (it stays mounted) and a page refresh (kept for this browser tab).
  const chatId = useRef(saved.current.id || newId()); const [history, setHistory] = useState(loadHistory); const [showHist, setShowHist] = useState(false);
  // Chat history: every conversation is kept in this browser (the 20 most recent) and can be reopened.
  useEffect(() => { if (busy || !items.some((x) => x.type === 'user')) return; const first = items.find((x) => x.type === 'user'); const entry = { id: chatId.current, title: String(first.text).slice(0, 80), ts: Date.now(), n: items.filter((x) => x.type === 'user').length, items, convo: convo.current, pid: pid.current }; if (JSON.stringify(entry).length > 400000) return; setHistory((h) => saveHistory([entry, ...h.filter((x) => x.id !== entry.id)])); }, [items, busy]);
  const openChat = (h) => { if (busy) return; chatId.current = h.id; convo.current = h.convo || []; events.current = []; pid.current = h.pid || 0; setItems(h.items || []); setShowHist(false); };
  const dropChat = (id) => { setHistory((h) => saveHistory(h.filter((x) => x.id !== id))); if (id === chatId.current) newChat(); };
  useEffect(() => { if (busy) return; try { const j = JSON.stringify({ items, convo: convo.current, pid: pid.current, id: chatId.current }); if (j.length < 1500000) sessionStorage.setItem(SAVE_KEY, j); else sessionStorage.removeItem(SAVE_KEY); } catch { /* storage full or blocked */ } }, [items, busy]);
  useEffect(() => { if (items.length || busy) end.current?.scrollIntoView({ behavior: 'smooth' }); }, [items, busy]);

  const ctx = (proposals) => { const c = live.current; return { tables: c.tables, asOf: c.asOf, settings: c.settings, tasks: c.state.tasks, fieldGuide: c.base.fieldGuide, readme: c.base.readme, dupes: c.dupes, datasetName: c.base.name, editCount: c.editCount, today: c.today, trackers: c.state.trackers || [], fillForm: (d) => window.dispatchEvent(new CustomEvent('gc-form', { detail: d })), tour: () => { setTimeout(() => guide(TOUR), 300); }, show: (d) => { acts.current.show = d; }, operate: (d) => { acts.current.ops.push(d); }, propose: (p) => { const id = `P${++pid.current}`; proposals.push({ type: 'proposal', id, status: 'pending', ...p }); return id; } }; };

  // What the answer does on screen once it is written: change the date, type into fields, then visit and highlight its evidence.
  async function perform(a, bid, text) {
    const c = live.current;
    if (a.show?.asOf && a.show.asOf !== c.asOf) { c.setAsOf(a.show.asOf); await new Promise((r) => setTimeout(r, 400)); }
    const typed = [];
    const head = lines(text, 1)[0] || ''; let said = false;
    for (const op of a.ops) { const prev = await operate(op, { intro: said ? '' : head }); said = true; typed.push({ tab: op.tab, section: op.section, fields: prev.filter((f) => !f.missing).map((f) => ({ label: f.label, value: f.value })) }); }
    if (typed.some((t) => t.fields.length)) setItems((p) => p.map((x) => (x.bid === bid ? { ...x, typed } : x)));
    if (a.show?.stops?.length) await guide(a.show.stops.map((x) => ({ tab: x.tab, section: x.section, row: x.row, value: x.value, point: x.point, set: x.set, say: x.note || undefined })), { intro: said ? '' : head });
    else if (!said && voiceOn() && text) await narrate(lines(text, 3)); // no screen action: read the answer with subtitles
  }
  const stop = () => { if (stopper.current) { stopper.current.stopped = true; stopper.current.abort?.(); } stopGuide(); };
  const revertTyped = async (it) => { for (const t of it.typed) await operate(t, { animate: false }); setItems((p) => p.map((x) => (x.bid === it.bid ? { ...x, typed: null, typedReverted: true } : x))); s.notify('Typed values restored'); };

  async function send(text) {
    if (!text.trim() || busy) return;
    if (editFrom) { setItems((p) => p.slice(0, editFrom.i)); convo.current = convo.current.slice(0, editFrom.ci); setEditFrom(null); await new Promise((r) => setTimeout(r, 0)); }
    const st = { stopped: false }; stopper.current = st; acts.current = { show: null, ops: [] };
    setInput(''); setBusy(true); setStatus(''); setSteps(['Understanding the question']);
    const note = events.current.length ? `[App events since your last reply: ${events.current.join(' ')}]\n` : ''; events.current = [];
    const ci = convo.current.length; convo.current.push({ role: 'user', text: note + text });
    setItems((p) => [...p, { type: 'user', text, ci }]);
    const trace = []; const proposals = [];
    try {
      for (let step = 0; step < 10; step++) {
        const c = ctx(proposals);
        const out = await callChat({ system: systemPrompt(c), messages: convo.current, tools: TOOL_DEFS }, (n) => setStatus(`Connection hiccup, trying again (${n} of 2)…`), st);
        if (st.stopped) { const e = new Error('Stopped.'); e.stopped = true; throw e; }
        if (out.remaining != null) setLeft(out.remaining);
        convo.current.push({ role: 'assistant', text: out.text, toolCalls: out.toolCalls, raw: out.raw });
        if (!out.toolCalls?.length && !String(out.text || '').trim()) {
          // The model ended without words (it happens after a run of tool calls). Ask once more for the answer; if it is still silent, say what was done.
          convo.current.pop(); addStep('Writing the answer');
          let again = null; try { again = await callChat({ system: systemPrompt(c), messages: [...convo.current, { role: 'user', text: '[App: you have not answered yet. Write your answer to the user now, in words, from the tool results above. Do not call any tool.]' }], tools: TOOL_DEFS }, null, st); } catch (e) { if (e.stopped) throw e; }
          const a = acts.current; const TAB = { brief: 'Brief', overview: 'Overview', campaigns: 'Campaigns', diagnose: 'Diagnose', decide: 'Decide', manage: 'Manage', data: 'Data' };
          const did = [...a.ops.map((o) => `I set ${o.fields.map((f) => `${f.label} to ${f.value}`).join(' and ')} in ${o.section || 'that section'} on the ${TAB[o.tab] || o.tab} tab.`), ...(a.show?.stops?.length ? [`The cursor is showing ${a.show.stops.map((x) => `${x.row || x.section || 'the page'} on ${TAB[x.tab] || x.tab}`).join(', then ')}.`] : []), ...(proposals.length ? ['A card below is waiting for your confirmation.'] : [])];
          out.text = again && !again.toolCalls?.length && String(again.text || '').trim() ? again.text : did.length ? `Done. ${did.join(' ')}` : 'I looked the data up but did not manage to put the answer into words. Please ask again, or rephrase the question.';
          out.toolCalls = []; convo.current.push({ role: 'assistant', text: out.text });
        }
        if (!out.toolCalls?.length && !acts.current.show && !acts.current.ops.length && !proposals.length && trace.some((t) => /^(get_|query_|explain_|run_|experiment_|describe_)/.test(t.name))) {
          // The answer quotes data but nothing was pointed at. Ask once for the exact evidence, so every data answer is shown on screen.
          addStep('Planning where to point on screen');
          try { const extra = await callChat({ system: systemPrompt(c), messages: [...convo.current, { role: 'user', text: '[App: you answered without showing the evidence on screen. Call show_in_app now with the exact rows, figures or chart points your answer above rests on. Call only that tool and write nothing.]' }], tools: TOOL_DEFS }, null, st); for (const call of extra.toolCalls || []) if (call.name === 'show_in_app') { try { executeTool(call.name, call.args || {}, ctx(proposals)); trace.push({ name: call.name, args: call.args, preview: 'queued' }); } catch { /* the answer stands without it */ } } } catch (e) { if (e.stopped) throw e; }
        }
        if (!out.toolCalls?.length) { const bid = `b${Date.now().toString(36)}`; const a = acts.current; setItems((p) => [...p, { type: 'bot', bid, text: out.text || '(no answer)', trace, asOf: c.asOf, shown: a.show?.stops || null }, ...proposals]); setTimeout(() => perform(a, bid, splitSugg(out.text).body), 200); return; }
        const results = [];
        for (const call of out.toolCalls) {
          addStep(stepLine(call));
          let result;
          try { result = executeTool(call.name, call.args || {}, ctx(proposals)); const size = JSON.stringify(result).length; if (size > 40000) result = { error: `Result too large (${size} characters). Narrow the query with filters, group_by or a smaller limit.` }; } catch (e) { result = { error: e.message }; }
          trace.push({ name: call.name, args: call.args, error: result?.error, preview: JSON.stringify(result).slice(0, 1200) });
          results.push({ id: call.id, name: call.name, result });
        }
        convo.current.push({ role: 'tool', results });
        setStatus(''); addStep(acts.current.show || acts.current.ops.length ? 'Writing the answer' : 'Putting the findings together');
      }
      setItems((p) => [...p, { type: 'bot', text: 'I stopped after too many data lookups without reaching an answer. Please ask a narrower question.', trace }, ...proposals]);
    } catch (e) {
      if (e.stopped) { while (convo.current.length && convo.current[convo.current.length - 1].role !== 'user') convo.current.pop(); convo.current.pop(); setItems((p) => [...p, { type: 'note', text: 'Stopped. Nothing from this response was saved. Use Edit on your message to change it and run it again.' }]); return; }
      // roll back the unanswered turn so the conversation stays valid
      while (convo.current.length && convo.current[convo.current.length - 1].role !== 'user') convo.current.pop(); convo.current.pop();
      // If the user was asking for an action, keep their work: offer a task form prefilled with the campaign and owner in play.
      const said = [...convo.current.filter((m) => m.role === 'user').map((m) => m.text), text].join(' ').toLowerCase(); const camps = live.current.tables.campaigns;
      const camp = [...camps].reverse().find((c) => text.toLowerCase().includes(String(c.campaign_name).toLowerCase())) || camps.map((c) => [c, said.lastIndexOf(String(c.campaign_name).toLowerCase())]).filter(([, i]) => i >= 0).sort((a, b) => b[1] - a[1])[0]?.[0];
      const wantsTask = /\b(task|assign|action|to-?do|follow.?up|owner|plan|set (it|this) up|execute)\b/i.test(text);
      setItems((p) => [...p, { type: 'error', text: `${e.message} Your conversation is kept.`, retry: e.limit ? null : text, draft: wantsTask ? { title: '', description: text, campaign_id: camp?.campaign_id || '', owner_name: camp?.owner_name || '', rationale: `Requested in the copilot: ${text}`.slice(0, 300) } : null }]);
    } finally { setBusy(false); setStatus(''); }
  }

  // Buttons elsewhere in the app can hand the copilot a question (see ask() in pages/Brief.jsx).
  const sendRef = useRef(send); sendRef.current = send; const busyRef = useRef(busy); busyRef.current = busy;
  useEffect(() => { const h = (e) => { const t = String(e.detail || ''); if (!t) return; if (busyRef.current) setInput(t); else sendRef.current(t); }; window.addEventListener('gc-ask', h); return () => window.removeEventListener('gc-ask', h); }, []);
  const newChat = () => { chatId.current = newId(); pid.current = 0; setShowHist(false); convo.current = []; events.current = []; setItems([]); try { sessionStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } };
  useEffect(() => { window.addEventListener('gc-new-chat', newChat); return () => window.removeEventListener('gc-new-chat', newChat); }, []);

  function decide(id, ok) {
    const it = items.find((x) => x.id === id); if (!it || it.status !== 'pending') return;
    let msg;
    if (ok) {
      const p = it.payload; const st = live.current; const before = st.getState(); const key = st.base.key;
      setTimeout(() => { const u = diffUndo(before, live.current.getState(), key); if (u.count || u.briefsAdded.length) setItems((q) => q.map((x) => (x.id === id && x.type === 'proposal' ? { ...x, undo: u } : x))); }, 150);
      const tour = [];
      if (it.kind === 'task') { const tid = st.addTask(p, 'copilot'); msg = `User CONFIRMED proposal ${id}: task ${tid} "${p.title}" was created.`; st.notify('Task created. See the Manage tab.'); tour.push({ tab: 'manage', section: 'Tasks and action items', row: p.title, say: 'Saved. Here is the task on the Manage tab.' }); }
      if (it.kind === 'task_update') { st.updateTask(p.task_id, p.changes); msg = `User CONFIRMED proposal ${id}: task ${p.task_id} updated.`; st.notify('Task updated'); tour.push({ tab: 'manage', section: 'Tasks and action items', row: p.title }); }
      if (it.kind === 'campaign_change') { const cur = st.tables.campaigns.find((c) => c.campaign_id === p.campaign_id); st.upsertRow('campaigns', { ...cur, ...p.changes }, `Campaign ${p.campaign_name} changed via copilot: ${Object.entries(p.changes).map(([k, v]) => `${k}=${v}`).join(', ')}`); msg = `User CONFIRMED proposal ${id}: campaign ${p.campaign_id} updated.`; st.notify('Campaign updated'); tour.push({ tab: 'manage', section: 'Campaigns', row: p.campaign_name, say: `Saved. Here is ${p.campaign_name} with the change.` }); }
      if (it.kind === 'plan') { const on = p.actions.filter((a) => a.on !== false); if (!on.length) return; const r = st.executePlan(p); msg = `User CONFIRMED plan ${id} "${p.title}": ${r.done.length} of ${p.actions.length} actions were executed and saved (${r.done.join('; ')}). Brief ${r.briefId} is stored on the Manage tab. Call the data tools again before quoting any campaign, task or threshold.`; st.notify(`Plan executed: ${r.done.length} change${r.done.length === 1 ? '' : 's'} saved`); const c1 = on.find((a) => a.type === 'create_campaign' || a.type === 'update_campaign'); const t1 = on.find((a) => a.type === 'create_task'); if (c1) tour.push({ tab: 'manage', section: 'Campaigns', row: c1.row?.campaign_name || c1.label.replace(/^Update /, ''), say: `Done. I saved ${r.done.length} change${r.done.length === 1 ? '' : 's'}. Here is the campaign I changed.` }); if (t1) tour.push({ tab: 'manage', section: 'Tasks and action items', row: t1.task.title, say: 'Here are the new tasks, each with an owner and a due date.' }); if (on.some((a) => a.type === 'update_settings')) tour.push({ tab: 'decide', section: 'Assumptions', say: 'The threshold is updated here, and every signal now uses it.' }); tour.push({ tab: 'manage', section: 'Activation briefs', row: p.title, say: 'And the brief is kept here for the record.' }); }
      if (tour.length) setTimeout(() => guide(tour), 250);
    } else msg = `User DISMISSED proposal ${id}; nothing was saved.`;
    events.current.push(msg);
    setItems((p) => p.map((x) => (x.id === id ? { ...x, status: ok ? 'confirmed' : 'dismissed' } : x)));
  }
  const revert = (it) => { if (!it.undo) return; live.current.applyUndo(it.undo, it.payload.title || LABEL[it.kind] || 'copilot change'); events.current.push(`User REVERTED proposal ${it.id}: every change it made was undone. Call the data tools again before quoting anything.`); setItems((p) => p.map((x) => (x.id === it.id && x.type === 'proposal' ? { ...x, status: 'reverted', undo: null } : x))); s.notify('Reverted. The changes from that response are undone.'); };
  const toggleAction = (id, i) => setItems((p) => p.map((x) => (x.id === id ? { ...x, payload: { ...x.payload, actions: x.payload.actions.map((a, j) => (j === i ? { ...a, on: a.on === false } : a)) } } : x)));
  const editPayload = (id, k, v) => setItems((p) => p.map((x) => (x.id === id ? { ...x, payload: { ...x.payload, [k]: v } } : x)));
  const cname = (id) => s.tables.campaigns.find((c) => c.campaign_id === id)?.campaign_name || id || 'None';

  return (
    <aside className="copilot" aria-label="Agentic Copilot" hidden={hidden}>
      <div className="cp-h"><div><b>Agentic Copilot</b><div className="muted small">Answers and acts on the data as of {dfmt(s.asOf)}</div></div><div className="row">{voiceSupported() && <button className={`btn sm ${voice ? 'voice-on' : ''}`} aria-pressed={voice} title={voice ? 'The copilot speaks its answers and what it is doing. Click to mute.' : 'Let the copilot speak its answers and what it is doing'} onClick={() => { setVoice(!voice); if (!voice) speak('Voice on. I will say what I am doing.'); }}>{voice ? 'Voice on' : 'Voice off'}</button>}<button className={`btn sm hist-btn ${showHist ? 'voice-on' : ''}`} aria-pressed={showHist} title="Past conversations in this browser" onClick={() => setShowHist((v) => !v)}>History{history.length ? ` ${history.length}` : ''}</button><button className="btn sm" onClick={newChat}>New chat</button><button className="btn sm ghost" onClick={onClose} aria-label="Close copilot">✕</button></div></div>
      <div className="cp-msgs">
        {showHist && <div className="hist"><div className="plan-k">Past conversations · kept in this browser</div>
          {!history.length && <p className="muted small">No conversations yet. Ask something and it appears here.</p>}
          {history.map((h) => <div key={h.id} className={`hist-i ${h.id === chatId.current ? 'on' : ''}`}><button className="hist-o" onClick={() => openChat(h)}><b>{h.title}</b><small>{new Date(h.ts).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · {h.n} question{h.n === 1 ? '' : 's'}{h.id === chatId.current ? ' · open now' : ''}</small></button><button className="btn sm ghost" aria-label={`Delete conversation ${h.title}`} onClick={() => dropChat(h.id)}>✕</button></div>)}
          <button className="btn sm mt" onClick={() => setShowHist(false)}>Back to the conversation</button></div>}
        {!showHist && !items.length && <div><p className="cp-intro"><b>Describe it and I do it.</b> I answer from the loaded data, show you where it is on screen, and set things up for you to confirm. Nothing saves without your click.</p>
          <div className="plan-k">What I can do · click one to watch it work</div>
          <div className="caps">{(s.tables.campaigns.length ? CAPS : CAPS_BLANK).map((c) => <section key={c.cat} className="cap-g"><header><span className="cap-ico"><CapIcon d={c.icon} /></span><div><b>{c.cat}</b><small>{c.hint}</small></div></header>{c.qs.map((q) => <button key={q} onClick={() => send(q)}>{q}</button>)}</section>)}
            <section className="cap-g"><header><span className="cap-ico"><CapIcon d="M5 3v18M5 4h11l-2 4 2 4H5" /></span><div><b>Get started</b><small>New here, or starting a new event</small></div></header>
              <button onClick={startTour}>Take the guided tour{voiceSupported() ? ' with voice' : ''}</button>
              <button onClick={() => window.dispatchEvent(new Event('gc-scratch'))}>Start a new event from scratch</button></section></div></div>}
        {!showHist && items.map((it, i) => {
          if (it.type === 'user') return <div key={i} className="msg user-w"><div className="msg user">{it.text}</div>{it.ci != null && !busy && <div className="msg-acts"><button className="btn sm ghost" title="Change this message and run it again. Everything after it in the conversation is replaced." onClick={() => { setEditFrom({ i, ci: it.ci }); setInput(it.text); }}>Edit</button></div>}</div>;
          if (it.type === 'note') return <div key={i} className="cp-note">{it.text}</div>;
          if (it.type === 'error') return <div key={i} className="err">{it.text}{it.retry && <> <button className="btn sm" onClick={() => send(it.retry)}>Retry</button></>}{it.draft && openTask && <> <button className="btn sm" onClick={() => openTask(it.draft)}>Create the task by hand{it.draft.owner_name ? ` for ${it.draft.owner_name}` : ''}</button></>}</div>;
          if (it.type === 'bot') return (<div key={i} className="msg bot"><div dangerouslySetInnerHTML={{ __html: md(splitSugg(it.text).body) }} />{splitSugg(it.text).sugg.length > 0 && <div className="sugg">{splitSugg(it.text).sugg.map((q) => <button key={q} disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>}
            {it.trace?.length > 0 && <details className="trace"><summary>Data used: {it.trace.length} lookup{it.trace.length > 1 ? 's' : ''} ({[...new Set(it.trace.map((t) => t.name))].join(', ')})</summary>{it.trace.map((t, j) => <pre key={j}>{t.name}({JSON.stringify(t.args)}){'\n'}→ {t.preview}{t.preview.length >= 1200 ? '…' : ''}</pre>)}</details>}
            {(it.shown?.length > 0 || it.typed || it.typedReverted) && <div className="msg-acts">{it.shown?.length > 0 && <button className="btn sm" onClick={() => guide(it.shown.map((x) => ({ tab: x.tab, section: x.section, row: x.row, value: x.value, say: x.note || undefined })))}>Show me again</button>}{it.typed && <button className="btn sm revert" onClick={() => revertTyped(it)}>Revert typed values</button>}{it.typedReverted && <span className="muted small">↩ Typed values restored</span>}</div>}</div>);
          const p = it.payload;
          if (it.kind === 'plan') { const on = p.actions.filter((a) => a.on !== false).length; return (<div key={i} className="proposal plan">
            <div className="plan-k">Activation brief · needs your confirmation</div><h4>{p.title}</h4>
            <p><b>Objective.</b> {p.objective}</p><p>{p.summary}</p>
            {p.success_metrics.length > 0 && <><div className="plan-k">Success metrics</div><ul>{p.success_metrics.map((x, j) => <li key={j}>{x}</li>)}</ul></>}
            <div className="plan-k">{p.actions.length} action{p.actions.length === 1 ? '' : 's'}{it.status === 'pending' ? ', untick any you do not want' : ''}</div>
            <ol className="plan-acts">{p.actions.map((a, j) => <li key={j} className={a.on === false ? 'off' : ''}><label>{it.status === 'pending' ? <input type="checkbox" checked={a.on !== false} onChange={() => toggleAction(it.id, j)} /> : <span className="plan-tick">{a.on === false ? '–' : it.status === 'confirmed' ? '✓' : '·'}</span>}<span><b>{a.label}</b>{a.detail && <small>{a.detail}</small>}{a.why && <em>{a.why}</em>}</span></label></li>)}</ol>
            {p.assumptions.length > 0 && <details className="trace"><summary>Assumptions ({p.assumptions.length})</summary><ul>{p.assumptions.map((x, j) => <li key={j}>{x}</li>)}</ul></details>}
            {p.risks.length > 0 && <details className="trace" open><summary>Risks ({p.risks.length})</summary><ul>{p.risks.map((x, j) => <li key={j}>{x}</li>)}</ul></details>}
            {it.status === 'pending' ? <div className="row mt"><button className="btn primary sm" disabled={!on} onClick={() => decide(it.id, true)}>Confirm and execute {on} action{on === 1 ? '' : 's'}</button><button className="btn sm" onClick={() => decide(it.id, false)}>Dismiss</button></div> : <div className="row mt"><b>{it.status === 'confirmed' ? `✓ Executed, ${on} change${on === 1 ? '' : 's'} saved` : it.status === 'reverted' ? '↩ Reverted, every change undone' : '✕ Dismissed, nothing saved'}</b>{it.status === 'confirmed' && <button className="btn sm" onClick={goManage}>Open Manage</button>}{it.status === 'confirmed' && it.undo && <button className="btn sm revert" title="Undo every change this response made" onClick={() => revert(it)}>Revert</button>}</div>}
          </div>); }
          return (<div key={i} className="proposal"><h4>{LABEL[it.kind]} · needs your confirmation</h4>
            {it.kind === 'task' && <dl><dt>Title</dt><dd>{it.status === 'pending' ? <input style={{ width: '100%' }} value={p.title} onChange={(e) => editPayload(it.id, 'title', e.target.value)} /> : p.title}</dd><dt>Owner</dt><dd>{it.status === 'pending' ? <input value={p.owner_name} onChange={(e) => editPayload(it.id, 'owner_name', e.target.value)} /> : p.owner_name || '–'}</dd><dt>Campaign</dt><dd>{cname(p.campaign_id)}</dd><dt>Due</dt><dd>{it.status === 'pending' ? <input type="date" value={p.due_date} onChange={(e) => editPayload(it.id, 'due_date', e.target.value)} /> : dfmt(p.due_date)}</dd><dt>Priority</dt><dd>{p.priority}</dd><dt>Why</dt><dd>{p.rationale}</dd>{p.success_metric && <><dt>Success</dt><dd>{p.success_metric}</dd></>}{p.description && <><dt>Notes</dt><dd>{p.description}</dd></>}</dl>}
            {it.kind !== 'task' && <dl><dt>{it.kind === 'task_update' ? 'Task' : 'Campaign'}</dt><dd>{p.title || p.campaign_name}</dd><dt>Changes</dt><dd>{Object.entries(p.changes).map(([k, v]) => `${k} → ${v}`).join(', ')}</dd><dt>Why</dt><dd>{p.rationale || '–'}</dd></dl>}
            {it.status === 'pending' ? <div className="row"><button className="btn primary sm" onClick={() => decide(it.id, true)}>Confirm and save</button><button className="btn sm" onClick={() => decide(it.id, false)}>Dismiss</button></div> : <div className="row"><b>{it.status === 'confirmed' ? '✓ Saved' : it.status === 'reverted' ? '↩ Reverted, change undone' : '✕ Dismissed, nothing saved'}</b>{it.status === 'confirmed' && <button className="btn sm" onClick={goManage}>Open Manage</button>}{it.status === 'confirmed' && it.undo && <button className="btn sm revert" title="Undo the change this response made" onClick={() => revert(it)}>Revert</button>}</div>}
          </div>);
        })}
        {!showHist && busy && <Thinking steps={steps} note={status} />}
        {!busy && left != null && left <= 10 && <div className="muted small">{left > 0 ? `${left} copilot question${left === 1 ? '' : 's'} left today on this demo` : 'That was your last copilot question for today on this demo'}</div>}
        <div ref={end} />
      </div>
      {editFrom && <div className="cp-edit"><span>Editing an earlier message. Sending replaces everything after it.</span><button className="btn sm ghost" onClick={() => { setEditFrom(null); setInput(''); }}>Cancel</button></div>}
      <form className="cp-in" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <textarea value={input} maxLength={MAX_CHARS} placeholder="Ask, or describe what you want done" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} aria-label="Message the copilot" />
        {busy || guiding ? <button type="button" className="btn stop" onClick={stop} title={busy ? 'Stop this response' : 'Stop the voiceover and the cursor'}>■ Stop</button> : <button className="btn primary" disabled={!input.trim()}>Send</button>}
      </form>
    </aside>
  );
}
