// Generic, safe query over the current tables. Used by the copilot for
// questions the fixed metrics do not cover.
import { TABLES } from './load.js';
import { endOfDay } from './metrics.js';

export const PRIMARY_DATE = {
  daily: 'activity_date', people: 'first_seen_at', interactions: 'occurred_at', registrations: 'registered_at',
  history: 'effective_at', checkins: 'occurred_at', targets: 'effective_at',
};

function derive(fieldExpr, row) {
  const m = /^(day|week|month|hour|weekday)\((\w+)\)$/.exec(fieldExpr);
  if (!m) return row[fieldExpr];
  const v = row[m[2]]; if (!v) return null;
  if (m[1] === 'day') return v.slice(0, 10);
  if (m[1] === 'month') return v.slice(0, 7);
  if (m[1] === 'hour') return v.slice(11, 13);
  const d = new Date(`${v.slice(0, 10)}T00:00:00Z`);
  if (m[1] === 'weekday') return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()];
  const dow = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dow);
  return `week of ${d.toISOString().slice(0, 10)}`;
}

function test(val, op, target) {
  const num = (x) => (x === null || x === undefined || x === '' || Number.isNaN(Number(x)) ? null : Number(x));
  const bothNum = num(val) !== null && num(target) !== null && typeof val === 'number';
  const a = bothNum ? num(val) : val == null ? null : String(val).toLowerCase();
  const b = bothNum ? num(target) : target == null ? null : String(target).toLowerCase();
  switch (op) {
    case 'eq': return a === b;
    case 'neq': return a !== b;
    case 'gt': return a != null && a > b;
    case 'gte': return a != null && a >= b;
    case 'lt': return a != null && a < b;
    case 'lte': return a != null && a <= b;
    case 'contains': return a != null && String(a).includes(String(b));
    case 'in': return String(target).split(',').map((s) => s.trim().toLowerCase()).includes(String(val ?? '').toLowerCase());
    case 'is_null': return val == null || val === '';
    case 'not_null': return !(val == null || val === '');
    default: throw new Error(`Unknown filter op "${op}"`);
  }
}

// Adds helpful joined fields so questions can be asked without manual joins.
export function enrich(table, t, asOfEnd) {
  const rows = t[table] || [];
  if (!['people', 'interactions', 'registrations', 'history', 'checkins'].includes(table)) return rows;
  const people = new Map(t.people.map((p) => [p.person_id, p]));
  const latest = new Map();
  for (const h of t.history) {
    if (!h.effective_at || h.effective_at > asOfEnd) continue;
    const c = latest.get(h.registration_id);
    if (!c || h.effective_at > c.effective_at || (h.effective_at === c.effective_at && String(h.history_id) > String(c.history_id))) latest.set(h.registration_id, h);
  }
  const regByPerson = new Map();
  for (const r of t.registrations) if (r.registered_at && r.registered_at <= asOfEnd && !regByPerson.has(r.person_id)) regByPerson.set(r.person_id, r);
  const attended = new Set();
  for (const c of t.checkins) if (c.occurred_at && c.occurred_at <= asOfEnd && c.result === 'admitted' && c.verification === 'verified') attended.add(c.person_id);
  return rows.map((r) => {
    const p = people.get(r.person_id);
    const reg = table === 'registrations' ? r : regByPerson.get(r.person_id);
    const o = { ...r };
    // bring every attribute of the person onto the row (so any extra people columns, e.g. a city, can be grouped on)
    if (table !== 'people' && p) for (const [k, v] of Object.entries(p)) if (!(k in o)) o[k] = v;
    if (table !== 'people') { o.person_type = p?.person_type ?? null; o.first_touch_source = p?.first_touch_source ?? null; o.first_seen_at = p?.first_seen_at ?? null; }
    o.has_registration = !!reg;
    o.current_registration_status = reg ? latest.get(reg.registration_id)?.status ?? null : null;
    o.registration_campaign_id = reg?.campaign_id ?? null;
    o.registered_at = reg?.registered_at ?? null;
    o.verified_attendee = attended.has(r.person_id);
    return o;
  });
}

