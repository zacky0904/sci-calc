// Evaluation on top of Numbat. Real expressions are translated to one Numbat
// expression; complex, matrix and vector expressions are walked node by node
// with the arithmetic of every component done by Numbat.
import { CalcError, some, kids } from './parser.js';
import { CONSTS, convCode } from './tables.js';
import { E, exact, form, toNumber, guess, trig, steps15, fromSteps } from './exact.js';

export const PI = 3.1415926535898; // the manual's internal values
export const EULER = 2.71828182845904;

const strip = s => s.replace(/<[^>]*>/g, '');
export const lit = v => { const s = String(v).replace('e+', 'e'); return v < 0 || Object.is(v, -0) ? `(${s})` : s; };
export function clean(v) {
  if (typeof v !== 'number' || !isFinite(v) || Math.abs(v) >= 1e100) throw new CalcError('Math');
  return Math.abs(v) < 1e-99 ? 0 : +v.toPrecision(15);
}
const quarter = angle => (angle === 'D' ? '90' : angle === 'G' ? '100' : String(PI / 2));

export class Engine {
  // make: () => Numbat instance;  prelude: text of fx991.nbt
  constructor(make, prelude) { this.make = make; this.prelude = prelude; this.boot(); }
  boot() {
    if (this.nb && this.nb.free) this.nb.free();
    this.nb = this.make(); this.count = 0;
    const r = this.nb.interpret(this.prelude), bad = r.is_error, out = strip(r.output);
    r.free();
    if (bad) throw new Error('fx991.nbt: ' + out);
  }
  // Runs Numbat code; returns its text output or throws a CalcError.
  raw(code) {
    if (++this.count > 20000) this.boot(); // Numbat keeps every input; start afresh now and then
    let r;
    try { r = this.nb.interpret(code); } catch (e) { this.nb = null; this.boot(); throw new CalcError('Stack'); }
    const out = strip(r.output), bad = r.is_error;
    r.free();
    if (!bad) return out;
    if (/runtime error/.test(out)) {
      const at = out.lastIndexOf('Argument ERROR'), m = out.lastIndexOf('Math ERROR');
      throw new CalcError(at > m ? 'Argument' : 'Math');
    }
    if (typeof console !== 'undefined') console.error('Numbat:', out, '\n', code);
    throw new CalcError('Syntax');
  }
  text(exprs, defs = '') {
    const out = this.raw(`${defs}${defs ? '\n' : ''}"#${exprs.join(';')}#"`);
    return out.slice(out.indexOf('#') + 1, out.lastIndexOf('#')).split(';');
  }
  // Evaluates Numbat expressions to numbers (full precision).
  nums(exprs, defs) {
    return this.text(exprs.map(e => `{${e}:.17e}`), defs).map(s => {
      const v = s === 'inf' || s === '-inf' ? Infinity : Number(s);
      if (!isFinite(v) || Math.abs(v) >= 1e100) throw new CalcError('Math');
      return v;
    });
  }
  num(expr, defs) { return this.nums([expr], defs)[0]; }

