import React from 'react';
import { useStore } from '../store.jsx';
import { Card, LineChart, Signal } from '../components/ui.jsx';
import { nf, inr, pct, dfmt, N } from '../format.js';
import { TRACK, trackerStatus } from '../engine/trackers.js';

// Sends a question to the copilot from anywhere in the app.
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
export const ask = (text) => window.dispatchEvent(new CustomEvent('gc-ask', { detail: text }));

// The whole product in three questions: will we hit the goal, what is holding us back, what do we do next.
export default function Brief({ go, openTask }) {
  const { snapshot: s, series, asOf, state, today, deleteTracker, info } = useStore();
  const trackers = state.trackers || []; const fmtT = (m, v) => (v == null ? '–' : TRACK[m]?.fmt === 'inr' ? inr(v) : TRACK[m]?.fmt === 'pct' ? pct(v) : nf(v));
  const T = s.totals; const pre = s.phase === 'pre_event'; const goal = s.goals[2];
  const value = pre ? s.projection.visitors : T.visitors; const gap = goal ? Math.round(goal.target - value) : null; const share = goal ? value / goal.target : null;
  const tone = share == null ? '' : share >= 1 ? 'good' : share >= 0.85 ? 'warn' : 'bad';
  const showRate = pre ? s.settings.assumedShowRate : T.show_rate; const walk = pre ? s.settings.assumedWalkIns : T.walk_in_visitors;
  const needed = goal && showRate ? Math.ceil((goal.target - walk) / showRate) : null;
  const headline = !goal ? 'No attendance goal is in force on this date.'
    : pre ? (gap > 0 ? `On the current pace we reach ${nf(value)} of ${nf(goal.target)} attendees: ${nf(gap)} short with ${nf(s.daysToEvent)} day${s.daysToEvent === 1 ? '' : 's'} to go.` : `On the current pace we reach ${nf(value)} attendees, ${nf(-gap)} above the goal of ${nf(goal.target)}.`)
      : (gap > 0 ? `${nf(value)} people attended against a goal of ${nf(goal.target)}: ${nf(gap)} short.` : `${nf(value)} people attended, ${nf(-gap)} above the goal of ${nf(goal.target)}.`);
  const cut = series.days.findIndex((d) => d > asOf); const n = cut === -1 ? series.days.length : cut;
  const labels = series.days.slice(0, n).map((d) => dfmt(d).slice(0, -5));
  const camps = s.campaigns.filter((r) => r.campaign_id); const cost = (r) => (pre ? r.cost_per_expected_attendee : r.cost_per_attendee);
  const ORDER = { 'Stop / cut': 0, Fix: 1 };
  const weak = camps.filter((r) => r.signal.action in ORDER).sort((a, b) => ORDER[a.signal.action] - ORDER[b.signal.action] || (cost(b) || 0) - (cost(a) || 0));
  const leak = s.bottlenecks.find((b) => b.shortfall_vs_avg > 0.5);
  const problems = [
    ...weak.slice(0, 2).map((r) => ({ key: r.campaign_id, signal: r.signal.action, title: r.campaign_name, text: cap(r.signal.reasons[0]), sub: r.signal.reasons.slice(1).join(' '), why: `Why is ${r.campaign_name} flagged ${r.signal.action}? Show me the evidence and what the data cannot establish.`, task: { title: `${r.signal.action}: ${r.campaign_name}`, campaign_id: r.campaign_id, owner_name: r.owner_name || '', priority: 'high', rationale: `${r.signal.reasons.join(' ')} (as of ${asOf})` }, owner: r.owner_name })),
    ...(leak ? [{ key: `leak-${leak.campaign_id}-${leak.stage}`, signal: null, title: `${leak.campaign_name}: ${leak.stage}`, text: `Converts at ${pct(leak.rate)} against ${pct(leak.portfolio_rate)} for the portfolio, about ${nf(leak.shortfall_vs_avg)} people lost.`, sub: 'The largest single leak in the funnel, measured in people.', why: `Where exactly does ${leak.campaign_name} lose people at ${leak.stage}, and what can the data establish about why?`, task: { title: `Fix ${leak.stage} drop-off in ${leak.campaign_name}`, campaign_id: leak.campaign_id, owner_name: camps.find((r) => r.campaign_id === leak.campaign_id)?.owner_name || '', priority: 'high', rationale: `${leak.stage} converts at ${pct(leak.rate)} vs portfolio ${pct(leak.portfolio_rate)}: about ${nf(leak.shortfall_vs_avg)} people lost (as of ${asOf})` }, owner: camps.find((r) => r.campaign_id === leak.campaign_id)?.owner_name }] : []),
  ].slice(0, 3);
  const budget = s.target?.marketing_budget_inr; const unspent = budget != null ? budget - T.spend : null;
  const scale = camps.filter((r) => r.signal.action === 'Scale').sort((a, b) => (cost(a) || 0) - (cost(b) || 0));
  const open = state.tasks.filter((t) => t.status !== 'done'); const overdue = open.filter((t) => t.due_date && t.due_date < today).length;
  const plan = `Set this up for my confirmation: ${weak[0] ? `${weak[0].signal.action === 'Stop / cut' ? 'stop' : 'fix'} ${weak[0].campaign_name}, ` : ''}${pre && unspent > 0 && scale.length ? `put the unspent ${inr(unspent)} behind ${scale.slice(0, 2).map((r) => r.campaign_name).join(' and ')}, ` : scale.length ? `back ${scale.slice(0, 2).map((r) => r.campaign_name).join(' and ')}, ` : ''}and give each owner involved one task due this week with a success metric.`;
  return (
    <div className="grid story">
      {!camps.length && <div className="starter"><div><b>This event is a blank page.</b><p>There are no campaigns or results yet for {info.eventName}. Tell the copilot about your audience and team and it will set up campaigns, a day-by-day task plan and trackers for you to confirm.</p></div><button className="btn primary" onClick={() => ask('Guide me: ask what you need, then build my strategy day by day.')}>Build my strategy with the Agentic Copilot</button></div>}
      {trackers.length > 0 && <Card title="Live trackers" sub="Numbers you asked to watch. They recalculate from the data whenever it or the date changes." how="Each tracker reads one metric from the same calculation as the rest of the app, for the whole event or one campaign, and compares it with the target you set. Before the event, attendees is the projection.">
        <div className="trk">{trackers.map((t) => { const st = trackerStatus(t, s); return <div key={t.id} className={`trk-i ${st.ok == null ? '' : st.ok ? 'good' : 'bad'}`}>
          <span>{t.label}</span><b>{fmtT(t.metric, st.value)}</b>
          <div className="meter"><div className={`meter-f ${st.ok == null ? '' : st.ok ? 'good' : 'bad'}`} style={{ width: `${Math.min(100, (st.share || 0) * 100)}%` }} /></div>
          <em>{st.lower ? 'at most' : 'at least'} {fmtT(t.metric, st.target)}{st.ok == null ? ' · no data yet' : st.ok ? ' · on track' : st.lower ? ' · over' : ' · behind'}{st.projected ? ' · projected' : ''}</em>
          <button className="btn sm ghost" onClick={() => deleteTracker(t.id)} aria-label={`Remove tracker ${t.label}`}>✕</button>
        </div>; })}</div>
      </Card>}
      <Card title="Will we hit the goal?" how={pre ? s.projection.note + ' Confirmed needed = (goal − assumed walk-ins) ÷ assumed show rate.' : 'Attendees = distinct external people with an admitted and verified check-in. Confirmed needed = (goal − walk-ins) ÷ show rate.'}>
        <div className="kpis st-goal">
          <div className="st-goal-l">
            <p className="st-lead">{headline}</p>
            <div className="ticket">
              <div className="tk-main">
                <div className="tile-l">{pre ? 'Projected attendees' : 'Verified attendees'}</div>
                <div className="tk-v">{nf(value)}{goal && <span> of {nf(goal.target)} goal</span>}</div>
                {goal && <div className="meter"><div className={`meter-f ${tone}`} style={{ width: `${Math.min(100, share * 100)}%` }} /></div>}
                <div className="tile-n">{goal ? `${pct(share, 0)} of goal` : 'No goal in force'}</div>
              </div>
              <div className="tk-perf" aria-hidden="true" />
              <dl className="tk-stub">
                <div><dt>Confirmed now</dt><dd>{nf(T.status.confirmed)}</dd></div>
                <div><dt>Confirmed needed</dt><dd>{needed == null ? '–' : nf(needed)}</dd></div>
                <div><dt>{pre ? 'Assumed show rate' : 'Show rate'}</dt><dd>{pct(showRate, 0)}</dd></div>
              </dl>
            </div>
    <div className="row"><button className="btn sm" onClick={() => ask(pre ? 'Are we on track for the attendee goal, and what would close the gap?' : 'Why did we miss or hit the attendee goal? Break the gap down.')}>Ask the Agentic Copilot</button><button className="btn sm ghost" onClick={() => go('overview')}>All metrics</button></div>
          </div>
          <div className="st-chart"><LineChart height={220} labels={labels} datasets={[{ label: 'Confirmed', data: series.cum.confirmed.slice(0, n) }, { label: 'Registered', data: series.cum.registrations.slice(0, n) }, { label: 'Registration goal', data: series.targetOnDay.slice(0, n).map((t) => t?.registration_goal ?? null), borderColor: N[2], backgroundColor: N[2], borderDash: [5, 4], stepped: true }]} /></div>
        </div>
      </Card>

      <div className="st-two">
      <Card title="What is holding us back?" sub={problems.length ? `The ${problems.length === 1 ? 'one thing' : `${problems.length} things`} costing the most attendees, from the data` : ''}>
        {!problems.length && <p className="muted small">No campaign is flagged Fix or Stop, and no funnel stage is materially below the portfolio average.</p>}
        <ol className="st-list">{problems.map((p, i) => <li key={p.key}>
          <span className="st-n">{i + 1}</span>
          <div className="st-b"><b>{p.title}</b>{p.signal && <> <Signal action={p.signal} /></>}<p>{p.text}</p>{p.sub && <small>{p.sub}</small>}</div>
          <div className="row"><button className="btn sm" onClick={() => ask(p.why)}>Ask why</button><button className="btn sm" onClick={() => openTask(p.task)}>+ Task{p.owner ? ` for ${p.owner.split(' ')[0]}` : ''}</button></div>
        </li>)}</ol>
        <div className="row mt"><button className="btn sm ghost" onClick={() => go('diagnose')}>Every bottleneck</button><button className="btn sm ghost" onClick={() => go('campaigns')}>Every campaign</button></div>
      </Card>

      <Card title="What do we do next?" sub="Moves the data supports right now">
        <ul className="st-next">
          {pre && unspent != null && unspent > 0 && <li><div><b>{inr(unspent)} is still unspent.</b><p>It is the only money that can still change this event. {scale.length ? `The campaigns flagged Scale are the place for it.` : ''}</p></div><button className="btn sm" onClick={() => go('decide')}>Open the planner</button></li>}
          {scale.length > 0 && <li><div><b>Back {scale.slice(0, 2).map((r) => r.campaign_name).join(' and ')}.</b><p>{scale.slice(0, 2).map((r) => `${r.campaign_name} costs ${inr(cost(r))} per ${pre ? 'expected ' : ''}attendee`).join('; ')}, against {inr(pre ? T.blended_cost_per_expected_attendee : T.blended_cost_per_attendee)} for the portfolio.</p></div><button className="btn sm" onClick={() => go('decide')}>See the signals</button></li>}
          <li><div><b>{open.length ? `${nf(open.length)} open task${open.length === 1 ? '' : 's'}${overdue ? `, ${nf(overdue)} overdue` : ''}.` : 'No tasks yet.'}</b><p>{open.length ? 'Owners, deadlines and campaign records are in Manage.' : 'Turn a problem above into a task, or let the copilot draft the whole plan.'}</p></div><button className="btn sm" onClick={() => go('manage')}>Open Manage</button></li>
        </ul>
        <button className="btn primary mt" onClick={() => ask(plan)}>Have the Agentic Copilot set this up</button>
        <p className="sub">It drafts one brief with every change. Nothing is saved until you confirm.</p>
      </Card>
      </div>
    </div>
  );
}
