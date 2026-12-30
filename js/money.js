// SplitContri money engine. Amounts are whole numbers of the smallest unit (paise, cents, yen), so nothing is lost to rounding.

// ---- currency: every group has one. The screen sets it before it shows or reads amounts of a group. ----
const seen = {}; let CUR = 'INR';
export function currency(code = CUR) {
  return seen[code] ??= (() => {
    try {
      const f = new Intl.NumberFormat('en-US', { style: 'currency', currency: code }), s = f.formatToParts(1).find(p => p.type === 'currency').value;
      return { code, digits: f.resolvedOptions().maximumFractionDigits, symbol: /^[A-Z]{3}$/.test(s) ? s + '\u00a0' : s };
    } catch { return { code, digits: 2, symbol: code + '\u00a0' }; }
  })();
}
export const useCurrency = code => { CUR = code || 'INR'; };
export function inCurrency(code, fn) { const was = CUR; CUR = code || 'INR'; try { return fn(); } finally { CUR = was; } }
export const sym = () => currency().symbol.trim();
export const unit = () => 10 ** currency().digits;
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'BDT', 'BHD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EGP', 'HKD', 'HUF', 'IDR', 'ILS', 'JPY', 'KES', 'KRW', 'KWD', 'LKR', 'MXN', 'MYR', 'NGN', 'NOK', 'NPR', 'NZD', 'OMR', 'PHP', 'PKR', 'PLN', 'QAR', 'SAR', 'SEK', 'SGD', 'THB', 'TRY', 'TWD', 'UAH', 'VND', 'ZAR'];
export const currencyName = code => { try { return new Intl.DisplayNames(['en'], { type: 'currency' }).of(code); } catch { return code; } };
const PLACES = { INR: 'IN', GBP: 'GB', EUR: 'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK', AED: 'AE', AUD: 'AU', BDT: 'BD', BHD: 'BH', BRL: 'BR', CAD: 'CA', CHF: 'CH LI', CNY: 'CN', CZK: 'CZ', DKK: 'DK', EGP: 'EG', HKD: 'HK', HUF: 'HU', IDR: 'ID', ILS: 'IL', JPY: 'JP', KES: 'KE', KRW: 'KR', KWD: 'KW', LKR: 'LK', MXN: 'MX', MYR: 'MY', NGN: 'NG', NOK: 'NO', NPR: 'NP', NZD: 'NZ', OMR: 'OM', PHP: 'PH', PKR: 'PK', PLN: 'PL', QAR: 'QA', SAR: 'SA', SEK: 'SE', SGD: 'SG', THB: 'TH', TRY: 'TR', TWD: 'TW', UAH: 'UA', VND: 'VN', ZAR: 'ZA' };
// Phones in India are often set to English (US), so the time zone is looked at first.
export const inIndia = zone => /^Asia\/(Kolkata|Calcutta)$/.test(zone ?? '');
export function guessCurrency(zone, lang) { if (inIndia(zone)) return 'INR'; const r = /[-_]([A-Z]{2})\b/.exec(lang ?? '')?.[1]; return Object.keys(PLACES).find(c => PLACES[c].split(' ').includes(r)) ?? 'USD'; }