  // ---- real expressions ----
  // x: name of the bound variable when the code becomes a function body
  code(n, env, x) {
    const c = m => this.code(m, env, x), qt = quarter(env.angle);
    switch (n.k) {
      case 'num': return lit(n.v);
      case 'const': return lit(n.v === 'π' ? PI : EULER);
      case 'paren': return c(n.a);
      case 'neg': return `(-${c(n.a)})`;
      case 'add': return `fx_add(${c(n.a)}, ${c(n.b)})`;
      case 'sub': return `fx_add(${c(n.a)}, -(${c(n.b)}))`;
      case 'mul': return `fx_lim(${c(n.a)} * ${c(n.b)})`;
      case 'div': return `fx_div(${c(n.a)}, ${c(n.b)})`;
      case 'mixed': return `fx_add(${c(n.w)}, fx_div(${c(n.a)}, ${c(n.b)}))`;
      case 'npr': return `fx_npr(${c(n.a)}, ${c(n.b)})`;
      case 'ncr': return `fx_ncr(${c(n.a)}, ${c(n.b)})`;
      case 'pow': return `fx_pow(${c(n.a)}, ${c(n.b)})`;
      case 'root': return `fx_root(${c(n.a)}, ${c(n.b)})`;
      case 'logab': return `fx_logab(${c(n.a)}, ${c(n.b)})`;
      case 'ranint': return `fx_ranint(${c(n.a)}, ${c(n.b)})`;
      case 'ran': return 'fx_ran()';
      case 'dms': return `fx_dms(${n.parts.map(c).join(', ')})`;
      case 'conv': return convCode(n.n, c(n.a));
      case 'sci': return lit(CONSTS[n.n - 1][1]);
      case 'ans': return lit(this.realOnly(env.ans, n));
      case 'var': return x && n.v === 'X' ? x : lit(this.realOnly(env.vars[n.v], n));
      case 'stat': {
        const v = env.stat && env.stat[n.v];
        if (typeof v !== 'number' || !isFinite(v)) throw new CalcError('Math', n.at);
        return lit(v);
      }
      case 'est': {
        const f = env.stat && env.stat.est && env.stat.est[n.f];
        if (!f) throw new CalcError(env.stat ? 'Math' : 'Syntax', n.at);
        return f(c(n.a));
      }
      case 'post': {
        const a = c(n.a);
        switch (n.op) {
          case '²': return `fx_lim((${a})^2)`;
          case '³': return `fx_lim((${a})^3)`;
          case '⁻': return `fx_div(1, ${a})`;
          case '!': return `fx_fact(${a})`;
          case '%': return `(${a} / 100)`;
          case 'ᵈ': return `(${a} / 90 * ${qt})`;
          case 'ʳ': return `(${a} / ${PI / 2} * ${qt})`;
          case 'ᵍ': return `(${a} / 100 * ${qt})`;
          case 'tv': {
            if (!env.stat || !env.stat.ox) throw new CalcError('Math', n.at);
            return `fx_div(fx_add(${a}, ${lit(-env.stat.xbar)}), ${lit(env.stat.ox)})`;
          }
        }
        break;
      }
      case 'fn': {
        const a = c(n.a);
        switch (n.f) {
          case 'sin': case 'cos': case 'tan': case 'asin': case 'acos': case 'atan': return `fx_${n.f}(${a}, ${qt})`;
          case 'pow10': return `fx_ten(${a})`;
          case 'epow': return `fx_exp(${a})`;
          case 'abs': return `abs(${a})`;
          case 'rnd': return env.fmt && env.fmt.disp === 'fix' ? `fx_rndfix(${a}, ${env.fmt.n})` : `fx_rndsig(${a}, ${env.fmt && env.fmt.disp === 'sci' ? env.fmt.n || 10 : 10})`;
          case 'sinh': case 'cosh': case 'tanh': case 'asinh': case 'acosh': case 'atanh':
          case 'ln': case 'log': case 'sqrt': case 'cbrt': case 'np': case 'nq': case 'nr': return `fx_${n.f}(${a})`;
        }
        throw new CalcError('Syntax', n.at);
      }
      case 'pol': case 'rec': {
        const [a, b] = this.nums([c(n.a), c(n.b)]);
        const r = n.k === 'pol' ? this.nums([`fx_hyp(${lit(a)}, ${lit(b)})`, `fx_arg(${lit(a)}, ${lit(b)}, ${qt})`]) : this.rect(a, b, env, n.at);
        env.pair = { k: n.k, v: r.map(clean), a, b };
        return lit(r[0]);
      }
      case 'integ': return lit(this.integrate(n, env));
      case 'diff': return lit(this.differentiate(n, env));
      case 'sum': return lit(this.sumOf(n, env));
    }
    throw new CalcError('Syntax', n.at);
  }
  realOnly(v, n) { if (v.im) throw new CalcError('Math', n.at); return v.re; }
  rect(r, th, env, at) {
    if (r < 0) throw new CalcError('Math', at);
    const qt = quarter(env.angle);
    return this.nums([`${lit(r)} * fx_cos(${lit(th)}, ${qt})`, `${lit(r)} * fx_sin(${lit(th)}, ${qt})`]);
  }
  real(n, env) {
    try { return clean(this.num(this.code(n, env))); } catch (e) {
      if (e instanceof CalcError && !e.at) e.at = this.blame(n, env);
      throw e;
    }
  }
  // Where did a Math ERROR happen? The innermost node that fails on its own.
  blame(n, env) {
    for (const k of kids(n)) {
      if (['integ', 'diff', 'sum'].includes(n.k) && k === n.args[0]) continue;
      try { clean(this.num(this.code(k, env))); } catch (e) { return e.at || this.blame(k, env); }
    }
    return n.k === 'div' && n.b ? n.b.at : n.at;
  }

  // Values of an expression for several values of variable `name`.
  many(n, env, xs, name = 'X') {
    if (name !== 'X' || some(n, m => ['integ', 'diff', 'sum'].includes(m.k))) {
      return xs.map(v => this.num(this.code(n, { ...env, vars: { ...env.vars, [name]: { re: v, im: 0 } } })));
    }
    return this.nums(xs.map(v => `fxuser(${lit(v)})`), this.def(n, env));
  }
  def(n, env) { return `fn fxuser(fxx: Scalar) -> Scalar = ${this.code(n, env, 'fxx')}`; }
  tol(n, env, dflt) {
    if (!n) return dflt;
    const t = this.num(this.code(n, env));
    if (t < 1e-14) throw new CalcError('Argument', n.at);
    return t;
  }

