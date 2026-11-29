import React, { useRef, useState } from 'react';
import { useStore } from './store.jsx';
import { addDays, daysBetween } from './engine/metrics.js';
import { dfmt } from './format.js';
import Overview from './pages/Overview.jsx';
import Campaigns from './pages/Campaigns.jsx';
import Diagnose from './pages/Diagnose.jsx';
import Decide from './pages/Decide.jsx';
import Manage from './pages/Manage.jsx';
import DataPage from './pages/DataPage.jsx';
import Copilot from './components/Copilot.jsx';

const TABS = [['overview', 'Measure'], ['campaigns', 'Campaigns'], ['diagnose', 'Diagnose'], ['decide', 'Decide'], ['manage', 'Manage'], ['data', 'Data']];

export default function App() {
  const s = useStore();
  const fileRef = useRef(null);
  const [tab, setTab] = useState('overview');
  const [chat, setChat] = useState(() => window.innerWidth > 1100);
  const [taskDraft, setTaskDraft] = useState(null); // prefilled task from a dashboard insight
  if (s.loadError) return <div style={{ padding: 40 }}><div className="err">{s.loadError}</div></div>;
  if (!s.ready) return <div style={{ padding: 40 }} className="muted">Loading data and computing analytics…</div>;
  const { info, asOf, snapshot } = s;
  const total = daysBetween(info.start, info.end);
  const pos = daysBetween(info.start, asOf);
  const eventDay = info.eventStart?.slice(0, 10);
  const quick = [['Event eve', eventDay ? addDays(eventDay, -1) : null], ['Latest', info.end]].filter(([, d]) => d && d >= info.start && d <= info.end);
  const onUpload = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { await s.uploadWorkbook(f); } catch (x) { s.notify(x.message); } };
  const openTask = (draft) => { setTaskDraft(draft); setTab('manage'); };
  return (
    <div className="app">
      <div className="top">
        <div className="brand">Growth Command Center<small>{info.eventName} · attendee growth · {s.base.name}</small></div>
        <div className="asof" title="Every number in the app and the copilot is computed as of the end of this day. Later outcomes are hidden.">
          <b>AS OF</b>
          <input type="date" value={asOf} min={info.start} max={info.end} onChange={(e) => e.target.value && s.setAsOf(e.target.value)} aria-label="As-of date" />
          <input type="range" min={0} max={total} value={pos} onChange={(e) => s.setAsOf(addDays(info.start, Number(e.target.value)))} aria-label="As-of date slider" />
          {quick.map(([l, d]) => <button key={l} className="btn sm" onClick={() => s.setAsOf(d)}>{l}</button>)}
          <span className={`chip ${snapshot.phase === 'post_event' ? 'good' : snapshot.phase === 'during_event' ? 'warn' : 'info'}`}>{snapshot.phase === 'pre_event' ? `${snapshot.daysToEvent} days to event` : snapshot.phase === 'during_event' ? 'Event in progress' : 'Event finished'}</span>
        </div>
        <div className="spacer" />
        <span className="save" title="Where edits and tasks are stored">{s.saveStatus.text}{s.editCount ? ` · ${s.editCount} data edits` : ''}</span>
        <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={onUpload} style={{ display: 'none' }} />
        <button className="btn" title="Load a new or changed workbook (.xlsx). Every chart, signal and copilot answer recalculates from it." onClick={() => fileRef.current.click()}>⬆ Upload new data</button>
        {s.base.key !== 'original' && <button className="btn" onClick={() => s.useOriginal()}>Use original data</button>}
        <button className={`btn ${chat ? '' : 'primary'}`} onClick={() => setChat((c) => !c)}>{chat ? 'Hide copilot' : 'Ask the copilot'}</button>
      </div>
      <div className="body">
        <div className="main">
          <nav className="tabs">{TABS.map(([k, l]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</nav>
          {tab === 'overview' && <Overview />}
          {tab === 'campaigns' && <Campaigns openTask={openTask} />}
          {tab === 'diagnose' && <Diagnose openTask={openTask} />}
          {tab === 'decide' && <Decide openTask={openTask} />}
          {tab === 'manage' && <Manage draft={taskDraft} clearDraft={() => setTaskDraft(null)} />}
          {tab === 'data' && <DataPage />}
        </div>
        {chat && <Copilot onClose={() => setChat(false)} goManage={() => setTab('manage')} />}
      </div>
      {s.toast && <div className="toast">{s.toast}</div>}
    </div>
  );
}
