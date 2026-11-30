// Key handling and modes. press(key) changes the state; view() describes the
// screen as plain data for lcd.js (and for the tests).
import { Editor, slotBytes } from './editor.js';
import { CalcError, parse, statements, isDms } from './parser.js';
import { clean, exactReal, exactCplx, exactPart, form } from './engine.js';
import { E, toNumber, fitsMixed, fits, guess, fromSteps } from './exact.js';
import { fmt, fmtEng, engExp, fmtDms, fmtBase, fmtCell } from './format.js';
import { convLabel, CONSTS } from './tables.js';

const LETTER = { neg: 'A', dms: 'B', hyp: 'C', sin: 'D', cos: 'E', tan: 'F', rp: 'X', sd: 'Y', mplus: 'M' };
const HEX = { neg: 'Ⓐ', dms: 'Ⓑ', hyp: 'Ⓒ', sin: 'Ⓓ', cos: 'Ⓔ', tan: 'Ⓕ' };
const BASES = { sq: 10, pow: 16, log: 2, ln: 8 };
const CONTINUES = /^([-+*/²³⁻!%ℙℂᵈʳᵍ•∠┘]|\^\(|ⁿ√\(|cv\d\d|xh|yh|x1h|x2h|tv|and|or|xor|xnor|topol|torec)$/;
const STAT_TYPES = ['1', 'lin', 'quad', 'log', 'exp', 'abx', 'pwr', 'inv'];
const DEFAULTS = () => ({ angle: 'D', disp: 'norm', norm: 1, n: 0, io: 'mathO', mixed: false, polar: false, freq: false, comma: false });
const ZERO = () => ({ re: 0, im: 0 });
const isC = (n, s) => n.k === 'c' && n.s === s;

// ---- pieces of screen text (same node format as the editor) ----
export const chars = s => {
  const out = [];
  for (const m of s.matchAll(/\{[\^_][^}]*\}|x[̄̂]|./gu)) out.push({ k: 'c', d: m[0] });
  return out;
};
const tpl = (k, ...slots) => ({ k, slots: slots.map(s => (typeof s === 'string' ? chars(s) : s)) });
export function plainText(nodes) {
  return nodes.map(n => {
    if (n.k === 'c') return n.d.replace(/\{[\^_]([^}]*)\}/g, '$1');
    const S = n.slots.map(plainText);
    return { frac: `${S[0]}┘${S[1]}`, mixed: `${S[0]}┘${S[1]}┘${S[2]}`, sqrt: `√(${S[0]})` }[n.k] || `${n.k}(${S.join(',')})`;
  }).join('');
}

export class Calc {
  constructor(engine, store = null) {
    this.eng = engine; this.store = store;
    this.contrast = 5; this.resetAll();
    if (store) this.restore();
  }
  resetAll() {
    this.set = DEFAULTS(); this.clearMemory(); this.enter('COMP');
    this.mats = {}; this.off = this.splash = false;
  }
  clearMemory() {
    this.vars = {};
    for (const k of 'ABCDEFMXY') this.vars[k] = ZERO();
    this.ans = ZERO(); this.ansExact = null;
  }
  enter(mode) {
    this.mode = mode; this.screen = 'calc'; this.phase = 'edit';
    this.ed = new Editor(); this.hist = []; this.hi = 0; this.last = null;
    this.shift = this.alpha = false; this.pend = null; this.res = null; this.multi = null; this.cq = null;
    this.statType = '1'; this.rows = []; this.stat = undefined; this.base = 10; this.grid = null;
    this.tf = new Editor(); this.range = [1, 5, 1]; this.newStat = false;
  }
  save() {
    if (!this.store) return;
    try {
      this.store.setItem('fx991', JSON.stringify({ set: this.set, vars: this.vars, ans: this.ans, mats: this.mats, contrast: this.contrast }));
    } catch (_) { /* storage unavailable */ }
  }
  restore() {
    try {
      const s = JSON.parse(this.store.getItem('fx991') || 'null');
      if (!s) return;
      Object.assign(this.set, s.set); Object.assign(this.vars, s.vars);
      this.ans = s.ans || ZERO(); this.mats = s.mats || {}; this.contrast = s.contrast ?? 5;
    } catch (_) { /* ignore damaged data */ }
  }

  get math() { return this.set.io !== 'line' && ['COMP', 'CMPLX', 'EQN', 'TABLE'].includes(this.mode); }
  get mathO() { return this.math && this.set.io === 'mathO'; }
  env(extra) {
    return { vars: this.vars, ans: this.ans, ansExact: this.ansExact, angle: this.set.angle, fmt: this.set, mode: this.mode,
      mats: this.mats, base: this.base, stat: this.mode === 'STAT' ? this.getStat() : null, ...extra };
  }
  getStat() {
    if (this.stat === undefined) {
      this.stat = this.rows.length ? this.eng.stats(this.rows.map(r => ({ x: r[0], y: r[1], f: this.set.freq ? r[2] : 1 })), this.statType) : null;
    }
    return this.stat;
  }

  // ---- what a key types ----
  // line: use one-line input even when Natural Display is on
  typed(k, sh, al, line) {
    const C = (s, d) => ({ c: [s, d ?? s] }), T = t => ({ t }), M = (t, s, d) => (line ? C(s, d) : T(t));
    const cp = this.mode === 'CMPLX', bn = this.mode === 'BASE';
    if (al) {
      if (LETTER[k]) return C(LETTER[k]);
      return { calc: C('='), integ: C(':'), exp: C('ℯ', 'e'), dot: C('ranint(', 'RanInt#(') }[k] || null;
    }
    if (bn) {
      if (sh) return null;
      if (HEX[k]) return this.base === 16 ? C(HEX[k], LETTER[k]) : k === 'neg' ? C('~', '-') : null;
      if (['dot', 'exp', 'frac', 'sqrt', 'inv', 'integ', 'logab', 'calc'].includes(k)) return null;
    }
    if (sh) {
      return {
        inv: C('!'), sq: C('³', '{^3}'), lp: C('%'), rp: C(','), mul: C('ℙ', 'P'), div: C('ℂ', 'C'), exp: C('π'),
        sin: C('asin(', 'sin{^-1}('), cos: C('acos(', 'cos{^-1}('), tan: C('atan(', 'tan{^-1}('),
        add: C('pol(', 'Pol('), sub: C('rec(', 'Rec('), 0: C('rnd(', 'Rnd('), dot: C('ran', 'Ran#'),
        log: M('pow10', 'pow10(', '10^('), ln: M('epow', 'epow(', 'e^('), sqrt: M('cbrt', 'cbrt(', '{^3}√('),
        pow: M('root', 'ⁿ√(', '{^x}√('), hyp: M('abs', 'abs(', 'Abs('), integ: M('diff', 'diff(', 'd/dx('), logab: M('sum', 'sum(', 'Σ('),
        frac: line ? null : T('mixed'), neg: cp ? C('∠') : null,
      }[k] || null;
    }
    if (/^[0-9]$/.test(k)) return C(k);
    return {
      dot: C('.'), add: C('+'), sub: C('-', '-'), mul: C('*', '×'), div: C('/', '÷'), lp: C('('), rp: C(')'), neg: C('~', '-'),
      sq: C('²', '{^2}'), inv: C('⁻', '{^-1}'), exp: C('ᴇ'), ans: C('@', 'Ans'), dms: C('°'), eng: cp ? C('ı', 'i') : null,
      sin: C('sin('), cos: C('cos('), tan: C('tan('), log: C('log('), ln: C('ln('),
      frac: M('frac', '┘'), sqrt: M('sqrt', 'sqrt(', '√('), pow: M('pow', '^('), logab: line ? null : T('logab'), integ: M('integ', 'integ(', '∫('),
    }[k] || null;
  }

