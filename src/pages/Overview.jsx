import React, { useState } from 'react';
import { useStore } from '../store.jsx';
import { Card, Tile, LineChart, BarChart, Chip, Signal, Segmented, ProgressList, DonutChart } from '../components/ui.jsx';
import { nf, inr, pct, dfmt, compact, SERIES } from '../format.js';

export function Funnel({ stages }) {
  const max = Math.max(...stages.map((s) => s.value), 1);
  return (
    <div className="funnel">
      {stages.map((s, i) => (
        <div className="funnel-row" key={s.key}>
          <div>{s.label}</div>
          <div className="funnel-track"><div className="funnel-bar" style={{ width: `${(s.value / max) * 100}%` }} title={`${s.label}: ${nf(s.value)}`} /></div>
          <div><span className="v">{nf(s.value)}</span>{i > 0 && s.conv_from_prev != null && <span className="c"> · {pct(s.conv_from_prev)}</span>}</div>
        </div>
      ))}
    </div>
  );
}

const TASK_TONE = { todo: 'neutral', in_progress: 'info', blocked: 'bad', done: 'good' };
const TASK_LABEL = { todo: 'To do', in_progress: 'In progress', blocked: 'Blocked', done: 'Done' };

export default function Overview({ go }) {
  const { snapshot: s, series, asOf, state, today } = useStore();
  const [win, setWin] = useState('14');
  const T = s.totals; const g = s.goals;
  const tone = (p) => (p == null ? '' : p >= 1 ? 'good' : p >= 0.85 ? 'warn' : 'bad');
  const cut = series.days.findIndex((d) => d > asOf); const n = cut === -1 ? series.days.length : cut;
  const labels = series.days.slice(0, n).map((d) => dfmt(d).slice(0, -5));
  const tOn = (k) => series.targetOnDay.slice(0, n).map((t) => t?.[k] ?? null);
  const anon = s.funnel.filter((f) => f.kind === 'anonymous'); const ppl = s.funnel.filter((f) => f.kind === 'people');
  ppl[0] = { ...ppl[0], conv_from_prev: null };
  const pre = s.phase === 'pre_event';
  const days = Object.entries(s.ops.byDay).sort();
  // Registrations bar chart: daily bars for a recent window, weekly bars for all time
  let bl; let bd;
  if (win === 'all') { bl = []; bd = []; for (let i = 0; i < n; i += 7) { bl.push(labels[i]); bd.push(series.registrations.slice(i, Math.min(i + 7, n)).reduce((a, b) => a + b, 0)); } } else { const w = Number(win); bl = labels.slice(Math.max(0, n - w), n); bd = series.registrations.slice(Math.max(0, n - w), n); }
  const winTotal = bd.reduce((a, b) => a + b, 0);
  let lastIdx = bd.length - 1; while (lastIdx > 0 && !bd[lastIdx]) lastIdx--;
  const camps = s.campaigns.filter((r) => r.campaign_id);
  const outKey = pre ? 'confirmed' : 'attendees';
  const outTotal = camps.reduce((a, r) => a + r[outKey], 0) + (pre ? 0 : T.walk_in_visitors);
  const byCamp = [...camps].sort((a, b) => b[outKey] - a[outKey]).map((r) => ({ label: r.campaign_name, value: r[outKey], display: nf(r[outKey]), share: outTotal ? `${((r[outKey] / outTotal) * 100).toFixed(0)}%` : '', title: `${r.campaign_name}: ${nf(r[outKey])}` }));
  if (!pre && T.walk_in_visitors) byCamp.push({ label: 'Walk-ins (no campaign)', value: T.walk_in_visitors, display: nf(T.walk_in_visitors), share: `${((T.walk_in_visitors / outTotal) * 100).toFixed(0)}%` });
  const openTasks = state.tasks.filter((t) => t.status !== 'done').sort((a, b) => String(a.due_date || '9').localeCompare(String(b.due_date || '9')));
  const overdue = openTasks.filter((t) => t.due_date && t.due_date < today).length;
  const ORDER = { 'Stop / cut': 0, Fix: 1, Scale: 2, Maintain: 3 };
  const sig = [...camps].sort((a, b) => (ORDER[a.signal.action] ?? 9) - (ORDER[b.signal.action] ?? 9));
  return (
    <div className="grid">
      {!s.target && <div className="note warn">No target plan is in force on this date, so targets are not shown.</div>}
      <div className="tiles">
        <Tile icon="users" label={pre ? 'Projected attendees' : 'Verified attendees'} value={nf(pre ? s.projection.visitors : T.visitors)} target={g[2] ? nf(g[2].target) : null} pctVal={g[2] ? (pre ? g[2].projected_pct : g[2].pct) : null} tone={tone(pre ? g[2]?.projected_pct : g[2]?.pct)} note={pre ? `Assumes ${pct(s.settings.assumedShowRate, 0)} show rate. No one has attended yet.` : `${nf(T.registered_visitors)} registered + ${nf(T.walk_in_visitors)} walk-ins`} />
        <Tile icon="ticket" label="Registrations" value={nf(T.registrations)} target={g[1] ? nf(g[1].target) : null} pctVal={g[1]?.pct} tone={tone(g[1]?.pct)} note={pre && g[1]?.required_daily != null ? `Need ${nf(g[1].required_daily, 1)}/day, running at ${nf(g[1].current_daily, 1)}/day` : `${pct(g[1]?.pct, 0)} of goal · distinct people`} />
        <Tile icon="target" label="Identified people" value={nf(T.identified)} target={g[0] ? nf(g[0].target) : null} pctVal={g[0]?.pct} tone={tone(g[0]?.pct)} note={Object.entries(T.identified_by_source).map(([k, v]) => `${nf(v)} ${k.replace('_', '-')}`).join(' · ')} />
        <Tile icon="wallet" label="Spend vs budget" value={inr(T.spend)} target={g[3] ? `₹${compact(g[3].target)}` : null} pctVal={g[3]?.pct} tone={g[3]?.pct > 1 ? 'bad' : ''} note={g[3] ? `${inr(g[3].target - T.spend)} unspent${pre ? ` · projected ${inr(s.projection.spend)}` : ''}` : ''} />
        <Tile icon="shield" label="Confirmed now" value={nf(T.status.confirmed)} note={`${pct(T.registrations ? T.status.confirmed / T.registrations : null, 0)} of registrations · ${nf(T.status.cancelled)} cancelled`} />
        <Tile icon="door" label="Show rate" value={pre ? '–' : pct(T.show_rate)} note={pre ? 'Not observable before the event' : `${nf(T.registered_visitors)} of ${nf(T.status.confirmed)} confirmed attended`} />
        <Tile icon="rupee" label={pre ? 'Cost per registration' : 'Cost per attendee'} value={pre ? inr(T.cost_per_registration) : inr(T.blended_cost_per_attendee)} note={pre ? 'Spend / registered people' : 'Spend / campaign-attributed attendees'} />
        <Tile icon="list" label="Open tasks" value={nf(openTasks.length)} note={overdue ? `${overdue} overdue` : openTasks.length ? 'None overdue' : 'Nothing assigned yet'} />
      </div>

      <div className="grid g21">
        <Card title="Registrations" sub={`${win === 'all' ? 'All time, by week' : `Last ${win} days`} · ${nf(winTotal)} new registrations`} right={<Segmented value={win} onChange={setWin} options={[['14', '14 days'], ['30', '30 days'], ['all', 'All time']]} />} how="Count of distinct external people whose registration was created on each day (or summed per 7-day bucket for All time), up to the selected date. The most recent bar is highlighted.">
          <BarChart height={250} labelBars={false} legend={false} skipTicks labels={bl} datasets={[{ label: 'New registrations', data: bd, backgroundColor: bd.map((_, i) => (i === lastIdx ? '#257de0' : '#bcd6f8')), hoverBackgroundColor: '#257de0', maxBarThickness: 34 }]} />
        </Card>
        <Card title={pre ? 'Confirmed by campaign' : 'Attendees by campaign'} sub={`${nf(outTotal)} ${pre ? 'confirmed registrations' : 'verified attendees'}`} how={pre ? 'Registrations whose latest status is confirmed, grouped by the campaign on the registration. Share = campaign / total.' : 'Verified attendees grouped by the campaign on their registration; walk-ins have no campaign. Share = group / all verified attendees.'}>
          <ProgressList items={byCamp} />
        </Card>
      </div>

      <div className="grid g21">
        <Card title="Campaign signals" sub="What to scale, fix or stop right now" right={<button className="btn sm" onClick={() => go('decide')}>Open Decide</button>} how="Each campaign's cost per attendee is compared with the portfolio average, together with show rate and opt-out rate, using the thresholds on the Decide tab.">
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>Campaign</th><th>Owner</th><th className="num">Spend</th><th className="num">{pre ? 'Confirmed' : 'Attended'}</th><th className="num">{pre ? 'Cost / expected' : 'Cost / attendee'}</th><th>Signal</th></tr></thead>
            <tbody>{sig.map((r) => <tr key={r.campaign_id}><td><span className="avatar">{(r.campaign_name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('')}</span><b>{r.campaign_name}</b></td><td>{r.owner_name || '–'}</td><td className="num">{inr(r.spend)}</td><td className="num">{nf(r[outKey])}</td><td className="num">{inr(pre ? r.cost_per_expected_attendee : r.cost_per_attendee)}</td><td><Signal action={r.signal.action} /></td></tr>)}</tbody>
          </table></div>
        </Card>
        <Card title="Open tasks" sub={`${openTasks.length} open · ${overdue} overdue`} right={<button className="btn sm" onClick={() => go('manage')}>Open Manage</button>}>
          <div className="tlist">{openTasks.slice(0, 5).map((t) => <div key={t.id} className="tl-row"><div className="tl-date">{t.due_date ? dfmt(t.due_date).slice(0, -5) : 'No date'}</div><div className="tl-main"><b>{t.title}</b><small>{t.owner_name || 'Unassigned'}{t.source === 'copilot' ? ' · via copilot' : ''}</small></div><Chip tone={t.due_date && t.due_date < today ? 'bad' : TASK_TONE[t.status]}>{t.due_date && t.due_date < today ? 'Overdue' : TASK_LABEL[t.status]}</Chip></div>)}
            {!openTasks.length && <p className="muted small">No open tasks. Create one from the Create menu, a "+ Task" button on Diagnose or Decide, or by asking the copilot.</p>}</div>
        </Card>
      </div>

      <div className="grid g2">
        <Card how={"Identified = distinct external people whose first_seen_at is on or before the selected date and who came through a campaign. Started registration = those with a registration_start interaction. Registered = distinct external people with a registration created by the date. Confirmed = registrations whose latest status version on the date is confirmed. Attended = distinct external people with at least one check-in that is admitted AND verified. Each percentage = this stage / previous stage. Duplicate rows with the same stable ID are counted once."} title="Identified funnel" sub="Distinct external people at each stage · % of the previous stage">
          <Funnel stages={ppl} />
          <p className="sub mt">Walk-ins ({nf(T.walk_in_visitors)}) attend without a campaign or registration and are counted in attendees but not in this funnel.</p>
        </Card>
        <Card how={"Each registration takes the status of its latest history version dated on or before the selected date. Ever cancelled / waitlisted = any version with that status; reconfirmed = those whose latest status is confirmed."} title="Registration status" sub="Latest status per registration on the selected date">
          <DonutChart labels={['Confirmed', 'Cancelled', 'Interested', 'Waitlisted']} data={[T.status.confirmed, T.status.cancelled, T.status.interested, T.status.waitlisted]} colors={SERIES.slice(0, 4)} center={nf(T.registrations)} sub="registered" />
          <p className="sub mt">{nf(T.ever_cancelled)} were cancelled at some point, {nf(T.reconfirmed_after_cancel)} of them are confirmed again. {nf(T.ever_waitlisted)} were ever waitlisted, {nf(T.waitlist_to_confirmed)} now confirmed. {nf(T.opted_out_people)} people opted out of messages.</p>
        </Card>
      </div>

      <div className="grid g2">
        <Card how={"% of target = actual / target. Gap = target − actual. Before the event: projected = actual + (average per day over the trailing pace window) × days left; projected attendees = projected registrations × current confirmed share × assumed show rate + assumed walk-ins. After the event the projection equals the actual. The assumptions are editable in the Decide tab."} title="Targets vs actuals" sub={s.target ? `Plan in force: ${s.target.target_version} (effective ${dfmt(s.target.effective_at)})` : ''}>
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>Goal</th><th className="num">Actual</th><th className="num">Target</th><th className="num">%</th><th className="num">Gap</th><th className="num">{pre ? 'Projected' : 'Final'}</th><th>Status</th></tr></thead>
            <tbody>{g.map((x) => { const money = x.isBudget; const f = money ? inr : (v) => nf(v); const ok = money ? x.projected <= x.target : x.on_track; return (
              <tr key={x.label}><td>{x.label}</td><td className="num">{f(x.actual)}</td><td className="num">{f(x.target)}</td><td className="num">{pct(x.pct, 0)}</td><td className="num">{f(x.gap)}</td><td className="num">{f(Math.round(x.projected))}</td><td><Chip tone={ok ? 'good' : 'bad'}>{money ? (ok ? 'Within budget' : 'Over budget') : ok ? (pre ? 'On track' : 'Met') : pre ? 'Behind pace' : 'Missed'}</Chip></td></tr>); })}</tbody>
          </table></div>
          <p className="sub mt">{s.projection.note}</p>
          {s.targetVersions.length > 1 && <p className="sub">Target history: {s.targetVersions.map((v) => `${v.target_version} from ${dfmt(v.effective_at)} (${nf(v.unique_external_visitors_goal)} visitors, ${inr(v.marketing_budget_inr)})`).join(' → ')}</p>}
        </Card>
        <Card how={"Sum of the daily platform counts (impressions, clicks, landing-page sessions) for all campaign-days on or before the selected date, after removing duplicate activity_id rows. Click rate = clicks / impressions. Session rate = sessions / clicks."} title="Awareness activity (anonymous)" sub="Platform event counts. These are not unique people.">
          <Funnel stages={anon.map((a, i) => (i === 0 ? { ...a, conv_from_prev: null } : a))} />
          <p className="sub mt">Summed daily reach: {nf(T.reach_sum)} (double-counts people across days) · Anonymous registration-form starts: {nf(T.reg_starts_anon)}</p>
        </Card>
      </div>

      <div className="grid g2">
        <Card how={"For each day: running count of distinct external people registered up to that day; running net count of registrations whose status became or stopped being confirmed; and the registration_goal from the target version in force that day (latest effective_at on or before it)."} title="Registrations vs goal" sub="Cumulative, with the goal in force on each day">
          <LineChart labels={labels} datasets={[{ label: 'Registered', data: series.cum.registrations.slice(0, n) }, { label: 'Currently confirmed', data: series.cum.confirmed.slice(0, n), borderColor: '#00b894', backgroundColor: '#00b894' }, { label: 'Registration goal', data: tOn('registration_goal'), borderColor: '#9aa0a6', backgroundColor: '#9aa0a6', borderDash: [5, 4], stepped: true }]} />
        </Card>
        <Card how={"Running sum of marketing_spend_inr per day (negative values are vendor credits) against marketing_budget_inr of the target version in force that day."} title="Spend vs approved budget" sub="Cumulative posted spend, with the budget in force on each day">
          <LineChart labels={labels} valueFormat={(v) => inr(v)} datasets={[{ label: 'Spend', data: series.cum.spend.slice(0, n), fill: true, backgroundColor: 'rgba(37,125,224,.08)' }, { label: 'Budget', data: tOn('marketing_budget_inr'), borderColor: '#9aa0a6', backgroundColor: '#9aa0a6', borderDash: [5, 4], stepped: true }]} />
        </Card>
      </div>

      {!pre && <Card title="Attendance at the gate" sub="Only admitted and verified check-ins by external people count as attendance" how="Per event day: unique visitors = distinct external people with an admitted and verified check-in that day. The other columns count check-in records by source (scanner, manual) and by outcome (denied, pending, unverified). Duplicate event IDs are counted once.">
        <div className="table-wrap"><table className="tbl">
          <thead><tr><th>Day</th><th className="num">Unique visitors</th><th className="num">Check-in records</th><th className="num">Scanner</th><th className="num">Manual</th><th className="num">Denied</th><th className="num">Pending</th><th className="num">Unverified</th></tr></thead>
          <tbody>{days.map(([d, v]) => <tr key={d}><td>{dfmt(d)}</td><td className="num">{nf(v.visitors)}</td><td className="num">{nf(v.attempts)}</td><td className="num">{nf(v.scanner)}</td><td className="num">{nf(v.manual)}</td><td className="num">{nf(v.denied)}</td><td className="num">{nf(v.pending)}</td><td className="num">{nf(v.unverified)}</td></tr>)}</tbody>
        </table></div>
        <p className="sub mt">{nf(T.both_days)} people came on more than one day. {nf(s.ops.nonExternalAdmissions)} verified admissions belong to internal, staff or test identities and are excluded from attendee counts.</p>
      </Card>}
    </div>
  );
}
