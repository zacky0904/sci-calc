// Exact results (fractions, √ form, π form) for Natural Display.
// This only decides how a result is WRITTEN; the value itself comes from Numbat.
// An exact number is {pi, t}: t maps a square-free radicand to a fraction
// [n, d] (BigInt); pi = 1 means the whole sum is multiplied by π.

const abs = x => (x < 0n ? -x : x);
const gcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };
const Q = (n, d = 1n) => { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return [n / g, d / g]; };
const qadd = (a, b) => Q(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const qmul = (a, b) => Q(a[0] * b[0], a[1] * b[1]);
const tooBig = q => abs(q[0]) > 10n ** 24n || q[1] > 10n ** 24n;

function mk(entries, pi = 0) {
  const t = new Map();
  for (const [r, q] of entries) { const s = t.has(r) ? qadd(t.get(r), q) : q; if (s[0] === 0n) t.delete(r); else t.set(r, s); }
  for (const q of t.values()) if (tooBig(q)) return null;
  if (t.size > 4) return null;
  return { pi: t.size ? pi : 0, t };
}
export const rat = (n, d = 1) => mk([[1, Q(BigInt(n), BigInt(d))]]);
const isRat = e => e && !e.pi && (e.t.size === 0 || (e.t.size === 1 && e.t.has(1)));
const ratOf = e => (e.t.size ? e.t.get(1) : [0n, 1n]);
const zero = e => e.t.size === 0;

export const E = {
  neg: a => a && mk([...a.t].map(([r, q]) => [r, [-q[0], q[1]]]), a.pi),
  add(a, b) {
    if (!a || !b) return null;
    if (zero(a)) return b;
    if (zero(b)) return a;
    return a.pi === b.pi ? mk([...a.t, ...b.t], a.pi) : null;
  },
  sub: (a, b) => E.add(a, E.neg(b)),
  mul(a, b) {
    if (!a || !b || a.pi + b.pi > 1) return null;
    const out = [];
    for (const [r1, q1] of a.t) for (const [r2, q2] of b.t) {
      const [k, m] = sqfree(r1 * r2);
      out.push([m, qmul(qmul(q1, q2), [BigInt(k), 1n])]);
    }
    return mk(out, a.pi + b.pi);
  },
  inv(a) {
    if (!a || a.pi || zero(a) || a.t.size > 2) return null;
    const [[r1, q1], second] = [...a.t];
    if (!second) return mk([[r1, Q(q1[1], q1[0] * BigInt(r1))]]);
    const conj = mk([[r1, q1], [second[0], [-second[1][0], second[1][1]]]]);
    const den = E.mul(a, conj);
    return isRat(den) && !zero(den) ? E.mul(conj, E.inv(den)) : null;
  },
  div(a, b) {
    if (!a || !b || zero(b)) return null;
    if (a.pi && b.pi) return E.div({ pi: 0, t: a.t }, { pi: 0, t: b.t });
    return E.mul(a, E.inv(b));
  },
  pow(a, n) {
    if (!a || !Number.isInteger(n) || Math.abs(n) > 40) return null;
    if (n < 0) return E.pow(E.inv(a), -n);
    let r = rat(1);
    for (let i = 0; i < n && r; i++) r = E.mul(r, a);
    return r;
  },
  sqrt(a) {
    if (!isRat(a)) return null;
    const [n, d] = ratOf(a);
    if (n < 0n || n * d > 10n ** 12n) return null;
    if (n === 0n) return a;
    const [k, m] = sqfree(Number(n * d));
    return mk([[m, Q(BigInt(k), d)]]);
  },
};

function sqfree(N) {
  let k = 1, m = N;
  for (let i = 2; i * i <= m; i++) while (m % (i * i) === 0) { m /= i * i; k *= i; }
  return [k, m];
}

export function toNumber(e) {
  let s = 0;
  for (const [r, q] of e.t) s += Number(q[0]) / Number(q[1]) * Math.sqrt(r);
  return e.pi ? s * Math.PI : s;
}

export function fromDecimal(str) {
  const [m, e = '0'] = str.split('e'), [a, b = ''] = m.split('.');
  const x = +e - b.length;
  if (Math.abs(x) > 20 || (a + b).length > 20) return null;
  const n = BigInt(a + b || '0');
  return x >= 0 ? mk([[1, Q(n * 10n ** BigInt(x))]]) : mk([[1, Q(n, 10n ** BigInt(-x))]]);
}

// sin of k × 15°, k = 0..6
const half = (entries, d) => mk(entries.map(([r, n]) => [r, Q(BigInt(n), BigInt(d))]));
const SIN15 = [mk([]), half([[6, 1], [2, -1]], 4), rat(1, 2), half([[2, 1]], 2), half([[3, 1]], 2), half([[6, 1], [2, 1]], 4), rat(1)];
function sin15(k) {
  k = ((k % 24) + 24) % 24;
  if (k >= 12) return E.neg(sin15(k - 12));
  return SIN15[k <= 6 ? k : 12 - k];
}
// angle -> multiples of 15°, or null
export function steps15(a, angle) {
  if (!a) return null;
  let e = a;
  if (angle === 'R') { if (zero(a)) return 0; if (!a.pi) return null; e = { pi: 0, t: a.t }; }
  if (!isRat(e)) return null;
  const q = qmul(ratOf(e), angle === 'D' ? [1n, 15n] : angle === 'R' ? [12n, 1n] : [3n, 50n]);
  return q[1] === 1n && abs(q[0]) < 10n ** 9n ? Number(q[0]) : null;
}
export function fromSteps(k, angle) {
  if (angle === 'D') return rat(15 * k);
  if (angle === 'G') return rat(50 * k, 3);
  return mk([[1, Q(BigInt(k), 12n)]], 1);
}
export function trig(f, a, angle) {
  const k = steps15(a, angle);
  if (k === null) return null;
  if (f === 'sin') return sin15(k);
  if (f === 'cos') return sin15(k + 6);
  return E.div(sin15(k), sin15(k + 6));
}

// env: {angle, ansExact}
export function exact(n, env) {
  const x = m => exact(m, env);
  switch (n.k) {
    case 'num': return n.str ? fromDecimal(n.str) : rat(n.v);
    case 'const': return n.v === 'π' ? mk([[1, [1n, 1n]]], 1) : null;
    case 'ans': return env.ansExact || null;
    case 'paren': return x(n.a);
    case 'neg': return E.neg(x(n.a));
    case 'add': return E.add(x(n.a), x(n.b));
    case 'sub': return E.sub(x(n.a), x(n.b));
    case 'mul': return E.mul(x(n.a), x(n.b));
    case 'div': return E.div(x(n.a), x(n.b));
    case 'mixed': return E.add(x(n.w), E.div(x(n.a), x(n.b)));
    case 'pow': {
      const b = x(n.b);
      if (!isRat(b)) return null;
      const [p, q] = ratOf(b);
      if (q === 1n) return E.pow(x(n.a), Number(p));
      if (q === 2n && abs(p) < 9n) return E.pow(E.sqrt(x(n.a)), Number(p));
      return null;
    }
    case 'root': { const d = x(n.a); return isRat(d) && ratOf(d)[0] === 2n && ratOf(d)[1] === 1n ? E.sqrt(x(n.b)) : null; }
    case 'post': {
      const a = x(n.a);
      if (n.op === '²') return E.pow(a, 2);
      if (n.op === '³') return E.pow(a, 3);
      if (n.op === '⁻') return E.inv(a);
      if (n.op === '%') return E.div(a, rat(100));
      return null;
    }
    case 'fn': {
      if (n.f === 'sqrt') return E.sqrt(x(n.a));
      if (['sin', 'cos', 'tan'].includes(n.f)) return trig(n.f, x(n.a), env.angle);
      if (n.f === 'abs') { const a = x(n.a); return a && (toNumber(a) < 0 ? E.neg(a) : a); }
      return null;
    }
    default: return null;
  }
}

// Simple fraction (or fraction × π) equal to v to about 13 digits.
function nearFrac(v, maxDen) {
  const s = v < 0 ? -1 : 1, x = Math.abs(v);
  let h0 = 0, h1 = 1, k0 = 1, k1 = 0, y = x;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(y), h2 = a * h1 + h0, k2 = a * k1 + k0;
    if (k2 > maxDen || h2 > 1e10) return null;
    h0 = h1; h1 = h2; k0 = k1; k1 = k2;
    if (Math.abs(x - h1 / k1) <= 1e-13 * x) return [s * h1, k1];
    if (y - a < 1e-14) return null;
    y = 1 / (y - a);
  }
  return null;
}
export function guess(v, angleResult) {
  if (!v || !isFinite(v) || Math.abs(v) >= 1e10 || Math.abs(v) < 1e-9) return null;
  const f = nearFrac(v, 99999999);
  if (f && fits(f[0], f[1])) return rat(f[0], f[1]);
  if (Math.abs(v) < 1e6) {
    const p = nearFrac(v / Math.PI, angleResult ? 360 : 100);
    if (p) return mk([[1, Q(BigInt(p[0]), BigInt(p[1]))]], 1);
  }
  return null;
}