  press(k) {
    if (this.off) { if (k !== 'on') return; this.off = this.splash = false; }
    const sh = this.shift, al = this.alpha;
    if (k === 'shift') { this.shift = !sh; this.alpha = false; return; }
    if (k === 'alpha') { this.alpha = !al; this.shift = false; return; }
    this.shift = this.alpha = false;
    try { this.dispatch(k, sh, al); } catch (e) {
      if (!(e instanceof CalcError)) { console.error(e); e = new CalcError('Syntax'); }
      this.fail(e);
    }
    this.settle();
    this.save();
  }
  // EQN, TABLE and the start of STAT have no calculation screen of their own,
  // and a cell is being edited only while something is typed in it.
  settle() {
    const g = this.grid;
    if (this.screen === 'grid' && g.ed && g.ed.empty()) g.ed = null;
    if (this.screen !== 'calc') return;
    if (this.mode === 'EQN') { if (g) this.screen = 'grid'; else this.enterMode('EQN'); }
    if (this.mode === 'TABLE') { this.cq = null; this.phase = 'edit'; this.screen = 'func'; }
    if (this.mode === 'STAT' && this.newStat) this.openTypes(true);
  }
  dispatch(k, sh, al) {
    if (k === 'on') {
      this.hist = []; this.hi = 0; this.ed.clear(); this.toEdit(); this.pend = null;
      this.last = null;
      if (this.mode === 'EQN' || this.mode === 'TABLE') this.enterMode(this.mode);
      return;
    }
    if (sh && k === 'ac') return this.powerOff();
    if (k === 'mode' && !al && this.screen !== 'msg') return sh ? this.openSetup() : this.openModes();
    if (sh && k === '9' && !['menu', 'confirm', 'msg'].includes(this.screen)) return this.openClr();
    const h = this['on_' + this.screen];
    return h.call(this, k, sh, al);
  }
  powerOff() { this.off = this.splash = true; this.shift = this.alpha = false; this.pend = null; }
  toEdit() { this.screen = 'calc'; this.phase = 'edit'; this.multi = null; this.cq = null; this.grid = null; this.scroll = 0; this.sol = null; }

  // ---- errors ----
  fail(e, back) {
    this.err = { kind: e.kind, at: e.at };
    this.multi = null;
    if (!back && (this.mode === 'EQN' || this.mode === 'TABLE')) back = () => { this.screen = 'calc'; }; // settle() goes on
    if (back) { this.err.back = back; this.screen = 'cellerr'; return; }
    this.screen = 'calc'; this.phase = 'error'; this.cq = null;
  }
  on_cellerr(k) { if (['ac', 'left', 'right'].includes(k)) { const b = this.err.back; this.err = null; b(k); } }

  // ---- calculation screen ----
  on_calc(k, sh, al) {
    if (this.phase === 'error') {
      if (k === 'ac') { this.ed.clear(); this.toEdit(); } else if (k === 'left' || k === 'right') {
        const at = this.err.at;
        this.toEdit();
        if (at && this.inTree(at.s)) this.ed.cur = { s: at.s, i: Math.min(at.i, at.s.length) }; else this.ed.end();
      }
      return;
    }
    if (this.pend) {
      const p = this.pend; this.pend = null;
      if (k === 'ac' || !LETTER[k]) return;
      return p === 'sto' ? this.sto(LETTER[k]) : this.rcl(LETTER[k]);
    }
    const result = this.phase === 'result';
    if (k === 'eq') return this.equals(sh);
    if (result && k === 'dms' && !sh && !al && this.mode !== 'BASE') return this.toggleDms();
    if (result && k === 'eng' && !al && this.mode !== 'CMPLX') return this.eng10(sh ? 1 : -1);
    if (result && k === 'eng' && sh) return this.eng10(1);
    if (this.mode === 'BASE' && BASES[k] && !sh && !al) return this.setBase(BASES[k]);

    const special = this.command(k, sh, al, result);
    if (special) return;
    const a = this.typed(k, sh, al, !this.math);
    if (a) this.insert(a);
  }
  inTree(s) { while (s && s.parent) s = s.parent.in; return s === this.ed.root; }

  // Returns true when the key was a command rather than input.
  command(k, sh, al, result) {
    const ed = this.ed;
    if (al) return false;
    if (sh) {
      switch (k) {
        case 'del': if (this.math) ed.ins = !result; else if (!result) ed.over = !ed.over; return true;
        case 'sd':
          if (result && this.res && !this.res.pair) this.toggleMixed();
          return true;
        case 'rcl': this.pend = 'sto'; return true;
        case 'mplus': this.mem(-1); return true;
        case 'calc': if (this.mode === 'COMP') this.startSolve(); return true;
        case 'dms': if (result && this.mode !== 'BASE') this.toggleDms(); return true;
        case 'eng': return true;
        case 'ans':
          if (this.mode !== 'BASE') this.menuOf([['1:°   2:{^r}', '3:{^g}']], [3], i => this.insert({ c: [['ᵈ', 'ʳ', 'ᵍ'][i], ['°', '{^r}', '{^g}'][i]] }));
          return true;
        case '7': if (this.mode !== 'BASE') this.askCode('CONSTANT', n => ({ c: ['cst' + n, CONSTS[n - 1][0]] })); return true;
        case '8': if (this.mode !== 'BASE') this.askCode('CONVERSION', n => ({ c: ['cv' + String(n).padStart(2, '0'), convLabel(n)] })); return true;
        case '1': if (this.mode === 'STAT') this.openStat(); return true;
        case '2': if (this.mode === 'CMPLX') this.openCplx(); return true;
        case '3': if (this.mode === 'BASE') this.openBase(); return true;
        case '4': if (this.mode === 'MATRIX') this.openMat(); return true;
        case '5': if (this.mode === 'VECTOR') this.openMat(); return true;
        case '6': return true;
      }
      return false;
    }
    switch (k) {
      case 'ac':
        if (result || !ed.empty()) this.last = this.cleanRoot();
        ed.clear(); this.toEdit(); this.hi = this.hist.length;
        return true;
      case 'del':
        if (result) { this.reedit(); ed.end(); } else ed.del();
        return true;
      case 'left': case 'right': this.arrow(k, result); return true;
      case 'up': case 'down': {
        const d = k === 'up' ? -1 : 1;
        if (!result && !ed.empty()) {
          if (this.math) ed.vert(d); else if (d < 0) ed.home(); else ed.end();
        } else this.replay(d);
        return true;
      }
      case 'sd':
        if (this.mode === 'BASE') return true;
        if (result && this.res) this.toggleForm();
        return true;
      case 'hyp':
        if (this.mode === 'BASE') return false;
        this.menuOf([['1:sinh   2:cosh', '3:tanh   4:sinh{^-1}', '5:cosh{^-1}  6:tanh{^-1}']], [6], i => {
          const f = ['sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh'][i];
          this.insert({ c: [f + '(', i < 3 ? f + '(' : f.slice(1) + '{^-1}('] });
        });
        return true;
      case 'rcl': this.pend = 'rcl'; return true;
      case 'mplus': this.mem(1); return true;
      case 'eng': return this.mode !== 'CMPLX';
      case 'calc':
        if (this.mode === 'COMP' || this.mode === 'CMPLX') this.startCalc();
        return true;
    }
    return false;
  }
  cleanRoot() { const r = this.ed.snapshot(); for (let i = r.length - 1; i >= 0; i--) if (r[i].k === 'c' && r[i].s === '') r.splice(i, 1); return r; }
  reedit() { const r = this.cleanRoot(); this.toEdit(); this.ed.load(r); }
  arrow(k, result) {
    if (result) {
      if (this.wide) { this.scroll = Math.max(0, Math.min(this.wide, (this.scroll || 0) + (k === 'right' ? 6 : -6))); return; }
      this.reedit();
    } else if (this.ed.empty() && this.last && this.last.length) this.ed.load(this.last);
    else { if (k === 'left') this.ed.left(); else this.ed.right(); return; }
    if (k === 'left') this.ed.end(); else this.ed.home();
  }
  insert(a) {
    if (this.phase === 'result') {
      const cont = (a.c && CONTINUES.test(a.c[0])) || a.t === 'pow' || a.t === 'frac';
      this.ed.clear(); this.toEdit();
      if (cont) this.ed.ch('@', 'Ans');
    }
    this.screen = 'calc';
    if (a.c) this.ed.ch(a.c[0], a.c[1]); else this.ed.tpl(a.t);
  }

