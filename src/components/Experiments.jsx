import React, { useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { Card, Modal, Field, Chip } from './ui.jsx';
import { nf, dfmt } from '../format.js';

const STATUS = { planned: ['Planned', 'neutral'], running: ['Running', 'info'], scaled: ['Scaled', 'good'], killed: ['Killed', 'bad'], inconclusive: ['Inconclusive', 'warn'] };
// Two-proportion test, 80% power, 5% significance: n per arm ≈ 16 · p(1 − p) / δ²
export const sampleSize = (p, d) => (p > 0 && p < 1 && d > 0 ? Math.ceil((16 * p * (1 - p)) / (d * d)) : null);

function ExperimentForm({ initial, onClose }) {
  const { saveExperiment, snapshot, tables } = useStore();
  const base = snapshot.totals.show_rate ?? snapshot.settings.assumedShowRate;
  const [x, setX] = useState({ hypothesis: '', campaign_id: '', primary_metric: '', guardrail_metric: '', guardrail_limit: '', sample_per_arm: '', scale_threshold: '', kill_threshold: '', decision_date: '', status: 'planned', ...initial });
  const [p, setP] = useState(String(Math.round(base * 1000) / 10)); const [d, setD] = useState('5');
  const set = (k) => (e) => setX((v) => ({ ...v, [k]: e.target.value }));
  const n = sampleSize(Number(p) / 100, Number(d) / 100);
  return (
    <Modal title={initial?.id ? 'Edit experiment' : 'New experiment'} onClose={onClose} wide>
      <div className="form">
        <div className="full"><Field label="Hypothesis" hint="If we do X for audience Y, metric Z will move by this much, because of this evidence."><textarea rows={2} value={x.hypothesis} onChange={set('hypothesis')} /></Field></div>
        <Field label="Campaign"><select value={x.campaign_id} onChange={set('campaign_id')}><option value="">None / cross-campaign</option>{tables.campaigns.map((c) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select></Field>
        <Field label="Primary metric"><input value={x.primary_metric} onChange={set('primary_metric')} placeholder="Show rate" /></Field>
        <Field label="Guardrail metric"><input value={x.guardrail_metric} onChange={set('guardrail_metric')} placeholder="Opt-out rate" /></Field>
        <Field label="Guardrail limit"><input value={x.guardrail_limit} onChange={set('guardrail_limit')} placeholder="Stays under 8%" /></Field>
        <Field label="Scale if"><input value={x.scale_threshold} onChange={set('scale_threshold')} placeholder="Lift of 5 points or more" /></Field>
        <Field label="Kill if"><input value={x.kill_threshold} onChange={set('kill_threshold')} placeholder="No lift, or guardrail broken" /></Field>
        <Field label="Sample size per arm"><input type="number" min="0" value={x.sample_per_arm} onChange={set('sample_per_arm')} /></Field>
        <Field label="Decision date"><input type="date" value={x.decision_date} onChange={set('decision_date')} /></Field>
        <Field label="Status"><select value={x.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <div className="full sizer">
          <div className="plan-k">Sample-size helper</div>
          <div className="row">
            <Field label="Baseline rate %" hint="Defaults to the current show rate"><input type="number" min="0" max="100" step="0.1" value={p} onChange={(e) => setP(e.target.value)} /></Field>
            <Field label="Lift to detect, points"><input type="number" min="0" step="0.1" value={d} onChange={(e) => setD(e.target.value)} /></Field>
            <div className="sizer-out"><b>{n == null ? '–' : nf(n)}</b> per arm</div>
            <button type="button" className="btn sm" disabled={n == null} onClick={() => setX((v) => ({ ...v, sample_per_arm: String(n) }))}>Use this</button>
          </div>
          <p className="sub">n per arm ≈ 16 × p(1 − p) ÷ δ², for 80% power at 5% significance, where p is the baseline rate and δ the lift to detect.</p>
        </div>
      </div>
      <div className="row mt" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!x.hypothesis.trim()} onClick={() => { saveExperiment({ ...x, sample_per_arm: x.sample_per_arm === '' ? null : Number(x.sample_per_arm) }); onClose(); }}>Save experiment</button></div>
    </Modal>
  );
}

export default function Experiments() {
  const { state, tables, deleteExperiment, today } = useStore();
  const [form, setForm] = useState(null); const list = state.experiments || [];
  useEffect(() => { const h = (e) => setForm({ ...(e.detail || {}) }); window.addEventListener('gc-exp-form', h); return () => window.removeEventListener('gc-exp-form', h); }, []);
  const cname = (id) => tables.campaigns.find((c) => c.campaign_id === id)?.campaign_name;
  return (
    <Card title="Experiments" sub="One card per test: the hypothesis, what decides it, and when" right={<button className="btn primary" onClick={() => setForm({})}>+ New experiment</button>}>
      {!list.length && <p className="muted small">No experiments yet. Add one with a hypothesis, a primary metric, a guardrail and the thresholds that will scale or kill it.</p>}
      <div className="exps">{list.map((x) => { const [l, tone] = STATUS[x.status] || STATUS.planned; const due = x.decision_date && x.decision_date < today && (x.status === 'planned' || x.status === 'running'); return (
        <div key={x.id} className="exp">
          <div className="exp-h"><Chip tone={due ? 'bad' : tone}>{due ? 'Decision overdue' : l}</Chip><span className="muted small">{[cname(x.campaign_id), x.decision_date && `decide by ${dfmt(x.decision_date)}`].filter(Boolean).join(' · ')}</span></div>
          <p className="exp-hyp">{x.hypothesis}</p>
          <dl>
            <div><dt>Primary metric</dt><dd>{x.primary_metric || '–'}</dd></div>
            <div><dt>Guardrail</dt><dd>{[x.guardrail_metric, x.guardrail_limit].filter(Boolean).join(': ') || '–'}</dd></div>
            <div><dt>Sample per arm</dt><dd>{x.sample_per_arm ? nf(x.sample_per_arm) : '–'}</dd></div>
            <div><dt>Scale if</dt><dd>{x.scale_threshold || '–'}</dd></div>
            <div><dt>Kill if</dt><dd>{x.kill_threshold || '–'}</dd></div>
          </dl>
          <div className="row"><button className="btn sm" onClick={() => setForm(x)}>Edit</button><button className="btn sm danger" onClick={() => deleteExperiment(x.id)}>Delete</button></div>
        </div>); })}</div>
      {form && <ExperimentForm initial={form} onClose={() => setForm(null)} />}
    </Card>
  );
}
