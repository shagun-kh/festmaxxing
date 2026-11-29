import React, { useState } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend, Filler } from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { nf, ACCENT, N } from '../format.js';
const BAR_DEFAULTS = [N[2], ACCENT, N[3]]; const LINE_DEFAULTS = [ACCENT, N[3], N[2]];
const MONO = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend, Filler);
Object.assign(ChartJS.defaults.plugins.tooltip, { backgroundColor: '#000', padding: 10, cornerRadius: 0, titleFont: { weight: '600' }, displayColors: true, boxPadding: 4 });
ChartJS.defaults.font.family = 'Geist, system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
ChartJS.defaults.font.size = 12; ChartJS.defaults.color = '#6b6b6b';
const GRID = '#ebebeb';
const TICK = { family: MONO, size: 11 };

// Draws the value at the end of each bar (direct labels).
const barLabels = {
  id: 'barLabels',
  afterDatasetsDraw(chart, _a, opts) {
    if (!opts?.format) return;
    const { ctx } = chart; ctx.save(); ctx.fillStyle = '#000'; ctx.font = `500 11px ${MONO}`;
    chart.data.datasets.forEach((ds, di) => {
      if (opts.datasets && !opts.datasets.includes(di)) return;
      chart.getDatasetMeta(di).data.forEach((el, i) => {
        const v = ds.data[i]; if (v == null) return; const t = opts.format(v, i, di);
        if (chart.options.indexAxis === 'y') { ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, el.x + 6, el.y); } else { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(t, el.x, el.y - 4); }
      });
    });
    ctx.restore();
  },
};

export function BarChart({ labels, datasets, horizontal = false, height = 260, valueFormat = nf, labelBars = true, stacked = false, legend, skipTicks = false }) {
  const data = { labels, datasets: datasets.map((d, i) => ({ borderRadius: 0, maxBarThickness: 28, backgroundColor: BAR_DEFAULTS[i] || N[1], ...d })) };
  const valAxis = { grid: { color: GRID }, border: { display: false }, ticks: { callback: (v) => valueFormat(v), font: TICK }, beginAtZero: true, stacked, grace: labelBars ? '12%' : 0 };
  const catAxis = { grid: { display: false }, stacked, ticks: skipTicks ? { autoSkip: true, maxRotation: 0, maxTicksLimit: 8, font: TICK } : { autoSkip: false } };
  const options = {
    indexAxis: horizontal ? 'y' : 'x', responsive: true, maintainAspectRatio: false, animation: false,
    layout: { padding: { right: horizontal && labelBars ? 44 : 4, top: !horizontal && labelBars ? 14 : 0 } },
    scales: horizontal ? { x: valAxis, y: catAxis } : { x: catAxis, y: valAxis },
    plugins: { legend: { display: legend ?? datasets.length > 1, position: 'top', align: 'start', labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label ? `${c.dataset.label}: ` : ''}${valueFormat(c.raw)}` } }, barLabels: labelBars ? { format: valueFormat } : {} },
  };
  return <div style={{ height }}><Bar data={data} options={options} plugins={[barLabels]} /></div>;
}

export function LineChart({ labels, datasets, height = 260, valueFormat = nf, annotations }) {
  const data = { labels, datasets: datasets.map((d, i) => ({ borderColor: LINE_DEFAULTS[i] || N[2], backgroundColor: LINE_DEFAULTS[i] || N[2], borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0, ...d })) };
  const options = {
    responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
    scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0, font: TICK } }, y: { grid: { color: GRID }, border: { display: false }, beginAtZero: true, ticks: { callback: (v) => valueFormat(v), font: TICK } } },
    plugins: { legend: { display: datasets.length > 1, position: 'top', align: 'start', labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${valueFormat(c.raw)}` } } },
  };
  return <div style={{ height }}><Line data={data} options={options} /></div>;
}

export const Card = ({ title, sub, right, children, how, className = '' }) => (
  <section className={`card ${className}`}>
    {(title || right) && <header className="card-h"><div><h3>{title}</h3>{sub && <p className="sub">{sub}</p>}</div>{right}</header>}
    {children}
    {how && <details className="how"><summary>How this is calculated</summary><div>{how}</div></details>}
  </section>
);

export function Tile({ label, value, target, pctVal, note, tone, icon }) {
  return (
    <div className="tile">
      <div className="tile-l">{label}</div>
      <div className="tile-v">{value}{target != null && <span className="tile-t"> / {target}</span>}</div>
      {pctVal != null && <div className="meter"><div className={`meter-f ${tone || ''}`} style={{ width: `${Math.max(0, Math.min(100, pctVal * 100))}%` }} /></div>}
      {note && <div className="tile-n">{note}</div>}
    </div>
  );
}