  // ---- evaluating ----
  equals(dec) {
    if (this.multi) return this.nextStatement();
    if (this.cq && this.phase === 'result') return this.restartCalc();
    if (this.phase === 'result') { this.ed.load(this.cleanRoot()); } // = repeats the calculation
    if (this.ed.empty()) return;
    const st = statements(this.ed.root);
    this.multi = { st, i: 0, dec };
    this.nextStatement();
  }
  nextStatement() {
    const m = this.multi, st = m.st[m.i++], more = m.i < m.st.length;
    const dec = m.dec, assign = m.assign;
    try { this.res = this.evaluate(st, dec, assign); } catch (e) {
      if (e instanceof CalcError && e.at && e.at.s === st) e.at = { s: this.ed.root, i: e.at.i + (st.from || 0) };
      throw e;
    }
    if (!more) this.multi = null; else this.multi = m;
    if (this.res.mat) { this.showMatAns(); return; }
    this.phase = 'result'; this.scroll = 0;
    this.stmt = m.st.length > 1 ? st : null;
    if (!more && !this.cq) this.remember();
  }
  remember() {
    if (!['COMP', 'CMPLX', 'BASE'].includes(this.mode)) return;
    const root = this.cleanRoot();
    this.hist.push({ root, res: this.res, bytes: slotBytes(root) });
    let total = this.hist.reduce((t, h) => t + h.bytes + 10, 0);
    while (this.hist.length > 1 && total > 200) total -= this.hist.shift().bytes + 10;
    this.hi = this.hist.length - 1; this.fresh = true;
  }
  replay(d) {
    if (this.multi || this.cq || !this.hist.length) return;
    const to = this.phase === 'result' ? this.hi + d : this.hist.length - 1;
    if (to < 0 || to >= this.hist.length || (this.phase !== 'result' && d > 0)) return;
    this.hi = to; this.fresh = false;
    const h = this.hist[to];
    this.ed.load(h.root); this.res = { ...h.res }; this.phase = 'result'; this.stmt = null; this.scroll = 0;
  }
  // Evaluates one statement (an array of nodes) and returns a result.
  evaluate(slot, dec, assign) {
    const env = this.env();
    if (this.mode === 'BASE') {
      const { ast } = parse(slot, { base: this.base });
      const v = this.eng.base(ast, env);
      this.setAns({ re: v, im: 0 });
      return { re: v, im: 0, base: true };
    }
    let polar = this.set.polar, target = null, body = slot;
    const tail = slot[slot.length - 1];
    if (tail && (isC(tail, 'topol') || isC(tail, 'torec'))) { polar = tail.s === 'topol'; body = slot.slice(0, -1); body.parent = slot.parent; }
    if (assign && body.length > 2 && body[0].k === 'c' && /^[A-FMXY]$/.test(body[0].s) && isC(body[1], '=')) { target = body[0].s; body = body.slice(2); }
    let parsed, val;
    try {
      parsed = parse(body);
      if (parsed.info.calculus && this.mode !== 'COMP') throw new CalcError('Syntax', parsed.ast.at);
      val = this.eng.value(parsed.ast, env);
    } catch (e) {
      if (e instanceof CalcError && e.at && e.at.s === body && body !== slot) e.at = { s: slot, i: e.at.i + (target ? 2 : 0) };
      throw e;
    }
    const { ast, info } = parsed;
    if (val.t !== 'c') {
      this.mats[val.t === 'm' ? 'matans' : 'vctans'] = val;
      return { mat: val };
    }
    const res = { re: val.re, im: val.im, polar, mixed: this.set.mixed, ex: null, view: 'form' };
    const random = /"k":"ran/.test(JSON.stringify(ast, (k, v) => (k === 'at' ? undefined : v)));
    if (this.mode === 'CMPLX' && (val.im || this.eng.special(ast, env))) {
      const x = exactCplx(ast, env);
      res.ex = [exactPart(x[0], val.re), exactPart(x[1], val.im)];
    } else if (random) res.ex = [guess(val.re), null];
    else res.ex = [exactReal(ast, val.re, env), null];
    if (env.pair) {
      const [a, b] = env.pair.v;
      this.vars.X = { re: a, im: 0 }; this.vars.Y = { re: b, im: 0 };
      if (ast.k === 'pol' || ast.k === 'rec') res.pair = env.pair;
    }
    if (info.dms && isDms(ast)) res.view = 'dms';
    else if (dec) { res.view = 'dec'; res.noSurd = true; }
    else if (info.frac && info.dot) res.view = 'dec';
    else if (!this.mathO && !info.frac) res.view = 'dec';
    this.setAns({ re: val.re, im: val.im }, val.im ? res.ex : res.ex[0]);
    if (target) this.vars[target] = { re: val.re, im: val.im };
    return res;
  }
  setAns(v, ex = null) { this.ans = v; this.ansExact = ex; }

  // ---- result display ----
  // The form a part of the result can be written in, or null.
  formOf(e, res) {
    const f = form(e);
    if (!f) return null;
    if (f.t !== 'frac' && !this.mathO) return null;
    if (f.t === 'surd' && res.noSurd) return null;
    return f;
  }
  polarParts(res) {
    const env = this.env({ ans: { re: res.re, im: res.im } });
    const z = { k: 'ans' };
    const r = this.eng.walk({ k: 'fn', f: 'abs', a: z }, { ...env, mode: 'CMPLX' }).re;
    const th = this.eng.num(`fx_arg(${numLit(res.re)}, ${numLit(res.im)}, ${{ D: 90, G: 100, R: 1.5707963267949 }[this.set.angle]})`);
    const [a, b] = res.ex || [];
    const er = a && b ? E.sqrt(E.add(E.mul(a, a), E.mul(b, b))) : null;
    const step = this.set.angle === 'R' ? fromSteps(Math.round(th / Math.PI * 12), 'R') : null;
    return [[clean(r), exactPart(er, r)], [clean(th), step && Math.abs(toNumber(step) - th) < 1e-11 ? step : guess(th, true)]];
  }
  toggleForm() {
    const r = this.res;
    if (r.pair || r.base) return;
    if (r.view === 'form') { if (this.hasForm(r)) r.view = 'dec'; return; }
    if (this.hasForm(r)) r.view = 'form'; else r.view = 'dec';
  }
  hasForm(r) {
    if (r.im && r.polar) return this.polarParts(r).some(([, e]) => this.formOf(e, r));
    return (r.ex || []).some(e => this.formOf(e, r));
  }
  toggleMixed() {
    const r = this.res, f = !r.im && r.ex && form(r.ex[0]);
    if (!f || f.t !== 'frac') return;
    if (r.view !== 'form') { r.view = 'form'; return; }
    if (!r.mixed && !fitsMixed(f.n, f.d)) return;
    r.mixed = !r.mixed;
  }
  toggleDms() {
    const r = this.res;
    if (!r || r.im || r.pair || fmtDms(r.re) === null) return;
    r.view = r.view === 'dms' ? 'dec' : 'dms';
  }
  eng10(dir) {
    const r = this.res;
    if (!r || r.im || r.pair || r.base) return;
    const e = r.view === 'eng' ? r.e3 + 3 * dir : engExp(r.re) + (dir > 0 ? 3 : 0);
    if (Math.abs(e) > 99) return;
    const s = fmtEng(r.re, e);
    if (s.m.length > 14) return;
    r.view = 'eng'; r.e3 = e;
  }
  decNodes({ m, e }) {
    return [...chars(this.set.comma ? m.replace('.', ',') : m), ...(e === null ? [] : chars(`ᴇ{^${e}}`))];
  }
  num(v) { return this.decNodes(fmt(v, this.set)); }
  formNodes(f, mixed) {
    const neg = chars('-');
    if (f.t === 'surd') {
      const body = [];
      f.terms.forEach((t, i) => {
        if (t.a < 0) body.push(...neg); else if (i) body.push(...chars('+'));
        const a = Math.abs(t.a);
        if (t.r === 1 || a !== 1) body.push(...chars(String(a)));
        if (t.r !== 1) body.push(tpl('sqrt', String(t.r)));
      });
      if (f.d === 1) return body;
      if (f.terms.length === 1 && f.terms[0].a < 0) return [...neg, tpl('frac', body.slice(1), String(f.d))];
      return [tpl('frac', body, String(f.d))];
    }
    const n = Math.abs(f.n), sg = f.n < 0 ? neg : [];
    if (f.t === 'pi') {
      if (f.d === 1) return [...sg, ...chars((n === 1 ? '' : n) + 'π')];
      return [...sg, tpl('frac', String(n), String(f.d)), ...chars('π')];
    }
    const mix = mixed && n > f.d && fitsMixed(n, f.d);
    if (!this.mathO) return [...sg, ...chars(mix ? `${Math.floor(n / f.d)}┘${n % f.d}┘${f.d}` : `${n}┘${f.d}`)];
    if (mix) return [...sg, tpl('mixed', String(Math.floor(n / f.d)), String(n % f.d), String(f.d))];
    return [...sg, tpl('frac', String(n), String(f.d))];
  }
  partNodes(v, e, res) {
    const f = res.view === 'form' && this.formOf(e, res);
    return f ? this.formNodes(f, res.mixed) : this.num(v);
  }
  // Lines of the result (complex and Pol/Rec results take two in linear display).
  resultLines(r) {
    if (r.base) return [chars({ 10: 'Dec', 16: 'Hex', 2: 'Bin', 8: 'Oct' }[this.base]), chars(fmtBase(r.re, this.base))];
    if (r.pair) {
      const [a, b] = r.pair.k === 'pol' ? ['r=', 'θ='] : ['X=', 'Y='];
      const A = [...chars(a), ...this.num(r.pair.v[0])], B = [...chars(b), ...this.num(r.pair.v[1])];
      return this.math ? [[...A, ...chars(this.set.comma ? ';' : ','), ...B]] : [A, B];
    }
    if (r.im) {
      let A, B;
      if (r.polar) {
        const [[rr, er], [th, et]] = this.polarParts(r);
        A = this.partNodes(rr, er, r); B = [...chars('∠'), ...this.partNodes(th, et, r)];
      } else {
        const one = Math.abs(r.im) === 1 && r.view === 'form';
        A = r.re ? this.partNodes(r.re, r.ex && r.ex[0], r) : [];
        B = [...(one ? chars(r.im < 0 ? '-' : '') : this.partNodes(r.im, r.ex && r.ex[1], r)), ...chars('i')];
        if (A.length && r.im > 0) B.unshift(...chars('+'));
      }
      return this.math || !A.length ? [[...A, ...B]] : [A, B];
    }
    if (r.view === 'dms') { const s = fmtDms(r.re); if (s) return [chars(s)]; }
    if (r.view === 'eng') return [this.decNodes(fmtEng(r.re, r.e3))];
    return [this.partNodes(r.re, r.ex && r.ex[0], r)];
  }

