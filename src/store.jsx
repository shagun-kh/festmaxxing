import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { parseWorkbook, dedupe, applyOverlay, TABLES } from './engine/load.js';
import { addDays, computeSnapshot, computeSeries, datasetInfo, DEFAULT_SETTINGS } from './engine/metrics.js';
import { todayIso } from './format.js';

// What a set of changes did, in a form that can be put back: used by the copilot's Revert.
export function diffUndo(before, after, key) {
  const J = JSON.stringify; const ids = (l) => new Set((l || []).map((x) => x.id)); const added = (k) => { const b = ids(before[k]); return (after[k] || []).filter((x) => !b.has(x.id)).map((x) => x.id); };
  const bt = new Map((before.tasks || []).map((t) => [t.id, t])); const bo = before.overlays?.[key] || {}; const ao = after.overlays?.[key] || {}; const overlayPrev = {};
  for (const k of Object.keys(ao)) if (J(ao[k]) !== J(bo[k])) overlayPrev[k] = k in bo ? bo[k] : '__absent__';
  const settingsPrev = {}; for (const k of Object.keys(after.settings || {})) if (J(after.settings[k]) !== J(before.settings?.[k])) settingsPrev[k] = k in (before.settings || {}) ? before.settings[k] : '__absent__';
  const u = { key, tasksAdded: added('tasks'), tasksPrev: (after.tasks || []).filter((t) => bt.has(t.id) && J(bt.get(t.id)) !== J(t)).map((t) => bt.get(t.id)), overlayPrev, settingsPrev, briefsAdded: added('briefs'), experimentsAdded: added('experiments'), trackersAdded: added('trackers') };
  u.count = u.tasksAdded.length + u.tasksPrev.length + Object.keys(overlayPrev).length + Object.keys(settingsPrev).length + u.experimentsAdded.length + u.trackersAdded.length;
  return u;
}

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const LS_KEY = 'growth-center-state-v1';
const EMPTY = { version: 0, tasks: [], overlays: {}, settings: {}, log: [], briefs: [], experiments: [], trackers: [] };