  integrate(n, env) {
    const [f, lo, hi, t] = n.args;
    const [a, b] = this.nums([this.code(lo, env), this.code(hi, env)]);
    const tol = this.tol(t, env, 1e-5);
    if (a === b) return 0;
    const def = this.def(f, env);
    let todo = [[a, b]], done = 0, total = 0, left = 0;
    for (let round = 0; todo.length; round++) {
      const next = [];
      for (let i = 0; i < todo.length; i += 64) {
        const part = todo.slice(i, i + 64);
        const out = this.text(part.map(([p, q]) => `{fx_gk(fxuser, ${lit((p + q) / 2)}, ${lit((q - p) / 2)})}`), def);
        out.forEach((s, j) => {
          const [k, g] = s.split(',').map(Number), [p, q] = part[j];
          if (!isFinite(k)) throw new CalcError('Math', n.at);
          const e = Math.abs(k - g);
          if (e <= 1e-13 * Math.max(1, Math.abs(total), Math.abs(k)) || round >= 45 || done > 2500) { total += k; left += e; } else { const m = (p + q) / 2; next.push([p, m], [m, q]); }
          done++;
        });
      }
      todo = next;
    }
    if (left > tol * Math.max(1, Math.abs(total))) throw new CalcError('Time Out', n.at);
    return +total.toPrecision(13);
  }
  differentiate(n, env) {
    const [f, at, t] = n.args;
    const x = this.num(this.code(at, env));
    this.tol(t, env, 1e-10);
    const def = this.def(f, env), h = 2e-3 * Math.max(1, Math.abs(x));
    const pts = [];
    for (const s of [h, h / 2]) for (const m of [2, 1, -1, -2]) pts.push(x + m * s);
    const y = this.nums(pts.map(v => `fxuser(${lit(v)})`), def);
    const d = (i, s) => (-y[i] + 8 * y[i + 1] - 8 * y[i + 2] + y[i + 3]) / (12 * s);
    const d1 = d(0, h), d2 = d(4, h / 2), scale = Math.max(...y.map(Math.abs));
    if (Math.abs(d1 - d2) > 1e-4 * Math.max(Math.abs(d2), scale, 1e-30)) throw new CalcError('Time Out', n.at);
    const r = (16 * d2 - d1) / 15;
    return Math.abs(r) < 1e-11 * Math.max(scale, 1e-80) ? 0 : +r.toPrecision(11);
  }
  sumOf(n, env) {
    const [f, lo, hi] = n.args;
    const [a, b] = this.nums([this.code(lo, env), this.code(hi, env)]);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a > b || a <= -1e10 || b >= 1e10) throw new CalcError('Argument', n.at);
    if (b - a >= 1e6) throw new CalcError('Time Out', n.at);
    return this.num(`fx_sum(fxuser, ${lit(a)}, ${lit(b)})`, this.def(f, env));
  }

  // ---- values that may be complex, a matrix or a vector ----
  // returns {t:'c',re,im} | {t:'m',r,c,d} | {t:'v',d}
  value(n, env) {
    if (!this.special(n, env)) return { t: 'c', re: this.real(n, env), im: 0 };
    try { return this.walk(n, env); } catch (e) {
      if (e instanceof CalcError && !e.at) e.at = n.at;
      throw e;
    }
  }
  special(n, env) {
    return some(n, m => ['i', 'polar', 'mat', 'dot'].includes(m.k) || (m.k === 'fn' && ['conjg', 'arg', 'det', 'trn'].includes(m.f)) ||
      (m.k === 'var' && env.vars[m.v].im) || (m.k === 'ans' && env.ans.im));
  }
  cplx(re, im) { const [a, b] = this.nums([re, im]); return { t: 'c', re: clean(a), im: clean(b) }; }
  list(exprs) { return this.nums(exprs).map(clean); }
  walk(n, env) {
    if (!this.special(n, env)) return { t: 'c', re: this.real(n, env), im: 0 };
    const w = m => this.walk(m, env), bad = k => { throw new CalcError(k, n.at); }, qt = quarter(env.angle);
    const scalar = v => { if (v.t !== 'c') bad('Math'); if (v.im) bad('Math'); return v.re; };
    try {
      switch (n.k) {
        case 'i': if (env.mode !== 'CMPLX') bad('Syntax'); return { t: 'c', re: 0, im: 1 };
        case 'var': { const v = env.vars[n.v]; if (env.mode !== 'CMPLX') bad('Math'); return { t: 'c', ...pick(v) }; }
        case 'ans': if (env.mode !== 'CMPLX') bad('Math'); return { t: 'c', ...pick(env.ans) };
        case 'mat': {
          const v = env.mats[n.v];
          if (!v) bad('Dimension');
          return v;
        }
        case 'paren': return w(n.a);
        case 'neg': return this.scale(w(n.a), -1);
        case 'polar': {
          if (env.mode !== 'CMPLX') bad('Syntax');
          const r = scalar(w(n.a)), th = scalar(w(n.b));
          return this.cplx(`${lit(r)} * fx_cos(${lit(th)}, ${qt})`, `${lit(r)} * fx_sin(${lit(th)}, ${qt})`);
        }
        case 'add': case 'sub': {
          const a = w(n.a), b = w(n.b), s = n.k === 'sub' ? -1 : 1;
          if (a.t !== b.t) bad('Math');
          if (a.t === 'c') return this.cplx(sum2(a.re, s * b.re), sum2(a.im, s * b.im));
          if (a.d.length !== b.d.length || a.r !== b.r || a.c !== b.c) bad('Dimension');
          return { ...a, d: this.list(a.d.map((v, i) => sum2(v, s * b.d[i]))) };
        }
        case 'mul': return this.mul(w(n.a), w(n.b), bad);
        case 'div': {
          const a = w(n.a), b = w(n.b);
          if (b.t !== 'c') bad('Math');
          if (a.t !== 'c') { const k = scalar(b); return { ...a, d: this.list(a.d.map(v => `fx_div(${lit(v)}, ${lit(k)})`)) }; }
          return this.cdiv(a, b);
        }
        case 'dot': {
          const a = w(n.a), b = w(n.b);
          if (a.t !== 'v' || b.t !== 'v') bad('Math');
          if (a.d.length !== b.d.length) bad('Dimension');
          return { t: 'c', re: this.list([dotp(a.d, b.d)])[0], im: 0 };
        }
        case 'post': {
          const a = w(n.a);
          if (a.t === 'v') bad('Math');
          if (n.op === '²') return this.mul(a, a, bad);
          if (n.op === '³') return this.mul(this.mul(a, a, bad), a, bad);
          if (n.op === '⁻') return a.t === 'm' ? this.inverse(a, bad) : this.cdiv({ re: 1, im: 0 }, a);
          return this.lift(n, [a], env, bad);
        }
        case 'fn': {
          const a = w(n.a);
          if (n.f === 'det') { if (a.t !== 'm') bad('Math'); if (a.r !== a.c) bad('Dimension'); return { t: 'c', re: this.list([det(a)])[0], im: 0 }; }
          if (n.f === 'trn') { if (a.t !== 'm') bad('Math'); const d = []; for (let j = 0; j < a.c; j++) for (let i = 0; i < a.r; i++) d.push(a.d[i * a.c + j]); return { t: 'm', r: a.c, c: a.r, d }; }
          if (n.f === 'abs') {
            if (a.t === 'm') return { ...a, d: a.d.map(Math.abs) };
            if (a.t === 'v') return { t: 'c', re: this.list([`fx_sqrt(${dotp(a.d, a.d)})`])[0], im: 0 };
            return { t: 'c', re: this.list([`fx_hyp(${lit(a.re)}, ${lit(a.im)})`])[0], im: 0 };
          }
          if (n.f === 'conjg' || n.f === 'arg') {
            if (env.mode !== 'CMPLX') bad('Syntax');
            if (n.f === 'conjg') return { t: 'c', re: a.re, im: a.im ? -a.im : 0 };
            return { t: 'c', re: this.list([`fx_arg(${lit(a.re)}, ${lit(a.im)}, ${qt})`])[0], im: 0 };
          }
          return this.lift(n, [a], env, bad);
        }
        default: return this.lift(n, kids(n).map(w), env, bad);
      }
    } catch (e) {
      if (e instanceof CalcError && !e.at) e.at = n.at;
      throw e;
    }
  }
  // A function that only takes real numbers, applied to evaluated arguments.
  lift(n, vals, env, bad) {
    for (const v of vals) if (v.t !== 'c' || v.im) bad('Math');
    const m = { ...n };
    let i = 0;
    for (const k of ['w', 'a', 'b']) if (n[k] && n[k].k) m[k] = { k: 'num', v: vals[i++].re, at: n[k].at };
    if (n.args) bad('Syntax');
    return { t: 'c', re: this.real(m, env), im: 0 };
  }
  scale(a, k) {
    const s = v => (v ? k * v : 0);
    return a.t === 'c' ? { t: 'c', re: s(a.re), im: s(a.im) } : { ...a, d: a.d.map(s) };
  }
  mul(a, b, bad) {
    if (a.t === 'c' && b.t === 'c') {
      return this.cplx(sum2c(`${lit(a.re)} * ${lit(b.re)}`, `${lit(-a.im)} * ${lit(b.im)}`), sum2c(`${lit(a.re)} * ${lit(b.im)}`, `${lit(a.im)} * ${lit(b.re)}`));
    }
    if (a.t === 'c' || b.t === 'c') {
      const [k, o] = a.t === 'c' ? [a, b] : [b, a];
      if (k.im) bad('Math');
      return { ...o, d: this.list(o.d.map(v => `${lit(k.re)} * ${lit(v)}`)) };
    }
    if (a.t !== b.t) bad('Math');
    if (a.t === 'v') {
      if (a.d.length !== b.d.length) bad('Dimension');
      const [x, y, z = 0] = a.d, [u, v, q = 0] = b.d;
      const cr = (p, r, s, t) => sum2c(`${lit(p)} * ${lit(r)}`, `${lit(-s)} * ${lit(t)}`);
      return { t: 'v', d: this.list([cr(y, q, z, v), cr(z, u, x, q), cr(x, v, y, u)]) };
    }
    if (a.c !== b.r) bad('Dimension');
    const ex = [];
    for (let i = 0; i < a.r; i++) for (let j = 0; j < b.c; j++) {
      ex.push(dotp(Array.from({ length: a.c }, (_, k) => a.d[i * a.c + k]), Array.from({ length: a.c }, (_, k) => b.d[k * b.c + j])));
    }
    return { t: 'm', r: a.r, c: b.c, d: this.list(ex) };
  }
  cdiv(a, b) {
    if (!b.re && !b.im) throw new CalcError('Math');
    const d = `(${lit(b.re)}^2 + ${lit(b.im)}^2)`;
    return this.cplx(`fx_div(${sum2c(`${lit(a.re)} * ${lit(b.re)}`, `${lit(a.im)} * ${lit(b.im)}`)}, ${d})`,
      `fx_div(${sum2c(`${lit(a.im)} * ${lit(b.re)}`, `${lit(-a.re)} * ${lit(b.im)}`)}, ${d})`);
  }
  inverse(a, bad) {
    if (a.r !== a.c) bad('Dimension');
    const D = this.num(det(a)), n = a.r;
    if (D === 0) bad('Math');
    const ex = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const m = []; // minor without row j, column i (transposed cofactor)
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (r !== j && c !== i) m.push(a.d[r * n + c]);
      ex.push(`fx_div(${(i + j) % 2 ? '-' : ''}(${n === 1 ? '1' : det({ r: n - 1, d: m })}), ${lit(D)})`);
    }
    return { t: 'm', r: n, c: n, d: this.list(ex).map(v => v || 0) };
  }

  // ---- BASE-N: 32-bit (binary: 16-bit) integers ----
  base(n, env) {
    const bin = env.base === 2, lo = bin ? -32768 : -2147483648, hi = bin ? 32767 : 2147483647;
    const chk = v => { v = Math.trunc(v) || 0; if (v < lo || v > hi) throw new CalcError('Math', n.at); return v; };
    const b = m => this.base(m, env);
    switch (n.k) {
      case 'num': return chk(n.v);
      case 'paren': return b(n.a);
      case 'ans': return chk(this.realOnly(env.ans, n));
      case 'var': return chk(this.realOnly(env.vars[n.v], n));
      case 'neg': return chk(-b(n.a));
      case 'add': return chk(this.num(`${lit(b(n.a))} + ${lit(b(n.b))}`));
      case 'sub': return chk(this.num(`${lit(b(n.a))} - ${lit(b(n.b))}`));
      case 'mul': return chk(this.num(`${lit(b(n.a))} * ${lit(b(n.b))}`));
      case 'div': { const x = b(n.a), y = b(n.b); if (!y) throw new CalcError('Math', n.b.at); return chk(this.num(`trunc(${lit(x)} / ${lit(y)})`)); }
      case 'logic': {
        const x = b(n.a), y = b(n.b);
        return chk(n.op === 'and' ? x & y : n.op === 'or' ? x | y : n.op === 'xor' ? x ^ y : ~(x ^ y));
      }
      case 'fn': if (n.f === 'not') return chk(~b(n.a)); if (n.f === 'neg') return chk(-b(n.a));
    }
    throw new CalcError('Syntax', n.at);
  }

  // ---- SOLVE (Newton's method) ----
  // Returns {x, lr, done}; done=false means "Continue: [=]".
  solve(L, R, name, x0, env) {
    const f = xs => {
      const l = this.many(L, env, xs, name), r = R ? this.many(R, env, xs, name) : xs.map(() => 0);
      const d = this.nums(xs.map((_, i) => sum2(l[i], -r[i])));
      return { l, r, d };
    };
    let x = x0, y = null, moved = 0;
    const result = done => {
      let best = x, v = f([x]);
      for (const p of [10, 12, 14]) { // prefer the tidy value when it is at least as good
        const t = +x.toPrecision(p), u = f([t]);
        if (Math.abs(u.d[0]) <= Math.abs(v.d[0])) { best = t; v = u; break; }
      }
      const size = Math.max(Math.abs(v.l[0]), Math.abs(v.r[0]), 1e-90);
      const lr = Math.abs(v.d[0]) <= 1e-13 * Math.max(size, Math.abs(best)) ? 0 : v.d[0];
      return { x: clean(best), lr: clean(lr), done };
    };
    for (let i = 0; i < 60; i++) {
      const h = 1e-5 * Math.max(1, Math.abs(x));
      let d;
      try { y = f([x, x + h, x - h]); d = (y.d[1] - y.d[2]) / (2 * h); } catch (e) {
        if (e.kind !== 'Math' || ++moved > 8) throw new CalcError("Can't Solve");
        x += moved % 2 ? moved : -moved;
        continue;
      }
      if (y.d[0] === 0) return result(true);
      if (!d || !isFinite(d)) {
        if (++moved > 8) throw new CalcError("Can't Solve");
        x += moved;
        continue;
      }
      const nx = x - y.d[0] / d;
      if (!isFinite(nx) || Math.abs(nx) >= 1e100) throw new CalcError("Can't Solve");
      const step = Math.abs(nx - x);
      x = nx;
      if (step <= 1e-14 * Math.max(Math.abs(x), 1e-10)) {
        const r = result(true), size = Math.max(Math.abs(y.l[0]), Math.abs(y.r[0]), 1);
        if (Math.abs(r.lr) > 1e-5 * size) throw new CalcError("Can't Solve");
        return r;
      }
    }
    return result(Math.abs(f([x]).d[0]) <= 1e-12);
  }

  // ---- EQN ----
  linear(A, B) {
    const n = B.length, M = { r: n, d: A.flat() };
    const D = this.num(det(M));
    const size = A.reduce((t, r) => t * Math.max(...r.map(Math.abs), 1e-99), 1);
    if (Math.abs(D) <= 1e-14 * size) throw new CalcError('Math');
    return this.list(Array.from({ length: n }, (_, k) => {
      const d = A.map((row, i) => row.map((v, j) => (j === k ? B[i] : v))).flat();
      return `fx_div(${det({ r: n, d })}, ${lit(D)})`;
    })).map(v => v || 0);
  }
  // Coefficients are {v, e}: value and (if known) exact form.
  // Roots are {re, im, er, ei}.
  quadratic(a, b, c) {
    if (!a.v) throw new CalcError('Math');
    const bb = lit(b.v), ac = `4 * ${lit(a.v)} * ${lit(c.v)}`;
    let D = this.num(`fx_add(${bb}^2, -(${ac}))`);
    if (Math.abs(D) < 1e-13 * this.num(`fx_max(${bb}^2, abs(${ac}))`)) D = 0;
    const eD = E.sub(E.mul(b.e, b.e), E.mul(E.mul(E.mul({ pi: 0, t: new Map([[1, [4n, 1n]]]) }, a.e), c.e), { pi: 0, t: new Map([[1, [1n, 1n]]]) }));
    const two = E.add(a.e, a.e), mid = E.div(E.neg(b.e), two), rad = E.sqrt(D < 0 ? E.neg(eD) : eD), off = E.div(rad, two);
    if (D === 0) return [{ re: this.list([`fx_div(-${bb}, 2 * ${lit(a.v)})`])[0] || 0, im: 0, er: mid }];
    if (D < 0) {
      const [re, im] = this.list([`fx_div(-${bb}, 2 * ${lit(a.v)})`, `abs(sqrt(${lit(-D)}) / (2 * ${lit(a.v)}))`]);
      const ei = off && (toNumber(off) < 0 ? E.neg(off) : off);
      return [{ re: re || 0, im, er: mid, ei }, { re: re || 0, im: -im, er: mid, ei: E.neg(ei) }];
    }
    // q avoids cancellation; the other root follows from c / (a q)
    const q = `(-0.5 * (${bb} ${b.v < 0 ? '-' : '+'} sqrt(${lit(D)})))`;
    const r = this.list([`fx_div(${q}, ${lit(a.v)})`, `fx_div(${lit(c.v)}, ${q})`]).map(v => v || 0);
    const hi = Math.max(...r), lo = Math.min(...r);
    const e1 = E.add(mid, off), e2 = E.sub(mid, off), up = e1 && e2 && toNumber(e1) < toNumber(e2);
    return [{ re: hi, im: 0, er: up ? e2 : e1 }, { re: lo, im: 0, er: up ? e1 : e2 }];
  }
  cubic(a, b, c, d) {
    if (!a.v) throw new CalcError('Math');
    const [p, q, r] = this.nums([b, c, d].map(k => `fx_div(${lit(k.v)}, ${lit(a.v)})`));
    let x = this.num(`fx_cubroot(${lit(p)}, ${lit(q)}, ${lit(r)})`);
    const at = v => Math.abs(this.num(`fx_cub(${lit(v)}, ${lit(p)}, ${lit(q)}, ${lit(r)})`));
    for (const k of [6, 9, 12]) { const t = +x.toPrecision(k); if (at(t) <= at(x)) { x = t; break; } }
    const wrap = v => ({ v, e: guess(v) || (v === 0 ? { pi: 0, t: new Map() } : null) });
    const B = this.num(`fx_add(${lit(p)}, ${lit(x)})`), C = this.num(`fx_add(${lit(q)}, ${lit(B)} * ${lit(x)})`);
    const one = { v: 1, e: { pi: 0, t: new Map([[1, [1n, 1n]]]) } };
    const rest = this.quadratic(one, wrap(B), wrap(C));
    const roots = [{ re: clean(x) || 0, im: 0, er: wrap(clean(x)).e }, ...rest];
    // repeated roots are shown once
    return roots.filter((u, i) => !roots.slice(0, i).some(w => w.im === u.im && Math.abs(w.re - u.re) <= 1e-10 * Math.max(1, Math.abs(u.re))));
  }

  // ---- STAT ----
  // rows: [{x, y, f}], type: '1','lin','quad','log','exp','abx','pwr','inv'
  stats(rows, type) {
    const D = rows.filter(r => r.f !== 0);
    if (!D.length) return null;
    const list = k => '[' + D.map(r => lit(r[k])).join(', ') + ']';
    const paired = type !== '1';
    const defs = `let fxw: List<Scalar> = ${list('f')}\nlet fxa: List<Scalar> = ${list('x')}\nlet fxb: List<Scalar> = ${paired ? list('y') : list('x')}`;
    const mom = (p, q) => `fx_mom(fxw, fxa, fxb, ${p}, ${q})`;
    const [n, sumx, sumx2, sumy, sumy2, sumxy, sumx3, sumx2y, sumx4] =
      this.nums([mom(0, 0), mom(1, 0), mom(2, 0), mom(0, 1), mom(0, 2), mom(1, 1), mom(3, 0), mom(2, 1), mom(4, 0)], defs).map(clean);
    const S = { n, sumx, sumx2, minx: Math.min(...D.map(r => r.x)), maxx: Math.max(...D.map(r => r.x)) };
    const spread = (s, s2) => {
      const [m, v] = this.nums([`fx_div(${lit(s)}, ${lit(n)})`, `fx_add(${lit(s2)}, -(${lit(s)}^2 / ${lit(n)}))`]);
      const ss = Math.max(0, v);
      const [o, sd] = this.nums([`fx_sqrt(fx_div(${lit(ss)}, ${lit(n)}))`, n > 1 ? `fx_sqrt(${lit(ss)} / (${lit(n)} - 1))` : '0']);
      return [clean(m), clean(o), n > 1 ? clean(sd) : NaN];
    };
    [S.xbar, S.ox, S.sx] = spread(sumx, sumx2);
    if (!paired) return S;
    Object.assign(S, { sumy, sumy2, sumxy, sumx3, sumx2y, sumx4, miny: Math.min(...D.map(r => r.y)), maxy: Math.max(...D.map(r => r.y)) });
    [S.ybar, S.oy, S.sy] = spread(sumy, sumy2);
    try { this.regress(S, D, type); } catch (e) { if (!(e instanceof CalcError)) throw e; }
    return S;
  }
  regress(S, D, type) {
    if (type === 'quad') {
      const L = lit, n = L(S.n);
      const cov = (s, u, v) => `(${L(s)} - ${L(u)} * ${L(v)} / ${n})`;
      const [xx, xy, xx2, x2x2, x2y] = this.nums([cov(S.sumx2, S.sumx, S.sumx), cov(S.sumxy, S.sumx, S.sumy), cov(S.sumx3, S.sumx, S.sumx2),
        cov(S.sumx4, S.sumx2, S.sumx2), cov(S.sumx2y, S.sumx2, S.sumy)]);
      const den = `(${L(xx)} * ${L(x2x2)} - ${L(xx2)}^2)`;
      const [b, c] = this.list([`fx_div(${L(xy)} * ${L(x2x2)} - ${L(x2y)} * ${L(xx2)}, ${den})`, `fx_div(${L(x2y)} * ${L(xx)} - ${L(xy)} * ${L(xx2)}, ${den})`]);
      const [a] = this.list([`(${L(S.sumy)} - ${L(b)} * ${L(S.sumx)} - ${L(c)} * ${L(S.sumx2)}) / ${n}`]);
      Object.assign(S, { ra: a, rb: b, rc: c });
      const root = (y, sg) => `fx_div(-(${L(b)}) ${sg} fx_sqrt(${L(b)}^2 - 4 * ${L(c)} * (${L(a)} - (${y}))), 2 * ${L(c)})`;
      S.est = { yh: x => `(${L(a)} + ${L(b)} * (${x}) + ${L(c)} * (${x})^2)`, x1h: y => root(y, '+'), x2h: y => root(y, '-') };
      return;
    }
    const tx = { log: v => `fx_ln(${v})`, pwr: v => `fx_ln(${v})`, inv: v => `fx_div(1, ${v})` }[type] || (v => v);
    const ty = { exp: v => `fx_ln(${v})`, abx: v => `fx_ln(${v})`, pwr: v => `fx_ln(${v})` }[type] || (v => v);
    const defs = `let fxw: List<Scalar> = [${D.map(r => lit(r.f))}]\nlet fxa: List<Scalar> = [${D.map(r => tx(lit(r.x)))}]\nlet fxb: List<Scalar> = [${D.map(r => ty(lit(r.y)))}]`;
    const [X, Y, XX, YY, XY] = this.nums([[1, 0], [0, 1], [2, 0], [0, 2], [1, 1]].map(([p, q]) => `fx_mom(fxw, fxa, fxb, ${p}, ${q})`), defs);
    const n = lit(S.n), cov = (s, u, v) => `(${lit(s)} - ${lit(u)} * ${lit(v)} / ${n})`;
    const [b, r] = this.nums([`fx_div(${cov(XY, X, Y)}, ${cov(XX, X, X)})`, `fx_div(${cov(XY, X, Y)}, fx_sqrt(${cov(XX, X, X)} * ${cov(YY, Y, Y)}))`]);
    const a = this.num(`(${lit(Y)} - ${lit(b)} * ${lit(X)}) / ${n}`);
    const expA = ['exp', 'abx', 'pwr'].includes(type);
    const [A, B] = this.list([expA ? `exp(${lit(a)})` : lit(a), type === 'abx' ? `exp(${lit(b)})` : lit(b)]);
    Object.assign(S, { ra: A, rb: B, rr: clean(r) });
    const a1 = lit(A), b1 = lit(B);
    S.est = {
      lin: { yh: x => `(${a1} + ${b1} * (${x}))`, xh: y => `fx_div((${y}) - ${a1}, ${b1})` },
      log: { yh: x => `(${a1} + ${b1} * fx_ln(${x}))`, xh: y => `fx_exp(fx_div((${y}) - ${a1}, ${b1}))` },
      exp: { yh: x => `(${a1} * fx_exp(${b1} * (${x})))`, xh: y => `fx_div(fx_ln(fx_div(${y}, ${a1})), ${b1})` },
      abx: { yh: x => `(${a1} * fx_pow(${b1}, ${x}))`, xh: y => `fx_div(fx_ln(fx_div(${y}, ${a1})), fx_ln(${b1}))` },
      pwr: { yh: x => `(${a1} * fx_pow(${x}, ${b1}))`, xh: y => `fx_pow(fx_div(${y}, ${a1}), fx_div(1, ${b1}))` },
      inv: { yh: x => `(${a1} + fx_div(${b1}, ${x}))`, xh: y => `fx_div(${b1}, (${y}) - ${a1})` },
    }[type];
  }
}

