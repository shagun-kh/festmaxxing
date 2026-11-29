import React, { useEffect, useRef, useState } from 'react';
import { useStore } from './store.jsx';
import { addDays, daysBetween } from './engine/metrics.js';
import { dfmt } from './format.js';
import { Icon } from './components/ui.jsx';
import Overview from './pages/Overview.jsx';
import Campaigns from './pages/Campaigns.jsx';
import Diagnose from './pages/Diagnose.jsx';
import Decide from './pages/Decide.jsx';
import Manage from './pages/Manage.jsx';
import DataPage from './pages/DataPage.jsx';
import Copilot from './components/Copilot.jsx';

const TABS = [
  ['overview', 'Overview', 'home', 'Event overview', 'Funnel, targets, budget and projection'],
  ['campaigns', 'Campaigns', 'megaphone', 'Campaign performance', 'KPIs, costs and signals for every campaign'],
  ['diagnose', 'Diagnose', 'search', 'Diagnose', 'Bottlenecks, conversion by stage and what changed'],
  ['decide', 'Decide', 'scale', 'Decide', 'What to scale, fix or stop, and where to move budget'],
  ['manage', 'Manage', 'check', 'Manage execution', 'Tasks, owners, deadlines and campaign records'],
  ['data', 'Data', 'db', 'Data', 'Source records, uploads and edits'],
];

export default function App() {
  const s = useStore();
  const fileRef = useRef(null); const menuRef = useRef(null);
  const [tab, setTab] = useState('overview');
  const [chat, setChat] = useState(() => window.innerWidth > 1440);
  const [taskDraft, setTaskDraft] = useState(null); // prefilled task from a dashboard insight
  const [manageAction, setManageAction] = useState(null);
  const [menu, setMenu] = useState(false);
  const [nav, setNav] = useState(false);
  useEffect(() => { const h = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  if (s.loadError) return <div style={{ padding: 40 }}><div className="err">{s.loadError}</div></div>;
  if (!s.ready) return <div style={{ padding: 40 }} className="muted">Loading the dataset</div>;
  const { info, asOf, snapshot } = s;
  const total = daysBetween(info.start, info.end);
  const pos = daysBetween(info.start, asOf);
  const eventDay = info.eventStart?.slice(0, 10);
  const afterEvent = info.eventEnd && info.end > info.eventEnd.slice(0, 10);
  const quick = [['Event eve', eventDay ? addDays(eventDay, -1) : null], [afterEvent ? 'See final results' : 'Latest', info.end]].filter(([, d]) => d && d >= info.start && d <= info.end);
  const onUpload = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { await s.uploadWorkbook(f); } catch (x) { s.notify(x.message); } };
  const openTask = (draft) => { setTaskDraft(draft); setTab('manage'); document.querySelector('.content')?.scrollTo(0, 0); };
  const go = (k) => { setTab(k); setNav(false); document.querySelector('.content')?.scrollTo(0, 0); };
  const cur = TABS.find((t) => t[0] === tab);
  const open = s.state.tasks.filter((t) => t.status !== 'done').length;
  const phase = snapshot.phase === 'pre_event' ? ['info', `${snapshot.daysToEvent} day${snapshot.daysToEvent === 1 ? '' : 's'} to event`] : snapshot.phase === 'during_event' ? ['warn', 'Event in progress'] : ['good', 'Event finished'];
  const create = (fn) => () => { setMenu(false); fn(); };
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
          <nav className="tabs">{TABS.map(([k, l, ic]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => go(k)}><Icon name={ic} />{l}{k === 'manage' && open > 0 && <span className="count">{open}</span>}</button>)}</nav>
        </div>
        <div className="side-sec">
          <button className="side-cta" onClick={() => { setChat(true); setNav(false); }}><Icon name="chat" /><div><b>Ask the copilot</b><small>Answers from your data</small></div></button>
          <div className="save" title="Where edits and tasks are stored"><span className="live-dot" />{s.saveStatus.text}{s.editCount ? ` · ${s.editCount} data edits` : ''}</div>
        </div>
      </aside>
      {nav && <div className="scrim" onClick={() => setNav(false)} />}
      <div className="main">
        <div className="top">
          <button className="btn icon burger" onClick={() => setNav(true)} aria-label="Open menu"><Icon name="menu" /></button>
          <div className="crumbs">Events <span>›</span> {info.eventName} <span>›</span> <b>{cur[1]}</b></div>
          <div className="spacer" />
          <div className="asof" title="Every number in the app and the copilot is computed as of the end of this day. Later outcomes are hidden.">
            <b>As of</b>
            <input type="date" value={asOf} min={info.start} max={info.end} onChange={(e) => e.target.value && s.setAsOf(e.target.value)} aria-label="As-of date" />
            <input type="range" min={0} max={total} value={pos} onChange={(e) => s.setAsOf(addDays(info.start, Number(e.target.value)))} aria-label="As-of date slider" />
            {quick.map(([l, d]) => <button key={l} className={`seg ${asOf === d ? 'on' : ''}`} onClick={() => s.setAsOf(d)}>{l}</button>)}
          </div>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={onUpload} style={{ display: 'none' }} />
          <button className="btn" title="Load a new or changed workbook (.xlsx). Every chart, signal and copilot answer recalculates from it." onClick={() => fileRef.current.click()}><Icon name="upload" />Upload new data</button>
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
            </div>}
          </div>
          <button className={`btn icon ${chat ? 'on' : ''}`} onClick={() => setChat((c) => !c)} aria-label={chat ? 'Hide copilot' : 'Ask the copilot'} title={chat ? 'Hide copilot' : 'Ask the copilot'}><Icon name="chat" /></button>
        </div>
        <div className="content">
          <header className="page-h">
            <div><h1>{cur[3]}</h1><p><span className={`chip ${phase[0]}`}><span className="live-dot" />{phase[1]}</span> As of {dfmt(asOf)} · {cur[4]}</p></div>
          </header>
          {tab === 'overview' && <Overview go={go} />}
          {tab === 'campaigns' && <Campaigns openTask={openTask} />}
          {tab === 'diagnose' && <Diagnose openTask={openTask} />}
          {tab === 'decide' && <Decide openTask={openTask} />}
          {tab === 'manage' && <Manage draft={taskDraft} clearDraft={() => setTaskDraft(null)} action={manageAction} clearAction={() => setManageAction(null)} />}
          {tab === 'data' && <DataPage />}
        </div>
      </div>
      <Copilot hidden={!chat} onClose={() => setChat(false)} goManage={() => setTab('manage')} openTask={openTask} />
      {s.toast && <div className="toast">{s.toast}</div>}
    </div>
  );
}