  // ---- memory ----
  current() {
    if (this.phase === 'edit' && !this.ed.empty()) {
      const r = this.evaluate(this.ed.root, false);
      if (r.mat) throw new CalcError('Syntax');
      return r;
    }
    const r = this.phase === 'result' && this.res ? { ...this.res } : { re: this.ans.re, im: this.ans.im, ex: [null, null], view: 'dec', base: this.mode === 'BASE' };
    this.ed.clear(); this.ed.ch('@', 'Ans');
    this.setAns({ re: r.re, im: r.im }, this.ansExact);
    return r;
  }
  showMem(r, mark) {
    this.ed.end();
    this.ed.root.push({ k: 'c', s: '', d: mark, in: this.ed.root });
    this.res = r; this.phase = 'result'; this.screen = 'calc'; this.scroll = 0; this.stmt = null; this.cq = null; this.multi = null;
  }
  sto(L) {
    const r = this.current();
    this.vars[L] = { re: r.re, im: r.im };
    this.showMem(r, '→' + L);
  }
  rcl(L) {
    if (this.phase === 'edit' && !this.ed.empty()) { this.ed.ch(L); return; }
    const v = this.vars[L];
    this.ed.clear(); this.ed.ch(L);
    this.setAns({ ...v });
    this.res = { ...v, ex: [guess(v.re), guess(v.im)], view: this.mathO ? 'form' : 'dec', polar: this.set.polar, mixed: this.set.mixed, base: this.mode === 'BASE' };
    this.phase = 'result'; this.scroll = 0; this.stmt = null; this.cq = null; this.multi = null;
  }
  mem(sign) {
    const r = this.current(), M = this.vars.M;
    const add = (a, b) => clean(this.eng.num(`fx_add(${numLit(a)}, ${numLit(sign * b)})`));
    this.vars.M = { re: add(M.re, r.re), im: M.im || r.im ? add(M.im, r.im) : 0 };
    this.showMem(r, sign > 0 ? 'M+' : 'M-');
  }

  // ---- CALC ----
  startCalc() {
    if (this.phase === 'result' && this.cq) return this.restartCalc();
    if (this.phase === 'result') this.reedit();
    if (this.ed.empty()) return;
    const st = statements(this.ed.root), vars = [];
    for (const s of st) {
      const eq = s.length > 2 && s[0].k === 'c' && /^[A-FMXY]$/.test(s[0].s) && isC(s[1], '=');
      let body = eq ? s.slice(2) : s;
      const t = body[body.length - 1];
      if (t && (isC(t, 'topol') || isC(t, 'torec'))) body = body.slice(0, -1);
      for (const v of parse(body).info.vars) if (!vars.includes(v)) vars.push(v);
    }
    this.cq = { st, vars, i: 0 };
    if (!vars.length) return this.finishCalc();
    this.screen = 'prompt'; this.pe = new Editor();
  }
  restartCalc() {
    const q = this.cq;
    this.multi = null; q.i = 0;
    if (!q.vars.length) return this.finishCalc();
    this.phase = 'edit'; this.screen = 'prompt'; this.pe = new Editor();
  }
  finishCalc() {
    this.screen = 'calc'; this.phase = 'edit';
    this.multi = { st: this.cq.st, i: 0, dec: false, assign: true };
    this.nextStatement();
  }
  on_prompt(k, sh, al) {
    const q = this.cq;
    if (k === 'ac') {
      if (!this.pe.empty()) { this.pe.clear(); return; }
      if (q.table) { this.screen = 'func'; this.cq = null; return; }
      this.toEdit(); return;
    }
    if (k === 'eq') {
      if (!this.pe.empty()) {
        let v;
        try { v = this.cellValue(this.pe, true); } catch (e) {
          if (!(e instanceof CalcError)) throw e;
          return this.fail(e, kk => { this.screen = 'prompt'; if (kk === 'ac') this.pe.clear(); else this.goto(this.pe, e.at); });
        }
        if (q.table) { if (v.im) throw new CalcError('Math'); this.range[q.i] = v.re; } else this.vars[q.vars[q.i]] = { re: v.re, im: v.im };
      }
      q.i++; this.pe = new Editor();
      if (q.i < q.vars.length) return;
      if (q.table) return this.makeTable();
      return q.solve ? this.runSolve() : this.finishCalc();
    }
    if (this.pe.empty() && (k === 'up' || k === 'down')) { q.i = Math.max(0, Math.min(q.vars.length - 1, q.i + (k === 'up' ? -1 : 1))); return; }
    this.lineKey(this.pe, k, sh, al);
  }
  goto(ed, at) { if (at && at.s === ed.root) ed.cur = { s: at.s, i: Math.min(at.i, at.s.length) }; else ed.end(); }
  // Typing into a one-line editor (prompts and table cells).
  lineKey(ed, k, sh, al) {
    if (!sh && !al) {
      if (k === 'del') return ed.del();
      if (k === 'left') return ed.left();
      if (k === 'right') return ed.right();
      if (k === 'up') return ed.home();
      if (k === 'down') return ed.end();
      if (k === 'hyp') {
        const back = this.screen;
        return this.menuOf([['1:sinh   2:cosh', '3:tanh   4:sinh{^-1}', '5:cosh{^-1}  6:tanh{^-1}']], [6], i => {
          const f = ['sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh'][i];
          ed.ch(f + '(', i < 3 ? f + '(' : f.slice(1) + '{^-1}('); this.screen = back;
        });
      }
    }
    if (sh && k === 'del') { if (!this.math) ed.over = !ed.over; return; }
    if (sh && (k === '7' || (k === '8' && this.mode !== 'TABLE'))) {
      const back = this.screen;
      return k === '7' ? this.askCode('CONSTANT', n => ({ c: ['cst' + n, CONSTS[n - 1][0]] }), a => { this.screen = back; ed.ch(...a.c); })
        : this.askCode('CONVERSION', n => ({ c: ['cv' + String(n).padStart(2, '0'), convLabel(n)] }), a => { this.screen = back; ed.ch(...a.c); });
    }
    const a = this.typed(k, sh, al, true);
    if (a && a.c && !['pol(', 'rec(', ':', '='].includes(a.c[0])) ed.ch(a.c[0], a.c[1]);
  }
  cellValue(ed, cplx) {
    const env = this.env(), { ast } = parse(ed.root);
    const v = this.eng.value(ast, env);
    if (v.t !== 'c') throw new CalcError('Syntax', ast.at);
    if (v.im && !cplx) throw new CalcError('Math', ast.at);
    return { re: v.re, im: v.im, e: v.im ? null : exactReal(ast, v.re, env) };
  }

