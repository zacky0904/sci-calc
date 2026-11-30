// Number formatting (Norm / Fix / Sci, ENG, sexagesimal, base-n).
// All rounding is done on the 15-digit decimal value, half away from zero.

function digits(v) {
  const [m, e] = Math.abs(v).toExponential(14).split('e');
  return { d: m.replace('.', ''), e: +e }; // d[0].d[1]d[2]... × 10^e
}
// Round to `keep` digits (keep may be <= 0). Returns {d, e}, or null for zero.
function cut({ d, e }, keep) {
  if (keep < 0) return null;
  if (keep >= d.length) return { d: d.padEnd(keep, '0'), e };
  const up = d[keep] >= '5';
  let n = BigInt(d.slice(0, keep) || '0') + (up ? 1n : 0n);
  if (n === 0n) return null;
  let s = n.toString();
  if (s.length > Math.max(keep, 0)) { e += 1; if (keep > 0) s = s.slice(0, keep); }
  return { d: s, e };
}
const sign = v => (v < 0 ? '-' : '');
const trim = s => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);

function plain(d, e) {
  if (e < 0) return '0.' + '0'.repeat(-e - 1) + d;
  if (d.length <= e + 1) return d.padEnd(e + 1, '0');
  return d.slice(0, e + 1) + '.' + d.slice(e + 1);
}

// set: {disp:'norm'|'fix'|'sci', n, norm}. Returns {m, e}; e is null unless
// the value is written as m × 10^e.
export function fmt(v, set) {
  const a = Math.abs(v), D = digits(v);
  if (set.disp === 'sci') {
    const k = set.n || 10;
    if (v === 0) return { m: k > 1 ? '0.' + '0'.repeat(k - 1) : '0', e: 0 };
    const r = cut(D, k);
    return { m: sign(v) + plain(r.d, 0), e: r.e };
  }
  if (set.disp === 'fix' && a < 1e10) {
    if (v === 0) return { m: set.n ? '0.' + '0'.repeat(set.n) : '0', e: null };
    const room = Math.min(set.n, D.e >= 0 ? 9 - D.e : 9); // ten digits at most
    const r = cut(D, D.e + 1 + room);
    if (!r) return { m: room ? '0.' + '0'.repeat(room) : '0', e: null };
    const s = r.d.padEnd(r.e + 1 + room, '0');
    return { m: sign(v) + plain(s, r.e), e: null };
  }
  if (v === 0) return { m: '0', e: null };
  const r = cut(D, 10);
  const small = set.norm === 2 ? -9 : -2;
  if (r.e >= 10 || r.e < small) return { m: sign(v) + trim(plain(r.d, 0)), e: r.e };
  return { m: sign(v) + trim(plain(r.d, r.e)), e: null };
}

export function engExp(v) { return v === 0 ? 0 : 3 * Math.floor(cut(digits(v), 10).e / 3); }
export function fmtEng(v, e3) {
  if (v === 0) return { m: '0', e: e3 };
  const r = cut(digits(v), 10);
  return { m: sign(v) + trim(plain(r.d, r.e - e3)), e: e3 };
}

export function fmtDms(v) {
  const a = Math.abs(v);
  if (a >= 1e7) return null;
  let c = Math.round(a * 360000);
  const d = Math.floor(c / 360000); c -= d * 360000;
  const m = Math.floor(c / 6000); c -= m * 6000;
  return `${sign(v)}${d}°${m}°${trim((c / 100).toFixed(2))}°`;
}

export function fmtBase(v, base) {
  switch (base) {
    case 16: return (v >>> 0).toString(16).toUpperCase().padStart(8, '0');
    case 8: return (v >>> 0).toString(8).padStart(11, '0');
    case 2: return (v & 0xFFFF).toString(2).padStart(16, '0');
    default: return String(v);
  }
}

// Narrow form for table and matrix cells (six characters).
export function fmtCell(v) {
  const full = fmt(v, { disp: 'norm', norm: 1 });
  if (full.e === null && full.m.length <= 6) return full.m;
  const a = Math.abs(v), neg = v < 0 ? 1 : 0;
  if (full.e === null) {
    const whole = Math.floor(a) === 0 ? 1 : String(Math.floor(a)).length;
    const dec = 6 - neg - whole - 1;
    if (dec > 0) return trim(fmt(v, { disp: 'fix', n: dec }).m);
    if (whole + neg <= 6) return fmt(v, { disp: 'fix', n: 0 }).m;
  }
  for (let k = 4; k >= 1; k--) {
    const r = fmt(v, { disp: 'sci', n: k }), s = trim(r.m) + 'ᴇ' + r.e;
    if (s.length <= 6 || k === 1) return s;
  }
}
