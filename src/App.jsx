import React, { useEffect, useRef, useState } from 'react';
import { useStore } from './store.jsx';
import { addDays, daysBetween } from './engine/metrics.js';
import { dfmt } from './format.js';
import { Icon, Modal, Field } from './components/ui.jsx';
import { ask } from './pages/Brief.jsx';
import Brief from './pages/Brief.jsx';
import Overview from './pages/Overview.jsx';
import Campaigns from './pages/Campaigns.jsx';
import Diagnose from './pages/Diagnose.jsx';
import Decide from './pages/Decide.jsx';
import Manage from './pages/Manage.jsx';
import DataPage from './pages/DataPage.jsx';
import Copilot from './components/Copilot.jsx';

const TABS = [
  ['brief', 'Brief', 'home', 'The brief', 'Three questions, answered from the data'],
  ['overview', 'Overview', 'home', 'Event overview', 'Funnel, targets, budget and projection'],
  ['campaigns', 'Campaigns', 'megaphone', 'Campaign performance', 'KPIs, costs and signals for every campaign'],
  ['diagnose', 'Diagnose', 'search', 'Diagnose', 'Bottlenecks, conversion by stage and what changed'],
  ['decide', 'Decide', 'scale', 'Decide', 'What to scale, fix or stop, and where to move budget'],
  ['manage', 'Manage', 'check', 'Manage execution', 'Tasks, owners, deadlines and campaign records'],
  ['data', 'Data', 'db', 'Data', 'Source records, uploads and edits'],
];

// Start from scratch: the only facts a blank event needs. Everything else is built in the app, by hand or with the copilot.
function ScratchForm({ today, onClose, onCreate }) {
  const plus = (d, n) => addDays(d, n);
  const [f, setF] = useState({ name: '', start: plus(today, 30), end: plus(today, 31), goal: 2000, budget: 300000 });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const goal = Number(f.goal); const budget = Number(f.budget); const ok = f.name.trim() && f.start >= today && f.end >= f.start && goal > 0 && budget >= 0;
  return (
    <Modal title="Start from scratch" onClose={onClose}>
      <p className="sub mb">A blank event with no campaigns or results. The copilot then asks a few questions and builds the strategy with you, day by day. Your demo data comes back any time from the mode menu.</p>
      <div className="form">
        <div className="full"><Field label="Event name"><input value={f.name} onChange={set('name')} placeholder="For example: Mumbai Indie Fest" autoFocus /></Field></div>
        <Field label="First event day"><input type="date" min={today} value={f.start} onChange={set('start')} /></Field>
        <Field label="Last event day"><input type="date" min={f.start} value={f.end} onChange={set('end')} /></Field>
        <Field label="Attendee goal"><input type="number" min="1" value={f.goal} onChange={set('goal')} /></Field>
        <Field label="Marketing budget (INR)"><input type="number" min="0" value={f.budget} onChange={set('budget')} /></Field>
      </div>
      <p className="sub mt">Registration goal is set to {Math.ceil(goal / 0.75).toLocaleString('en-IN')} (attendee goal ÷ a 75% show rate). You can change both later.</p>
      <div className="row mt" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!ok} onClick={() => onCreate({ name: f.name.trim(), start: f.start, end: f.end, goal, regGoal: Math.ceil(goal / 0.75), budget })}>Create and start the guide</button></div>
    </Modal>
  );
}

// Two layouts over the same pages and data. '2' is the co-work view (conversation beside a live canvas, opening on the Brief);
// '1' is the classic sidebar dashboard. ?v=1 or ?v=2 in the address picks one; otherwise the last choice in this browser.
function initialLayout() {
  const q = new URLSearchParams(window.location.search).get('v'); if (q === '1' || q === '2') return q;
  try { const v = localStorage.getItem('gc-layout'); if (v === '1' || v === '2') return v; } catch { /* storage blocked */ }
  return '2';
}