export function parseAmount(text) {
  const { code, digits: d } = currency();
  let s = String(text ?? '').replace(/\s/g, '').replace(new RegExp(`^(rs\\.?|${code}|[A-Z]{0,2}[$€£¥₹₩₫₪฿₱₦₺₴])`, 'i'), '');
  if (code !== 'INR') s = s.replace(new RegExp(`(${code}|[A-Z]{0,2}[$€£¥₩₫₪฿₱₦₺₴])$`, 'i'), '');
  if (d && code !== 'INR' && /^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');   // 1.234,50 as written in Europe
  s = s.replace(/,/g, '');
  if (!(d ? new RegExp(`^(\\d+(\\.\\d{0,${d}})?|\\.\\d{1,${d}})$`) : /^\d+(\.0*)?$/).test(s)) return null;
  const [r, p = ''] = s.split('.'), v = Number(r || 0) * 10 ** d + (d ? Number((p + '000').slice(0, d)) : 0);
  return Number.isSafeInteger(v) && v <= 1e12 ? v : null;
}
export function fmt(amount, { sign = false, symbol = true } = {}) {
  const c = currency(), u = 10 ** c.digits, neg = amount < 0, a = Math.abs(Math.round(amount)), p = a % u;
  const body = Math.floor(a / u).toLocaleString(c.code === 'INR' ? 'en-IN' : 'en-US') + (p ? '.' + String(p).padStart(c.digits, '0') : '');
  return (neg ? '−' : sign && amount > 0 ? '+' : '') + (symbol ? c.symbol : '') + body;
}
export const plain = p => (p / unit()).toFixed(currency().digits);

// Shares out `total` by weight. Left-over paise go to the largest fractions, then in list order.
export function byWeight(total, weights) {
  const ids = Object.keys(weights).filter(k => weights[k] > 0);
  const sum = ids.reduce((a, k) => a + weights[k], 0);
  if (!ids.length || !(sum > 0)) return {};
  const rows = ids.map((k, i) => {
    const exact = total * weights[k] / sum;
    return { k, i, base: Math.floor(exact + 1e-9), frac: exact - Math.floor(exact + 1e-9) };
  });
  let left = total - rows.reduce((a, r) => a + r.base, 0);
  for (const r of [...rows].sort((a, b) => (Math.abs(b.frac - a.frac) < 1e-9 ? a.i - b.i : b.frac - a.frac))) {
    if (left <= 0) break;
    r.base++; left--;
  }
  return Object.fromEntries(rows.map(r => [r.k, r.base]));
}

// mode: equal | exact | percent | shares. parts: exact = paise, percent = number, shares = number, equal = 1/0
// Returns { shares, error }.
export function computeShares(total, mode, parts) {
  const on = Object.fromEntries(Object.entries(parts).filter(([, v]) => v > 0));
  if (!Object.keys(on).length) return { shares: {}, error: 'Choose at least one person to split with.' };
  if (mode === 'exact') {
    const sum = Object.values(on).reduce((a, b) => a + b, 0);
    if (sum !== total) {
      const d = total - sum;
      return { shares: on, error: d > 0 ? `${fmt(d)} still to assign.` : `${fmt(-d)} too much assigned.` };
    }
    return { shares: on, error: null };
  }
  if (mode === 'percent') {
    const sum = Object.values(on).reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 100) > 0.005) {
      return { shares: byWeight(total, on), error: `Percentages add up to ${+sum.toFixed(2)}%, not 100%.` };
    }
  }
  return { shares: byWeight(total, mode === 'equal' ? Object.fromEntries(Object.keys(on).map(k => [k, 1])) : on), error: null };
}

// Splits a bill by who had what. items: [{ name, qty, amount, who: { memberId: count } }].
// Tax, charges, discount and rounding (total minus items) are shared in proportion to what each person had.
export function splitItems(total, items) {
  const had = {}; let sum = 0, open = [];
  for (const it of items) {
    sum += it.amount; const part = byWeight(it.amount, it.who ?? {});
    if (it.amount > 0 && !Object.keys(part).length) open.push(it.name || 'An item');
    for (const [m, v] of Object.entries(part)) had[m] = (had[m] ?? 0) + v;
  }
  const extra = total - sum;
  let error = null;
  if (!items.length) error = 'Add at least one item.';
  else if (items.some(i => !(i.amount > 0))) error = 'Every item needs an amount.';
  else if (open.length) error = open.length === 1 ? `Who had ${open[0]}?` : `${open.length} items are not given to anyone yet.`;
  else if (extra < 0 && -extra >= sum) error = 'The items come to more than the total.';
  return { shares: total > 0 && !error ? byWeight(total, had) : {}, had, sum, extra, error };
}
// Tax up to 18% plus 10% service is normal, and so is a discount. More than that usually means a misread amount.
export const oddExtra = (sum, extra) => sum > 0 && (extra > sum * 0.3 || extra < -sum * 0.5);

export const live = entries => entries.filter(e => !e.deleted);

// Shared and home groups: + means the group owes this person, - means this person owes.
export function balances(memberIds, entries) {
  const b = Object.fromEntries(memberIds.map(m => [m, 0]));
  const add = (m, v) => { b[m] = (b[m] ?? 0) + v; };
  for (const e of live(entries)) {
    if (e.kind === 'expense') {
      for (const [m, v] of Object.entries(e.payers)) add(m, v);
      for (const [m, v] of Object.entries(e.shares)) add(m, -v);
    } else if (e.kind === 'settlement') { add(e.from, e.amount); add(e.to, -e.amount); }
  }
  return b;
}

