// The analytics engine. Everything shown in the app and everything the copilot
// answers is computed here from the current tables (original or uploaded data
// plus saved edits). Nothing is hardcoded.

export const DEFAULT_SETTINGS = {
  assumedShowRate: 0.75,      // used only for projections before the event happens
  assumedWalkIns: 0,          // used only for projections before the event happens
  runRateDays: 14,            // trailing window for pace-based projections
  scaleRatio: 0.8,            // cost per attendee <= 0.8x portfolio => scale
  fixRatio: 1.2,              // >= 1.2x => fix
  stopRatio: 2.0,             // >= 2.0x => stop / cut
  minShowRate: 0.6,           // show rate below this => fix
  maxOptOutRate: 0.08,        // opt-out rate above this => fix (or stop if also expensive)
  minSample: 30,              // registrations needed before judging a campaign
};

export const endOfDay = (d) => `${d.slice(0, 10)}T23:59:59`;
const day = (ts) => (ts ? ts.slice(0, 10) : null);
const safeDiv = (a, b) => (b ? a / b : null);
export function addDays(d, n) {
  const t = new Date(`${d.slice(0, 10)}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function daysBetween(a, b) {
  return Math.round((new Date(`${b.slice(0, 10)}T00:00:00Z`) - new Date(`${a.slice(0, 10)}T00:00:00Z`)) / 86400000);
}
const median = (arr) => {
  if (!arr.length) return null; const s = [...arr].sort((x, y) => x - y); const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const INTERACTION_TYPES = ['page_visit', 'brochure_download', 'registration_start', 'event_question_submitted',
  'nurture_email_sent', 'nurture_email_opened', 'nurture_email_clicked', 'opted_out'];

// Information that does not depend on the selected date.
export function datasetInfo(t) {
  const ev = t.event[0] || {};
  const allDates = [
    ...t.daily.map((r) => day(r.activity_date)), ...t.people.map((r) => day(r.first_seen_at)),
    ...t.registrations.map((r) => day(r.registered_at)), ...t.checkins.map((r) => day(r.occurred_at)),
    ...t.history.map((r) => day(r.effective_at)), ...t.interactions.map((r) => day(r.occurred_at)),
  ].filter(Boolean).sort();
  const start = day(ev.history_start) || allDates[0] || new Date().toISOString().slice(0, 10);
  let end = day(ev.history_end) || allDates[allDates.length - 1] || start;
  if (allDates.length && allDates[allDates.length - 1] > end) end = allDates[allDates.length - 1];
  return {
    eventName: ev.event_name || 'Event', start, end,
    eventStart: ev.event_starts_at || null, eventEnd: ev.event_ends_at || null,
    currency: ev.currency || 'INR', timezone: ev.timezone || 'Asia/Kolkata',
  };
}

export function targetAt(t, asOfEnd) {
  const sorted = [...t.targets].filter((r) => r.effective_at).sort((a, b) => a.effective_at.localeCompare(b.effective_at));
  let cur = null;
  for (const r of sorted) if (r.effective_at <= asOfEnd) cur = r;
  return { current: cur, versions: sorted, upcoming: sorted.filter((r) => r.effective_at > asOfEnd) };
}

function campaignKey(id) { return id || '__none'; }

export function computeSnapshot(t, asOf, settingsIn = {}) {
  const S = { ...DEFAULT_SETTINGS, ...settingsIn };
  const info = datasetInfo(t);
  const end = endOfDay(asOf);
  const people = new Map(t.people.map((p) => [p.person_id, p]));
  const isExternal = (pid) => people.get(pid)?.person_type === 'external';
  const campaigns = t.campaigns.map((c) => ({ ...c }));
  const campIds = campaigns.map((c) => c.campaign_id);
  const C = {};
  const blank = () => ({
    spend: 0, impressions: 0, clicks: 0, reach: 0, sessions: 0, regStarts: 0, activeDays: 0, lastActivity: null,
    identified: 0, registrations: 0, confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0, attendees: 0,
    bothDays: 0, inter: Object.fromEntries(INTERACTION_TYPES.map((k) => [k, 0])), interPeople: Object.fromEntries(INTERACTION_TYPES.map((k) => [k, new Set()])),
    leadDays: [], spend14: 0, regs14: 0, identified14: 0,
  });
  for (const id of campIds) C[id] = blank();
  const get = (id) => (C[campaignKey(id)] ||= blank());
  const winStart = addDays(asOf, -(S.runRateDays - 1));
  const inWin = (ts) => ts && day(ts) >= winStart && ts <= end;

  // Daily marketing (anonymous platform counts + ledger spend)
  for (const r of t.daily) {
    if (!r.activity_date || r.activity_date > end) continue;
    const c = get(r.campaign_id);
    c.spend += r.marketing_spend_inr || 0; c.impressions += r.impressions || 0; c.clicks += r.clicks || 0;
    c.reach += r.reported_reach || 0; c.sessions += r.landing_page_sessions || 0; c.regStarts += r.registration_starts || 0;
    if ((r.impressions || 0) + (r.clicks || 0) + (r.marketing_spend_inr || 0) !== 0) c.activeDays += 1;
    if (!c.lastActivity || r.activity_date > c.lastActivity) c.lastActivity = day(r.activity_date);
    if (inWin(r.activity_date)) c.spend14 += r.marketing_spend_inr || 0;
  }
  // Identified people
  const identifiedBySource = {}; let identifiedTotal = 0; let identified14 = 0;
  for (const p of t.people) {
    if (p.person_type !== 'external' || !p.first_seen_at || p.first_seen_at > end) continue;
    identifiedTotal += 1;
    identifiedBySource[p.first_touch_source || 'unknown'] = (identifiedBySource[p.first_touch_source || 'unknown'] || 0) + 1;
    if (inWin(p.first_seen_at)) identified14 += 1;
    const c = get(p.first_campaign_id); c.identified += 1; if (inWin(p.first_seen_at)) c.identified14 += 1;
  }
  // Interactions
  const optedOut = new Set();
  for (const r of t.interactions) {
    if (!r.occurred_at || r.occurred_at > end || !isExternal(r.person_id)) continue;
    const c = get(r.campaign_id);
    if (c.inter[r.event_type] === undefined) { c.inter[r.event_type] = 0; c.interPeople[r.event_type] = new Set(); }
    c.inter[r.event_type] += 1; c.interPeople[r.event_type].add(r.person_id);
    if (r.event_type === 'opted_out') optedOut.add(r.person_id);
  }
  // Registrations (distinct external people)
  const regById = new Map(); const regPeople = new Set(); let regs14 = 0;
  const regByPerson = new Map();
  for (const r of t.registrations) {
    if (!r.registered_at || r.registered_at > end || !isExternal(r.person_id)) continue;
    regById.set(r.registration_id, r);
    if (!regByPerson.has(r.person_id)) regByPerson.set(r.person_id, r);
    if (regPeople.has(r.person_id)) continue;
    regPeople.add(r.person_id);
    const c = get(r.campaign_id); c.registrations += 1;
    if (inWin(r.registered_at)) { c.regs14 += 1; regs14 += 1; }
    const p = people.get(r.person_id);
    if (p?.first_seen_at) c.leadDays.push(Math.max(0, daysBetween(p.first_seen_at, r.registered_at)));
  }
  // Latest status per registration as of the date
  const latest = new Map(); const everCancelled = new Set(); const everWaitlisted = new Set();
  for (const h of t.history) {
    if (!h.effective_at || h.effective_at > end || !regById.has(h.registration_id)) continue;
    const cur = latest.get(h.registration_id);
    if (!cur || h.effective_at > cur.effective_at || (h.effective_at === cur.effective_at && String(h.history_id) > String(cur.history_id))) latest.set(h.registration_id, h);
    if (h.status === 'cancelled') everCancelled.add(h.registration_id);
    if (h.status === 'waitlisted') everWaitlisted.add(h.registration_id);
  }
  const statusCounts = { confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0, no_status: 0 };
  const countedPerson = new Set();
  for (const [rid, r] of regById) {
    if (countedPerson.has(r.person_id)) continue; countedPerson.add(r.person_id);
    const st = latest.get(rid)?.status || 'no_status';
    statusCounts[st] = (statusCounts[st] || 0) + 1;
    const c = get(r.campaign_id); if (c[st] !== undefined) c[st] += 1;
  }
  const finalStatus = new Map([...regById].map(([rid]) => [rid, latest.get(rid)?.status || 'no_status']));
  let reconfirmed = 0; let waitlistToConfirmed = 0;
  for (const rid of everCancelled) if (finalStatus.get(rid) === 'confirmed') reconfirmed += 1;
  for (const rid of everWaitlisted) if (finalStatus.get(rid) === 'confirmed') waitlistToConfirmed += 1;

  // Check-ins: only admitted + verified + external establish attendance
  const ops = { attempts: 0, verifiedAdmissions: 0, denied: 0, pending: 0, unverified: 0, scanner: 0, manual: 0, nonExternalAdmissions: 0, byDay: {}, byHour: {} };
  const visitorDays = new Map(); const visitorCampaign = new Map();
  for (const r of t.checkins) {
    if (!r.occurred_at || r.occurred_at > end) continue;
    ops.attempts += 1;
    const d = day(r.occurred_at);
    const bd = (ops.byDay[d] ||= { attempts: 0, verified: 0, denied: 0, pending: 0, unverified: 0, scanner: 0, manual: 0, visitors: new Set() });
    bd.attempts += 1; if (r.source) { ops[r.source] = (ops[r.source] || 0) + 1; bd[r.source] = (bd[r.source] || 0) + 1; }
    if (r.result === 'denied') { ops.denied += 1; bd.denied += 1; }
    if (r.result === 'pending') { ops.pending += 1; bd.pending += 1; }
    if (r.verification !== 'verified') { ops.unverified += 1; bd.unverified += 1; }
    if (r.result !== 'admitted' || r.verification !== 'verified') continue;
    if (!isExternal(r.person_id)) { ops.nonExternalAdmissions += 1; continue; }
    ops.verifiedAdmissions += 1; bd.verified += 1; bd.visitors.add(r.person_id);
    const h = r.occurred_at.slice(11, 13); ops.byHour[`${d} ${h}`] = (ops.byHour[`${d} ${h}`] || 0) + 1;
    (visitorDays.get(r.person_id) || visitorDays.set(r.person_id, new Set()).get(r.person_id)).add(d);
    if (!visitorCampaign.has(r.person_id)) {
      const reg = regByPerson.get(r.person_id);
      visitorCampaign.set(r.person_id, reg?.campaign_id || r.campaign_id || people.get(r.person_id)?.first_campaign_id || null);
    }
  }
  let walkInVisitors = 0; let registeredVisitors = 0; let bothDays = 0;
  const visitorStatus = {};
  for (const [pid, days] of visitorDays) {
    const cid = visitorCampaign.get(pid); const c = get(cid); c.attendees += 1;
    if (days.size > 1) { c.bothDays += 1; bothDays += 1; }
    const reg = regByPerson.get(pid);
    if (reg) { registeredVisitors += 1; const st = finalStatus.get(reg.registration_id); visitorStatus[st] = (visitorStatus[st] || 0) + 1; } else walkInVisitors += 1;
  }
  for (const d of Object.keys(ops.byDay)) ops.byDay[d] = { ...ops.byDay[d], visitors: ops.byDay[d].visitors.size };
  const visitors = visitorDays.size;

  // Totals
  const tot = blank(); tot.inter = {}; tot.interPeople = {};
  for (const c of Object.values(C)) {
    for (const k of ['spend', 'impressions', 'clicks', 'reach', 'sessions', 'regStarts', 'identified', 'registrations', 'confirmed', 'cancelled', 'waitlisted', 'interested', 'attendees', 'bothDays', 'spend14', 'regs14', 'identified14']) tot[k] += c[k];
    for (const [k, v] of Object.entries(c.inter)) tot.inter[k] = (tot.inter[k] || 0) + v;
    for (const [k, v] of Object.entries(c.interPeople)) { tot.interPeople[k] ||= new Set(); for (const p of v) tot.interPeople[k].add(p); }
  }
  const eventStartDay = day(info.eventStart) || info.end;
  const eventEndDay = day(info.eventEnd) || eventStartDay;
  const phase = asOf < eventStartDay ? 'pre_event' : asOf <= eventEndDay ? 'during_event' : 'post_event';
  const tg = targetAt(t, end);

  // Campaign rows
  const rows = [];
  const allKeys = [...campIds, ...Object.keys(C).filter((k) => !campIds.includes(k))];
  for (const id of allKeys) {
    const c = C[id]; if (!c) continue;
    const meta = campaigns.find((x) => x.campaign_id === id) || { campaign_id: id === '__none' ? null : id, campaign_name: id === '__none' ? 'Unattributed / walk-in' : id };
    const expectedAttendees = phase === 'pre_event' ? c.confirmed * S.assumedShowRate : c.attendees;
    const row = {
      campaign_id: meta.campaign_id, campaign_name: meta.campaign_name, channel: meta.channel || null, owner_name: meta.owner_name || null,
      owner_id: meta.owner_id || null, status: meta.status || 'active', budget_inr: meta.budget_inr ?? null,
      planned_start_at: meta.planned_start_at || null, planned_end_at: meta.planned_end_at || null,
      spend: c.spend, impressions: c.impressions, clicks: c.clicks, reach_sum: c.reach, sessions: c.sessions, reg_starts_anon: c.regStarts,
      identified: c.identified, registrations: c.registrations, confirmed: c.confirmed, cancelled: c.cancelled, waitlisted: c.waitlisted, interested: c.interested,
      attendees: c.attendees, both_days: c.bothDays,
      ctr: safeDiv(c.clicks, c.impressions), click_to_session: safeDiv(c.sessions, c.clicks), session_to_start: safeDiv(c.regStarts, c.sessions),
      identified_to_reg: safeDiv(c.registrations, c.identified), reg_to_confirmed: safeDiv(c.confirmed, c.registrations),
      show_rate: phase === 'pre_event' ? null : safeDiv(c.attendees, c.confirmed + (c.attendees > c.confirmed ? c.attendees - c.confirmed : 0)),
      reg_to_attend: safeDiv(c.attendees, c.registrations), identified_to_attend: safeDiv(c.attendees, c.identified),
      cost_per_identified: safeDiv(c.spend, c.identified), cost_per_registration: safeDiv(c.spend, c.registrations),
      cost_per_attendee: c.attendees && id !== '__none' ? c.spend / c.attendees : null,
      cost_per_expected_attendee: safeDiv(c.spend, expectedAttendees),
      opt_outs: c.interPeople.opted_out?.size || 0, opt_out_rate: safeDiv(c.interPeople.opted_out?.size || 0, c.identified),
      emails_sent: c.inter.nurture_email_sent || 0, email_open_rate: safeDiv(c.inter.nurture_email_opened || 0, c.inter.nurture_email_sent || 0),
      email_click_rate: safeDiv(c.inter.nurture_email_clicked || 0, c.inter.nurture_email_sent || 0),
      brochure_downloads: c.inter.brochure_download || 0, questions: c.inter.event_question_submitted || 0,
      identified_reg_starts: c.interPeople.registration_start?.size || 0,
      median_days_to_register: median(c.leadDays), active_days: c.activeDays, last_activity: c.lastActivity,
      spend_last_window: c.spend14, regs_last_window: c.regs14, identified_last_window: c.identified14,
      budget_used: meta.budget_inr ? c.spend / meta.budget_inr : null,
    };
    rows.push(row);
  }
  const paid = rows.filter((r) => r.campaign_id);
  const totSpend = paid.reduce((a, r) => a + r.spend, 0);
  const totCampAttendees = paid.reduce((a, r) => a + r.attendees, 0);
  const totExpected = paid.reduce((a, r) => a + (phase === 'pre_event' ? r.confirmed * S.assumedShowRate : r.attendees), 0);
  const blendedCost = safeDiv(totSpend, totExpected);
  for (const r of rows) {
    r.spend_share = safeDiv(r.spend, totSpend);
    r.attendee_share = phase === 'pre_event' ? safeDiv(r.confirmed, paid.reduce((a, x) => a + x.confirmed, 0)) : safeDiv(r.attendees, totCampAttendees);
    r.signal = r.campaign_id ? signalFor(r, blendedCost, phase, S) : { action: 'n/a', reasons: ['Not a campaign: unattributed walk-ins or event access.'] };
  }

  // Funnel
  const funnel = [
    { key: 'impressions', label: 'Impressions', value: tot.impressions, kind: 'anonymous' },
    { key: 'clicks', label: 'Clicks', value: tot.clicks, kind: 'anonymous' },
    { key: 'sessions', label: 'Landing-page sessions', value: tot.sessions, kind: 'anonymous' },
    { key: 'identified', label: 'Identified people (campaign)', value: paid.reduce((a, r) => a + r.identified, 0), kind: 'people' },
    { key: 'reg_start', label: 'Started registration (identified)', value: paid.reduce((a, r) => a + r.identified_reg_starts, 0), kind: 'people' },
    { key: 'registrations', label: 'Registered', value: regPeople.size, kind: 'people' },
    { key: 'confirmed', label: 'Confirmed (current status)', value: statusCounts.confirmed, kind: 'people' },
    { key: 'attendees', label: 'Verified attendees (registered)', value: registeredVisitors, kind: 'people' },
  ];
  for (let i = 1; i < funnel.length; i++) funnel[i].conv_from_prev = safeDiv(funnel[i].value, funnel[i - 1].value);

  // Targets, pacing and projection
  const daysToEvent = Math.max(0, daysBetween(asOf, eventStartDay));
  const W = Math.min(S.runRateDays, Math.max(1, daysBetween(info.start, asOf) + 1));
  const rate = { identified: identified14 / W, registrations: regs14 / W, spend: tot.spend14 / W };
  const confirmedShare = safeDiv(statusCounts.confirmed, regPeople.size) ?? 0;
  let projection;
  if (phase === 'pre_event') {
    const pRegs = regPeople.size + rate.registrations * daysToEvent;
    projection = {
      basis: 'pace', note: `Pre-event projection: trailing ${W}-day pace continued for ${daysToEvent} days, current confirmed share ${(confirmedShare * 100).toFixed(1)}%, ASSUMED show rate ${(S.assumedShowRate * 100).toFixed(0)}% and ${S.assumedWalkIns} assumed walk-ins.`,
      identified: identifiedTotal + rate.identified * daysToEvent, registrations: pRegs,
      confirmed: pRegs * confirmedShare, visitors: pRegs * confirmedShare * S.assumedShowRate + S.assumedWalkIns,
      spend: tot.spend + rate.spend * daysToEvent,
    };
  } else {
    projection = { basis: phase === 'during_event' ? 'event_in_progress' : 'actual', note: phase === 'during_event' ? 'Event in progress: actual verified visitors so far; no further pace projection.' : 'Event finished: values are actuals.', identified: identifiedTotal, registrations: regPeople.size, confirmed: statusCounts.confirmed, visitors, spend: tot.spend };
  }
  const goals = tg.current ? [
    goal('Identified external people', identifiedTotal, tg.current.identified_external_people_goal, projection.identified, rate.identified, daysToEvent, phase),
    goal('Registrations (distinct people)', regPeople.size, tg.current.registration_goal, projection.registrations, rate.registrations, daysToEvent, phase),
    goal('Verified external visitors', visitors, tg.current.unique_external_visitors_goal, projection.visitors, null, daysToEvent, phase),
    { ...goal('Marketing spend vs budget', tot.spend, tg.current.marketing_budget_inr, projection.spend, rate.spend, daysToEvent, phase), isBudget: true },
  ] : [];

  // Bottlenecks: attendees lost vs portfolio average at each identified stage
  const stages = [
    { key: 'identified_to_reg', label: 'Identified → Registered', inKey: 'identified', outKey: 'registrations' },
    { key: 'reg_to_confirmed', label: 'Registered → Confirmed', inKey: 'registrations', outKey: 'confirmed' },
  ];
  if (phase !== 'pre_event') stages.push({ key: 'confirmed_to_attend', label: 'Confirmed → Attended', inKey: 'confirmed', outKey: 'attendees' });
  const bottlenecks = [];
  for (const st of stages) {
    const tin = paid.reduce((a, r) => a + r[st.inKey], 0); const tout = paid.reduce((a, r) => a + r[st.outKey], 0);
    const avg = safeDiv(tout, tin);
    for (const r of paid) {
      if (!r[st.inKey] || avg == null) continue;
      const rateC = r[st.outKey] / r[st.inKey];
      const lost = r[st.inKey] * (avg - rateC);
      bottlenecks.push({ stage: st.label, campaign_id: r.campaign_id, campaign_name: r.campaign_name, rate: rateC, portfolio_rate: avg, volume_in: r[st.inKey], shortfall_vs_avg: lost });
    }
  }
  bottlenecks.sort((a, b) => b.shortfall_vs_avg - a.shortfall_vs_avg);
  const stageSummary = stages.map((st) => {
    const tin = paid.reduce((a, r) => a + r[st.inKey], 0); const tout = paid.reduce((a, r) => a + r[st.outKey], 0);
    return { stage: st.label, in: tin, out: tout, rate: safeDiv(tout, tin), dropped: tin - tout };
  });

  // Owners
  const owners = {};
  for (const r of paid) {
    const o = (owners[r.owner_name || 'Unassigned'] ||= { owner_name: r.owner_name || 'Unassigned', campaigns: [], spend: 0, registrations: 0, confirmed: 0, attendees: 0 });
    o.campaigns.push(r.campaign_name); o.spend += r.spend; o.registrations += r.registrations; o.confirmed += r.confirmed; o.attendees += r.attendees;
  }
  for (const o of Object.values(owners)) o.cost_per_attendee = safeDiv(o.spend, o.attendees);

  return {
    asOf, phase, info, settings: S, target: tg.current, targetVersions: tg.versions, upcomingTargets: tg.upcoming,
    totals: {
      spend: tot.spend, impressions: tot.impressions, clicks: tot.clicks, reach_sum: tot.reach, sessions: tot.sessions, reg_starts_anon: tot.regStarts,
      identified: identifiedTotal, identified_by_source: identifiedBySource, registrations: regPeople.size, status: statusCounts,
      visitors, registered_visitors: registeredVisitors, walk_in_visitors: walkInVisitors, both_days: bothDays, visitor_status: visitorStatus,
      opted_out_people: optedOut.size, ever_cancelled: everCancelled.size, reconfirmed_after_cancel: reconfirmed,
      ever_waitlisted: everWaitlisted.size, waitlist_to_confirmed: waitlistToConfirmed,
      show_rate: phase === 'pre_event' ? null : safeDiv(registeredVisitors, statusCounts.confirmed),
      blended_cost_per_attendee: phase === 'pre_event' ? null : safeDiv(totSpend, totCampAttendees),
      blended_cost_per_expected_attendee: blendedCost,
      cost_per_registration: safeDiv(totSpend, regPeople.size),
      interactions: tot.inter,
    },
    rate, daysToEvent, projection, goals, funnel, campaigns: rows, bottlenecks, stageSummary, owners: Object.values(owners), ops,
  };
}

function goal(label, actual, target, projected, dailyRate, daysLeft, phase) {
  const gap = target - actual;
  return {
    label, actual, target, pct: safeDiv(actual, target), gap, projected, projected_pct: safeDiv(projected, target),
    required_daily: phase === 'pre_event' && daysLeft > 0 && gap > 0 ? gap / daysLeft : null, current_daily: dailyRate,
    on_track: projected != null && target ? projected >= target : null,
  };
}

export function signalFor(r, blended, phase, S) {
  const reasons = [];
  const cost = phase === 'pre_event' ? r.cost_per_expected_attendee : r.cost_per_attendee;
  const costLabel = phase === 'pre_event' ? 'cost per expected attendee' : 'cost per attendee';
  if (r.status === 'stopped' || r.status === 'paused') return { action: r.status === 'stopped' ? 'Stopped' : 'Paused', reasons: [`Campaign status is ${r.status}.`], ratio: null };
  if (r.registrations < S.minSample) return { action: 'Too early', reasons: [`Only ${r.registrations} registrations; need ${S.minSample} before judging.`], ratio: null };
  const ratio = cost != null && blended ? cost / blended : null;
  const fmt = (x) => `₹${Math.round(x).toLocaleString('en-IN')}`;
  if (ratio != null) reasons.push(`${costLabel} ${fmt(cost)} is ${ratio.toFixed(2)}x the portfolio average ${fmt(blended)}.`);
  if (r.spend === 0 && (r.attendees || r.confirmed)) reasons.push('No posted spend: cost metrics are zero, not proof of zero acquisition cost.');
  const lowShow = r.show_rate != null && r.show_rate < S.minShowRate;
  if (r.show_rate != null) reasons.push(`Show rate ${(r.show_rate * 100).toFixed(0)}% (threshold ${(S.minShowRate * 100).toFixed(0)}%).`);
  const highOpt = r.opt_out_rate != null && r.opt_out_rate > S.maxOptOutRate;
  if (r.opt_out_rate != null) reasons.push(`Opt-out rate ${(r.opt_out_rate * 100).toFixed(1)}% (threshold ${(S.maxOptOutRate * 100).toFixed(0)}%).`);
  let action = 'Maintain';
  if (ratio != null && ratio >= S.stopRatio) action = 'Stop / cut';
  else if ((ratio != null && ratio >= S.fixRatio) || lowShow || highOpt) action = 'Fix';
  else if (ratio != null && ratio <= S.scaleRatio) action = 'Scale';
  return { action, reasons, ratio };
}

// Daily series for trend charts, for the whole history (cut at asOf by the caller).
export function computeSeries(t, campaignId = null) {
  const info = datasetInfo(t);
  const days = []; for (let d = info.start; d <= info.end; d = addDays(d, 1)) days.push(d);
  const idx = new Map(days.map((d, i) => [d, i]));
  const z = () => days.map(() => 0);
  const s = { days, spend: z(), impressions: z(), clicks: z(), sessions: z(), reg_starts_anon: z(), identified: z(), registrations: z(), visitors: z(), confirmed_net: z(), opt_outs: z() };
  const people = new Map(t.people.map((p) => [p.person_id, p]));
  const ext = (pid) => people.get(pid)?.person_type === 'external';
  const inCamp = (cid) => !campaignId || cid === campaignId;
  for (const r of t.daily) { const i = idx.get(day(r.activity_date)); if (i == null || !inCamp(r.campaign_id)) continue; s.spend[i] += r.marketing_spend_inr || 0; s.impressions[i] += r.impressions || 0; s.clicks[i] += r.clicks || 0; s.sessions[i] += r.landing_page_sessions || 0; s.reg_starts_anon[i] += r.registration_starts || 0; }
  for (const p of t.people) { if (p.person_type !== 'external' || !inCamp(p.first_campaign_id)) continue; const i = idx.get(day(p.first_seen_at)); if (i != null) s.identified[i] += 1; }
  const regSeen = new Set(); const regCamp = new Map();
  for (const r of [...t.registrations].sort((a, b) => String(a.registered_at).localeCompare(String(b.registered_at)))) {
    if (!ext(r.person_id)) continue; regCamp.set(r.registration_id, r.campaign_id);
    if (regSeen.has(r.person_id) || !inCamp(r.campaign_id)) continue; regSeen.add(r.person_id);
    const i = idx.get(day(r.registered_at)); if (i != null) s.registrations[i] += 1;
  }
  const vSeen = new Set();
  const regByPerson = new Map(t.registrations.map((r) => [r.person_id, r]));
  for (const r of [...t.checkins].sort((a, b) => String(a.occurred_at).localeCompare(String(b.occurred_at)))) {
    if (r.result !== 'admitted' || r.verification !== 'verified' || !ext(r.person_id) || vSeen.has(r.person_id)) continue;
    const cid = regByPerson.get(r.person_id)?.campaign_id || r.campaign_id || null;
    if (campaignId && cid !== campaignId) continue;
    vSeen.add(r.person_id); const i = idx.get(day(r.occurred_at)); if (i != null) s.visitors[i] += 1;
  }
  // Net change in confirmed registrations per day from status history
  const cur = new Map();
  for (const h of [...t.history].sort((a, b) => String(a.effective_at).localeCompare(String(b.effective_at)) || String(a.history_id).localeCompare(String(b.history_id)))) {
    if (!regCamp.has(h.registration_id) || !inCamp(regCamp.get(h.registration_id))) continue;
    const i = idx.get(day(h.effective_at)); if (i == null) continue;
    const prev = cur.get(h.registration_id);
    if (prev === 'confirmed' && h.status !== 'confirmed') s.confirmed_net[i] -= 1;
    if (prev !== 'confirmed' && h.status === 'confirmed') s.confirmed_net[i] += 1;
    cur.set(h.registration_id, h.status);
  }
  for (const r of t.interactions) { if (r.event_type !== 'opted_out' || !inCamp(r.campaign_id) || !ext(r.person_id)) continue; const i = idx.get(day(r.occurred_at)); if (i != null) s.opt_outs[i] += 1; }
  const cum = (a) => { let x = 0; return a.map((v) => (x += v)); };
  s.cum = { spend: cum(s.spend), identified: cum(s.identified), registrations: cum(s.registrations), visitors: cum(s.visitors), confirmed: cum(s.confirmed_net) };
  // Target in force each day
  const tv = [...t.targets].filter((r) => r.effective_at).sort((a, b) => a.effective_at.localeCompare(b.effective_at));
  s.targetOnDay = days.map((d) => { let c = null; for (const r of tv) if (r.effective_at <= endOfDay(d)) c = r; return c; });
  return s;
}

// Budget re-allocation scenario with diminishing returns (assumption: attendees scale with spend^elasticity).
export function runScenario(snap, changes = {}, opts = {}) {
  const elasticity = opts.elasticity ?? 0.7;
  const showRate = opts.showRate ?? (snap.totals.show_rate ?? snap.settings.assumedShowRate);
  const walkIns = opts.walkIns ?? snap.totals.walk_in_visitors ?? 0;
  const capacity = opts.capacity ?? null;
  const rows = snap.campaigns.filter((r) => r.campaign_id).map((r) => {
    const base = snap.phase === 'pre_event' ? r.confirmed * showRate : r.attendees;
    const newSpend = changes[r.campaign_id] ?? r.spend;
    let projected;
    if (r.spend > 0) projected = base * Math.pow(Math.max(newSpend, 0) / r.spend, elasticity);
    else projected = base; // no spend history: assume unchanged (cannot estimate response)
    return { campaign_id: r.campaign_id, campaign_name: r.campaign_name, base_spend: r.spend, new_spend: newSpend, base_attendees: base, projected_attendees: projected, marginal_cost: safeDiv(newSpend - r.spend, projected - base) };
  });
  const totalBase = rows.reduce((a, r) => a + r.base_attendees, 0) + walkIns;
  let totalNew = rows.reduce((a, r) => a + r.projected_attendees, 0) + walkIns;
  const capped = capacity && totalNew > capacity;
  if (capped) totalNew = capacity;
  return {
    assumptions: { elasticity, showRate, walkIns, capacity, note: 'Projected attendees per campaign = baseline × (new spend / old spend)^elasticity. Elasticity and capacity are ASSUMPTIONS, not observed in the data.' },
    cost_per_attendee: (() => { const bs = rows.reduce((a, r) => a + r.base_spend, 0); const ns = rows.reduce((a, r) => a + r.new_spend, 0); const bc = rows.reduce((a, r) => a + r.base_attendees, 0); const nc = rows.reduce((a, r) => a + r.projected_attendees, 0); return { definition: 'Like-for-like: spend / campaign-attributed attendees (walk-ins excluded), matching the dashboard figure.', baseline: safeDiv(bs, bc), projected: safeDiv(ns, nc), baseline_including_walk_ins: safeDiv(bs, bc + walkIns), projected_including_walk_ins: safeDiv(ns, nc + walkIns) }; })(),
    rows, total_spend: rows.reduce((a, r) => a + r.new_spend, 0), base_spend: rows.reduce((a, r) => a + r.base_spend, 0), total_base_attendees: totalBase, total_projected_attendees: totalNew, capped,
  };
}