export default function App() {
  const s = useStore();
  const fileRef = useRef(null); const menuRef = useRef(null);
  const [layout, setLayoutState] = useState(initialLayout); const v2 = layout === '2';
  const [tab, setTab] = useState(() => (initialLayout() === '2' ? 'brief' : 'overview'));
  const [welcome, setWelcome] = useState(() => { try { const force = new URLSearchParams(window.location.search).has('welcome'); return force || (!navigator.webdriver && !localStorage.getItem('gc-welcome-v1')); } catch { return false; } });
  const closeWelcome = () => { setWelcome(false); try { localStorage.setItem('gc-welcome-v1', '1'); } catch { /* storage blocked */ } };
  useEffect(() => { if (!welcome) return undefined; const k = (e) => { if (e.key === 'Escape') closeWelcome(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [welcome]);
  const [chat, setChat] = useState(() => window.innerWidth > (initialLayout() === '2' ? 1100 : 1440));
  const [taskDraft, setTaskDraft] = useState(null); // prefilled task from a dashboard insight
  const [manageAction, setManageAction] = useState(null);
  const [menu, setMenu] = useState(false);
  const [nav, setNav] = useState(false);
  const [dialog, setDialog] = useState(null); const [ws, setWs] = useState(false); const wsRef = useRef(null);
  const [sim, setSim] = useState(false); const simRef = useRef(null);
  useEffect(() => () => clearInterval(simRef.current), []);
  useEffect(() => { const h = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); if (wsRef.current && !wsRef.current.contains(e.target)) setWs(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  // The copilot can open any of the app's forms already filled in (fill_form tool). Nothing saves until the user presses Save.
  useEffect(() => { const h = (e) => { const { form, fields } = e.detail || {}; if (form === 'task') { setTaskDraft(fields || {}); setTab('manage'); } if (form === 'campaign') { setManageAction({ kind: 'campaign', initial: fields }); setTab('manage'); } if (form === 'daily_results') { setManageAction({ kind: 'daily', initial: fields }); setTab('manage'); } if (form === 'experiment') { setTab('manage'); setTimeout(() => window.dispatchEvent(new CustomEvent('gc-exp-form', { detail: fields })), 150); } }; window.addEventListener('gc-form', h); return () => window.removeEventListener('gc-form', h); }, []);
  useEffect(() => { const h = () => setDialog('scratch'); window.addEventListener('gc-scratch', h); return () => window.removeEventListener('gc-scratch', h); }, []);
  useEffect(() => { const h = () => setChat(true); window.addEventListener('gc-ask', h); return () => window.removeEventListener('gc-ask', h); }, []);
  const setLayout = (v) => { try { localStorage.setItem('gc-layout', v); } catch { /* storage blocked */ } const u = new URL(window.location.href); if (u.searchParams.has('v')) { u.searchParams.set('v', v); window.history.replaceState(null, '', u); } setLayoutState(v); setTab((t) => (v === '2' ? (t === 'overview' ? 'brief' : t) : t === 'brief' ? 'overview' : t)); if (v === '2' && window.innerWidth > 1100) setChat(true); };
  if (s.loadError) return <div style={{ padding: 40 }}><div className="err">{s.loadError}</div></div>;
  if (!s.ready) return <div className="boot" role="status"><svg viewBox="0 0 32 32" width="56" height="56" aria-hidden="true"><path d="M5 10h22v3.5a2.5 2.5 0 0 0 0 5V22H5v-3.5a2.5 2.5 0 0 0 0-5z" /></svg><b>FestMaxx</b><span>Loading the dataset</span><i /></div>;
  const { info, asOf, snapshot } = s;
  const total = daysBetween(info.start, info.end);
  const pos = daysBetween(info.start, asOf);
  const eventDay = info.eventStart?.slice(0, 10);
  const afterEvent = info.eventEnd && info.end > info.eventEnd.slice(0, 10);
  const quick = [['Event eve', eventDay ? addDays(eventDay, -1) : null], [afterEvent ? 'See final results' : 'Latest', info.end]].filter(([, d]) => d && d >= info.start && d <= info.end);
  // Simulate journey: replay the campaign from its first day, one day per tick, so every number on screen moves.
  const stopSim = () => { clearInterval(simRef.current); simRef.current = null; setSim(false); };
  const startSim = () => { let d = info.start; s.setAsOf(d); setSim(true); clearInterval(simRef.current); simRef.current = setInterval(() => { d = addDays(d, 1); if (d > info.end) { stopSim(); return; } s.setAsOf(d); }, 300); };
  const pick = (d) => { if (simRef.current) stopSim(); s.setAsOf(d); };
  const onUpload = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { await s.uploadWorkbook(f); } catch (x) { s.notify(x.message); } };
  const openTask = (draft) => { setTaskDraft(draft); setTab('manage'); document.querySelector('.content')?.scrollTo(0, 0); if (window.innerWidth <= 1100) setChat(false); };
  const go = (k) => { setTab(k); setNav(false); document.querySelector('.content')?.scrollTo(0, 0); };
  const cur = TABS.find((t) => t[0] === tab);
  const open = s.state.tasks.filter((t) => t.status !== 'done').length;
  const phase = snapshot.phase === 'pre_event' ? ['info', `${snapshot.daysToEvent} day${snapshot.daysToEvent === 1 ? '' : 's'} to event`] : snapshot.phase === 'during_event' ? ['warn', 'Event in progress'] : ['good', 'Event finished'];
  const create = (fn) => () => { setMenu(false); fn(); };
  const asofCtl = (
    <div className={`asof ${sim ? 'simming' : ''}`} title="Every number in the app and the copilot is computed as of the end of this day. Later outcomes are hidden.">
      <b>As of</b>
      <input type="date" value={asOf} min={info.start} max={info.end} onChange={(e) => e.target.value && pick(e.target.value)} aria-label="As-of date" />
      <input type="range" min={0} max={total} value={pos} onChange={(e) => pick(addDays(info.start, Number(e.target.value)))} aria-label="As-of date slider" />
      {quick.map(([l, d]) => <button key={l} className={`seg ${!sim && asOf === d ? 'on' : ''}`} onClick={() => pick(d)}>{l}</button>)}
      {total > 1 && <button className={`seg sim ${sim ? 'on' : ''}`} onClick={sim ? stopSim : startSim} title="Replays the campaign day by day from the first date, so you can watch every number, chart and signal change. Click again to stop.">{sim ? '■ Stop' : <>▶ Simulate<span className="lbl"> journey</span></>}</button>}
    </div>
  );
  const scratch = s.base.key.startsWith('scratch:');
  const wsDo = (fn) => () => { setWs(false); fn(); };
  const workspace = (
    <div className="menu-wrap ws-wrap" ref={wsRef}>
      <button className="btn ws" data-event={info.eventName} onClick={() => setWs((m) => !m)} aria-haspopup="menu" aria-expanded={ws} title={`${info.eventName} · ${s.base.name}${s.editCount ? ` · ${s.editCount} data edits` : ''} · ${s.saveStatus.text}. Switch between the demo data and a blank event, or reset everything.`}><span className="live-dot" /><span className="lbl2">{scratch ? 'From scratch' : s.base.key === 'original' ? 'Demo data' : 'Uploaded data'}</span><span className="caret">▾</span></button>
      {ws && <div className="menu" role="menu">
        <div className="menu-l">{info.eventName}{s.editCount ? ` · ${s.editCount} edits` : ''}</div>
        <button role="menuitem" onClick={wsDo(() => { if (s.base.key !== 'original') s.useOriginal(); })}><Icon name="db" />Demo data{s.base.key === 'original' ? ' ✓' : ''}</button>
        <button role="menuitem" onClick={wsDo(() => setDialog('scratch'))}><Icon name="plus" />Start from scratch…</button>
        <hr />
        <button role="menuitem" onClick={wsDo(() => setDialog('reset'))}><Icon name="home" />Reset the dashboard…</button>
      </div>}
    </div>
  );
  const dialogs = (<>
    {dialog === 'reset' && <Modal title="Reset the dashboard?" onClose={() => setDialog(null)}>
      <p>This goes back to the original demo data and clears every task, data edit, plan, experiment, tracker, changed assumption and the copilot conversation saved in this browser. It cannot be undone.</p>
      <div className="row mt" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => setDialog(null)}>Cancel</button><button className="btn primary" onClick={async () => { setDialog(null); stopSim(); window.dispatchEvent(new Event('gc-new-chat')); await s.resetAll(); setTab(v2 ? 'brief' : 'overview'); }}>Reset everything</button></div>
    </Modal>}
    {welcome && <div className="modal-bg" onClick={closeWelcome}><div className="modal welcome" role="dialog" aria-modal="true" aria-label="Welcome to FestMaxx" onClick={(e) => e.stopPropagation()}>
      <button className="btn sm ghost welcome-x" onClick={closeWelcome} aria-label="Close">✕</button>
      <svg viewBox="0 0 32 32" width="44" height="44" aria-hidden="true"><path fill="#0f5bff" d="M5 10h22v3.5a2.5 2.5 0 0 0 0 5V22H5v-3.5a2.5 2.5 0 0 0 0-5z" /></svg>
      <h2>Welcome to FestMaxx</h2><p>First time here? This is a growth command center for one event: it tells you if you will hit the attendee goal, what is holding you back, and what to do next. Pick a way in.</p>
      <div className="welcome-opts">
        <button onClick={() => { closeWelcome(); setChat(true); setTimeout(() => window.dispatchEvent(new Event('gc-tour')), 350); }}><b>Take a guided tour</b><span>About two minutes. A cursor walks you through every view and explains it, with voice and subtitles.</span></button>
        <button onClick={() => { closeWelcome(); setChat(true); setTimeout(() => document.querySelector('.cp-in textarea')?.focus(), 350); }}><b>Use the Agentic Copilot</b><span>Ask anything about the data, or describe what you want done. It shows the evidence on screen and does the work for you to confirm.</span></button>
      </div>
      <button className="welcome-skip" onClick={closeWelcome}>Explore on my own</button>
    </div></div>}
    {dialog === 'scratch' && <ScratchForm today={s.today} onClose={() => setDialog(null)} onCreate={async (f) => { setDialog(null); stopSim(); window.dispatchEvent(new Event('gc-new-chat')); await s.startScratch(f); setTab(v2 ? 'brief' : 'overview'); setChat(true); setTimeout(() => ask(`I am starting from scratch. The event is ${f.name}, from ${f.start} to ${f.end}. The goal is ${f.goal} attendees with a budget of ₹${f.budget}. Guide me: ask what you need, then build my strategy day by day.`), 900); }} />}
  </>);
  const actions = (<>
    <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={onUpload} style={{ display: 'none' }} />
    <button className="btn" title="Load a new or changed workbook (.xlsx). Every chart, signal and copilot answer recalculates from it." onClick={() => fileRef.current.click()}><Icon name="upload" /><span className="lbl">{v2 ? 'Upload data' : 'Upload new data'}</span></button>
    <div className="menu-wrap" ref={menuRef}>
      <button className="btn primary" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}><Icon name="plus" />Create<span className="caret">▾</span></button>
      {menu && <div className="menu" role="menu">
        <div className="menu-l">Create new</div>
        <button role="menuitem" onClick={create(() => { setTaskDraft({}); setTab('manage'); })}><Icon name="check" />Task</button>
        <button role="menuitem" onClick={create(() => { setManageAction('campaign'); setTab('manage'); })}><Icon name="megaphone" />Campaign</button>
        <button role="menuitem" onClick={create(() => { setManageAction('daily'); setTab('manage'); })}><Icon name="chart" />Daily results entry</button>
        <hr />
        <button role="menuitem" onClick={create(() => fileRef.current.click())}><Icon name="upload" />Import workbook (.xlsx)</button>
        {s.base.key !== 'original' && <button role="menuitem" onClick={create(() => s.useOriginal())}><Icon name="db" />Use original data</button>}
        <hr />
        <button role="menuitem" onClick={create(() => setLayout(v2 ? '1' : '2'))}><Icon name="home" />{v2 ? 'Switch to the classic dashboard' : 'Switch to the new co-work view'}</button>
      </div>}
    </div>
    <button className={`btn icon ${chat ? 'on' : ''}`} onClick={() => setChat((c) => !c)} aria-label={chat ? 'Hide the Agentic Copilot' : 'Open the Agentic Copilot'} title={chat ? 'Hide the Agentic Copilot' : 'Open the Agentic Copilot'}><Icon name="chat" /></button>
  </>);
  const tabBtn = ([k, l, ic]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => go(k)}><Icon name={ic} />{l}{k === 'manage' && open > 0 && <span className="count">{open}</span>}</button>;
  const pages = (
    <div className="content">
      <header className="page-h">
        <div><h1>{cur[3]}</h1><p><span className={`chip ${phase[0]}`}><span className="live-dot" />{phase[1]}</span> As of {dfmt(asOf)} · {cur[4]}</p></div>
      </header>
      {tab === 'brief' && <Brief go={go} openTask={openTask} />}
      {tab === 'overview' && <Overview go={go} />}
      {tab === 'campaigns' && <Campaigns openTask={openTask} />}
      {tab === 'diagnose' && <Diagnose openTask={openTask} />}
      {tab === 'decide' && <Decide openTask={openTask} />}
      {tab === 'manage' && <Manage draft={taskDraft} clearDraft={() => setTaskDraft(null)} action={manageAction} clearAction={() => setManageAction(null)} />}
      {tab === 'data' && <DataPage />}
    </div>
  );
  const copilot = <Copilot hidden={!chat} onClose={() => setChat(false)} goManage={() => setTab('manage')} openTask={openTask} />;

  if (v2) return (
    <div className="app v2">
      <div className="top">
        <div className="logo"><span className="logo-mark" aria-hidden="true" />FestMaxx</div>
        <div className="spacer" />
        {workspace}
        {asofCtl}
        {actions}
      </div>
      <div className="v2-body">
        <div className="main">
          <nav className="tabs" aria-label="Views">{tabBtn(TABS[0])}<span className="tabs-l">Detail</span>{TABS.slice(1).map(tabBtn)}</nav>
          {pages}
        </div>
        {chat && <div className="scrim v2-scrim" onClick={() => setChat(false)} />}
        {copilot}
      </div>
      {dialogs}
      {s.toast && <div className="toast">{s.toast}</div>}
    </div>
  );
  return (
    <div className="app">
      <aside className={`side ${nav ? 'open' : ''}`}>
        <div className="logo"><span className="logo-mark" aria-hidden="true" />FestMaxx<small>Growth center</small></div>
        <div className="side-sec">
          <div className="side-l">Event</div>
          <div className="side-box"><span className="dot-ic"><Icon name="calendar" /></span><div><b>{info.eventName}</b><small>{dfmt(info.eventStart)}{info.eventEnd && info.eventEnd.slice(0, 10) !== info.eventStart?.slice(0, 10) ? ` to ${dfmt(info.eventEnd)}` : ''}</small></div></div>
          <div className="side-l">Dataset</div>
          <div className="side-box brand"><span className="dot-ic"><Icon name="db" /></span><div><b>{s.base.key === 'original' ? 'Original data' : 'Uploaded data'}</b><small title={s.base.name}>{s.base.name}</small></div></div>
        </div>
        <div className="side-sec grow">
          <div className="side-l">Menu</div>
          <nav className="tabs">{TABS.slice(1).map(tabBtn)}</nav>
        </div>
        <div className="side-sec">
          <button className="side-cta" onClick={() => { setChat(true); setNav(false); }}><Icon name="chat" /><div><b>Agentic Copilot</b><small>Answers and acts on your data</small></div></button>
          <div className="save" title="Where edits and tasks are stored"><span className="live-dot" />{s.saveStatus.text}{s.editCount ? ` · ${s.editCount} data edits` : ''}</div>
        </div>
      </aside>
      {nav && <div className="scrim" onClick={() => setNav(false)} />}
      <div className="main">
        <div className="top">
          <button className="btn icon burger" onClick={() => setNav(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <div className="crumbs">Events <span>›</span> {info.eventName} <span>›</span> <b>{cur[1]}</b></div>
          <div className="spacer" />
          {workspace}
          {asofCtl}
          {actions}
        </div>
        {pages}
      </div>
      {copilot}
      {dialogs}
      {s.toast && <div className="toast">{s.toast}</div>}
    </div>
  );
}