// What each person paid and used. A personal item (paid for one person, not shared) counts in the balance only.
export function perPerson(entries) {
  const p = {}, of = m => p[m] ??= { paid: 0, share: 0, personal: 0 };
  for (const e of live(entries)) if (e.kind === 'expense') {
    for (const [m, v] of Object.entries(e.payers)) e.personal ? of(m).personal += v : of(m).paid += v;
    for (const [m, v] of Object.entries(e.shares)) e.personal ? of(m).personal -= v : of(m).share += v;
  }
  return p;
}

// Fewest sensible payments: the biggest debtor pays the biggest creditor until all are clear.
export function settlePlan(bal) {
  const owe = [], get = [];
  for (const [m, v] of Object.entries(bal)) { if (v < 0) owe.push({ m, v: -v }); else if (v > 0) get.push({ m, v }); }
  const out = [];
  // Exact matches first: they clear two people with one payment.
  for (const o of owe) { const g = get.find(x => x.v === o.v && x.v > 0); if (g) { out.push({ from: o.m, to: g.m, amount: o.v }); o.v = 0; g.v = 0; } }
  for (;;) {
    owe.sort((a, b) => b.v - a.v); get.sort((a, b) => b.v - a.v);
    if (!owe[0]?.v || !get[0]?.v) break;
    const amount = Math.min(owe[0].v, get[0].v);
    out.push({ from: owe[0].m, to: get[0].m, amount });
    owe[0].v -= amount; get[0].v -= amount;
  }
  return out;
}

// Collection groups. dues = { each: paise, per: { memberId: paise } }
export const dueOf = (dues, m) => dues?.per?.[m] ?? dues?.each ?? 0;
export function fund(memberIds, dues, entries) {
  const paid = Object.fromEntries(memberIds.map(m => [m, 0]));
  const pocket = {};
  let collected = 0, spent = 0, spentFromFund = 0, repaid = 0;
  for (const e of live(entries)) {
    if (e.kind === 'contribution') { paid[e.from] = (paid[e.from] ?? 0) + e.amount; collected += e.amount; }
    else if (e.kind === 'spend') {
      spent += e.amount;
      if (e.paidBy === 'fund') spentFromFund += e.amount; else pocket[e.paidBy] = (pocket[e.paidBy] ?? 0) + e.amount;
    } else if (e.kind === 'repay') { repaid += e.amount; pocket[e.to] = (pocket[e.to] ?? 0) - e.amount; }
  }
  const people = memberIds.map(m => {
    const due = dueOf(dues, m), p = paid[m];
    return { m, due, paid: p, pending: Math.max(0, due - p), status: p >= due && (p > 0 || due === 0) ? 'paid' : p > 0 ? 'part' : 'pending' };
  });
  return {
    collected, spent, repaid, inHand: collected - spentFromFund - repaid, pocket, people,
    target: people.reduce((a, x) => a + x.due, 0), pending: people.reduce((a, x) => a + x.pending, 0),
  };
}

export function totalsBy(entries, key) {
  const t = {};
  for (const e of live(entries)) if ((e.kind === 'expense' && !e.personal) || e.kind === 'spend') { const k = key(e); t[k] = (t[k] ?? 0) + e.amount; }
  return Object.entries(t).sort((a, b) => b[1] - a[1]);
}

export const validUpi = s => /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/.test(s);
export function upiLink({ pa, pn, amount, note }) {
  const q = { pa, pn, ...(amount > 0 ? { am: (amount / 100).toFixed(2) } : {}), cu: 'INR', tn: (note || 'SplitContri').slice(0, 50) };
  return 'upi://pay?' + Object.entries(q).map(([k, v]) => k + '=' + encodeURIComponent(v).replace(/%40/g, '@')).join('&');
}

export function csv(rows) {
  // Cells that a spreadsheet could read as a formula get a leading apostrophe.
  const cell = v => { let s = String(v ?? ''); if (/^[=+@\t\r]|^-(?!\d)/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