const len = x => String(abs(BigInt(x))).length;
export const fits = (n, d) => len(n) + len(d) + 1 <= 10;
export function fitsMixed(n, d) {
  const a = abs(BigInt(n)), b = BigInt(d);
  return a > b && len(a / b) + len(a % b) + len(b) + 2 <= 10;
}

// What the display can show for an exact value:
// {t:'frac',n,d} | {t:'pi',n,d} | {t:'surd',terms:[{a,r}],d} | null (decimal)
export function form(e) {
  if (!e || zero(e)) return null;
  if (e.pi) {
    if (e.t.size !== 1 || !e.t.has(1) || Math.abs(toNumber(e)) >= 1e6) return null;
    const [n, d] = e.t.get(1);
    return fits(n, d) ? { t: 'pi', n: Number(n), d: Number(d) } : null;
  }
  if (isRat(e)) {
    const [n, d] = ratOf(e);
    return d !== 1n && fits(n, d) ? { t: 'frac', n: Number(n), d: Number(d) } : null;
  }
  if (e.t.size > 2) return null;
  // ± a√b/c ± d√e/f, limits from the manual's "√ Form Calculation Range"
  let den = 1n;
  const terms = [...e.t].sort((x, y) => y[0] - x[0]);
  for (const [r, q] of terms) {
    if (abs(q[0]) >= 100n || q[1] >= 100n || r >= 1000) return null;
    den = den * q[1] / gcd(den, q[1]);
  }
  const out = terms.map(([r, [n, d]]) => ({ a: Number(n * (den / d)), r }));
  out.sort((x, y) => (x.r === 1) - (y.r === 1) || (y.a > 0) - (x.a > 0) || y.r - x.r);
  if (out.length === 2 && out[1].r === 1 && out[1].a > 0) out.reverse(); // 1+√2
  return { t: 'surd', terms: out, d: Number(den) };
}
