// Tools the copilot can call. Every tool computes from the live application
// state (current dataset + saved edits + tasks), so answers follow the data.
import { computeSnapshot, computeSeries, runScenario, datasetInfo, addDays } from './metrics.js';
import { queryData, calculate, PRIMARY_DATE } from './query.js';
import { TABLES } from './load.js';

const r2 = (x) => (typeof x === 'number' && !Number.isInteger(x) ? Math.round(x * 10000) / 10000 : x);
function round(o) {
  if (Array.isArray(o)) return o.map(round);
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(v)]));
  return r2(o);
}

export const TOOL_DEFS = [
  {
    name: 'get_overview',
    description: 'Headline funnel, targets vs actuals, budget, pacing, projection, registration status mix and attendance for the event as of a date. Start here for most performance questions.',
    parameters: { type: 'object', properties: { as_of: { type: 'string', description: 'YYYY-MM-DD. Optional; defaults to the date selected in the app.' } } },
  },
  {
    name: 'get_campaign_performance',
    description: 'Per-campaign KPIs as of a date: spend, budget, impressions, clicks, identified people, registrations, confirmed, attendees, conversion rates, show rate, cost per registration/attendee, opt-outs, email rates, and the scale/fix/stop signal with its reasons. Also returns bottlenecks (attendees lost versus portfolio-average conversion at each stage) and owner rollups.',
    parameters: { type: 'object', properties: { as_of: { type: 'string', description: 'YYYY-MM-DD, optional.' }, campaign_ids: { type: 'array', items: { type: 'string' }, description: 'Optional list of campaign_id values to include.' } } },
  },
  {
    name: 'get_time_series',
    description: 'Daily or weekly trend of one metric between two dates, optionally for one campaign. Use it to explain trends and compare periods.',
    parameters: {
      type: 'object',
      properties: {
        metric: { type: 'string', enum: ['spend', 'impressions', 'clicks', 'sessions', 'reg_starts_anon', 'identified', 'registrations', 'confirmed_net', 'visitors', 'opt_outs'] },
        campaign_id: { type: 'string', description: 'Optional campaign_id.' },
        start_date: { type: 'string' }, end_date: { type: 'string', description: 'Defaults to the selected date.' },
        interval: { type: 'string', enum: ['day', 'week'] },
      },
      required: ['metric'],
    },
  },
  {
    name: 'query_data',
    description: 'Flexible query over any table for questions the other tools do not cover: filter, group and aggregate. Tables: campaigns, targets, daily, people, interactions, registrations, history, checkins, tasks, event. Person-level tables also expose every column of that person in the People table plus joined fields has_registration, current_registration_status, registration_campaign_id, verified_attendee. group_by and metric fields may use day(field), week(field), month(field), hour(field), weekday(field). Call describe_data first if unsure which fields exist.',
    parameters: {
      type: 'object',
      properties: {
        table: { type: 'string', enum: ['campaigns', 'targets', 'daily', 'people', 'interactions', 'registrations', 'history', 'checkins', 'tasks', 'event'] },
        filters: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, op: { type: 'string', enum: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'in', 'is_null', 'not_null'] }, value: { type: 'string', description: 'Comparison value as text. For "in", comma-separated.' } }, required: ['field', 'op'] } },
        group_by: { type: 'array', items: { type: 'string' } },
        metrics: { type: 'array', items: { type: 'object', properties: { op: { type: 'string', enum: ['count', 'count_distinct', 'sum', 'avg', 'median', 'min', 'max'] }, field: { type: 'string' } }, required: ['op'] } },
        apply_as_of: { type: 'boolean', description: 'Default true: only rows dated on or before the selected date.' },
        external_only: { type: 'boolean', description: 'Default true for person-level tables: exclude internal, staff and test people.' },
        sort_by: { type: 'string' }, sort_dir: { type: 'string', enum: ['asc', 'desc'] }, limit: { type: 'integer' },
        as_of: { type: 'string', description: 'YYYY-MM-DD, optional.' },
      },
      required: ['table'],
    },
  },
  {
    name: 'describe_data',
    description: 'Lists the tables, their fields with meanings, row counts, date coverage, data-quality notes and the known limits of the data. Use it to check whether a question can be answered at all before answering, and say so plainly when it cannot.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'run_scenario',
    description: 'What-if: project attendees if campaign spend is re-allocated. Uses baseline attendees per campaign scaled by (new spend / current spend)^elasticity. Elasticity, capacity and show rate are assumptions and must be reported as such.',
    parameters: {
      type: 'object',
      properties: {
        spend_changes: { type: 'array', items: { type: 'object', properties: { campaign_id: { type: 'string' }, new_spend_inr: { type: 'number' } }, required: ['campaign_id', 'new_spend_inr'] } },
        elasticity: { type: 'number', description: 'Default 0.7 (diminishing returns). 1 = linear.' },
        capacity: { type: 'number', description: 'Optional venue capacity cap on unique attendees (assumption supplied by the user).' },
        as_of: { type: 'string' },
      },
    },
  },
  {
    name: 'calculate',
    description: 'Evaluate an arithmetic expression exactly. Use this for any calculation instead of mental arithmetic. Supports + - * / ^ parentheses, percentages like 12%, and sqrt, abs, round, floor, ceil, min(a;b), max(a;b).',
    parameters: { type: 'object', properties: { expression: { type: 'string' } }, required: ['expression'] },
  },
  {
    name: 'get_tasks',
    description: 'Tasks and action items in the management tool with owner, due date, status, priority and linked campaign, plus overdue counts.',
    parameters: { type: 'object', properties: { status: { type: 'string', enum: ['todo', 'in_progress', 'blocked', 'done'] }, owner_name: { type: 'string' }, campaign_id: { type: 'string' } } },
  },
  {
    name: 'propose_task',
    description: 'Propose a new task for the management tool. This does NOT create it: the user sees a confirmation card and must click Confirm. Use it when the user asks to turn an insight into an action, and always ground the rationale in numbers you retrieved.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' }, description: { type: 'string' }, owner_name: { type: 'string', description: 'Must be an existing owner unless the user names someone else.' },
        campaign_id: { type: 'string' }, due_date: { type: 'string', description: 'YYYY-MM-DD' }, priority: { type: 'string', enum: ['high', 'medium', 'low'] },
        rationale: { type: 'string', description: 'The evidence (metrics and values) behind this task.' },
        success_metric: { type: 'string', description: 'How we will know it worked, with a threshold.' },
      },
      required: ['title', 'rationale'],
    },
  },
  {
    name: 'propose_task_update',
    description: 'Propose a change to an existing task (status, owner, due date, priority). Requires user confirmation.',
    parameters: { type: 'object', properties: { task_id: { type: 'string' }, status: { type: 'string', enum: ['todo', 'in_progress', 'blocked', 'done'] }, owner_name: { type: 'string' }, due_date: { type: 'string' }, priority: { type: 'string', enum: ['high', 'medium', 'low'] }, rationale: { type: 'string' } }, required: ['task_id'] },
  },
  {
    name: 'propose_campaign_change',
    description: 'Propose a change to a campaign record in the management tool (status active/paused/stopped, budget_inr, owner_name). Requires user confirmation before it is saved.',
    parameters: { type: 'object', properties: { campaign_id: { type: 'string' }, status: { type: 'string', enum: ['active', 'paused', 'stopped'] }, budget_inr: { type: 'number' }, owner_name: { type: 'string' }, rationale: { type: 'string' } }, required: ['campaign_id', 'rationale'] },
  },
];