  // ---- SOLVE ----
  startSolve() {
    if (this.phase === 'result') this.reedit();
    if (this.ed.empty()) return;
    let body = this.ed.root.filter(n => !(n.k === 'c' && n.s === '')), name = null;
    if (body.some(n => isC(n, ':'))) throw new CalcError('Syntax');
    let depth = 0, comma = -1, eq = -1;
    body.forEach((n, i) => {
      if (n.k !== 'c') return;
      if (n.s.endsWith('(')) depth++; else if (n.s === ')') depth--;
      else if (n.s === ',' && depth === 0) comma = i;
      else if (n.s === '=') { if (eq >= 0) throw new CalcError('Syntax'); eq = i; }
    });
    if (comma >= 0) {
      const v = body.slice(comma + 1);
      if (v.length !== 1 || v[0].k !== 'c' || !/^[A-FMXY]$/.test(v[0].s)) throw new CalcError('Syntax');
      name = v[0].s; body = body.slice(0, comma);
    }
    const L = parse(eq >= 0 ? body.slice(0, eq) : body), R = eq >= 0 ? parse(body.slice(eq + 1)) : null;
    if (L.info.calculus || L.info.pair || (R && (R.info.calculus || R.info.pair))) throw new CalcError('Syntax');
    const all = [...new Set([...L.info.vars, ...(R ? R.info.vars : [])])];
    if (!all.includes(name || 'X')) throw new CalcError('Variable');
    name = name || 'X';
    this.cq = { solve: name, L: L.ast, R: R && R.ast, vars: [...all.filter(v => v !== name), name], i: 0 };
    this.screen = 'prompt'; this.pe = new Editor();
  }
  runSolve(from) {
    const q = this.cq;
    let r;
    try { r = this.eng.solve(q.L, q.R, q.solve, from ?? this.vars[q.solve].re, this.env()); } catch (e) {
      if (e instanceof CalcError) e.at = null;
      throw e;
    }
    this.vars[q.solve] = { re: r.x, im: 0 };
    this.sol = r;
    this.screen = r.done ? 'solved' : 'cont';
    if (r.done) this.setAns({ re: r.x, im: 0 });
  }
  on_solved(k, sh, al) {
    if (k === 'eq' || (sh && k === 'calc')) { this.cq.i = 0; this.screen = 'prompt'; this.pe = new Editor(); return; }
    if (k === 'ac') { this.last = this.cleanRoot(); this.ed.clear(); this.toEdit(); return; }
    if (k === 'left' || k === 'right') { this.reedit(); if (k === 'left') this.ed.end(); else this.ed.home(); return; }
    if (sh && k === 'rcl') {
      const v = this.sol.x;
      this.ed.clear(); this.ed.ch('@', 'Ans');
      this.res = { re: v, im: 0, ex: [null, null], view: 'dec' }; this.phase = 'result'; this.screen = 'calc'; this.cq = null; this.pend = 'sto';
    }
  }
  on_cont(k) {
    if (k === 'eq') return this.runSolve(this.sol.x);
    if (k === 'ac') this.toEdit();
  }

  // ---- menus ----
  menuOf(pages, counts, pick, opt = {}) {
    const back = { screen: this.screen };
    this.menu = { pages, counts, pick, pg: 0, back, ...opt };
    this.screen = 'menu';
  }
  on_menu(k) {
    const m = this.menu;
    if (k === 'ac') { this.screen = m.back.screen === 'menu' ? 'calc' : m.back.screen; if (m.cancel) m.cancel(); return; }
    if (k === 'down' && m.pg < m.pages.length - 1) { m.pg++; return; }
    if (k === 'up' && m.pg > 0) { m.pg--; return; }
    if (!/^[0-9]$/.test(k)) return;
    if (m.digit) { if (m.digit.includes(k)) { this.screen = m.back.screen; m.pick(+k); } return; }
    if (+k < 1 || +k > m.counts[m.pg]) return;
    this.screen = m.back.screen;
    m.pick(+k - 1, m.pg);
  }
  typeItems(items) { return i => { if (items[i]) this.insert({ c: items[i] }); }; }
  askCode(title, make, done = a => this.insert(a)) {
    this.code = { title, buf: '', make, done, back: this.screen };
    this.screen = 'code';
  }
  on_code(k) {
    const c = this.code;
    if (k === 'ac') { this.screen = c.back; return; }
    if (k === 'del') { c.buf = ''; return; }
    if (!/^[0-9]$/.test(k)) return;
    c.buf += k;
    if (c.buf.length < 2) return;
    const n = +c.buf;
    if (n < 1 || n > 40) { c.buf = ''; return; }
    this.screen = c.back;
    c.done(c.make(n));
  }
  openModes() {
    const from = this.screen === 'menu' ? this.menu.back.screen : this.screen;
    this.screen = from;
    this.menuOf([['1:COMP  2:CMPLX', '3:STAT  4:BASE-N', '5:EQN   6:MATRIX', '7:TABLE 8:VECTOR']], [8],
      i => this.enterMode(['COMP', 'CMPLX', 'STAT', 'BASE', 'EQN', 'MATRIX', 'TABLE', 'VECTOR'][i]));
  }
  enterMode(mode) {
    this.enter(mode);
    const stay = () => this.enter('COMP');
    if (mode === 'STAT') this.openTypes(true);
    if (mode === 'EQN') {
      this.menuOf([['1:anX+bnY=cn', '2:anX+bnY+cnZ=dn', '3:aX{^2}+bX+c=0', '4:aX{^3}+bX{^2}+cX+d=0']], [4], i => this.startEqn(i), { cancel: stay });
    }
    if (mode === 'MATRIX' || mode === 'VECTOR') this.openDim(true);
    if (mode === 'TABLE') this.screen = 'func';
  }
  openSetup() {
    const s = this.set, from = this.screen === 'menu' ? this.menu.back.screen : this.screen;
    this.screen = from;
    const reset = () => { // changing the display format clears history (and the TABLE function)
      this.hist = []; this.hi = 0;
      for (const ed of [this.ed, this.tf, this.pe, this.grid && this.grid.ed]) if (ed) ed.over = ed.ins = false;
      if (this.mode === 'TABLE') { this.tf.clear(); this.screen = 'func'; }
      if (this.screen === 'calc') { this.ed.clear(); this.last = null; this.toEdit(); }
    };
    const io = v => { const was = s.io; s.io = v; if (was !== v) reset(); };
    const pages = [['1:MthIO 2:LineIO', '3:Deg   4:Rad', '5:Gra   6:Fix', '7:Sci   8:Norm'], ['1:ab/c  2:d/c', '3:CMPLX 4:STAT', '5:Disp  6:◂CONT▸']];
    this.menuOf(pages, [8, 6], (i, pg) => {
      if (pg === 0) {
        if (i === 0) return this.menuOf([['1:MathO 2:LineO']], [2], j => io(j ? 'lineO' : 'mathO'));
        if (i === 1) return io('line');
        if (i <= 4) { s.angle = 'DRG'[i - 2]; return undefined; }
        if (i === 7) return this.menuOf([['Norm 1~2?']], [0], d => { s.disp = 'norm'; s.norm = d; }, { digit: '12' });
        return this.menuOf([[i === 5 ? 'Fix 0~9?' : 'Sci 0~9?']], [0], d => { s.disp = i === 5 ? 'fix' : 'sci'; s.n = d; }, { digit: '0123456789' });
      }
      if (i <= 1) { s.mixed = i === 0; return undefined; }
      if (i === 2) return this.menuOf([['1:a+bi  2:r∠θ']], [2], j => { s.polar = j === 1; });
      if (i === 3) {
        return this.menuOf([['Frequency?', '1:ON    2:OFF']], [2], j => {
          if (s.freq === (j === 0)) return;
          s.freq = j === 0; this.rows = []; this.stat = undefined;
          if (this.grid && this.grid.kind === 'stat') this.openGrid('stat');
        });
      }
      if (i === 4) return this.menuOf([['1:Dot   2:Comma']], [2], j => { s.comma = j === 1; });
      this.contrastBack = this.screen; this.screen = 'contrast';
      return undefined;
    });
  }
  on_contrast(k) {
    if (k === 'left') this.contrast = Math.max(0, this.contrast - 1);
    if (k === 'right') this.contrast = Math.min(10, this.contrast + 1);
    if (k === 'ac') this.screen = this.contrastBack;
  }
  openClr() {
    const back = this.screen;
    this.menuOf([['Clear?', '1:Setup 2:Memory', '3:All']], [3], i => {
      const what = ['Setup', 'Memory', 'All'][i];
      this.confirm = { what, back, run: () => {
        if (i === 0) { this.set = DEFAULTS(); this.enter('COMP'); }
        if (i === 1) this.clearMemory();
        if (i === 2) this.resetAll();
      } };
      this.screen = 'confirm';
    });
  }
  on_confirm(k) {
    const c = this.confirm;
    if (k === 'ac') this.screen = c.back;
    if (k === 'eq') { c.run(); this.after = c.what === 'Memory' ? c.back : 'calc'; this.screen = 'msg'; }
  }
  on_msg(k) { if (k === 'ac') { this.screen = this.after; if (this.after === 'calc') { this.ed.clear(); this.toEdit(); } } }

