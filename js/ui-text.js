// Dates in words. No browser parts, so tests can use it too.
export const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const asDate = s => { const [y, m, d = 1] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
export const dayText = s => asDate(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(String(s).slice(0, 4) === iso().slice(0, 4) ? {} : { year: 'numeric' }) });
export const monthText = s => asDate(s).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const timeText = ms => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const lastDay = ym => new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