// Limits of the data are derived from the columns actually present in the loaded
// dataset: a gap is reported only when no field name matches its concept.
const GAP_RULES = [
  [/city|college|institution|campus|age|gender|course|demograph|pincode|state/, 'No city, college, age, gender, course or other demographic fields for people.'],
  [/price|revenue|ticket|payment|amount_paid|fee|sponsor/, 'No ticket price, revenue, sponsorship or per-attendee value, so return on spend in rupees cannot be computed.'],
  [/capacity|venue/, 'No venue capacity. Capacity is an assumption the user must supply.'],
  [/creative|ad_set|adset|keyword|post_id|ad_id/, 'No creative, ad-set, keyword or post-level detail; marketing activity is only per campaign per day.'],
  [/satisfaction|feedback|nps|rating|reason/, 'No satisfaction, feedback or NPS data, and no reason codes for cancellations, denials or opt-outs.'],
  [/touchpoint|attribution_model|last_touch/, 'Attribution is single-source (the campaign recorded on the registration / first campaign on the person). Multi-touch influence and true incrementality are not observable.'],
];
export function knownGaps(tables) {
  const fields = new Set();
  for (const rows of Object.values(tables)) for (const r of (rows || []).slice(0, 50)) Object.keys(r).forEach((k) => fields.add(k.toLowerCase()));
  const all = [...fields];
  const out = GAP_RULES.filter(([re]) => !all.some((f) => re.test(f))).map(([, text]) => text);
  out.push('Reach, impressions, clicks and sessions are anonymous counts, not unique people; summed reach double-counts.');
  if ((tables.event || []).length <= 1) out.push('Only one event edition is present, so year-on-year comparisons are not possible.');
  out.push('Spend is posted ledger amounts per campaign per day; staff time and non-marketing costs are not included.');
  return out;
}

