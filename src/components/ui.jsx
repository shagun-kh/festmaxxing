import React, { useState } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend, Filler } from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import { nf, SERIES } from '../format.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend, Filler);
ChartJS.defaults.font.family = 'Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
ChartJS.defaults.font.size = 12; ChartJS.defaults.color = '#5f6368';
const GRID = '#eceef1';

// Draws the value at the end of each bar (direct labels).
const barLabels = {
  id: 'barLabels',
  afterDatasetsDraw(chart, _a, opts) {
    if (!opts?.format) return;
    const { ctx } = chart; ctx.save(); ctx.fillStyle = '#202124'; ctx.font = '600 11px Inter, system-ui, sans-serif';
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

export function BarChart({ labels, datasets, horizontal = false, height = 260, valueFormat = nf, labelBars = true, stacked = false, legend }) {
  const data = { labels, datasets: datasets.map((d, i) => ({ borderRadius: 4, maxBarThickness: 28, backgroundColor: SERIES[i], ...d })) };
  const valAxis = { grid: { color: GRID }, border: { display: false }, ticks: { callback: (v) => valueFormat(v) }, beginAtZero: true, stacked, grace: labelBars ? '12%' : 0 };
  const catAxis = { grid: { display: false }, stacked, ticks: { autoSkip: false } };
  const options = {
    indexAxis: horizontal ? 'y' : 'x', responsive: true, maintainAspectRatio: false, animation: false,
    layout: { padding: { right: horizontal && labelBars ? 44 : 4, top: !horizontal && labelBars ? 14 : 0 } },
    scales: horizontal ? { x: valAxis, y: catAxis } : { x: catAxis, y: valAxis },
    plugins: { legend: { display: legend ?? datasets.length > 1, position: 'top', align: 'start', labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label ? `${c.dataset.label}: ` : ''}${valueFormat(c.raw)}` } }, barLabels: labelBars ? { format: valueFormat } : {} },
  };
  return <div style={{ height }}><Bar data={data} options={options} plugins={[barLabels]} /></div>;
}

export function LineChart({ labels, datasets, height = 260, valueFormat = nf, annotations }) {
  const data = { labels, datasets: datasets.map((d, i) => ({ borderColor: SERIES[i], backgroundColor: SERIES[i], borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: 0, ...d })) };
  const options = {
    responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
    scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0 } }, y: { grid: { color: GRID }, border: { display: false }, beginAtZero: true, ticks: { callback: (v) => valueFormat(v) } } },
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

export function Tile({ label, value, target, pctVal, note, tone }) {
  return (
    <div className="tile">
      <div className="tile-l">{label}</div>
      <div className="tile-v">{value}{target != null && <span className="tile-t"> / {target}</span>}</div>
      {pctVal != null && <div className="meter"><div className={`meter-f ${tone || ''}`} style={{ width: `${Math.max(0, Math.min(100, pctVal * 100))}%` }} /></div>}
      {note && <div className="tile-n">{note}</div>}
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