const pick = v => ({ re: v.re, im: v.im });
const sum2 = (a, b) => `fx_add(${lit(a)}, ${lit(b)})`;
const sum2c = (a, b) => `fx_add(${a}, ${b})`;
const dotp = (a, b) => a.map((v, i) => `${lit(v)} * ${lit(b[i])}`).reduce((s, t) => `fx_add(${s}, ${t})`);
function det({ r, d }) {
  if (r === 1) return lit(d[0]);
  const two = (a, b, c, e) => `fx_add(${lit(a)} * ${lit(e)}, -(${lit(b)} * ${lit(c)}))`;
  if (r === 2) return two(...d);
  const [a, b, c, e, f, g, h, i, j] = d;
  return `fx_add(fx_add(${lit(a)} * ${two(f, g, i, j)}, -(${lit(b)} * ${two(e, g, h, j)})), ${lit(c)} * ${two(e, f, h, i)})`;
}

// ---- exact forms of a result ----
const agree = (e, v) => e && Math.abs(toNumber(e) - v) <= 1e-10 * Math.max(1, Math.abs(v)) + 1e-12;
const ZERO = { pi: 0, t: new Map() };

// Exact value of a real result, or null when it can only be shown as a decimal.
export function exactReal(ast, v, env) {
  let e = exact(ast, env);
  if (agree(e, v)) return e;
  // inverse trigonometry: exact when the angle is a multiple of 15°
  const inv = some(ast, n => n.k === 'fn' && ['asin', 'acos', 'atan'].includes(n.f));
  if (inv && env.angle === 'R') { e = fromSteps(Math.round(v / Math.PI * 12), 'R'); if (agree(e, v)) return e; }
  return guess(v, inv);
}
// Exact [re, im] of a complex result (entries may be null).
export function exactCplx(n, env) {
  const x = m => exactCplx(m, env), R = e => [e, ZERO], none = [null, null];
  const mul = (a, b) => [E.sub(E.mul(a[0], b[0]), E.mul(a[1], b[1])), E.add(E.mul(a[0], b[1]), E.mul(a[1], b[0]))];
  const inv = a => { const d = E.add(E.mul(a[0], a[0]), E.mul(a[1], a[1])); return [E.div(a[0], d), E.neg(E.div(a[1], d))]; };
  switch (n.k) {
    case 'i': return [ZERO, exact({ k: 'num', v: 1, str: '1' }, env)];
    case 'paren': return x(n.a);
    case 'neg': return x(n.a).map(E.neg);
    case 'add': case 'sub': { const a = x(n.a), b = x(n.b); return [0, 1].map(i => E[n.k](a[i], b[i])); }
    case 'mul': return mul(x(n.a), x(n.b));
    case 'div': return mul(x(n.a), inv(x(n.b)));
    case 'ans': return env.ansExact ? (Array.isArray(env.ansExact) ? env.ansExact : R(env.ansExact)) : none;
    case 'polar': {
      const r = x(n.a)[0], th = x(n.b)[0];
      return steps15(th, env.angle) === null ? none : [E.mul(r, trig('cos', th, env.angle)), E.mul(r, trig('sin', th, env.angle))];
    }
    case 'post': {
      const a = x(n.a);
      if (n.op === '²') return mul(a, a);
      if (n.op === '³') return mul(mul(a, a), a);
      if (n.op === '⁻') return inv(a);
      return R(exact(n, env));
    }
    case 'fn': {
      if (n.f === 'conjg') { const a = x(n.a); return [a[0], E.neg(a[1])]; }
      if (n.f === 'abs') { const a = x(n.a); return R(E.sqrt(E.add(E.mul(a[0], a[0]), E.mul(a[1], a[1])))); }
      return R(exact(n, env));
    }
    default: return R(exact(n, { ...env, ansExact: Array.isArray(env.ansExact) ? null : env.ansExact }));
  }
}
export function exactPart(e, v, inv) { return v === 0 ? ZERO : agree(e, v) ? e : guess(v, inv); }
export { form };
