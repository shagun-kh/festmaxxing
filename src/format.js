export const nf = (x, d = 0) => (x == null || Number.isNaN(x) ? '–' : Number(x).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));
export const inr = (x, d = 0) => (x == null || Number.isNaN(x) ? '–' : `₹${nf(x, d)}`);
export const pct = (x, d = 1) => (x == null || Number.isNaN(x) ? '–' : `${(x * 100).toFixed(d)}%`);
export const compact = (x) => (x == null ? '–' : Math.abs(x) >= 1e7 ? `${(x / 1e7).toFixed(2)} Cr` : Math.abs(x) >= 1e5 ? `${Number((x / 1e5).toFixed(2))} L` : Math.abs(x) >= 1e3 ? `${(x / 1e3).toFixed(1)}k` : nf(x));
export const dfmt = (d) => { if (!d) return '–'; const [y, m, dd] = d.slice(0, 10).split('-'); return `${Number(dd)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1]} ${y}`; };
export const todayIso = () => { const n = new Date(); return new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
// Fixed categorical slots (validated order). Colour follows the campaign, never its rank.
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const OTHER = '#9aa0a6';
export const STATUS = { good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d' };

// One accent for the thing that matters in a chart; everything else sits in neutral steps.
export const ACCENT = '#be185d';
export const N = { 1: '#dfe2e8', 2: '#b9bfca', 3: '#7d8696' };
