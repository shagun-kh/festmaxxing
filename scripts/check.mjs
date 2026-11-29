import fs from 'fs';
import { parseWorkbook, dedupe } from '../src/engine/load.js';
import { computeSnapshot, computeSeries } from '../src/engine/metrics.js';
const buf = fs.readFileSync(process.argv[2] || 'public/attendee-dataset.xlsx');
const { tables } = parseWorkbook(buf); const { tables: t, dupes } = dedupe(tables);
console.log(dupes);
for (const d of [process.argv[3] || '2025-04-20', '2025-03-15']) {
  console.time('snap'); const s = computeSnapshot(t, d); console.timeEnd('snap');
  console.log(d, s.phase, JSON.stringify({ ...s.totals, interactions: undefined }), s.target?.target_version);
  console.table(s.campaigns.map(r => ({ n: r.campaign_name, id: r.identified, reg: r.registrations, conf: r.confirmed, att: r.attendees, spend: r.spend, cpa: Math.round(r.cost_per_attendee), show: r.show_rate?.toFixed(2), opt: r.opt_outs, sig: r.signal.action })));
  console.log(s.goals.map(g => `${g.label}: ${g.actual}/${g.target} proj ${Math.round(g.projected)}`).join(' | '));
  console.log(s.funnel.map(f => `${f.label}=${f.value}`).join(' > '));
}
const se = computeSeries(t); console.log(se.cum.registrations.at(-1), se.cum.visitors.at(-1), se.cum.spend.at(-1), se.cum.confirmed.at(-1));
console.log(t.checkins[0], t.daily[0].activity_date);
