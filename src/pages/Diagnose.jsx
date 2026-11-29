import React, { useMemo, useState } from 'react';
import { useStore } from '../store.jsx';
import { computeSeries, computeSnapshot, addDays } from '../engine/metrics.js';
import { Card, LineChart, Chip } from '../components/ui.jsx';
import { nf, inr, pct, dfmt } from '../format.js';

const METRICS = { registrations: 'New registrations', identified: 'New identified people', spend: 'Spend', clicks: 'Clicks', sessions: 'Landing-page sessions', impressions: 'Impressions', confirmed_net: 'Net change in confirmed', opt_outs: 'Opt-outs', visitors: 'New verified visitors' };

// Sequential single-hue shading for the conversion matrix
const shade = (v, lo, hi) => { if (v == null) return {}; const t = hi > lo ? (v - lo) / (hi - lo) : 0.5; const steps = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#1b64be']; const i = Math.max(0, Math.min(4, Math.floor(t * 5))); return { background: steps[i], color: i >= 3 ? '#fff' : '#1f2328' }; };

export default function Diagnose({ openTask }) {
  const { snapshot: s, tables, asOf, settings, info } = useStore();
  const [metric, setMetric] = useState('registrations'); const [camp, setCamp] = useState(''); const [weekly, setWeekly] = useState(true);
  const se = useMemo(() => computeSeries(tables, camp || null), [tables, camp]);
  const cut = se.days.findIndex((d) => d > asOf); const n = cut === -1 ? se.days.length : cut;
  let labels = se.days.slice(0, n).map((d) => dfmt(d).slice(0, -5)); let data = se[metric].slice(0, n);
  if (weekly) { const l = []; const v = []; for (let i = 0; i < n; i += 7) { l.push(`wk ${labels[i]}`); v.push(data.slice(i, i + 7).reduce((a, b) => a + b, 0)); } labels = l; data = v; }
  const rows = s.campaigns.filter((r) => r.campaign_id);
  const pre = s.phase === 'pre_event';
  const stageCols = [['ctr', 'Impr → Click', 2], ['click_to_session', 'Click → Session', 0], ['identified_to_reg', 'Identified → Reg', 0], ['reg_to_confirmed', 'Reg → Confirmed', 0], ...(pre ? [] : [['show_rate', 'Confirmed → Attended', 0]])];
  const range = (k) => { const v = rows.map((r) => r[k]).filter((x) => x != null); return [Math.min(...v), Math.max(...v)]; };
  // What changed: last N days vs the N days before
  const W = settings.runRateDays;
  const prevSnap = useMemo(() => { const d = addDays(asOf, -W); return d >= info.start ? computeSnapshot(tables, d, settings) : null; }, [tables, asOf, W, settings, info.start]);
  const change = prevSnap ? rows.map((r) => { const p = prevSnap.campaigns.find((x) => x.campaign_id === r.campaign_id) || {}; const regNow = r.regs_last_window; const regPrev = p.regs_last_window ?? 0; const spNow = r.spend_last_window; const spPrev = p.spend_last_window ?? 0; return { name: r.campaign_name, regNow, regPrev, dReg: regNow - regPrev, spNow, spPrev, cprNow: regNow ? spNow / regNow : null, cprPrev: regPrev ? spPrev / regPrev : null }; }).sort((a, b) => a.dReg - b.dReg) : [];
  const top = s.bottlenecks.filter((b) => b.shortfall_vs_avg > 0.5).slice(0, 8);
  return (
    <div className="grid">
      <div className="grid g2">
        <Card how={"For each campaign and stage: rate = people out / people in. Portfolio rate = total out / total in across campaigns. People lost vs avg = people in × (portfolio rate − campaign rate). Rows are ranked by that number, so a small leak on a large campaign can outrank a big leak on a small one."} title="Biggest bottlenecks" sub="People lost at a stage compared with converting at the portfolio-average rate. Larger = more to gain by fixing it.">
          <div className="table-wrap"><table className="tbl"><thead><tr><th>Campaign</th><th>Stage</th><th className="num">Rate</th><th className="num">Portfolio</th><th className="num">People lost vs avg</th><th /></tr></thead>
            <tbody>{top.map((b, i) => <tr key={i}><td>{b.campaign_name}</td><td>{b.stage}</td><td className="num">{pct(b.rate)}</td><td className="num">{pct(b.portfolio_rate)}</td><td className="num"><b>{nf(b.shortfall_vs_avg)}</b></td><td><button className="btn sm" onClick={() => openTask({ title: `Fix ${b.stage} drop-off in ${b.campaign_name}`, campaign_id: b.campaign_id, owner_name: rows.find((r) => r.campaign_id === b.campaign_id)?.owner_name || '', rationale: `${b.stage} converts at ${pct(b.rate)} vs portfolio ${pct(b.portfolio_rate)} on ${nf(b.volume_in)} people: about ${nf(b.shortfall_vs_avg)} people lost versus average (as of ${asOf}).`, success_metric: `${b.stage} rate reaches ${pct(b.portfolio_rate)}` })}>+ Task</button></td></tr>)}
              {!top.length && <tr><td colSpan={6} className="muted">No campaign is materially below the portfolio average at any stage.</td></tr>}</tbody></table></div>
          <p className="sub mt">Stage totals: {s.stageSummary.map((x) => `${x.stage} ${pct(x.rate)} (${nf(x.dropped)} dropped)`).join(' · ')}</p>
        </Card>
        <Card how={"Impr → Click = clicks / impressions. Click → Session = sessions / clicks. Identified → Reg = registered / identified. Reg → Confirmed = confirmed / registered. Confirmed → Attended = attended / confirmed. Shading ranks each column from its lowest to highest value."} title="Conversion matrix" sub="Each stage's conversion by campaign. Darker = higher within the column.">
          <div className="table-wrap"><table className="tbl heat"><thead><tr><th>Campaign</th>{stageCols.map(([k, l]) => <th key={k} className="num">{l}</th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.campaign_id}><td>{r.campaign_name}</td>{stageCols.map(([k, , d]) => { const [lo, hi] = range(k); return <td key={k} className="h" style={shade(r[k], lo, hi)}>{pct(r[k], d || 1)}</td>; })}</tr>)}</tbody></table></div>
          <p className="sub mt">Impression and click rates use anonymous event counts; the other stages use identified people.</p>
        </Card>
      </div>
      <Card how={"Daily count of the chosen metric from the source records (optionally one campaign), summed into 7-day buckets when Weekly is ticked."} title="Trend" sub="What is moving, by day or week, up to the selected date" right={<div className="row">
        <select value={metric} onChange={(e) => setMetric(e.target.value)} aria-label="Metric">{Object.entries(METRICS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select value={camp} onChange={(e) => setCamp(e.target.value)} aria-label="Campaign"><option value="">All campaigns</option>{tables.campaigns.map((c) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select>
        <label className="row small"><input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} />Weekly</label></div>}>
        <LineChart labels={labels} valueFormat={metric === 'spend' ? (v) => inr(v) : nf} datasets={[{ label: `${METRICS[metric]}${camp ? ` · ${tables.campaigns.find((c) => c.campaign_id === camp)?.campaign_name}` : ''}`, data }]} />
      </Card>
      <Card how={"Registrations and spend in the trailing window ending on the selected date, compared with the same-length window just before it. Cost / reg = window spend / window registrations."} title={`What changed: last ${W} days vs the ${W} days before`} sub="Registrations and cost per registration by campaign, sorted by the biggest decline first">
        {prevSnap ? <div className="table-wrap"><table className="tbl"><thead><tr><th>Campaign</th><th className="num">Regs, last {W}d</th><th className="num">Regs, prior {W}d</th><th className="num">Change</th><th className="num">Spend, last {W}d</th><th className="num">Cost / reg now</th><th className="num">Cost / reg before</th></tr></thead>
          <tbody>{change.map((c) => <tr key={c.name}><td>{c.name}</td><td className="num">{nf(c.regNow)}</td><td className="num">{nf(c.regPrev)}</td><td className="num"><Chip tone={c.dReg > 0 ? 'good' : c.dReg < 0 ? 'bad' : 'neutral'}>{c.dReg > 0 ? '▲ +' : c.dReg < 0 ? '▼ ' : ''}{nf(c.dReg)}</Chip></td><td className="num">{inr(c.spNow)}</td><td className="num">{inr(c.cprNow)}</td><td className="num">{inr(c.cprPrev)}</td></tr>)}</tbody></table></div> : <p className="muted">Not enough history before this date to compare periods.</p>}
      </Card>
    </div>
  );
}