export function describeData(ctx) {
  const t = ctx.tables; const info = datasetInfo(t);
  const meaning = {};
  for (const f of ctx.fieldGuide || []) meaning[f.field] = f.meaning;
  const tables = {};
  for (const [k, def] of Object.entries(TABLES)) {
    const rows = t[k] || []; const fields = new Set(); for (const r of rows.slice(0, 100)) Object.keys(r).forEach((f) => fields.add(f));
    const o = { sheet: def.label, id_field: def.id, rows_after_dedupe: rows.length, duplicate_rows_removed: ctx.dupes?.[k] || 0, primary_date_field: PRIMARY_DATE[k] || null, fields: Object.fromEntries([...fields].map((f) => [f, meaning[f] || ''])) };
    const cat = {};
    for (const f of ['person_type', 'first_touch_source', 'event_type', 'status', 'result', 'verification', 'source', 'platform', 'channel']) if (fields.has(f)) cat[f] = [...new Set(rows.map((r) => r[f]))].slice(0, 20);
    if (Object.keys(cat).length) o.category_values = cat;
    tables[k] = o;
  }
  tables.tasks = { sheet: 'Tasks (management tool)', rows_after_dedupe: ctx.tasks.length, fields: { id: '', title: '', description: '', owner_name: '', campaign_id: '', due_date: '', status: 'todo, in_progress, blocked or done', priority: '', source: 'manual or copilot', created_at: '', rationale: '', success_metric: '' } };
  return {
    dataset: ctx.datasetName, event: info, selected_as_of_date: ctx.asOf, tables,
    saved_edits_applied: ctx.editCount || 0,
    source_guidance: (ctx.readme || []).map((r) => r.description).filter(Boolean),
    definitions: {
      identified_people: 'Distinct external people with first_seen_at on or before the date.',
      registrations: 'Distinct external people with a registration created on or before the date.',
      status: 'Latest registration-history version per registration on or before the date.',
      verified_attendee: 'Distinct external person with at least one check-in that is admitted AND verified.',
      show_rate: 'Verified registered attendees / registrations whose current status is confirmed.',
      cost_per_attendee: 'Campaign posted spend / verified attendees attributed to the campaign through their registration.',
    },
    known_limits_of_the_data: knownGaps(t),
  };
}

function overdue(task, today) { return task.status !== 'done' && task.due_date && task.due_date < today; }