export function queryData(t, asOf, args, extraTables = {}) {
  const { table, filters = [], group_by = [], metrics = [], apply_as_of = true, external_only, sort_by, sort_dir = 'desc', limit = 50 } = args;
  const all = { ...t, ...extraTables };
  if (!all[table]) throw new Error(`Unknown table "${table}". Available: ${Object.keys(all).join(', ')}`);
  const asOfEnd = endOfDay(asOf);
  let rows = extraTables[table] ? extraTables[table] : enrich(table, t, asOfEnd);
  const known = new Set(); for (const r of rows.slice(0, 200)) for (const k of Object.keys(r)) known.add(k);
  const base = (f) => (/^\w+\((\w+)\)$/.exec(f)?.[1] ?? f);
  const used = [...filters.map((f) => f.field), ...group_by, ...metrics.map((m) => m.field).filter(Boolean), sort_by].filter(Boolean);
  if (rows.length) for (const f of used) {
    if (!known.has(base(f)) && !metrics.some((m) => metricName(m) === f)) throw new Error(`Field "${f}" does not exist in table "${table}". Available fields: ${[...known].join(', ')}. If the concept is not in any table, the data cannot answer it.`);
  }
  const pd = PRIMARY_DATE[table];
  const notes = [];
  if (apply_as_of !== false && pd) { rows = rows.filter((r) => !r[pd] || r[pd] <= asOfEnd); notes.push(`Rows limited to ${pd} on or before ${asOf}.`); }
  const ext = external_only ?? ['people', 'interactions', 'registrations', 'history', 'checkins'].includes(table);
  if (ext && ['people', 'interactions', 'registrations', 'history', 'checkins'].includes(table)) { rows = rows.filter((r) => r.person_type === 'external'); notes.push('Only external people (internal, staff and test records excluded). Pass external_only=false to include them.'); }
  for (const f of filters) rows = rows.filter((r) => test(derive(f.field, r), f.op, f.value));
  const matched = rows.length;
  if (!group_by.length && !metrics.length) {
    let out = rows;
    if (sort_by) out = [...out].sort((a, b) => cmp(derive(sort_by, a), derive(sort_by, b)) * (sort_dir === 'asc' ? 1 : -1));
    return { table, matched_rows: matched, returned: Math.min(matched, Math.min(limit, 25)), rows: out.slice(0, Math.min(limit, 25)), notes: [...notes, 'At most 25 raw rows are returned; use group_by and metrics to summarise all matched rows.'] };
  }
  const groups = new Map();
  for (const r of rows) {
    const keyVals = group_by.map((g) => derive(g, r));
    const k = JSON.stringify(keyVals);
    let g = groups.get(k); if (!g) { g = { keyVals, rows: [] }; groups.set(k, g); }
    g.rows.push(r);
  }
  if (!group_by.length && !groups.size) groups.set('[]', { keyVals: [], rows: [] });
  const ms = metrics.length ? metrics : [{ op: 'count' }];
  let out = [...groups.values()].map((g) => {
    const o = {}; group_by.forEach((f, i) => { o[f] = g.keyVals[i]; });
    for (const m of ms) o[metricName(m)] = agg(m, g.rows);
    return o;
  });
  const sb = sort_by || (group_by.some((g) => /^(day|week|month|hour)\(/.test(g)) ? group_by[0] : metricName(ms[0]));
  const dir = sort_by ? sort_dir : (sb === group_by[0] ? 'asc' : 'desc');
  out.sort((a, b) => cmp(a[sb], b[sb]) * (dir === 'asc' ? 1 : -1));
  return { table, matched_rows: matched, group_count: out.length, groups: out.slice(0, Math.min(limit, 200)), truncated: out.length > Math.min(limit, 200), notes };
}

const cmp = (a, b) => (a == null ? -1 : b == null ? 1 : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b)));
const metricName = (m) => (m.op === 'count' ? 'count' : `${m.op}_${m.field}`);
function agg(m, rows) {
  if (m.op === 'count') return rows.length;
  const vals = rows.map((r) => derive(m.field, r)).filter((v) => v !== null && v !== undefined && v !== '');
  if (m.op === 'count_distinct') return new Set(vals).size;
  if (m.op === 'min' || m.op === 'max') { if (!vals.length) return null; return vals.reduce((a, b) => (cmp(a, b) * (m.op === 'min' ? 1 : -1) <= 0 ? a : b)); }
  const nums = vals.map(Number).filter((n) => !Number.isNaN(n));
  if (m.op === 'sum') return nums.reduce((a, b) => a + b, 0);
  if (m.op === 'avg') return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
  if (m.op === 'median') { if (!nums.length) return null; const s = nums.sort((a, b) => a - b); const i = Math.floor(s.length / 2); return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; }
  throw new Error(`Unknown metric op "${m.op}"`);
}

// Small, safe arithmetic evaluator (no eval): + - * / ^ % parentheses and a few functions.
export function calculate(expr) {
  const src = String(expr).replace(/,/g, '').replace(/₹|INR|Rs\.?/gi, '');
  let i = 0;
  const peek = () => src[i]; const ws = () => { while (src[i] === ' ') i++; };
  const fns = { sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, min: Math.min, max: Math.max, ln: Math.log, log10: Math.log10, exp: Math.exp };
  function primary() {
    ws();
    if (peek() === '(') { i++; const v = expr0(); ws(); if (peek() !== ')') throw new Error('Missing )'); i++; return v; }
    if (peek() === '-') { i++; return -primary(); }
    const fm = /^[a-z0-9]+(?=\()/i.exec(src.slice(i));
    if (fm && fns[fm[0]]) { i += fm[0].length + 1; const args = []; ws(); while (peek() !== ')') { args.push(expr0()); ws(); if (peek() === ';' ) i++; ws(); if (i >= src.length) throw new Error('Missing )'); } i++; return fns[fm[0]](...args); }
    const nm = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(src.slice(i));
    if (!nm) throw new Error(`Unexpected "${src.slice(i, i + 10)}" in expression`);
    i += nm[0].length; let v = parseFloat(nm[0]); ws(); if (peek() === '%') { i++; v /= 100; } return v;
  }
  function power() { let v = primary(); ws(); if (peek() === '^') { i++; v = Math.pow(v, power()); } return v; }
  function term() { let v = power(); for (;;) { ws(); if (peek() === '*') { i++; v *= power(); } else if (peek() === '/') { i++; v /= power(); } else return v; } }
  function expr0() { let v = term(); for (;;) { ws(); if (peek() === '+') { i++; v += term(); } else if (peek() === '-') { i++; v -= term(); } else return v; } }
  const v = expr0(); ws(); if (i < src.length) throw new Error(`Unexpected "${src.slice(i)}" in expression`);
  return v;
}
