// Parse the workbook (original or uploaded) into plain tables.
// All timestamps become IST wall-clock ISO strings "YYYY-MM-DDTHH:mm:ss" so that
// comparisons are timezone-free string comparisons.
import * as XLSX from 'xlsx';

export const TABLES = {
  event: { sheet: 'Event', id: 'event_name', label: 'Event' },
  targets: { sheet: 'Targets', id: 'target_version', label: 'Targets' },
  campaigns: { sheet: 'Campaigns', id: 'campaign_id', label: 'Campaigns' },
  daily: { sheet: 'Daily Marketing', id: 'activity_id', label: 'Daily Marketing' },
  people: { sheet: 'People', id: 'person_id', label: 'People' },
  interactions: { sheet: 'Interest and Engagement', id: 'interaction_id', label: 'Interest and Engagement' },
  registrations: { sheet: 'Registrations', id: 'registration_id', label: 'Registrations' },
  history: { sheet: 'Registration History', id: 'history_id', label: 'Registration History' },
  checkins: { sheet: 'Check-ins', id: 'event_id', label: 'Check-ins' },
};

export const DATE_FIELDS = new Set([
  'history_start', 'history_end', 'event_starts_at', 'event_ends_at', 'effective_at', 'created_at',
  'planned_start_at', 'planned_end_at', 'activity_date', 'first_seen_at', 'occurred_at', 'registered_at',
]);
export const NUMBER_FIELDS = new Set([
  'identified_external_people_goal', 'registration_goal', 'unique_external_visitors_goal', 'marketing_budget_inr',
  'impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts', 'marketing_spend_inr',
  'budget_inr',
]);

function serialToIso(n) {
  const secs = Math.round(n * 86400);
  const ms = (secs - 25569 * 86400) * 1000;
  return new Date(ms).toISOString().slice(0, 19);
}

export function normDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return serialToIso(v);
  if (v instanceof Date) return new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  let s = String(v).trim();
  s = s.replace(/(Z|[+-]\d{2}:?\d{2})$/, '').replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s + 'T00:00:00';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return s + ':00';
  return s.slice(0, 19);
}

export function normRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (DATE_FIELDS.has(k)) out[k] = normDate(v);
    else if (NUMBER_FIELDS.has(k)) out[k] = v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v);
    else if (typeof v === 'string') out[k] = v.trim() === '' ? null : v.trim();
    else out[k] = v;
  }
  return out;
}

// Accept the workbook's sheet names, the CSV-style source names from the field guide, and case/spacing variants.
const ALIASES = { event: ['event'], targets: ['targets', 'target'], campaigns: ['campaigns', 'campaign'], daily: ['dailymarketing', 'campaigndaily', 'daily'], people: ['people', 'persons', 'person'], interactions: ['interestandengagement', 'leadinteractions', 'interactions', 'engagement'], registrations: ['registrations', 'registration'], history: ['registrationhistory', 'history', 'statushistory'], checkins: ['checkins', 'checkin', 'attendance'] };
const squash = (x) => String(x).toLowerCase().replace(/\.csv$/, '').replace(/[^a-z]/g, '');
function findSheet(wb, key, def) {
  if (wb.Sheets[def.sheet]) return wb.Sheets[def.sheet];
  const name = wb.SheetNames.find((n) => ALIASES[key].includes(squash(n)));
  return name ? wb.Sheets[name] : null;
}

export function parseWorkbook(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array', cellDates: false });
  const tables = {};
  const missing = [];
  for (const [key, def] of Object.entries(TABLES)) {
    const ws = findSheet(wb, key, def);
    if (!ws) { missing.push(def.sheet); tables[key] = []; continue; }
    const rows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
    tables[key] = rows.map(normRow);
  }
  const fgName = wb.SheetNames.find((n) => squash(n) === 'fieldguide'); const rmName = wb.SheetNames.find((n) => squash(n) === 'readme');
  const fieldGuide = fgName ? XLSX.utils.sheet_to_json(wb.Sheets[fgName], { defval: null }) : [];
  const readme = rmName ? XLSX.utils.sheet_to_json(wb.Sheets[rmName], { defval: null }) : [];
  return { tables, fieldGuide, readme, missing };
}

// Deduplicate exact repeated stable IDs (import retries). Keep the first occurrence.
export function dedupe(tables) {
  const out = {}; const dupes = {};
  for (const [key, def] of Object.entries(TABLES)) {
    const seen = new Set(); const rows = [];
    for (const r of tables[key] || []) {
      const id = r[def.id];
      if (id != null && seen.has(id)) continue;
      if (id != null) seen.add(id);
      rows.push(r);
    }
    out[key] = rows; dupes[key] = (tables[key] || []).length - rows.length;
  }
  return { tables: out, dupes };
}

// Apply saved user edits on top of the (deduplicated) base tables.
// overlay: { "table|id": row | null }  (null = deleted)
export function applyOverlay(tables, overlay) {
  if (!overlay || !Object.keys(overlay).length) return tables;
  const out = { ...tables };
  const byTable = {};
  for (const [k, row] of Object.entries(overlay)) {
    const i = k.indexOf('|');
    (byTable[k.slice(0, i)] ||= {})[k.slice(i + 1)] = row;
  }
  for (const [t, edits] of Object.entries(byTable)) {
    const def = TABLES[t]; if (!def) continue;
    const used = new Set(); const rows = [];
    for (const r of out[t] || []) {
      const id = String(r[def.id]);
      if (id in edits) {
        if (used.has(id)) continue;
        used.add(id);
        if (edits[id]) rows.push(normRow(edits[id]));
      } else rows.push(r);
    }
    for (const [id, row] of Object.entries(edits)) if (!used.has(id) && row) rows.push(normRow(row));
    out[t] = rows;
  }
  return out;
}