  openCplx() {
    this.menuOf([['1:arg   2:Conjg', '3:▸r∠θ  4:▸a+bi']], [4],
      this.typeItems([['arg(', 'arg('], ['conjg(', 'Conjg('], ['topol', '▸r∠θ'], ['torec', '▸a+bi']]));
  }
  openBase() {
    this.menuOf([['1:and   2:or', '3:xor   4:xnor', '5:Not   6:Neg'], ['1:d     2:h', '3:b     4:o']], [6, 4], (i, pg) => {
      const L = pg ? [['bd', 'd'], ['bh', 'h'], ['bb', 'b'], ['bo', 'o']] : [['and', 'and'], ['or', 'or'], ['xor', 'xor'], ['xnor', 'xnor'], ['not(', 'Not('], ['neg(', 'Neg(']];
      this.insert({ c: L[i] });
    });
  }
  setBase(b) {
    if (this.phase === 'result' && this.res) {
      const v = this.res.re;
      if (b === 2 && (v > 32767 || v < -32768)) { this.base = b; throw new CalcError('Math'); }
      this.base = b;
      return;
    }
    this.base = b;
  }

  // ---- STAT ----
  openTypes(fresh) {
    if (fresh) this.newStat = true;
    this.menuOf([['1:1-VAR 2:A+BX', '3:_+CX{^2} 4:ln X', '5:e^X   6:A•B^X', '7:A•X^B 8:1/X']], [8], i => {
      const t = STAT_TYPES[i], was = this.statType;
      this.newStat = false;
      this.statType = t; this.stat = undefined;
      if (fresh || (was === '1') !== (t === '1')) this.rows = [];
      this.openGrid('stat');
    }, fresh ? { cancel: () => this.enter('COMP') } : {});
  }
  openStat() {
    const paired = this.statType !== '1';
    if (this.screen === 'grid') {
      return this.menuOf([['1:Type  2:Data', '3:Edit']], [3], i => {
        if (i === 0) return this.openTypes(false);
        if (i === 1) return this.openGrid('stat');
        return this.menuOf([['1:Ins   2:Del-A']], [2], j => {
          if (j === 1) { this.rows = []; this.openGrid('stat'); } else if (this.rows.length < this.maxRows() && this.grid.r < this.rows.length) this.rows.splice(this.grid.r, 0, [0, 0, 1]);
          this.stat = undefined;
        });
      });
    }
    const st = (id, d) => ['st_' + id, d];
    const lines = paired ? ['1:Type  2:Data', '3:Sum   4:Var', '5:Reg   6:MinMax'] : ['1:Type  2:Data', '3:Sum   4:Var', '5:Distr 6:MinMax'];
    return this.menuOf([lines], [6], i => {
      const sub = (rows, items) => this.menuOf([rows], [items.length], this.typeItems(items));
      switch (i) {
        case 0: return this.openTypes(false);
        case 1: return this.openGrid('stat');
        case 2: {
          const one = [st('sumx2', 'Σx{^2}'), st('sumx', 'Σx')];
          if (!paired) return sub(['1:Σx{^2}   2:Σx'], one);
          return sub(['1:Σx{^2}   2:Σx', '3:Σy{^2}   4:Σy', '5:Σxy   6:Σx{^3}', '7:Σx{^2}y  8:Σx{^4}'],
            [...one, st('sumy2', 'Σy{^2}'), st('sumy', 'Σy'), st('sumxy', 'Σxy'), st('sumx3', 'Σx{^3}'), st('sumx2y', 'Σx{^2}y'), st('sumx4', 'Σx{^4}')]);
        }
        case 3: {
          const one = [st('n', 'n'), st('xbar', 'x̄'), st('ox', 'σx'), st('sx', 'sx')];
          if (!paired) return sub(['1:n     2:x̄', '3:σx    4:sx'], one);
          return sub(['1:n     2:x̄', '3:σx    4:sx', '5:ȳ     6:σy', '7:sy'], [...one, st('ybar', 'ȳ'), st('oy', 'σy'), st('sy', 'sy')]);
        }
        case 4:
          if (!paired) return sub(['1:P(    2:Q(', '3:R(    4:▸t'], [['np(', 'P('], ['nq(', 'Q('], ['nr(', 'R('], ['tv', '▸t']]);
          if (this.statType === 'quad') return sub(['1:A     2:B', '3:C     4:x̂1', '5:x̂2    6:ŷ'], [st('ra', 'A'), st('rb', 'B'), st('rc', 'C'), ['x1h', 'x̂1'], ['x2h', 'x̂2'], ['yh', 'ŷ']]);
          return sub(['1:A     2:B', '3:r     4:x̂', '5:ŷ'], [st('ra', 'A'), st('rb', 'B'), st('rr', 'r'), ['xh', 'x̂'], ['yh', 'ŷ']]);
        default: {
          const one = [st('minx', 'minX'), st('maxx', 'maxX')];
          if (!paired) return sub(['1:minX  2:maxX'], one);
          return sub(['1:minX  2:maxX', '3:minY  4:maxY'], [...one, st('miny', 'minY'), st('maxy', 'maxY')]);
        }
      }
    });
  }
  maxRows() { const n = (this.statType === '1' ? 1 : 2) + (this.set.freq ? 1 : 0); return [0, 80, 40, 26][n]; }

