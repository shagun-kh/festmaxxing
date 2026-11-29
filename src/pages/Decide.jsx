import React, { useMemo, useState } from 'react';
import { useStore } from '../store.jsx';
import { runScenario, DEFAULT_SETTINGS } from '../engine/metrics.js';
import { Card, Signal, Field, BarChart } from '../components/ui.jsx';
import { nf, inr, pct } from '../format.js';

const ORDER = { 'Stop / cut': 0, Fix: 1, Scale: 2, Maintain: 3, 'Too early': 4, Paused: 5, Stopped: 6 };
const TH = [['scaleRatio', 'Scale when cost ≤ × portfolio', 0.05], ['fixRatio', 'Fix when cost ≥ × portfolio', 0.05], ['stopRatio', 'Stop / cut when cost ≥ × portfolio', 0.1], ['minShowRate', 'Fix when show rate below', 0.01], ['maxOptOutRate', 'Fix when opt-out rate above', 0.01], ['minSample', 'Minimum registrations to judge', 1], ['assumedShowRate', 'Assumed show rate (pre-event only)', 0.01], ['assumedWalkIns', 'Assumed walk-ins (pre-event only)', 1], ['runRateDays', 'Pace window (days)', 1]];

export default function Decide({ openTask }) {
  const { snapshot: s, settings, setSettings, asOf } = useStore();
  const rows = s.campaigns.filter((r) => r.campaign_id).sort((a, b) => (ORDER[a.signal.action] ?? 9) - (ORDER[b.signal.action] ?? 9));
  const pre = s.phase === 'pre_event';
  const [spend, setSpend] = useState({}); const [el, setEl] = useState(0.7); const [cap, setCap] = useState('');
  const sc = useMemo(() => runScenario(s, Object.fromEntries(Object.entries(spend).filter(([, v]) => v !== '' && !Number.isNaN(Number(v))).map(([k, v]) => [k, Number(v)])), { elasticity: Number(el) || 0.7, capacity: cap ? Number(cap) : null }), [s, spend, el, cap]);
  const budget = s.target?.marketing_budget_inr; const goalV = s.target?.unique_external_visitors_goal;
  const shift = () => { // move the spend of Stop/Fix campaigns' excess to Scale campaigns, proportionally
    const cut = rows.filter((r) => r.signal.action === 'Stop / cut'); const up = rows.filter((r) => r.signal.action === 'Scale');
    if (!cut.length || !up.length) return;
    const freed = cut.reduce((a, r) => a + r.spend * 0.5, 0); const base = up.reduce((a, r) => a + r.spend, 0);
    const n = {}; for (const r of cut) n[r.campaign_id] = Math.round(r.spend * 0.5); for (const r of up) n[r.campaign_id] = Math.round(r.spend + (base ? (freed * r.spend) / base : freed / up.length)); setSpend(n);
  };
  const unspent = budget != null ? budget - s.totals.spend : null; const extra = sc.total_spend - sc.base_spend;
  const below = sc.rows.filter((r) => r.new_spend < r.base_spend);
  const useUnspent = () => { // put the money that is still unspent behind the Scale campaigns, in proportion to their spend
    const up = rows.filter((r) => r.signal.action === 'Scale'); if (!up.length || !(unspent > 0)) return;
    const base = up.reduce((a, r) => a + r.spend, 0); const n = {}; let left = Math.round(unspent);
    up.forEach((r, i) => { const add = i === up.length - 1 ? left : Math.round(base ? (unspent * r.spend) / base : unspent / up.length); left -= add; n[r.campaign_id] = Math.round(r.spend) + add; }); setSpend(n);
  };
  return (
    <div className="grid">
      <Card how={"ratio = campaign cost per attendee / portfolio cost per attendee (before the event: per expected attendee = confirmed × assumed show rate). Stop / cut if ratio ≥ stop threshold. Otherwise Fix if ratio ≥ fix threshold, or show rate < minimum, or opt-out rate > maximum. Otherwise Scale if ratio ≤ scale threshold. Otherwise Maintain. Campaigns with fewer registrations than the minimum sample show Too early. All thresholds are the editable values below."} title="Scale, fix or stop" sub={`Each campaign is judged against the portfolio on ${pre ? 'cost per expected attendee' : 'cost per verified attendee'}, show rate and opt-outs, using the thresholds below. As of ${asOf}.`}>
        <div className="table-wrap"><table className="tbl"><thead><tr><th>Campaign</th><th>Signal</th><th>Why (evidence)</th><th className="num">Spend</th><th className="num">{pre ? 'Confirmed' : 'Attended'}</th><th /></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.campaign_id}><td><b>{r.campaign_name}</b><div className="muted small">{r.owner_name}</div></td><td><Signal action={r.signal.action} /></td><td><ul className="reasons" style={{ marginTop: 0 }}>{r.signal.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul></td><td className="num">{inr(r.spend)}</td><td className="num">{nf(pre ? r.confirmed : r.attendees)}</td>
            <td><button className="btn sm" onClick={() => openTask({ title: `${r.signal.action}: ${r.campaign_name}`, campaign_id: r.campaign_id, owner_name: r.owner_name || '', priority: ['Stop / cut', 'Fix'].includes(r.signal.action) ? 'high' : 'medium', rationale: `${r.signal.reasons.join(' ')} (as of ${asOf})` })}>+ Task</button></td></tr>)}</tbody></table></div>
      </Card>
      <Card title="Thresholds and assumptions" sub="These drive the signals and pre-event projections everywhere, including the copilot. Changes are saved." right={<button className="btn sm" onClick={() => setSettings(DEFAULT_SETTINGS)}>Restore defaults</button>}>
        <div className="form" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
          {TH.map(([k, l, step]) => <Field key={k} label={l}><input type="number" step={step} value={settings[k]} onChange={(e) => e.target.value !== '' && setSettings({ [k]: Number(e.target.value) })} /></Field>)}
        </div>
      </Card>
      <Card how={"Projected attendees per campaign = baseline attendees × (new spend / current spend) ^ elasticity. Total = sum over campaigns + walk-ins, capped at capacity if you enter one. Elasticity and capacity are your assumptions, not data."} title="Budget re-allocation planner" sub="What-if: change spend per campaign and see projected attendees. This is a model, not an observation." right={<div className="row">{pre && unspent > 0 && <button className="btn sm primary" onClick={useUnspent}>Allocate the unspent {inr(unspent)} to Scale campaigns</button>}<button className="btn sm" onClick={shift}>{pre ? 'Next edition: shift 50% of Stop/cut spend' : 'Shift 50% of Stop/cut spend to Scale campaigns'}</button><button className="btn sm" onClick={() => setSpend({})}>Reset</button></div>}>
        {pre && unspent != null && <div className="note mb"><b>What can still change: {inr(Math.max(0, unspent))} is unspent</b> ({inr(budget)} budget in force − {inr(s.totals.spend)} already posted). Money already spent cannot be moved, so for this event raise spend only on the campaigns you want to back, up to that amount. {extra > 0 ? `This plan adds ${inr(extra)}${extra > unspent ? `, which is ${inr(extra - unspent)} more than is unspent` : `, leaving ${inr(unspent - extra)} unspent`}.` : ''}{below.length > 0 ? ` ${below.map((r) => r.campaign_name).join(', ')} ${below.length === 1 ? 'is' : 'are'} set below what is already spent: that models the next edition, not this event.` : ''}</div>}
        <div className="row mb">
          <Field label="Elasticity (assumption)" hint="1 = linear, lower = diminishing returns"><input type="number" step="0.05" min="0.1" max="1.2" value={el} onChange={(e) => setEl(e.target.value)} style={{ width: 120 }} /></Field>
          <Field label="Venue capacity (assumption, optional)" hint="Not in the data"><input type="number" value={cap} onChange={(e) => setCap(e.target.value)} placeholder="no cap" style={{ width: 150 }} /></Field>
        </div>
        <div className="table-wrap"><table className="tbl"><thead><tr><th>Campaign</th><th className="num">Current spend</th><th className="num">New spend</th><th className="num">Baseline attendees</th><th className="num">Projected</th><th className="num">Change</th></tr></thead>
          <tbody>{sc.rows.map((r) => <tr key={r.campaign_id}><td>{r.campaign_name}</td><td className="num">{inr(r.base_spend)}</td><td className="num"><input type="number" style={{ width: 110, textAlign: 'right' }} value={spend[r.campaign_id] ?? r.base_spend} onChange={(e) => setSpend((p) => ({ ...p, [r.campaign_id]: e.target.value }))} aria-label={`New spend ${r.campaign_name}`} /></td><td className="num">{nf(r.base_attendees)}</td><td className="num">{nf(r.projected_attendees)}</td><td className="num">{r.projected_attendees - r.base_attendees >= 0 ? '+' : ''}{nf(r.projected_attendees - r.base_attendees)}</td></tr>)}
            <tr><td><b>Total incl. {nf(sc.assumptions.walkIns)} walk-ins</b></td><td className="num"><b>{inr(sc.base_spend)}</b></td><td className="num"><b>{inr(sc.total_spend)}</b></td><td className="num"><b>{nf(sc.total_base_attendees)}</b></td><td className="num"><b>{nf(sc.total_projected_attendees)}</b></td><td className="num"><b>{sc.total_projected_attendees - sc.total_base_attendees >= 0 ? '+' : ''}{nf(sc.total_projected_attendees - sc.total_base_attendees)}</b></td></tr></tbody></table></div>
        <p className="sub mt">{budget != null && <>Budget in force {inr(budget)}: plan is {sc.total_spend <= budget ? `within budget by ${inr(budget - sc.total_spend)}` : `OVER budget by ${inr(sc.total_spend - budget)}`}. </>}{goalV != null && <>Attendee goal {nf(goalV)}: projected {pct(sc.total_projected_attendees / goalV, 0)} of goal. </>}{sc.capped && 'Capped at the capacity you entered. '}{sc.assumptions.note}{pre && ` Baseline before the event = confirmed × assumed show rate.`}</p>
        {pre && s.projection?.visitors != null && Math.round(sc.total_base_attendees) !== Math.round(s.projection.visitors) && <p className="sub">Why the baseline of {nf(sc.total_base_attendees)} differs from Overview's projection of {nf(s.projection.visitors)}: the planner counts only people already confirmed ({nf(s.totals.status.confirmed)} × {pct(sc.assumptions.showRate, 0)} assumed show rate + walk-ins). Overview also adds the {nf(s.projection.visitors - sc.total_base_attendees)} attendees expected from registrations still to come in the {nf(s.daysToEvent)} day{s.daysToEvent === 1 ? '' : 's'} left at the current pace.</p>}
        <div className="mt"><BarChart height={230} labelBars={false} labels={sc.rows.map((r) => r.campaign_name.split(' ').slice(0, 2).join(' '))} datasets={[{ label: 'Baseline attendees', data: sc.rows.map((r) => Math.round(r.base_attendees)) }, { label: 'Projected attendees', data: sc.rows.map((r) => Math.round(r.projected_attendees)) }]} /></div>
      </Card>
    </div>
  );
}