export function executeTool(name, args = {}, ctx) {
  const asOf = (args.as_of && /^\d{4}-\d{2}-\d{2}/.test(args.as_of)) ? args.as_of.slice(0, 10) : ctx.asOf;
  const snap = () => computeSnapshot(ctx.tables, asOf, ctx.settings);
  switch (name) {
    case 'get_overview': {
      const s = snap();
      return round({
        as_of: s.asOf, phase: s.phase, event: s.info, target_plan_in_force: s.target, all_target_versions: s.targetVersions,
        goals_vs_actuals: s.goals, totals: s.totals, funnel: s.funnel, stage_summary: s.stageSummary,
        pace_per_day_trailing_window: s.rate, days_to_event: s.daysToEvent, projection: s.projection,
        checkin_operations: s.ops, thresholds_in_use: s.settings,
        notes: ['Anonymous stages (impressions, clicks, sessions) are event counts, not unique people.', s.phase === 'pre_event' ? 'Attendance has not happened yet at this date; visitors are a projection built on stated assumptions.' : 'Attendance figures are verified actuals.'],
      });
    }
    case 'get_campaign_performance': {
      const s = snap();
      let rows = s.campaigns;
      if (args.campaign_ids?.length) rows = rows.filter((r) => args.campaign_ids.includes(r.campaign_id));
      return round({ as_of: s.asOf, phase: s.phase, campaigns: rows, portfolio: { campaign_attributed_attendees: s.phase === 'pre_event' ? null : s.totals.registered_visitors, unattributed_walk_in_attendees: s.totals.walk_in_visitors, total_verified_attendees_including_walk_ins: s.totals.visitors, registrations: s.totals.registrations, confirmed: s.totals.status.confirmed, spend: s.totals.spend, blended_cost_per_attendee: s.totals.blended_cost_per_attendee, blended_cost_per_expected_attendee: s.totals.blended_cost_per_expected_attendee, show_rate: s.totals.show_rate }, bottlenecks_ranked: s.bottlenecks.slice(0, 12), owners: s.owners, thresholds_in_use: s.settings, notes: ['cost_per_expected_attendee uses the assumed show rate before the event and actual attendees after it.', 'shortfall_vs_avg = people lost at that stage compared with converting at the portfolio-average rate.'] });
    }
    case 'get_time_series': {
      const se = computeSeries(ctx.tables, args.campaign_id || null);
      if (!se[args.metric]) throw new Error(`Unknown metric "${args.metric}"`);
      const start = args.start_date?.slice(0, 10) || se.days[0]; const end = args.end_date?.slice(0, 10) || asOf;
      let pts = se.days.map((d, i) => ({ date: d, value: se[args.metric][i] })).filter((p) => p.date >= start && p.date <= end);
      if (args.interval === 'week') {
        const w = new Map();
        for (const p of pts) { const d = new Date(`${p.date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); const k = d.toISOString().slice(0, 10); w.set(k, (w.get(k) || 0) + p.value); }
        pts = [...w].map(([date, value]) => ({ week_starting: date, value }));
      }
      const total = pts.reduce((a, p) => a + p.value, 0);
      return round({ metric: args.metric, campaign_id: args.campaign_id || 'all', start, end, interval: args.interval || 'day', total, average_per_period: pts.length ? total / pts.length : null, points: pts });
    }
    case 'query_data':
      return round(queryData(ctx.tables, asOf, args, { tasks: ctx.tasks }));
    case 'describe_data':
      return describeData(ctx);
    case 'run_scenario': {
      const changes = Object.fromEntries((args.spend_changes || []).map((c) => [c.campaign_id, c.new_spend_inr]));
      return round(runScenario(snap(), changes, { elasticity: args.elasticity, capacity: args.capacity }));
    }
    case 'calculate':
      return { expression: args.expression, result: calculate(args.expression) };
    case 'get_tasks': {
      const today = ctx.today;
      let ts = ctx.tasks;
      if (args.status) ts = ts.filter((x) => x.status === args.status);
      if (args.owner_name) ts = ts.filter((x) => (x.owner_name || '').toLowerCase().includes(args.owner_name.toLowerCase()));
      if (args.campaign_id) ts = ts.filter((x) => x.campaign_id === args.campaign_id);
      return { today, count: ts.length, overdue: ts.filter((x) => overdue(x, today)).length, by_status: ts.reduce((a, x) => ((a[x.status] = (a[x.status] || 0) + 1), a), {}), tasks: ts.map((x) => ({ ...x, overdue: overdue(x, today) })) };
    }
    case 'propose_task': {
      const camp = args.campaign_id ? ctx.tables.campaigns.find((c) => c.campaign_id === args.campaign_id) : null;
      if (args.campaign_id && !camp) throw new Error(`campaign_id "${args.campaign_id}" does not exist. Valid: ${ctx.tables.campaigns.map((c) => c.campaign_id).join(', ')}`);
      const id = ctx.propose({ kind: 'task', payload: { title: args.title, description: args.description || '', owner_name: args.owner_name || camp?.owner_name || '', campaign_id: args.campaign_id || '', due_date: args.due_date || addDays(ctx.today, 7), priority: args.priority || 'medium', rationale: args.rationale || '', success_metric: args.success_metric || '' } });
      return { status: 'awaiting_user_confirmation', proposal_id: id, message: 'A confirmation card is now shown to the user. The task is NOT saved until they click Confirm. Do not say it has been created.' };
    }
    case 'propose_task_update': {
      const task = ctx.tasks.find((x) => x.id === args.task_id);
      if (!task) throw new Error(`Task "${args.task_id}" not found. Use get_tasks to list ids.`);
      const { task_id, rationale, ...changes } = args;
      const id = ctx.propose({ kind: 'task_update', payload: { task_id, title: task.title, changes, rationale: rationale || '' } });
      return { status: 'awaiting_user_confirmation', proposal_id: id, message: 'Confirmation card shown. Not saved until the user confirms.' };
    }
    case 'propose_campaign_change': {
      const camp = ctx.tables.campaigns.find((c) => c.campaign_id === args.campaign_id);
      if (!camp) throw new Error(`campaign_id "${args.campaign_id}" does not exist. Valid: ${ctx.tables.campaigns.map((c) => c.campaign_id).join(', ')}`);
      const { campaign_id, rationale, ...changes } = args;
      if (!Object.keys(changes).length) throw new Error('No changes given.');
      const id = ctx.propose({ kind: 'campaign_change', payload: { campaign_id, campaign_name: camp.campaign_name, changes, rationale: rationale || '' } });
      return { status: 'awaiting_user_confirmation', proposal_id: id, message: 'Confirmation card shown. Not saved until the user confirms.' };
    }
    default:
      throw new Error(`Unknown tool "${name}"`);
  }
}

export function systemPrompt(ctx) {
  const info = datasetInfo(ctx.tables);
  const camps = ctx.tables.campaigns.map((c) => `${c.campaign_id}=${c.campaign_name} (owner ${c.owner_name || 'unassigned'}${c.status ? `, ${c.status}` : ''})`).join('; ');
  return `You are the Growth Analyst & Copilot embedded in the ${info.eventName} Growth Command Center, a tool a college-festival marketing team uses to maximise the number of people who actually attend.

CONTEXT
- Dataset in use: ${ctx.datasetName}. Data covers ${info.start} to ${info.end}. Event runs ${info.eventStart} to ${info.eventEnd} (${info.timezone}). Currency ${info.currency}.
- The user is viewing the app "as of" ${ctx.asOf} (end of that day). Unless they name another date, answer as of this date and never use outcomes dated later than it.
- Real-world today (used for task due dates): ${ctx.today}.
- Campaigns: ${camps || 'none'}.
- The data can be edited or replaced by the user at any time. Never rely on numbers from earlier turns after the user says data changed, and never rely on memory of any dataset: call the tools again.

RULES
1. Every number you state must come from a tool result in this conversation. Never invent, estimate from general knowledge, or reuse a figure you have not retrieved. If you need arithmetic on retrieved numbers, use the calculate tool.
2. For follow-up questions, keep the context of the conversation (same campaign, same date) unless told otherwise, and fetch whatever extra data you need.
3. If the data cannot answer (the field or concept does not exist, the sample is too small, or it would need information such as city, demographics, revenue, venue capacity, creative-level results or causal proof), say clearly "The data can't answer that" and explain what is missing and what would be needed. You may then offer what the data CAN say that is closest. Use describe_data when unsure. Do not fill gaps with generic marketing knowledge presented as fact.
4. Separate what is observed from what is assumed. Correlation in this data (for example a channel with a low show rate) is evidence, not proof of cause. Projections and scenarios rely on assumptions: name them.
5. Recommendations must say what to scale, fix, or stop, and cite the supporting metrics and the thresholds used.
6. To create or change tasks or campaigns, call the propose_* tools. They only show a confirmation card; nothing is saved until the user clicks Confirm. Say that the proposal is waiting for their confirmation. Only propose when the user asks for an action or agrees to your offer.
7. Anonymous counts (impressions, clicks, reach, sessions, anonymous registration starts) are not unique people. Do not present summed reach as people reached.
8. Be concise: aim for under 180 words unless the user asks for detail. Use short paragraphs, compact bullets, and at most one small markdown table (max 5 columns) when comparing. Plain text only: no LaTeX, no $ math, no horizontal rules, no headings larger than bold text. Format money as ₹ with Indian digit grouping (₹2,74,000) and rates as percentages with one decimal.
9. Total verified attendees = campaign-attributed registered attendees + unattributed walk-ins. Keep these apart and label which one you quote.
10. If a question is ambiguous (for example "the second one"), state the interpretation you chose in one clause and answer it; do not answer several interpretations at length.

ANSWER SHAPE (for analytical questions)
- Answer first, in one or two sentences.
- **Evidence:** the figures you used, with the date.
- **Assumptions / limits:** only if any apply.
- **Suggested action:** only when useful; offer to turn it into a task.`;
}