  // ---- grids: STAT data, EQN coefficients, matrices and vectors ----
  openGrid(kind, id) { this.grid = { kind, id, r: 0, c: 0, top: 0, lead: 0, ed: null }; this.screen = 'grid'; }
  gridInfo() {
    const g = this.grid;
    if (g.kind === 'stat') {
      const cols = [['X', 0], ...(this.statType === '1' ? [] : [['Y', 1]]), ...(this.set.freq ? [['FREQ', 2]] : [])];
      return { heads: cols.map(c => c[0]), nr: Math.min(this.rows.length + 1, this.maxRows()), nc: cols.length, numbers: true, bars: true,
        get: (r, c) => (this.rows[r] ? this.rows[r][cols[c][1]] : null),
        put: (r, c, v) => { if (!this.rows[r]) this.rows[r] = [0, 0, 1]; this.rows[r][cols[c][1]] = v.re; this.stat = undefined; } };
    }
    if (g.kind === 'eqn') {
      const heads = [['a', 'b', 'c'], ['a', 'b', 'c', 'd'], ['a', 'b', 'c'], ['a', 'b', 'c', 'd']][this.eqType];
      return { heads, nr: this.coef.length, nc: heads.length, numbers: this.coef.length > 1, brackets: true,
        get: (r, c) => this.coef[r][c].v, put: (r, c, v) => { this.coef[r][c] = { v: v.re, e: v.re === 0 ? { pi: 0, t: new Map() } : v.e }; } };
    }
    const m = this.mats[g.id], nc = m.t === 'm' ? m.c : m.d.length;
    return { title: { a: 'A', b: 'B', c: 'C', ans: 'Ans' }[g.id.slice(3)], nr: m.t === 'm' ? m.r : 1, nc, brackets: true,
      get: (r, c) => m.d[r * nc + c], put: (r, c, v) => { m.d[r * nc + c] = v.re; } };
  }
  on_grid(k, sh, al) {
    const g = this.grid, I = this.gridInfo();
    if (this.pend) { // STO on a matrix or vector
      this.pend = null;
      const to = { neg: 'a', dms: 'b', hyp: 'c' }[k];
      if (!to) return;
      const m = this.mats[g.id], id = g.id.slice(0, 3) + to;
      this.mats[id] = { ...m, d: [...m.d] };
      this.openGrid(g.kind, id);
      return;
    }
    const readOnly = g.id && g.id.endsWith('ans');
    if (g.ed) {
      if (k === 'ac') { g.ed = null; return; }
      if (k === 'eq') {
        const ed = g.ed;
        let v;
        try { v = this.cellValue(ed, false); } catch (e) {
          if (!(e instanceof CalcError)) throw e;
          return this.fail(e, kk => { this.screen = 'grid'; if (kk === 'ac') g.ed = null; else this.goto(ed, e.at); });
        }
        if (g.kind === 'stat' && I.heads[g.c] === 'FREQ' && v.re < 0) return this.fail(new CalcError('Argument'), () => { this.screen = 'grid'; g.ed = null; });
        g.ed = null;
        I.put(g.r, g.c, v);
        if (g.kind === 'stat') g.r = Math.min(g.r + 1, this.gridInfo().nr - 1);
        else if (g.c < I.nc - 1) g.c++;
        else if (g.r < I.nr - 1) { g.r++; g.c = 0; }
        return this.follow();
      }
      if (['mplus', 'rcl'].includes(k) && !al) return;
      return this.lineKey(g.ed, k, sh, al);
    }
    if (sh) {
      if (k === '1' && this.mode === 'STAT') return this.openStat();
      if ((k === '4' && this.mode === 'MATRIX') || (k === '5' && this.mode === 'VECTOR')) return this.openMat();
      if (k === 'rcl' && (g.kind === 'mat')) { this.pend = 'sto'; return; }
    }
    if (readOnly) {
      const a = { add: ['+'], sub: ['-', '-'], mul: ['*', '×'], div: ['/', '÷'] }[k] ||
        (this.mode === 'MATRIX' && { inv: ['⁻', '{^-1}'], sq: sh ? ['³', '{^3}'] : ['²', '{^2}'] }[k]);
      if (a && !al && (!sh || k === 'sq')) {
        this.ed.clear(); this.toEdit();
        this.ed.ch(g.id, g.id[0].toUpperCase() + g.id.slice(1, 3) + 'Ans');
        this.ed.ch(a[0], a[1]);
        return;
      }
    }
    if (!sh && !al) {
      switch (k) {
        // the cursor wraps between the last and first rows
        case 'up': g.r = (g.r + I.nr - 1) % I.nr; return this.follow();
        case 'down': g.r = (g.r + 1) % I.nr; return this.follow();
        case 'left': g.c = Math.max(0, g.c - 1); return this.follow();
        case 'right': g.c = Math.min(I.nc - 1, g.c + 1); return this.follow();
        case 'del': if (g.kind === 'stat' && g.r < this.rows.length) { this.rows.splice(g.r, 1); this.stat = undefined; } return;
        case 'eq': if (g.kind === 'eqn') this.solveEqn(); return;
        case 'ac':
          if (g.kind === 'eqn') { this.startEqn(this.eqType); return; }
          this.ed.clear(); this.toEdit();
          return;
        case 'mplus': case 'rcl': return;
      }
    }
    if (readOnly || (al && k === 'mplus' && false)) return;
    const ed = new Editor();
    this.lineKey(ed, k, sh, al);
    if (!ed.empty() || ['menu', 'code'].includes(this.screen)) g.ed = ed;
  }
  follow() {
    const g = this.grid;
    if (g.r < g.top) g.top = g.r;
    if (g.r > g.top + 2) g.top = g.r - 2;
    if (g.c < g.lead) g.lead = g.c;
    if (g.c > g.lead + 2) g.lead = g.c - 2;
  }

  // ---- MATRIX / VECTOR ----
  openMat() {
    const mx = this.mode === 'MATRIX', p = mx ? 'mat' : 'vct', P = mx ? 'Mat' : 'Vct';
    const lines = ['1:Dim   2:Data', `3:${P}A  4:${P}B`, `5:${P}C  6:${P}Ans`, mx ? '7:det   8:Trn' : '7:Dot'];
    this.menuOf([lines], [mx ? 8 : 7], i => {
      if (i === 0) return this.openDim(false);
      if (i === 1) return this.openData();
      if (i < 6) return this.insert({ c: [p + ['a', 'b', 'c', 'ans'][i - 2], P + ['A', 'B', 'C', 'Ans'][i - 2]] });
      if (!mx) return this.insert({ c: ['•'] });
      return this.insert({ c: i === 6 ? ['det('] : ['trn(', 'Trn('] });
    });
  }
  openDim(first) {
    const mx = this.mode === 'MATRIX', P = mx ? 'Mat' : 'Vct';
    this.menuOf([[mx ? 'Matrix?' : 'Vector?', `1:${P}A  2:${P}B`, `3:${P}C`]], [3], i => this.askSize('abc'[i]), first ? { cancel: () => { this.screen = 'calc'; } } : {});
  }
  openData() {
    const mx = this.mode === 'MATRIX', P = mx ? 'Mat' : 'Vct', p = mx ? 'mat' : 'vct';
    this.menuOf([[mx ? 'Matrix?' : 'Vector?', `1:${P}A  2:${P}B`, `3:${P}C`]], [3], i => {
      const id = p + 'abc'[i];
      if (this.mats[id]) this.openGrid('mat', id); else this.askSize('abc'[i]);
    });
  }
  askSize(l) {
    const U = l.toUpperCase();
    if (this.mode === 'VECTOR') {
      return this.menuOf([[`Vct${U}(m)  m?`, '1:3     2:2']], [2], i => { this.mats['vct' + l] = { t: 'v', d: Array(3 - i).fill(0) }; this.openGrid('mat', 'vct' + l); });
    }
    const dims = [[[3, 3], [3, 2], [3, 1], [2, 3], [2, 2], [2, 1]], [[1, 3], [1, 2], [1, 1]]];
    return this.menuOf([[`Mat${U}(m×n) m×n?`, '1:3×3   2:3×2', '3:3×1   4:2×3', '5:2×2   6:2×1'], [`Mat${U}(m×n) m×n?`, '1:1×3   2:1×2', '3:1×1']], [6, 3], (i, pg) => {
      const [r, c] = dims[pg][i];
      this.mats['mat' + l] = { t: 'm', r, c, d: Array(r * c).fill(0) };
      this.openGrid('mat', 'mat' + l);
    });
  }
  showMatAns() { this.phase = 'edit'; this.multi = null; this.last = this.cleanRoot(); this.openGrid('mat', this.res.mat.t === 'm' ? 'matans' : 'vctans'); }

  // ---- EQN ----
  startEqn(i) {
    this.eqType = i;
    const nc = [3, 4, 3, 4][i], nr = [2, 3, 1, 1][i];
    this.coef = Array.from({ length: nr }, () => Array.from({ length: nc }, () => ({ v: 0, e: { pi: 0, t: new Map() } })));
    this.openGrid('eqn');
  }
  solveEqn() {
    const C = this.coef, t = this.eqType;
    let out;
    try {
      if (t < 2) {
        const n = t + 2;
        out = this.eng.linear(C.map(r => r.slice(0, n).map(x => x.v)), C.map(r => r[n].v)).map((v, i) => ({ name: 'XYZ'[i] + '=', re: v, im: 0, ex: [guess(v), null] }));
      } else {
        const roots = t === 2 ? this.eng.quadratic(...C[0]) : this.eng.cubic(...C[0]);
        out = roots.map((r, i) => ({ name: roots.length > 1 ? `X{_${i + 1}}=` : 'X=', re: r.re, im: r.im, ex: [exactPart(r.er, r.re), exactPart(r.ei, r.im)] }));
      }
    } catch (e) {
      if (!(e instanceof CalcError)) throw e;
      return this.fail(e, () => { this.screen = 'grid'; });
    }
    this.roots = out.map(r => ({ ...r, polar: this.set.polar, mixed: this.set.mixed, view: this.mathO ? 'form' : 'dec' }));
    this.ri = 0; this.screen = 'roots';
    this.setAns({ re: out[0].re, im: 0 });
    return undefined;
  }
  on_roots(k, sh) {
    if (k === 'ac') { this.screen = 'grid'; return; }
    if (k === 'eq') { if (this.ri < this.roots.length - 1) this.ri++; else this.screen = 'grid'; return; }
    if (k === 'down') this.ri = Math.min(this.ri + 1, this.roots.length - 1);
    if (k === 'up') this.ri = Math.max(this.ri - 1, 0);
    if (k === 'sd') { this.res = this.roots[this.ri]; if (sh) this.toggleMixed(); else this.toggleForm(); }
  }

