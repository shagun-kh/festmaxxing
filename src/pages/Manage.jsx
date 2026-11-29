import React, { useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { Card, Modal, Field, Chip, Signal } from '../components/ui.jsx';
import { nf, inr, dfmt, pct } from '../format.js';
import Experiments from '../components/Experiments.jsx';

const STATUS = { todo: 'To do', in_progress: 'In progress', blocked: 'Blocked', done: 'Done' };
const PTONE = { high: 'bad', medium: 'warn', low: 'neutral' };

export function TaskForm({ initial, onSave, onClose, title }) {
  const { tables } = useStore();
  const owners = [...new Set(tables.campaigns.map((c) => c.owner_name).filter(Boolean))];
  const [t, setT] = useState({ title: '', description: '', owner_name: '', campaign_id: '', due_date: '', status: 'todo', priority: 'medium', rationale: '', success_metric: '', ...initial });
  const set = (k) => (e) => setT((p) => ({ ...p, [k]: e.target.value }));
  return (
    <Modal title={title} onClose={onClose}>
      <div className="form">
        <div className="full"><Field label="Title"><input value={t.title} onChange={set('title')} autoFocus /></Field></div>
        <Field label="Owner"><input list="owners" value={t.owner_name} onChange={set('owner_name')} /><datalist id="owners">{owners.map((o) => <option key={o} value={o} />)}</datalist></Field>
        <Field label="Campaign"><select value={t.campaign_id} onChange={set('campaign_id')}><option value="">None / cross-campaign</option>{tables.campaigns.map((c) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select></Field>
        <Field label="Due date"><input type="date" value={t.due_date} onChange={set('due_date')} /></Field>
        <Field label="Priority"><select value={t.priority} onChange={set('priority')}><option>high</option><option>medium</option><option>low</option></select></Field>
        <Field label="Status"><select value={t.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Success metric"><input value={t.success_metric} onChange={set('success_metric')} placeholder="e.g. show rate ≥ 70%" /></Field>
        <div className="full"><Field label="Why (evidence)"><textarea rows={3} value={t.rationale} onChange={set('rationale')} /></Field></div>
        <div className="full"><Field label="Notes"><textarea rows={2} value={t.description} onChange={set('description')} /></Field></div>
      </div>
      <div className="row mt" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!t.title.trim()} onClick={() => onSave(t)}>Save task</button></div>
    </Modal>
  );
}

function CampaignForm({ initial, isNew, onClose }) {
  const { upsertRow, tables } = useStore();
  const nextId = () => { let i = tables.campaigns.length + 1; let id; do { id = `C${String(i).padStart(2, '0')}`; i++; } while (tables.campaigns.some((c) => c.campaign_id === id)); return id; };
  const [c, setC] = useState(() => (!isNew && initial) || { ...(initial || {}), campaign_id: nextId(), campaign_name: '', channel: '', target_audience: '', objective: '', owner_name: '', owner_id: '', status: 'active', budget_inr: '', planned_start_at: '', planned_end_at: '', notes: '', created_at: new Date().toISOString().slice(0, 19), ...Object.fromEntries(Object.entries(initial || {}).filter(([k, v]) => k !== 'campaign_id' && v != null)) });
  const set = (k) => (e) => setC((p) => ({ ...p, [k]: e.target.value }));
  const save = () => { const owner = tables.campaigns.find((x) => x.owner_name === c.owner_name); upsertRow('campaigns', { ...c, owner_id: owner?.owner_id || c.owner_id || null, budget_inr: c.budget_inr === '' ? null : Number(c.budget_inr), status: c.status || 'active' }, `${isNew ? 'Created' : 'Updated'} campaign ${c.campaign_name} (${c.campaign_id})`); onClose(); };
  return (
    <Modal title={isNew ? 'New campaign' : `Edit ${initial.campaign_name}`} onClose={onClose}>
      <div className="form">
        <Field label="Name"><input value={c.campaign_name || ''} onChange={set('campaign_name')} autoFocus /></Field>
        <Field label="Campaign ID"><input value={c.campaign_id} disabled={!isNew} onChange={set('campaign_id')} /></Field>
        <Field label="Channel"><input value={c.channel || ''} onChange={set('channel')} /></Field>
        <Field label="Owner"><input value={c.owner_name || ''} onChange={set('owner_name')} /></Field>
        <Field label="Status"><select value={c.status || 'active'} onChange={set('status')}><option>active</option><option>paused</option><option>stopped</option></select></Field>
        <Field label="Campaign budget (INR)" hint="Optional. Enables budget-used tracking."><input type="number" value={c.budget_inr ?? ''} onChange={set('budget_inr')} /></Field>
        <Field label="Planned start"><input type="date" value={(c.planned_start_at || '').slice(0, 10)} onChange={set('planned_start_at')} /></Field>
        <Field label="Planned end"><input type="date" value={(c.planned_end_at || '').slice(0, 10)} onChange={set('planned_end_at')} /></Field>
        <div className="full"><Field label="Target audience"><input value={c.target_audience || ''} onChange={set('target_audience')} /></Field></div>
        <div className="full"><Field label="Objective / notes"><textarea rows={2} value={c.objective || ''} onChange={set('objective')} /></Field></div>
      </div>
      <div className="row mt" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!String(c.campaign_name || '').trim() || !c.campaign_id} onClick={save}>Save campaign</button></div>
    </Modal>
  );
}

function DailyForm({ onClose, initial }) {
  const { tables, upsertRow, asOf } = useStore();
  const [r, setR] = useState({ campaign_id: tables.campaigns[0]?.campaign_id || '', activity_date: asOf, impressions: 0, clicks: 0, reported_reach: 0, landing_page_sessions: 0, registration_starts: 0, marketing_spend_inr: 0, ...Object.fromEntries(Object.entries(initial || {}).filter(([, v]) => v != null && v !== '')) });
  const set = (k) => (e) => setR((p) => ({ ...p, [k]: e.target.value }));
  const id = `AD-${r.campaign_id}-${(r.activity_date || '').slice(5, 7)}${(r.activity_date || '').slice(8, 10)}`;
  const existing = tables.daily.find((d) => d.activity_id === id);
  const save = () => { const c = tables.campaigns.find((x) => x.campaign_id === r.campaign_id); upsertRow('daily', { ...(existing || {}), campaign_name: c?.campaign_name, owner_name: c?.owner_name, owner_id: c?.owner_id, platform: existing?.platform || 'manual entry', ...r, activity_id: id }, `Logged daily results for ${c?.campaign_name} on ${r.activity_date} (spend ₹${r.marketing_spend_inr})`); onClose(); };
  return (
    <Modal title="Log daily campaign results" onClose={onClose}>
      <div className="form">
        <Field label="Campaign"><select value={r.campaign_id} onChange={set('campaign_id')}>{tables.campaigns.map((c) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select></Field>
        <Field label="Date"><input type="date" value={r.activity_date} onChange={set('activity_date')} /></Field>
        {[['marketing_spend_inr', 'Spend (INR, negative = credit)'], ['impressions', 'Impressions'], ['clicks', 'Clicks'], ['reported_reach', 'Reported reach'], ['landing_page_sessions', 'Landing-page sessions'], ['registration_starts', 'Registration starts']].map(([k, l]) => <Field key={k} label={l}><input type="number" value={r[k]} onChange={set(k)} /></Field>)}
      </div>
      {existing && <p className="note warn mt">A record already exists for this campaign and date ({id}): spend {inr(existing.marketing_spend_inr)}, {nf(existing.clicks)} clicks. Saving replaces it.</p>}
      <div className="row mt" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save and update analytics</button></div>
    </Modal>
  );
}

export default function Manage({ draft, clearDraft, action, clearAction }) {
  const s = useStore();
  const { state, tables, snapshot, today } = s;
  const [form, setForm] = useState(null); const [campForm, setCampForm] = useState(null); const [daily, setDaily] = useState(false);
  const [fStatus, setFStatus] = useState('open'); const [fOwner, setFOwner] = useState('');
  useEffect(() => { if (action) { const kind = action.kind || action; if (kind === 'campaign') setCampForm({ isNew: true, initial: action.initial }); if (kind === 'daily') setDaily(action.initial || true); clearAction(); } }, [action, clearAction]);
  useEffect(() => { if (draft) { setForm({ initial: draft, isNew: true }); clearDraft(); } }, [draft, clearDraft]);
  const cname = (id) => tables.campaigns.find((c) => c.campaign_id === id)?.campaign_name || (id ? id : '–');
  let tasks = state.tasks;
  if (fStatus === 'open') tasks = tasks.filter((t) => t.status !== 'done'); else if (fStatus !== 'all') tasks = tasks.filter((t) => t.status === fStatus);
  if (fOwner) tasks = tasks.filter((t) => t.owner_name === fOwner);
  const owners = [...new Set([...state.tasks.map((t) => t.owner_name), ...tables.campaigns.map((c) => c.owner_name)].filter(Boolean))];
  const overdue = (t) => t.status !== 'done' && t.due_date && t.due_date < today;
  const open = state.tasks.filter((t) => t.status !== 'done');
  return (
    <div className="grid">
      <Card title="Tasks and action items" sub={`${open.length} open · ${state.tasks.filter(overdue).length} overdue · ${state.tasks.filter((t) => t.status === 'done').length} done. Tasks created from the copilot are marked.`} right={<div className="row">
        <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Filter status"><option value="open">Open</option><option value="all">All</option>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select value={fOwner} onChange={(e) => setFOwner(e.target.value)} aria-label="Filter owner"><option value="">All owners</option>{owners.map((o) => <option key={o}>{o}</option>)}</select>
        <button className="btn primary" onClick={() => setForm({ initial: {}, isNew: true })}>+ New task</button></div>}>
        <div className="table-wrap"><table className="tbl"><thead><tr><th>Task</th><th>Campaign</th><th>Owner</th><th>Due</th><th>Priority</th><th>Status</th><th /></tr></thead>
          <tbody>{tasks.map((t) => <tr key={t.id}>
            <td style={{ maxWidth: 420, minWidth: 260 }}><b>{t.title}</b> {t.source === 'copilot' && <Chip tone="info">via copilot</Chip>}{t.rationale && <div className="muted small">{t.rationale}</div>}{t.success_metric && <div className="small">Success: {t.success_metric}</div>}</td>
            <td>{cname(t.campaign_id)}</td><td>{t.owner_name || '–'}</td>
            <td>{dfmt(t.due_date)} {overdue(t) && <Chip tone="bad">! overdue</Chip>}</td>
            <td><Chip tone={PTONE[t.priority]}>{t.priority}</Chip></td>
            <td><select value={t.status} onChange={(e) => s.updateTask(t.id, { status: e.target.value })} aria-label={`Status of ${t.title}`}>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
            <td className="row"><button className="btn sm" onClick={() => setForm({ initial: t, isNew: false })}>Edit</button><button className="btn sm danger" onClick={() => window.confirm(`Delete task "${t.title}"?`) && s.deleteTask(t.id)}>Delete</button></td></tr>)}
            {!tasks.length && <tr><td colSpan={7} className="muted">No tasks here yet. Create one, use a "+ Task" button on the Diagnose or Decide tabs, or ask the copilot to turn an insight into a task.</td></tr>}</tbody></table></div>
      </Card>
      <Card title="Campaigns" sub="Edit owner, status, budget and plan, add a campaign, or log daily results. Saved changes flow into every chart, signal and copilot answer." right={<div className="row"><button className="btn" onClick={() => setDaily(true)}>Log daily results</button><button className="btn primary" onClick={() => setCampForm({ isNew: true })}>+ New campaign</button></div>}>
        <div className="table-wrap"><table className="tbl"><thead><tr><th>Campaign</th><th>Channel</th><th>Owner</th><th>Status</th><th className="num">Budget</th><th className="num">Spend</th><th className="num">Used</th><th>Signal</th><th className="num">Open tasks</th><th /></tr></thead>
          <tbody>{snapshot.campaigns.filter((r) => r.campaign_id).map((r) => <tr key={r.campaign_id}><td><b>{r.campaign_name}</b><div className="muted small">{r.campaign_id} · {dfmt(r.planned_start_at)} to {dfmt(r.planned_end_at)}</div></td><td>{r.channel || '–'}</td><td>{r.owner_name || '–'}</td><td><Chip tone={r.status === 'active' ? 'good' : 'neutral'}>{r.status}</Chip></td><td className="num">{r.budget_inr ? inr(r.budget_inr) : '–'}</td><td className="num">{inr(r.spend)}</td><td className="num">{r.budget_inr ? <Chip tone={r.budget_used > 1 ? 'bad' : r.budget_used > 0.9 ? 'warn' : 'neutral'}>{pct(r.budget_used, 0)}</Chip> : '–'}</td><td><Signal action={r.signal.action} /></td><td className="num">{open.filter((t) => t.campaign_id === r.campaign_id).length}</td>
            <td><button className="btn sm" onClick={() => setCampForm({ isNew: false, initial: tables.campaigns.find((c) => c.campaign_id === r.campaign_id) })}>Edit</button></td></tr>)}</tbody></table></div>
      </Card>
      <Experiments />
      {(state.briefs || []).length > 0 && <Card title="Activation briefs" sub="Plans the copilot executed after your confirmation">
        <div className="tlist">{state.briefs.map((b) => <details key={b.id} className="brief"><summary><span className="tl-date">{dfmt(b.created_at.slice(0, 10)).slice(0, -5)}</span><b>{b.title}</b><small className="muted"> · {b.actions.length} action{b.actions.length === 1 ? '' : 's'}</small></summary>
          <p><b>Objective.</b> {b.objective}</p><p>{b.summary}</p>
          {b.success_metrics?.length > 0 && <ul>{b.success_metrics.map((x, k) => <li key={k}>{x}</li>)}</ul>}
          <ol>{b.actions.map((a, k) => <li key={k}><b>{a.label}</b>{a.detail ? ` · ${a.detail}` : ''}</li>)}</ol>
          {b.risks?.length > 0 && <p className="muted">Risks: {b.risks.join(' ')}</p>}
          <button className="btn sm danger" onClick={() => s.deleteBrief(b.id)}>Remove brief</button>
        </details>)}</div>
      </Card>}
      <div className="grid g2">
        <Card how={"Sums each owner\u2019s campaigns from the campaign table; open and overdue tasks are counted from the task list (overdue = due date before today and not done)."} title="Team workload" sub="Results and open work by owner">
          <div className="table-wrap"><table className="tbl"><thead><tr><th>Owner</th><th>Campaigns</th><th className="num">Spend</th><th className="num">{snapshot.phase === 'pre_event' ? 'Confirmed' : 'Attendees'}</th><th className="num">Open</th><th className="num">Late</th></tr></thead>
            <tbody>{snapshot.owners.map((o) => <tr key={o.owner_name}><td>{o.owner_name}</td><td className="small" style={{ whiteSpace: 'normal', minWidth: 120 }}>{o.campaigns.join(', ')}</td><td className="num">{inr(o.spend)}</td><td className="num">{nf(snapshot.phase === 'pre_event' ? o.confirmed : o.attendees)}</td><td className="num">{open.filter((t) => t.owner_name === o.owner_name).length}</td><td className="num">{state.tasks.filter((t) => t.owner_name === o.owner_name && overdue(t)).length}</td></tr>)}</tbody></table></div>
        </Card>
        <Card title="Activity log" sub="Every saved change, newest first">
          <div style={{ maxHeight: 260, overflow: 'auto', overflowWrap: 'anywhere' }}>{(state.log || []).slice(0, 60).map((l, i) => <div key={i} className="small" style={{ padding: '4px 0', borderBottom: '1px solid #f0f2f4' }}><span className="muted">{new Date(l.ts).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span> · {l.text}</div>)}{!(state.log || []).length && <p className="muted">No changes yet.</p>}</div>
        </Card>
      </div>
      {form && <TaskForm title={form.isNew ? 'New task' : 'Edit task'} initial={form.initial} onClose={() => setForm(null)} onSave={(t) => { if (form.isNew) s.addTask(t, 'manual'); else { const { id, ...rest } = t; s.updateTask(id, rest); } setForm(null); s.notify('Task saved'); }} />}
      {campForm && <CampaignForm {...campForm} onClose={() => setCampForm(null)} />}
      {daily && <DailyForm initial={daily === true ? null : daily} onClose={() => setDaily(false)} />}
    </div>
  );
}
