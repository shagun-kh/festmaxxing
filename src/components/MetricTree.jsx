import React, { useState } from 'react';
import { useStore } from '../store.jsx';
import { Card, Field } from './ui.jsx';
import { nf, pct } from '../format.js';

// North Star and its inputs, read straight from the snapshot, plus a planning calculator.
export default function MetricTree() {
  const { snapshot: s, settings, setSettings } = useStore();
  const T = s.totals; const pre = s.phase === 'pre_event'; const goal = s.goals[2]?.target ?? null;
  const rate = (a, b) => (b ? a / b : null);
  const regRate = rate(T.registrations, T.identified); const confRate = rate(T.status.confirmed, T.registrations); const showRate = pre ? null : T.show_rate;
  const days = Object.values(s.ops.byDay || {}).map((d) => d.visitors); const peakShare = !pre && T.visitors && days.length ? Math.max(...days) / T.visitors : null;
  const [target, setTarget] = useState(''); const [show, setShow] = useState(''); const [walk, setWalk] = useState(''); const [cap, setCap] = useState(settings.venueCapacityPerDay ?? '');
  const num = (v, d) => (v === '' || v == null || !Number.isFinite(Number(v)) ? d : Number(v));
  const dShow = showRate ?? s.settings.assumedShowRate; const dWalk = pre ? s.settings.assumedWalkIns : T.walk_in_visitors;
  const tg = num(target, goal ?? 0); const sr = Math.min(1, Math.max(0.01, num(show, Math.round(dShow * 1000) / 10) / 100)); const wk = Math.max(0, num(walk, dWalk)); const capacity = num(cap, null);
  const needed = Math.max(0, Math.ceil((tg - wk) / sr)); const perPoint = Math.round(needed * 0.01); const gap = needed - T.status.confirmed;
  const share = peakShare ?? 1; const peak = Math.round(tg * share); const over = capacity != null && capacity > 0 && peak > capacity;
  const nodes = [
    ['People identified', nf(T.identified), 'distinct external people'],
    ['Identified to registered', pct(regRate, 0), `${nf(T.registrations)} registered`],
    ['Registered to confirmed', pct(confRate, 0), `${nf(T.status.confirmed)} confirmed`],
    ['Show rate', pct(showRate ?? s.settings.assumedShowRate, 0), showRate == null ? 'assumed until the event' : `${nf(T.registered_visitors)} attended`],
    ['Walk-ins', nf(pre ? s.settings.assumedWalkIns : T.walk_in_visitors), pre ? 'assumed until the event' : 'no registration'],
  ];
  return (
    <Card title="Metric tree" sub="The North Star and the inputs that produce it" how={'North Star = distinct external people with an admitted and verified check-in. Inputs: identified = distinct external people seen by the date; identified to registered = registrations / identified; registered to confirmed = currently confirmed / registrations; show rate = registered attendees / confirmed; walk-ins = attendees with no registration. Identified x the three rates + walk-ins = the North Star. Before the event the North Star is the projection from Overview, and show rate and walk-ins are the assumptions set on the Decide tab. Calculator: confirmed needed = (target attendees - expected walk-ins) / show rate. One point of show rate = confirmed needed x 0.01 attendees. Implied peak day = target x the busiest day\'s share of unique attendees in the loaded data (100% when no gate data exists yet), compared with the capacity you enter. Capacity is your input; the data has none.'}>
      <div className="mtree">
        <div className="mt-star"><span>North Star</span><b>{nf(pre ? s.projection.visitors : T.visitors)}</b><em>{pre ? 'projected unique attendees' : 'unique verified attendees'}{goal != null ? ` · goal ${nf(goal)}` : ''}</em></div>
        <div className="mt-nodes">{nodes.map(([l, v, n], i) => <div key={l} className="mt-node"><span>{l}</span><b>{v}</b><em>{n}</em>{i < nodes.length - 1 && <i aria-hidden="true">{i === nodes.length - 2 ? '+' : '×'}</i>}</div>)}</div>
      </div>
      <div className="mt-calc">
        <div className="plan-k">Confirmed registrations needed</div>
        <div className="form mt-form">
          <Field label="Target attendees"><input type="number" min="0" value={target} placeholder={goal != null ? String(goal) : ''} onChange={(e) => setTarget(e.target.value)} /></Field>
          <Field label="Show rate %"><input type="number" min="1" max="100" step="0.1" value={show} placeholder={String(Math.round(dShow * 1000) / 10)} onChange={(e) => setShow(e.target.value)} /></Field>
          <Field label="Expected walk-ins"><input type="number" min="0" value={walk} placeholder={String(dWalk)} onChange={(e) => setWalk(e.target.value)} /></Field>
          <Field label="Venue capacity per day"><input type="number" min="0" value={cap} placeholder="not in the data" onChange={(e) => setCap(e.target.value)} onBlur={() => { const v = cap === '' ? null : Number(cap); if (v !== (settings.venueCapacityPerDay ?? null)) setSettings({ venueCapacityPerDay: v }); }} /></Field>
        </div>
        <p className="mt-out"><b>{nf(needed)}</b> confirmed registrations needed, {gap > 0 ? `${nf(gap)} more than the ${nf(T.status.confirmed)} confirmed now` : `already covered by the ${nf(T.status.confirmed)} confirmed now`}. Each point of show rate is worth about {nf(perPoint)} attendees.</p>
        <p className="sub">({nf(tg)} target − {nf(wk)} walk-ins) ÷ {(sr * 100).toFixed(1)}% show rate. Implied peak day: {nf(peak)} people ({pct(share, 0)} of attendees on the busiest day{peakShare == null ? ', assumed until gate data exists' : ', from this data'}).</p>
        {over && <div className="note warn mt">The implied peak day of {nf(peak)} is above the capacity of {nf(capacity)} per day by {nf(peak - capacity)}.</div>}
        {capacity == null && <p className="sub">Enter a venue capacity to check the peak day against it.</p>}
      </div>
    </Card>
  );
}