  // ---- TABLE ----
  on_func(k, sh, al) {
    const ed = this.tf;
    if (k === 'eq') {
      if (ed.empty()) return;
      try {
        const p = parse(ed.root);
        if (p.info.calculus || p.info.pair) throw new CalcError('Syntax', p.ast.at);
        this.fx = p.ast;
      } catch (e) {
        if (!(e instanceof CalcError)) throw e;
        return this.fail(e, kk => { this.screen = 'func'; if (kk === 'ac') ed.clear(); else if (e.at) ed.cur = { s: e.at.s, i: Math.min(e.at.i, e.at.s.length) }; });
      }
      this.cq = { table: true, vars: ['Start', 'End', 'Step'], i: 0 };
      this.range = [1, 5, 1];
      this.screen = 'prompt'; this.pe = new Editor();
      return;
    }
    if (k === 'ac') return ed.clear();
    if (!this.math) { if (k !== 'calc') this.lineKey(ed, k, sh, al); return; }
    if (sh && k === 'del') { ed.ins = true; return; }
    if (!sh && !al && (k === 'up' || k === 'down')) { ed.vert(k === 'up' ? -1 : 1); return; }
    const a = this.typed(k, sh, al, false);
    if (a && a.t) return ed.tpl(a.t);
    return this.lineKey(ed, k, sh, al);
  }
  makeTable() {
    const [a, b, st] = this.range, back = () => { this.screen = 'func'; this.cq = null; };
    if (b < a || st <= 0) return this.fail(new CalcError('Math'), back);
    const n = Math.floor((b - a) / st + 1e-9) + 1;
    if (n > 30) return this.fail(new CalcError('Insufficient MEM'), back);
    const env = this.env();
    let xs, ys;
    try {
      xs = this.eng.nums(Array.from({ length: n }, (_, i) => `fx_add(${numLit(a)}, ${i} * ${numLit(st)})`)).map(clean);
    } catch (e) {
      if (!(e instanceof CalcError)) throw e;
      return this.fail(e, back);
    }
    try { ys = this.eng.many(this.fx, env, xs).map(clean); } catch (e) {
      if (!(e instanceof CalcError)) throw e;
      if (e.kind !== 'Math') return this.fail(e, back);
      ys = xs.map(x => { try { return clean(this.eng.many(this.fx, env, [x])[0]); } catch (_) { return null; } });
    }
    this.table = xs.map((x, i) => [x, ys[i]]);
    this.vars.X = { re: xs[n - 1], im: 0 };
    this.cq = null; this.grid = { kind: 'table', r: 0, c: 0, top: 0, lead: 0 }; this.screen = 'table';
    return undefined;
  }
  on_table(k) {
    const g = this.grid;
    if (k === 'ac') { this.grid = null; this.screen = 'func'; return; }
    if (k === 'up') g.r = Math.max(0, g.r - 1);
    if (k === 'down') g.r = Math.min(this.table.length - 1, g.r + 1);
    if (k === 'left') g.c = 0;
    if (k === 'right') g.c = 1;
    this.follow();
  }

  // ---- screen description ----
  indicators() {
    const s = this.set, menu = this.screen === 'menu', calc = this.screen === 'calc';
    const pages = menu ? this.menu.pages.length : 1;
    const canUp = calc && !this.multi && !this.cq && this.hist.length > 0 && (this.phase === 'result' ? this.fresh || this.hi > 0 : this.phase === 'edit' && this.ed.empty());
    const canDn = calc && this.phase === 'result' && !this.multi && this.hi < this.hist.length - 1;
    return {
      S: this.shift, A: this.alpha, M: !!(this.vars.M.re || this.vars.M.im), STO: this.pend === 'sto', RCL: this.pend === 'rcl',
      STAT: this.mode === 'STAT', CMPLX: this.mode === 'CMPLX', MAT: this.mode === 'MATRIX', VCT: this.mode === 'VECTOR',
      D: s.angle === 'D', R: s.angle === 'R', G: s.angle === 'G', FIX: s.disp === 'fix', SCI: s.disp === 'sci', Math: this.math,
      down: menu ? this.menu.pg < pages - 1 : this.screen === 'roots' ? this.ri < this.roots.length - 1 : canDn,
      up: menu ? this.menu.pg > 0 : this.screen === 'roots' ? this.ri > 0 : canUp, Disp: calc && !!this.multi,
    };
  }
  view() {
    if (this.off) return { kind: this.splash ? 'splash' : 'off', ind: {} };
    const ind = this.indicators(), V = (kind, o) => ({ kind, ind, ...o });
    const menu = lines => V('menu', { lines: lines.map(chars), ind: this.screen === 'menu' ? { down: ind.down, up: ind.up } : ind });
    const error = kind => menu([kind === "Can't Solve" || kind === 'Insufficient MEM' || kind === 'Time Out' ? kind : kind + ' ERROR', '', '[AC]  :Cancel', '[◂][▸]:Goto']);
    switch (this.screen) {
      case 'menu': return menu(this.menu.pages[this.menu.pg]);
      case 'confirm': return menu([`Reset ${this.confirm.what}?`, '[=]   :Yes', '[AC]  :Cancel']);
      case 'msg': return menu([`Reset ${this.confirm.what}`, '', 'Press [AC] key']);
      case 'cont': return menu(['Continue:[=]', '', `${this.cq.solve}=`, plainText(this.num(this.sol.x))]);
      case 'contrast': return menu(['CONTRAST', '', 'LIGHT       DARK', ' [◂]         [▸]']);
      case 'code': return menu([this.code.title, 'Number 01~40?', '', `            [${this.code.buf.padEnd(2, '_')}]`]);
      case 'cellerr': return error(this.err.kind);
      case 'prompt': {
        const q = this.cq, name = q.vars[q.i];
        const label = q.solve && name === q.solve ? `Solve for ${name}` : name + '?';
        const cur = q.table ? { re: this.range[q.i], im: 0 } : this.vars[name];
        const value = cur.im ? this.resultLines({ ...cur, ex: null, view: 'dec', polar: this.set.polar }) : [this.num(cur.re)];
        return V('calc', { input: chars(label), lines: this.pe.empty() ? value : [], entry: this.pe.empty() ? null : this.pe, math: false });
      }
      case 'solved': return V('solved', { input: this.cleanRoot(), name: this.cq.solve, x: this.num(this.sol.x), lr: this.num(this.sol.lr) });
      case 'func': return V('calc', { prefix: chars('f(X)='), input: this.tf.root, ed: this.tf, lines: [], math: this.math });
      case 'roots': { const r = this.roots[this.ri]; return V('calc', { input: chars(r.name), lines: this.resultLines(r), math: this.math }); }
      case 'grid': {
        const g = this.grid, I = this.gridInfo();
        const cells = [];
        for (let r = g.top; r < Math.min(g.top + 3, I.nr); r++) {
          const row = [];
          for (let c = g.lead; c < Math.min(g.lead + 3, I.nc); c++) { const v = I.get(r, c); row.push(v === null || v === undefined ? '' : this.cell(v)); }
          cells.push(row);
        }
        const v = I.get(g.r, g.c);
        return V('grid', { title: I.title, heads: I.heads && I.heads.slice(g.lead, g.lead + 3), cells, top: g.top, r: g.r - g.top, c: g.c - g.lead,
          numbers: I.numbers, bars: I.bars, brackets: I.brackets, leftEdge: g.lead === 0, rightEdge: g.lead + 3 >= I.nc,
          ed: g.ed, value: v === null || v === undefined ? [] : this.num(v) });
      }
      case 'table': {
        const g = this.grid, rows = this.table.slice(g.top, g.top + 3), v = this.table[g.r][g.c];
        return V('grid', { heads: ['X', 'F(X)'], cells: rows.map(r => r.map(x => (x === null ? 'ERROR' : this.cell(x)))), top: g.top, r: g.r - g.top, c: g.c,
          numbers: true, bars: true, value: v === null ? chars('ERROR') : this.num(v) });
      }
    }
    if (this.phase === 'error') return error(this.err.kind);
    const result = this.phase === 'result' && this.res;
    if (this.mode === 'BASE' && !result) {
      return V('calc', { input: this.ed.root, ed: this.ed, lines: this.resultLines({ base: true, re: this.ed.empty() ? 0 : this.ans.re }).slice(0, this.ed.empty() ? 2 : 1), math: false });
    }
    return V('calc', { input: result && this.stmt ? this.stmt : this.ed.root, ed: result ? null : this.ed, math: this.math, scroll: this.scroll || 0,
      lines: result ? this.resultLines(this.res) : !this.math && this.ed.empty() ? [chars('0')] : [] });
  }
  cell(v) { const s = fmtCell(v); return this.set.comma ? s.replace('.', ',') : s; }
}

const numLit = v => (v < 0 ? `(${String(v).replace('e+', 'e')})` : String(v).replace('e+', 'e'));
export { fits };
