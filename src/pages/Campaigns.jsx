import React, { useMemo, useState } from 'react';
import { useStore } from '../store.jsx';
import { computeSeries } from '../engine/metrics.js';
import { Card, BarChart, LineChart, SortTable, Signal, Modal } from '../components/ui.jsx';
import { nf, inr, pct, dfmt, SERIES, OTHER } from '../format.js';

export const campColor = (tables, id) => { const i = tables.campaigns.findIndex((c) => c.campaign_id === id); return i >= 0 && i < SERIES.length ? SERIES[i] : OTHER; };

export default function Campaigns({ openTask }) {
  const { snapshot: s, tables, asOf } = useStore();
  const [sel, setSel] = useState(null);
  const pre = s.phase === 'pre_event';
  const rows = s.campaigns.filter((r) => r.campaign_id);
  const none = s.campaigns.find((r) => !r.campaign_id);
  const dot = (r) => <span><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: campColor(tables, r.campaign_id), marginRight: 6 }} />{r.campaign_name}</span>;
  const cols = [
    { key: 'campaign_name', label: 'Campaign', render: dot },
    { key: 'owner_name', label: 'Owner' },
    { key: 'signal', label: 'Signal', render: (r) => <Signal action={r.signal.action} />, sortVal: (r) => r.signal.ratio ?? 0 },
    { key: 'spend', label: 'Spend', num: true, render: (r) => inr(r.spend) },
    { key: 'budget_used', label: 'Budget used', num: true, title: 'Spend / campaign budget set in Manage', render: (r) => (r.budget_inr ? pct(r.budget_used, 0) : '–') },
    { key: 'identified', label: 'Identified', num: true, render: (r) => nf(r.identified) },
    { key: 'registrations', label: 'Registered', num: true, render: (r) => nf(r.registrations) },
    { key: 'identified_to_reg', label: 'Id → Reg', num: true, render: (r) => pct(r.identified_to_reg) },
    { key: 'confirmed', label: 'Confirmed', num: true, render: (r) => nf(r.confirmed) },
    { key: 'attendees', label: 'Attended', num: true, render: (r) => (pre ? '–' : nf(r.attendees)) },
    { key: 'show_rate', label: 'Show rate', num: true, render: (r) => pct(r.show_rate) },
    { key: 'cost_per_registration', label: 'Cost / reg', num: true, render: (r) => inr(r.cost_per_registration) },
    { key: pre ? 'cost_per_expected_attendee' : 'cost_per_attendee', label: pre ? 'Cost / expected attendee' : 'Cost / attendee', num: true, render: (r) => inr(pre ? r.cost_per_expected_attendee : r.cost_per_attendee) },
    { key: 'opt_out_rate', label: 'Opt-out', num: true, render: (r) => pct(r.opt_out_rate) },
  ];
  const byCost = [...rows].filter((r) => (pre ? r.cost_per_expected_attendee : r.cost_per_attendee) != null).sort((a, b) => (pre ? a.cost_per_expected_attendee - b.cost_per_expected_attendee : a.cost_per_attendee - b.cost_per_attendee));
  return (
    <div className="grid">
      <Card how={"Per campaign, as of the date: Spend = sum of posted daily spend. Identified = external people whose first campaign is this one. Registered = distinct external people whose registration records this campaign. Id → Reg = registered / identified. Confirmed = latest status confirmed. Attended = verified attendees whose registration belongs to the campaign. Show rate = attended / confirmed. Cost / reg = spend / registered. Cost / attendee = spend / attended. Opt-out = people with an opted_out interaction / identified. Signal: see the Decide tab thresholds."} title="Campaign performance" sub={`Click a row for the campaign's detail and trend. Attribution: the campaign recorded on each person's registration. As of ${dfmt(asOf)}.`}>
        <SortTable columns={cols} rows={rows} rowKey={(r) => r.campaign_id} onRowClick={setSel} />
        {none && (none.attendees > 0 || none.identified > 0) && <p className="sub mt">Unattributed: {nf(none.identified)} identified walk-ins, {nf(none.attendees)} attended. They have no campaign or registration, which does not prove zero acquisition cost.</p>}
      </Card>
      <div className="grid g2">
        <Card how={"Before the event: spend / (confirmed × assumed show rate). After the event: spend / verified attendees attributed to the campaign."} title={pre ? 'Cost per expected attendee' : 'Cost per verified attendee'} sub={pre ? `Spend / (confirmed × assumed ${pct(s.settings.assumedShowRate, 0)} show rate). Lower is better.` : 'Posted spend / attributed verified attendees. Lower is better.'}>
          <BarChart horizontal height={Math.max(180, byCost.length * 34)} valueFormat={(v) => inr(v)} labels={byCost.map((r) => r.campaign_name)} datasets={[{ label: 'Cost', data: byCost.map((r) => (pre ? r.cost_per_expected_attendee : r.cost_per_attendee)) }]} />
        </Card>
        <Card how={"Share of spend = campaign spend / total campaign spend. Share of outcome = campaign attendees / all campaign-attributed attendees (confirmed registrations before the event)."} title="Share of spend vs share of outcome" sub={`A campaign taking more of the spend than it returns in ${pre ? 'confirmed registrations' : 'attendees'} is a candidate to fix or cut.`}>
          <BarChart height={Math.max(220, 260)} valueFormat={(v) => `${Math.round(v)}%`} labelBars={rows.length <= 8} labels={rows.map((r) => r.campaign_name.split(' ').slice(0, 2).join(' '))} datasets={[{ label: 'Share of spend', data: rows.map((r) => (r.spend_share || 0) * 100) }, { label: pre ? 'Share of confirmed' : 'Share of attendees', data: rows.map((r) => (r.attendee_share || 0) * 100) }]} />
        </Card>
      </div>
      {sel && <Detail r={sel} onClose={() => setSel(null)} openTask={openTask} />}
    </div>
  );
}

