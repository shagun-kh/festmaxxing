// Trackers: a number the user asked to watch, with a target. The value is always recomputed from the
// loaded data for the selected date, so a tracker moves whenever the data or the date does.
export const TRACK = {
  attendees: { label: 'Attendees', fmt: 'n' },
  registrations: { label: 'Registrations', fmt: 'n' },
  confirmed: { label: 'Confirmed registrations', fmt: 'n' },
  identified: { label: 'Identified people', fmt: 'n' },
  spend: { label: 'Spend', fmt: 'inr', lower: true },
  cost_per_registration: { label: 'Cost per registration', fmt: 'inr', lower: true },
  cost_per_attendee: { label: 'Cost per attendee', fmt: 'inr', lower: true },
  show_rate: { label: 'Show rate', fmt: 'pct' },
  opt_out_rate: { label: 'Opt-out rate', fmt: 'pct', lower: true },
};

export function trackerValue(tr, s) {
  const pre = s.phase === 'pre_event'; const T = s.totals; const m = tr.metric;
  if (tr.campaign_id) {
    const r = s.campaigns.find((c) => c.campaign_id === tr.campaign_id); if (!r) return null;
    if (m === 'attendees') return pre ? Math.round((r.confirmed || 0) * s.settings.assumedShowRate) : r.attendees;
    if (m === 'cost_per_attendee') return pre ? r.cost_per_expected_attendee : r.cost_per_attendee;
    return r[m] ?? null;
  }
  if (m === 'attendees') return pre ? s.projection.visitors : T.visitors;
  if (m === 'confirmed') return T.status.confirmed;
  if (m === 'cost_per_attendee') return pre ? T.blended_cost_per_expected_attendee : T.blended_cost_per_attendee;
  if (m === 'show_rate') return pre ? null : T.show_rate;
  if (m === 'opt_out_rate') return T.identified ? (T.opted_out_people || 0) / T.identified : null;
  return T[m] ?? null;
}

// { value, target, lower, ok, share } for one tracker on one snapshot.
export function trackerStatus(tr, s) {
  const value = trackerValue(tr, s); const lower = tr.direction ? tr.direction === 'at_most' : !!TRACK[tr.metric]?.lower; const target = Number(tr.target);
  const has = value != null && Number.isFinite(target) && target > 0;
  return { value, target: Number.isFinite(target) ? target : null, lower, ok: has ? (lower ? value <= target : value >= target) : null, share: has ? value / target : null, projected: s.phase === 'pre_event' && tr.metric === 'attendees' };
}