// --- tiny IndexedDB helper for an uploaded workbook (too large for localStorage)
function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('growth-center', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
  });
}
async function idbGet(key) { try { const db = await idb(); return await new Promise((res, rej) => { const q = db.transaction('files').objectStore('files').get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); } catch { return null; } }
async function idbSet(key, val) { try { const db = await idb(); await new Promise((res, rej) => { const tx = db.transaction('files', 'readwrite'); if (val == null) tx.objectStore('files').delete(key); else tx.objectStore('files').put(val, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch { /* ignore */ } }

function readLocal() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || null; } catch { return null; } }
function writeLocal(s) { try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch { /* ignore */ } }

export function StoreProvider({ children }) {
  const [base, setBase] = useState(null); // { raw, fieldGuide, readme, name, key, missing }
  const [loadError, setLoadError] = useState(null);
  const [state, setState] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState({ mode: 'local', text: 'Loading…' });
  const [asOf, setAsOfRaw] = useState(null);
  const [toast, setToast] = useState(null);
  const serverOn = useRef(false); const serverVersion = useRef(null); const timer = useRef(null); const stateRef = useRef(EMPTY);
  stateRef.current = state;

  const notify = useCallback((text) => { setToast(text); setTimeout(() => setToast((t) => (t === text ? null : t)), 3500); }, []);

  // Load dataset: uploaded copy in this browser if present, otherwise the original workbook.
  const loadOriginal = useCallback(async () => {
    const res = await fetch('/attendee-dataset.xlsx'); if (!res.ok) throw new Error('Could not load the original dataset file.');
    const buf = await res.arrayBuffer(); const p = parseWorkbook(buf);
    return { raw: p.tables, fieldGuide: p.fieldGuide, readme: p.readme, missing: p.missing, name: 'Attendee Dataset.xlsx (original)', key: 'original' };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const sc = await idbGet('scratch'); const up = sc ? null : await idbGet('uploaded');
        if (sc?.raw) { const o = await loadOriginal(); setBase({ ...o, raw: sc.raw, missing: [], name: `${sc.name} (started from scratch)`, key: sc.key }); }
        else if (up?.buf) { const p = parseWorkbook(up.buf); setBase({ raw: p.tables, fieldGuide: p.fieldGuide, readme: p.readme, missing: p.missing, name: `${up.name} (uploaded)`, key: `upload:${up.name}:${up.buf.byteLength}` }); } else setBase(await loadOriginal());
      } catch (e) { try { setBase(await loadOriginal()); } catch (e2) { setLoadError(e2.message); } }
      // Load saved state: shared server store when configured, otherwise this browser.
      let s = readLocal();
      try {
        const r = await fetch('/api/state'); const j = await r.json();
        if (j.configured) { serverOn.current = true; if (j.state) { s = j.state; } serverVersion.current = j.state?.version ?? null; setSaveStatus({ mode: 'server', text: 'All changes saved (shared)' }); } else setSaveStatus({ mode: 'local', text: 'Changes saved in this browser' });
      } catch { setSaveStatus({ mode: 'local', text: 'Changes saved in this browser' }); }
      if (s) setState({ ...EMPTY, ...s });
      setReady(true);
    })();
  }, [loadOriginal]);

  const persist = useCallback((next) => {
    writeLocal(next);
    if (!serverOn.current) { setSaveStatus({ mode: 'local', text: 'Changes saved in this browser' }); return; }
    setSaveStatus({ mode: 'server', text: 'Saving…' });
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const cur = stateRef.current;
        const r = await fetch('/api/state', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ state: cur, baseVersion: serverVersion.current }) });
        const j = await r.json();
        if (j.conflict) { serverVersion.current = j.state.version; setState({ ...EMPTY, ...j.state }); writeLocal(j.state); notify('Someone else saved changes first. Loaded their version; please redo your last edit.'); setSaveStatus({ mode: 'server', text: 'Reloaded newer shared version' }); return; }
        if (j.error) throw new Error(j.error);
        serverVersion.current = cur.version; setSaveStatus({ mode: 'server', text: 'All changes saved (shared)' });
      } catch (e) { setSaveStatus({ mode: 'server', text: 'Save failed: kept in this browser' }); }
    }, 500);
  }, [notify]);

  const mutate = useCallback((fn, logText) => {
    setState((prev) => {
      const next = fn(prev);
      next.version = Date.now();
      if (logText) next.log = [{ ts: new Date().toISOString(), text: logText }, ...(prev.log || [])].slice(0, 300);
      stateRef.current = next; persist(next);
      return next;
    });
  }, [persist]);

  const overlay = base ? state.overlays?.[base.key] || {} : {};
  const deduped = useMemo(() => (base ? dedupe(base.raw) : null), [base]);
  const tables = useMemo(() => (deduped ? applyOverlay(deduped.tables, overlay) : null), [deduped, overlay]);
  const info = useMemo(() => (tables ? datasetInfo(tables) : null), [tables]);
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(state.settings || {}) }), [state.settings]);
  // Opens on the day before the event when the data covers it: that is when the tool is used to decide. Otherwise the latest day.
  const eve = info?.eventStart ? addDays(info.eventStart.slice(0, 10), -1) : null;
  const clampDay = (d) => (d < info.start ? info.start : d > info.end ? info.end : d);
  const defaultAsOf = info ? (base?.key.startsWith('scratch:') ? clampDay(todayIso()) : eve && eve >= info.start && eve <= info.end ? eve : info.end) : null;
  const effAsOf = info ? (asOf && asOf >= info.start && asOf <= info.end ? asOf : defaultAsOf) : null;
  const snapshot = useMemo(() => (tables && effAsOf ? computeSnapshot(tables, effAsOf, settings) : null), [tables, effAsOf, settings]);
  const series = useMemo(() => (tables ? computeSeries(tables) : null), [tables]);

  const api = useMemo(() => {
    if (!base || !tables) return null;
    const key = base.key;
    const setOverlay = (prev, k, row) => ({ ...prev, overlays: { ...prev.overlays, [key]: { ...(prev.overlays?.[key] || {}), [k]: row } } });
    return {
      upsertRow(table, row, logText) {
        const id = row[TABLES[table].id]; if (id == null || id === '') throw new Error(`${TABLES[table].id} is required`);
        mutate((p) => setOverlay(p, `${table}|${id}`, row), logText || `Saved ${TABLES[table].label} record ${id}`);
      },
      deleteRow(table, id) { mutate((p) => setOverlay(p, `${table}|${id}`, null), `Deleted ${TABLES[table].label} record ${id}`); },
      addTask(task, source = 'manual') {
        const id = `T-${Date.now().toString(36).toUpperCase()}`;
        const t = { id, title: '', description: '', owner_name: '', campaign_id: '', due_date: '', status: 'todo', priority: 'medium', rationale: '', success_metric: '', ...task, source, created_at: new Date().toISOString() };
        mutate((p) => ({ ...p, tasks: [t, ...p.tasks] }), `Task created (${source}): ${t.title}`);
        return id;
      },
      updateTask(id, changes) { mutate((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, ...changes, updated_at: new Date().toISOString() } : t)) }), `Task ${id} updated: ${Object.entries(changes).map(([k, v]) => `${k}=${v}`).join(', ')}`); },
      deleteTask(id) { mutate((p) => ({ ...p, tasks: p.tasks.filter((t) => t.id !== id) }), `Task ${id} deleted`); },
      setSettings(changes) { mutate((p) => ({ ...p, settings: { ...p.settings, ...changes } }), `Thresholds / assumptions updated: ${Object.entries(changes).map(([k, v]) => `${k}=${v}`).join(', ')}`); },
      // Executes a confirmed copilot plan in one saved change: campaigns, tasks, thresholds and the brief itself.
      executePlan(plan) {
        const acts = plan.actions.filter((a) => a.on !== false); const stamp = Date.now().toString(36).toUpperCase(); const now = new Date().toISOString();
        const briefId = `B-${stamp}`; let n = 0; const done = [];
        mutate((p) => {
          let next = p;
          for (const a of acts) {
            if (a.type === 'create_campaign') next = setOverlay(next, `campaigns|${a.row.campaign_id}`, a.row);
            if (a.type === 'update_campaign') { const cur = (next.overlays?.[key] || {})[`campaigns|${a.campaign_id}`] || tables.campaigns.find((c) => c.campaign_id === a.campaign_id); next = setOverlay(next, `campaigns|${a.campaign_id}`, { ...cur, ...a.changes }); }
            if (a.type === 'create_task') next = { ...next, tasks: [{ id: `T-${stamp}-${++n}`, ...a.task, source: 'copilot', brief_id: briefId, created_at: now }, ...next.tasks] };
            if (a.type === 'update_task') next = { ...next, tasks: next.tasks.map((t) => (t.id === a.task_id ? { ...t, ...a.changes, updated_at: now } : t)) };
            if (a.type === 'update_settings') next = { ...next, settings: { ...next.settings, ...a.changes } };
            if (a.type === 'add_tracker') next = { ...next, trackers: [...(next.trackers || []), { id: `K-${stamp}-${++n}`, ...a.tracker, created_at: now }] };
            if (a.type === 'log_daily_result') { const cur = (next.overlays?.[key] || {})[`daily|${a.row.activity_id}`] || tables.daily.find((d) => d.activity_id === a.row.activity_id) || {}; next = setOverlay(next, `daily|${a.row.activity_id}`, { ...cur, ...a.row }); }
            if (a.type === 'create_experiment') next = { ...next, experiments: [{ id: `X-${stamp}-${++n}`, ...a.experiment, created_at: now, updated_at: now }, ...(next.experiments || [])] };
            if (a.type === 'set_target') next = setOverlay(next, `targets|${a.row.target_version}`, a.row);
          }
          const brief = { id: briefId, created_at: now, title: plan.title, objective: plan.objective, summary: plan.summary, success_metrics: plan.success_metrics, assumptions: plan.assumptions, risks: plan.risks, actions: acts.map((a) => ({ type: a.type, label: a.label, detail: a.detail })) };
          return { ...next, briefs: [brief, ...(next.briefs || [])] };
        }, `Copilot plan executed: ${plan.title} (${acts.length} action${acts.length === 1 ? '' : 's'}: ${acts.map((a) => a.label).join('; ')})`);
        for (const a of acts) done.push(a.label);
        return { briefId, done };
      },
      saveExperiment(x) {
        const id = x.id || `X-${Date.now().toString(36).toUpperCase()}`; const now = new Date().toISOString();
        mutate((p) => { const cur = p.experiments || []; const row = { ...x, id, updated_at: now, created_at: x.created_at || now }; return { ...p, experiments: cur.some((e) => e.id === id) ? cur.map((e) => (e.id === id ? row : e)) : [row, ...cur] }; }, `Experiment ${x.id ? 'updated' : 'created'}: ${String(x.hypothesis).slice(0, 80)}`);
        return id;
      },
      deleteExperiment(id) { mutate((p) => ({ ...p, experiments: (p.experiments || []).filter((e) => e.id !== id) }), `Experiment ${id} deleted`); },
      addTracker(t) { const id = `K-${Date.now().toString(36).toUpperCase()}`; mutate((p) => ({ ...p, trackers: [...(p.trackers || []), { id, ...t, created_at: new Date().toISOString() }] }), `Tracker added: ${t.label}`); return id; },
      deleteTracker(id) { mutate((p) => ({ ...p, trackers: (p.trackers || []).filter((t) => t.id !== id) }), `Tracker ${id} removed`); },
      getState: () => stateRef.current,
      applyUndo(u, label) {
        mutate((p) => {
          const gone = new Set(u.tasksAdded); const prev = new Map(u.tasksPrev.map((t) => [t.id, t]));
          const ov = { ...(p.overlays?.[u.key] || {}) }; for (const [k, v] of Object.entries(u.overlayPrev)) { if (v === '__absent__') delete ov[k]; else ov[k] = v; }
          const st = { ...p.settings }; for (const [k, v] of Object.entries(u.settingsPrev)) { if (v === '__absent__') delete st[k]; else st[k] = v; }
          const drop = (list, idsGone) => (list || []).filter((x) => !idsGone.includes(x.id));
          return { ...p, tasks: p.tasks.filter((t) => !gone.has(t.id)).map((t) => prev.get(t.id) || t), overlays: { ...p.overlays, [u.key]: ov }, settings: st, briefs: drop(p.briefs, u.briefsAdded), experiments: drop(p.experiments, u.experimentsAdded), trackers: drop(p.trackers, u.trackersAdded) };
        }, `Reverted: ${label}`);
      },
      deleteBrief(id) { mutate((p) => ({ ...p, briefs: (p.briefs || []).filter((b) => b.id !== id) }), `Brief ${id} removed`); },
      resetEdits() { mutate((p) => ({ ...p, overlays: { ...p.overlays, [key]: {} } }), 'All data edits for this dataset were reset'); },
      resetEverything() { mutate(() => ({ ...EMPTY }), 'Workspace reset'); },
      async uploadWorkbook(file) {
        if (!/\.(xlsx|xls)$/i.test(file.name)) throw new Error('Please choose an Excel workbook (.xlsx or .xls).');
        if (file.size > 25 * 1024 * 1024) throw new Error('That workbook is larger than 25 MB. Please upload a smaller file.');
        const buf = await file.arrayBuffer(); const p = parseWorkbook(buf);
        const need = ['Campaigns', 'People', 'Registrations'];
        const miss = p.missing.filter((m) => need.includes(m));
        if (miss.length) throw new Error(`This workbook is missing required sheets: ${miss.join(', ')}. Expected sheets: ${Object.values(TABLES).map((d) => d.sheet).join(', ')}.`);
        await idbSet('scratch', null); await idbSet('uploaded', { buf, name: file.name });
        setBase({ raw: p.tables, fieldGuide: p.fieldGuide, readme: p.readme, missing: p.missing, name: `${file.name} (uploaded)`, key: `upload:${file.name}:${buf.byteLength}` });
        setAsOfRaw(null); notify(`Loaded ${file.name}. All analytics now use it.`);
      },
      // Start from scratch: an empty workbook holding only the event and its goals. Everything else is added in the app.
      async startScratch({ name, start, end, goal, regGoal, budget }) {
        const today = todayIso(); const from = today < start ? today : start;
        const raw = Object.fromEntries(Object.keys(TABLES).map((k) => [k, []]));
        raw.event = [{ event_name: name, history_start: `${from}T00:00:00`, history_end: `${end}T00:00:00`, event_starts_at: `${start}T10:00:00`, event_ends_at: `${end}T20:00:00`, timezone: 'Asia/Kolkata', currency: 'INR' }];
        raw.targets = [{ target_version: 'Launch plan', effective_at: `${from}T00:00:00`, identified_external_people_goal: null, registration_goal: regGoal, unique_external_visitors_goal: goal, marketing_budget_inr: budget }];
        const k = `scratch:${Date.now().toString(36)}`; await idbSet('scratch', { raw, name, key: k });
        mutate(() => ({ ...EMPTY }), `Started from scratch: ${name}`);
        setBase({ ...base, raw, missing: [], name: `${name} (started from scratch)`, key: k }); setAsOfRaw(null); notify(`${name} created. The copilot will guide you from here.`);
      },
      // Reset: back to the original demo data with no saved tasks, edits, plans, trackers or settings.
      async resetAll() { await idbSet('scratch', null); await idbSet('uploaded', null); mutate(() => ({ ...EMPTY }), 'Dashboard reset'); setBase(await loadOriginal()); setAsOfRaw(null); notify('Dashboard reset to the original demo data.'); },
      async useOriginal() { await idbSet('scratch', null); await idbSet('uploaded', null); setBase(await loadOriginal()); setAsOfRaw(null); notify('Back on the original dataset.'); },
    };
  }, [base, tables, mutate, notify, loadOriginal]);

  const value = { ready: ready && !!snapshot, loadError, base, tables, dupes: deduped?.dupes, info, snapshot, series, settings, state, overlay, editCount: Object.keys(overlay).length, asOf: effAsOf, setAsOf: setAsOfRaw, saveStatus, toast, notify, today: todayIso(), ...api };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
