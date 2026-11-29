// Root-cause decomposition: for any daily metric and any date window, compare with a prior window and say
// which campaigns account for the change, where in the funnel it happened, and what else in the data
// changed at the same time. Everything is computed from the loaded tables; nothing is specific to one date.
import { computeSeries, datasetInfo, addDays, daysBetween } from './metrics.js';

export const EXPLAIN_METRICS = ['registrations', 'identified', 'confirmed_net', 'opt_outs', 'visitors', 'clicks', 'sessions', 'impressions', 'reg_starts_anon', 'spend'];
const FUNNEL = [['impressions', 'Impressions'], ['clicks', 'Clicks'], ['sessions', 'Landing-page sessions'], ['reg_starts_anon', 'Registration starts (anonymous)'], ['identified', 'New identified people'], ['registrations', 'New registrations']];
const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const pctChange = (a, b) => (a ? r1(((b - a) / a) * 100) : b ? null : 0);
const day = (v) => String(v || '').slice(0, 10);

export function explainChange(tables, asOf, args = {}) {
  const info = datasetInfo(tables); const metric = args.metric || 'registrations';
  if (!EXPLAIN_METRICS.includes(metric)) throw new Error(`metric must be one of ${EXPLAIN_METRICS.join(', ')}.`);
  const ok = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
  if (!ok(args.start) || !ok(args.end)) throw new Error('start and end are required as YYYY-MM-DD: the window in which the change is visible.');
  let { start, end } = args; if (end > asOf) end = asOf; if (start < info.start) start = info.start; if (start > end) throw new Error(`The window must lie between ${info.start} and the as-of date ${asOf}.`);
  const len = daysBetween(start, end) + 1;
  let cEnd = ok(args.compare_end) ? args.compare_end : addDays(start, -1); let cStart = ok(args.compare_start) ? args.compare_start : addDays(cEnd, -(len - 1));
  if (cStart < info.start) cStart = info.start; if (cEnd < cStart) throw new Error(`There is no earlier period to compare with before ${start}. Pass compare_start and compare_end.`);
  const cLen = daysBetween(cStart, cEnd) + 1;
  const all = computeSeries(tables, null); const idx = new Map(all.days.map((d, i) => [d, i]));
  const sum = (se, key, a, b) => { let s = 0; for (let i = idx.get(a) ?? 0; i <= (idx.get(b) ?? -1); i++) s += se[key][i] || 0; return s; };
  const pair = (se, key) => { const b = sum(se, key, cStart, cEnd) / cLen; const a = sum(se, key, start, end) / len; return { before_per_day: r1(b), after_per_day: r1(a), change_per_day: r1(a - b), change_pct: pctChange(b, a) }; };
  const camps = tables.campaigns.filter((c) => !args.campaign_id || String(c.campaign_id) === String(args.campaign_id));
  const per = camps.map((c) => ({ c, se: computeSeries(tables, c.campaign_id) }));
  const total = args.campaign_id && per[0] ? pair(per[0].se, metric) : pair(all, metric);
  const delta = (total.after_per_day ?? 0) - (total.before_per_day ?? 0);

  // 1. Which campaigns account for the change
  const by_campaign = per.map(({ c, se }) => { const p = pair(se, metric); return { campaign_id: c.campaign_id, campaign: c.campaign_name, channel: c.channel || null, owner: c.owner_name || null, ...p, share_of_total_change_pct: delta ? r1(((p.change_per_day || 0) / delta) * 100) : null }; }).sort((a, b) => (delta < 0 ? a.change_per_day - b.change_per_day : b.change_per_day - a.change_per_day));
  const attributed = by_campaign.reduce((a, r) => a + (r.change_per_day || 0), 0);

  // 2. Where in the funnel it moved, for the campaigns that moved most
  const movers = by_campaign.filter((r) => Math.abs(r.change_per_day || 0) >= Math.max(0.5, Math.abs(delta) * 0.1)).slice(0, 4);
  const funnel_by_campaign = movers.map((m) => {
    const se = per.find((x) => x.c.campaign_id === m.campaign_id).se; const stages = FUNNEL.map(([k, label]) => ({ stage: label, ...pair(se, k) }));
    const rate = (num, den, a, b) => { const d = sum(se, den, a, b); return d ? r1((sum(se, num, a, b) / d) * 100) : null; };
    const rates = [['clicks', 'impressions', 'Click rate %'], ['sessions', 'clicks', 'Click to session %'], ['registrations', 'sessions', 'Registrations per 100 sessions'], ['registrations', 'identified', 'Registrations per 100 newly identified']].map(([n, d, label]) => ({ rate: label, before: rate(n, d, cStart, cEnd), after: rate(n, d, start, end) }));
    const reach = stages[2].change_pct ?? stages[1].change_pct; const out = stages[5].change_pct;
    let reading = null;
    if (reach != null && out != null) reading = Math.abs(reach) < 20 && Math.abs(out) >= 30 ? `Landing-page sessions for this campaign were steady (${reach}%) while registrations moved ${out}%: the change happened AFTER people arrived, in the step from visit to registration, not in reach.` : Math.abs(reach) >= 25 && Math.sign(reach) === Math.sign(out) ? `Landing-page sessions moved with it (${reach}%): the change starts at reach, before the registration step.` : `Sessions moved ${reach}% and registrations ${out}%; see the stage rows.`;
    return { campaign: m.campaign, stages, rates, reading };
  });

  // 3. Things in the data that changed at the same time
  const lo = addDays(cStart, 0); const hi = addDays(end, Math.min(len, 14)) > asOf ? asOf : addDays(end, Math.min(len, 14));
  const zero_streaks = []; const change_points = [];
  for (const { c, se } of per) {
    for (const key of [...new Set([metric, 'clicks', 'registrations'])]) {
      const v = (d) => se[key][idx.get(d)] || 0;
      // runs of three or more zero days in a series that was active before
      let d = lo; while (d <= hi) {
        if (v(d) === 0) { let e = d; while (addDays(e, 1) <= hi && v(addDays(e, 1)) === 0) e = addDays(e, 1); const n = daysBetween(d, e) + 1; const before = sum(se, key, addDays(d, -14), addDays(d, -1)) / 14; if (n >= 3 && before >= 1 && d > info.start) { const after = e < asOf ? sum(se, key, addDays(e, 1), addDays(e, 7) > asOf ? asOf : addDays(e, 7)) / Math.max(1, Math.min(7, daysBetween(e, asOf))) : null; zero_streaks.push({ campaign: c.campaign_name, series: key, zero_from: d, zero_to: e, days: n, per_day_in_the_14_days_before: r1(before), per_day_in_the_7_days_after: r1(after), still_zero_at_end_of_scan: e >= hi }); } d = addDays(e, 1); } else d = addDays(d, 1);
      }
      // the single date around which the level of the series shifted most
      let best = null; for (let x = addDays(lo, 3); x <= hi; x = addDays(x, 1)) { const b = sum(se, key, addDays(x, -7), addDays(x, -1)) / 7; const a = sum(se, key, x, addDays(x, 6) > asOf ? asOf : addDays(x, 6)) / 7; const diff = a - b; if (Math.abs(diff) >= 2 && Math.abs(diff) >= 0.4 * Math.max(a, b) && (!best || Math.abs(diff) > Math.abs(best.diff))) best = { x, b, a, diff }; }
      if (best) change_points.push({ campaign: c.campaign_name, series: key, shifted_around: best.x, per_day_7_days_before: r1(best.b), per_day_7_days_after: r1(best.a), change_pct: pctChange(best.b, best.a) });
    }
  }
  change_points.sort((a, b) => Math.abs(b.per_day_7_days_after - b.per_day_7_days_before) - Math.abs(a.per_day_7_days_after - a.per_day_7_days_before));
  const near = (d) => d && day(d) >= addDays(cStart, -3) && day(d) <= addDays(end, 7);
  const calendar = [];
  for (const c of tables.campaigns) { if (near(c.planned_start_at)) calendar.push({ date: day(c.planned_start_at), event: `${c.campaign_name}: planned start` }); if (near(c.planned_end_at)) calendar.push({ date: day(c.planned_end_at), event: `${c.campaign_name}: planned end` }); if (c.status && c.status !== 'active') calendar.push({ date: null, event: `${c.campaign_name}: status is ${c.status} (the date it changed is not recorded)` }); }
  for (const t of tables.targets) if (near(t.effective_at)) calendar.push({ date: day(t.effective_at), event: `Target plan "${t.target_version}" took effect (registration goal ${t.registration_goal}, visitor goal ${t.unique_external_visitors_goal}, budget ${t.marketing_budget_inr})` });
  const ev = tables.event[0] || {}; if (near(ev.event_starts_at)) calendar.push({ date: day(ev.event_starts_at), event: 'Event starts' });
  calendar.sort((a, b) => String(a.date || '9').localeCompare(String(b.date || '9')));

  // 4. Mix of record types in both windows (status changes, interaction types, first-touch source)
  const mix = (rows, dateF, keyF) => { const m = {}; for (const r of rows) { const d = day(r[dateF]); const k = keyF(r); if (k == null || k === '') continue; if (args.campaign_id && String(r.campaign_id ?? r.first_campaign_id) !== String(args.campaign_id)) continue; const w = d >= cStart && d <= cEnd ? 0 : d >= start && d <= end ? 1 : -1; if (w < 0) continue; (m[k] ||= [0, 0])[w]++; } return Object.entries(m).map(([k, [b, a]]) => ({ value: k, before_per_day: r1(b / cLen), after_per_day: r1(a / len), change_pct: pctChange(b / cLen, a / len) })).sort((x, y) => Math.abs(y.after_per_day - y.before_per_day) - Math.abs(x.after_per_day - x.before_per_day)).slice(0, 8); };
  const person = new Map(tables.people.map((p) => [p.person_id, p]));
  const mixes = {
    registration_status_changes: mix(tables.history, 'effective_at', (r) => r.status),
    interaction_types: mix(tables.interactions, 'occurred_at', (r) => r.event_type),
    registrations_by_first_touch_source: mix(tables.registrations, 'registered_at', (r) => person.get(r.person_id)?.first_touch_source),
    registrations_by_owner: mix(tables.registrations, 'registered_at', (r) => r.owner_name),
  };
  const spendDays = all.spend.filter((x) => x).length; const lumpy = all.days.length && spendDays / all.days.length < 0.4;
  const daily = []; for (let d = cStart; d <= hi; d = addDays(d, 1)) daily.push([d, (args.campaign_id && per[0] ? per[0].se : all)[metric][idx.get(d)] || 0]);
  const top = by_campaign.filter((r) => delta && Math.sign(r.change_per_day) === Math.sign(delta)).slice(0, 2);
  const topShare = top.reduce((a, r) => a + (r.share_of_total_change_pct || 0), 0);
  return {
    metric, window: { start, end, days: len }, compared_with: { start: cStart, end: cEnd, days: cLen }, as_of: asOf,
    total, by_campaign, not_attributed_to_a_campaign_change_per_day: args.campaign_id ? null : r1(delta - attributed),
    concentration: delta ? `${top.map((r) => r.campaign).join(' and ')} account for ${r1(topShare)}% of the change` : 'no net change between the two windows',
    funnel_by_campaign, zero_streaks: zero_streaks.slice(0, 10), change_points: change_points.slice(0, 10), calendar, mixes,
    daily_series: { from: cStart, to: hi, values: daily.map((x) => x[1]) },
    confidence_guide: 'High: one or two campaigns carry most of the change AND a zero streak or change point in the same campaign lines up with the window. Medium: concentrated but no matching signal, or the signal is in another series. Low: the change is spread thinly across campaigns.',
    caveats: [lumpy ? `Spend is posted on only ${spendDays} of ${all.days.length} days (lump sums), so day-level spend cannot show whether a campaign was paused or throttled on a given day.` : null, 'The workbook has no record of creative changes, ad or form outages, campaign pauses by date, or anything outside the event team (exams, holidays, competing events). These can be suspected from the pattern but not confirmed.', 'A registration is attributed to the campaign on the registration record.'].filter(Boolean),
  };
}
