import React, { useMemo, useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { TABLES, DATE_FIELDS, NUMBER_FIELDS } from '../engine/load.js';
import { Card, Modal, Field, Chip } from '../components/ui.jsx';
import { nf, dfmt } from '../format.js';

function RowForm({ table, row, isNew, onClose }) {
  const { upsertRow, tables } = useStore();
  const fields = useMemo(() => { const f = new Set(); for (const r of tables[table].slice(0, 50)) Object.keys(r).forEach((k) => f.add(k)); Object.keys(row || {}).forEach((k) => f.add(k)); return [...f]; }, [tables, table, row]);
  const [r, setR] = useState(() => ({ ...(row || {}) })); const [err, setErr] = useState(null);
  const idf = TABLES[table].id;
  const save = () => { try { upsertRow(table, r); onClose(); } catch (e) { setErr(e.message); } };
  return (
    <Modal title={`${isNew ? 'Add' : 'Edit'} ${TABLES[table].label} record`} onClose={onClose} wide>
      <div className="form">{fields.map((f) => <Field key={f} label={f + (f === idf ? ' (stable ID)' : '')}>
        <input value={r[f] ?? ''} disabled={f === idf && !isNew} type={NUMBER_FIELDS.has(f) ? 'number' : 'text'} placeholder={DATE_FIELDS.has(f) ? 'YYYY-MM-DDTHH:mm:ss' : ''} onChange={(e) => setR((p) => ({ ...p, [f]: e.target.value }))} /></Field>)}</div>
      {err && <p className="err mt">{err}</p>}
      <div className="row mt" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save and update analytics</button></div>
    </Modal>
  );
}

export default function DataPage() {
  const s = useStore();
  const { tables, base, dupes, info, overlay } = s;
  const [table, setTable] = useState('targets'); const [q, setQ] = useState(''); const [page, setPage] = useState(0); const [edit, setEdit] = useState(null); const [err, setErr] = useState(null);
  const file = useRef();
  const rows = tables[table];
  const fields = useMemo(() => { const f = new Set(); for (const r of rows.slice(0, 50)) Object.keys(r).forEach((k) => f.add(k)); return [...f]; }, [rows]);
  const filtered = useMemo(() => { if (!q.trim()) return rows; const n = q.toLowerCase(); return rows.filter((r) => Object.values(r).some((v) => v != null && String(v).toLowerCase().includes(n))); }, [rows, q]);
  const PAGE = 25; const pages = Math.max(1, Math.ceil(filtered.length / PAGE)); const pg = Math.min(page, pages - 1);
  const idf = TABLES[table].id;
  const edited = (r) => `${table}|${r[idf]}` in overlay;
  const onFile = async (e) => { const f = e.target.files[0]; if (!f) return; setErr(null); try { await s.uploadWorkbook(f); } catch (x) { setErr(x.message); } e.target.value = ''; };
  const totalDupes = Object.values(dupes || {}).reduce((a, b) => a + b, 0);
  return (
    <div className="grid">
      <Card title="Dataset in use" sub="Everything in the app and the copilot is computed live from these tables plus your saved edits.">
        <div className="row mb"><Chip tone="info">{base.name}</Chip><span className="muted small">Coverage {dfmt(info.start)} to {dfmt(info.end)} · {totalDupes} duplicate rows removed by stable ID ({Object.entries(dupes).filter(([, v]) => v).map(([k, v]) => `${v} in ${TABLES[k].label}`).join(', ') || 'none'}) · {s.editCount} saved edits applied</span></div>
        <div className="row">
          <input ref={file} type="file" accept=".xlsx,.xls" onChange={onFile} style={{ display: 'none' }} />
          <button className="btn primary" onClick={() => file.current.click()}>Upload a changed workbook (.xlsx)</button>
          {base.key !== 'original' && <button className="btn" onClick={() => s.useOriginal()}>Switch back to the original dataset</button>}
          <a className="btn" href="/attendee-dataset.xlsx" download="Attendee Dataset (original).xlsx">Download original</a>
          <button className="btn danger" disabled={!s.editCount} onClick={() => window.confirm('Remove all saved data edits for this dataset? Tasks are kept.') && s.resetEdits()}>Reset data edits</button>
        </div>
        {err && <p className="err mt">{err}</p>}
        <p className="sub mt">Upload a workbook with the same sheet names to test with changed data, or edit any record below. The uploaded file stays in this browser. The original dataset is always kept and can be restored with one click.</p>
      </Card>
      <Card title="Records" sub="Browse, edit, add or delete source records. Edited rows are marked." right={<div className="row">
        <select value={table} onChange={(e) => { setTable(e.target.value); setPage(0); setQ(''); }} aria-label="Table">{Object.entries(TABLES).map(([k, d]) => <option key={k} value={k}>{d.label} ({nf(tables[k].length)})</option>)}</select>
        <input placeholder="Search…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        <button className="btn primary" onClick={() => setEdit({ isNew: true, row: Object.fromEntries(fields.map((f) => [f, ''])) })}>+ Add record</button></div>}>
        <div className="table-wrap"><table className="tbl"><thead><tr><th />{fields.map((f) => <th key={f}>{f}</th>)}</tr></thead>
          <tbody>{filtered.slice(pg * PAGE, pg * PAGE + PAGE).map((r, i) => <tr key={r[idf] ?? i}><td className="row" style={{ flexWrap: 'nowrap' }}><button className="btn sm" onClick={() => setEdit({ isNew: false, row: r })}>Edit</button><button className="btn sm danger" onClick={() => window.confirm(`Delete ${r[idf]}?`) && s.deleteRow(table, r[idf])}>✕</button>{edited(r) && <Chip tone="warn">edited</Chip>}</td>{fields.map((f) => <td key={f} className={NUMBER_FIELDS.has(f) ? 'num' : ''} style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r[f] == null ? '' : String(r[f])}>{r[f] == null ? '' : NUMBER_FIELDS.has(f) ? nf(r[f]) : DATE_FIELDS.has(f) ? String(r[f]).replace('T', ' ').replace(' 00:00:00', '') : String(r[f])}</td>)}</tr>)}</tbody></table></div>
        <div className="row mt"><button className="btn sm" disabled={pg === 0} onClick={() => setPage(pg - 1)}>← Prev</button><span className="small muted">Page {pg + 1} of {nf(pages)} · {nf(filtered.length)} records</span><button className="btn sm" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>Next →</button></div>
      </Card>
      {edit && <RowForm table={table} row={edit.row} isNew={edit.isNew} onClose={() => setEdit(null)} />}
    </div>
  );
}