function Detail({ r, onClose, openTask }) {
  const { tables, asOf, snapshot } = useStore();
  const se = useMemo(() => computeSeries(tables, r.campaign_id), [tables, r.campaign_id]);
  const cut = se.days.findIndex((d) => d > asOf); const n = cut === -1 ? se.days.length : cut;
  const weeks = []; for (let i = 0; i < n; i += 7) weeks.push({ label: dfmt(se.days[i]).slice(0, -5), reg: se.registrations.slice(i, Math.min(i + 7, n)).reduce((a, b) => a + b, 0), id: se.identified.slice(i, Math.min(i + 7, n)).reduce((a, b) => a + b, 0) });
  const kv = [['Channel', r.channel], ['Owner', r.owner_name], ['Status', r.status], ['Planned', `${dfmt(r.planned_start_at)} to ${dfmt(r.planned_end_at)}`], ['Spend', inr(r.spend)], ['Budget', r.budget_inr ? inr(r.budget_inr) : 'not set'], ['Impressions', nf(r.impressions)], ['Clicks (CTR)', `${nf(r.clicks)} (${pct(r.ctr, 2)})`], ['Landing sessions', nf(r.sessions)], ['Identified', nf(r.identified)], ['Registered', `${nf(r.registrations)} (${pct(r.identified_to_reg)})`], ['Confirmed', `${nf(r.confirmed)} (${pct(r.reg_to_confirmed)})`], ['Cancelled / waitlisted', `${nf(r.cancelled)} / ${nf(r.waitlisted)}`], ['Attended', snapshot.phase === 'pre_event' ? 'not yet' : `${nf(r.attendees)} (show ${pct(r.show_rate)})`], ['Emails sent / open / click', `${nf(r.emails_sent)} / ${pct(r.email_open_rate)} / ${pct(r.email_click_rate)}`], ['Opt-outs', `${nf(r.opt_outs)} (${pct(r.opt_out_rate)})`], ['Median days to register', r.median_days_to_register ?? '–']];
  return (
    <Modal title={r.campaign_name} onClose={onClose} wide>
      <div className="row mb"><Signal action={r.signal.action} /><button className="btn sm" onClick={() => { onClose(); openTask({ title: `${r.signal.action}: ${r.campaign_name}`, campaign_id: r.campaign_id, owner_name: r.owner_name || '', rationale: r.signal.reasons.join(' ') }); }}>Create task from this signal</button></div>
      <ul className="reasons mb">{r.signal.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>
      <div className="grid g2">
        <table className="tbl"><tbody>{kv.map(([k, v]) => <tr key={k}><td className="muted">{k}</td><td>{v ?? '–'}</td></tr>)}</tbody></table>
        <div><h4 className="mb">New people and registrations per week</h4><LineChart height={240} labels={weeks.map((w) => w.label)} datasets={[{ label: 'Identified', data: weeks.map((w) => w.id) }, { label: 'Registered', data: weeks.map((w) => w.reg) }]} /></div>
      </div>
    </Modal>
  );
}