const PATHS = {
  chat: 'M4 5h16v11H9l-5 4z',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  megaphone: 'M3 10v4h3l7 4V6l-7 4H3zm13-1.5a4 4 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4.2-4.2',
  scale: 'M12 3v18M5 7h14M5 7l-3 7a3.5 3.5 0 0 0 6 0L5 7zm14 0-3 7a3.5 3.5 0 0 0 6 0l-3-7zM8 21h8',
  check: 'M4 5h16v14H4zM8 12l3 3 5-6',
  db: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zm0 0v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  upload: 'M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
  plus: 'M12 5v14M5 12h14',
  chart: 'M4 20V10m6 10V4m6 16v-7m4 7H2',
  menu: 'M4 6h16M4 12h16M4 18h16',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-7 9a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 4 6',
  ticket: 'M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8zm11-2v12',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zm-3 9 2.5 2.5L15.5 10',
  wallet: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v10a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zm13 7h1',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  rupee: 'M7 5h10M7 9h10M7 5c5 0 5 8 0 8l7 7',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  door: 'M5 21V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v17M3 21h18M12 12h.01',
};
export const Icon = ({ name }) => <svg className="ic" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name] || ''} /></svg>;

export const Segmented = ({ options, value, onChange }) => <div className="segs" role="tablist">{options.map(([v, l]) => <button key={v} role="tab" aria-selected={value === v} className={`seg ${value === v ? 'on' : ''}`} onClick={() => onChange(v)}>{l}</button>)}</div>;

// Ranked list with thin bars: label, value, share.
export function ProgressList({ items }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return <div className="plist">{items.map((i, n) => <div key={i.label} className="pl-row" title={i.title || ''}><div className="pl-top"><span>{i.label}</span><span><b>{i.display}</b>{i.share != null && <em>{i.share}</em>}</span></div><div className="pl-track"><div style={{ width: `${(i.value / max) * 100}%`, background: n === 0 ? ACCENT : N[2] }} /></div></div>)}</div>;
}

// A share of a whole: one stacked bar with a plain list under it. The first part is the one that matters.
export function ShareBar({ parts }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const colors = [ACCENT, N[3], N[2], N[1]];
  return (
    <div>
      <div className="sharebar" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}>{parts.map((p, i) => p.value > 0 && <div key={p.label} title={`${p.label}: ${nf(p.value)}`} style={{ width: `${(p.value / total) * 100}%`, background: colors[i] || N[1] }} />)}</div>
      <div className="sharelist">{parts.map((p, i) => <div key={p.label}><i style={{ background: colors[i] || N[1] }} /><span>{p.label}</span><b>{nf(p.value)}</b><em>{((p.value / total) * 100).toFixed(1)}%</em></div>)}</div>
    </div>
  );
}

const TONE = { Scale: 'good', Maintain: 'neutral', Fix: 'warn', 'Stop / cut': 'bad', 'Too early': 'neutral', Paused: 'neutral', Stopped: 'neutral', 'n/a': 'neutral' };
const ICON = { Scale: '▲', Maintain: '●', Fix: '◆', 'Stop / cut': '■', 'Too early': '○', Paused: '❙❙', Stopped: '■', 'n/a': '–' };
export const Signal = ({ action }) => <span className={`chip ${TONE[action] || 'neutral'}`}>{ICON[action]} {action}</span>;
export const Chip = ({ tone = 'neutral', children }) => <span className={`chip ${tone}`}>{children}</span>;

export function Modal({ title, onClose, children, wide }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <header><h3>{title}</h3><button className="btn ghost" onClick={onClose} aria-label="Close">✕</button></header>
        {children}
      </div>
    </div>
  );
}

export function SortTable({ columns, rows, initialSort, onRowClick, rowKey }) {
  const [sort, setSort] = useState(initialSort || null);
  const sorted = sort ? [...rows].sort((a, b) => { const c = columns.find((x) => x.key === sort.key); const va = c.sortVal ? c.sortVal(a) : a[sort.key]; const vb = c.sortVal ? c.sortVal(b) : b[sort.key]; const r = va == null ? -1 : vb == null ? 1 : typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb)); return sort.dir === 'asc' ? r : -r; }) : rows;
  return (
    <div className="table-wrap"><table className="tbl">
      <thead><tr>{columns.map((c) => <th key={c.key} className={c.num ? 'num' : ''} title={c.title || ''} onClick={() => c.sortable !== false && setSort((s) => ({ key: c.key, dir: s?.key === c.key && s.dir === 'desc' ? 'asc' : 'desc' }))}>{c.label}{sort?.key === c.key ? (sort.dir === 'desc' ? ' ↓' : ' ↑') : ''}</th>)}</tr></thead>
      <tbody>{sorted.map((r, i) => <tr key={rowKey ? rowKey(r) : i} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'click' : ''}>{columns.map((c) => <td key={c.key} className={c.num ? 'num' : ''} style={c.style ? c.style(r) : undefined}>{c.render ? c.render(r) : r[c.key]}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export const Field = ({ label, children, hint }) => <label className="field"><span>{label}</span>{children}{hint && <em>{hint}</em>}</label>;

// A collapsed section: the title stays visible, the detail opens on click. Content stays in the page so the pointer can find it.
export function Fold({ title, hint, children, open = false }) {
  return <details className="fold" open={open || undefined}><summary>{title}{hint && <small>{hint}</small>}</summary><div className="fold-b">{children}</div></details>;
}
