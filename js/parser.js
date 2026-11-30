// Parser: editor slots -> AST, following the manual's 13 priority levels.
// Every AST node carries `at` = {s, i}, the cursor position just after it,
// so that errors can be shown where they happened.

export class CalcError extends Error {
  constructor(kind, at) { super(kind); this.kind = kind; this.at = at; }
}

export const FN1 = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh',
  'ln', 'sqrt', 'cbrt', 'pow10', 'epow', 'abs', 'rnd', 'not', 'neg', 'conjg', 'arg', 'det', 'trn', 'np', 'nq', 'nr']);
const FNM = { log: [1, 2], pol: [2, 2], rec: [2, 2], ranint: [2, 2], integ: [3, 4], diff: [2, 3], sum: [3, 3] };
const LOGIC = new Set(['or', 'xor', 'xnor']);
const POST = new Set(['²', '³', '⁻', '!', '%', 'ᵈ', 'ʳ', 'ᵍ', 'tv']);
const EST = new Set(['xh', 'yh', 'x1h', 'x2h']);
const ATOMS = /^([A-FMXY]|π|ℯ|@|ı|ran|cst\d+|st_\w+|mat(a|b|c|ans)|vct(a|b|c|ans))$/;

function lex(slot, base) {
  const T = [];
  let i = 0;
  const n = slot.length;
  const isC = (j, re) => j < n && slot[j].k === 'c' && re.test(slot[j].s);
  while (i < n) {
    const nd = slot[i];
    if (nd.k !== 'c') { i++; T.push({ t: 'tpl', k: nd.k, slots: nd.slots, at: { s: slot, i } }); continue; }
    if (nd.s === '') { i++; continue; } // display-only marks
    if (base) {
      if (/^([0-9]|[Ⓐ-Ⓕ])$/.test(nd.s)) {
        let w = '';
        while (isC(i, /^([0-9]|[Ⓐ-Ⓕ])$/)) { const c = slot[i].s; w += c < 'Ⓐ' ? c : 'ABCDEF'['ⒶⒷⒸⒹⒺⒻ'.indexOf(c)]; i++; }
        T.push({ t: 'num', raw: w, at: { s: slot, i } });
        continue;
      }
      if (/^[.ᴇ]$/.test(nd.s)) throw new CalcError('Syntax', { s: slot, i: i + 1 });
    } else if (/^[0-9.ᴇ]$/.test(nd.s)) {
      let m = '';
      while (isC(i, /^[0-9.]$/)) m += slot[i++].s;
      if ((m.match(/\./g) || []).length > 1) throw new CalcError('Syntax', { s: slot, i });
      let exp = '';
      if (isC(i, /^ᴇ$/)) {
        i++;
        while (isC(i, /^[~\-+]$/)) { if (slot[i].s !== '+') exp = exp ? '' : '-'; i++; }
        let dg = '';
        while (isC(i, /^[0-9]$/)) dg += slot[i++].s;
        if (!dg || dg.length > 2) throw new CalcError('Syntax', { s: slot, i });
        exp += dg;
      }
      if (m === '.') m = '0';
      const str = (m || '1') + (exp ? 'e' + exp : '');
      T.push({ t: 'num', v: parseFloat(str), str, dot: m.includes('.') || !!exp, at: { s: slot, i } });
      continue;
    }
    i++;
    const at = { s: slot, i }, s = nd.s;
    if (s.length > 1 && s.endsWith('(')) T.push({ t: 'fn', v: s.slice(0, -1), at });
    else if (ATOMS.test(s)) T.push({ t: 'atom', v: s, at });
    else T.push({ t: 'op', v: s, at });
  }
  return T;
}

// Splits a top-level slot at ':' into statements (arrays of nodes).
export function statements(root) {
  const out = [[]];
  root.forEach((n, i) => {
    if (n.k === 'c' && n.s === ':') out.push([]);
    else { const st = out[out.length - 1]; if (!st.length) st.from = i; st.push(n); }
  });
  return out;
}

export function parse(slot, opt = {}) {
  const base = opt.base || 0;
  const info = opt.info || { frac: false, dot: false, vars: [], calculus: false };
  const T = lex(slot, base);
  let p = 0;
  const endAt = { s: slot, i: slot.length };
  const here = () => (p > 0 ? T[p - 1].at : { s: slot, i: 0 });
  const fail = (kind = 'Syntax') => { throw new CalcError(kind, T[p] ? T[p].at : endAt); };
  const is = v => T[p] && T[p].t === 'op' && T[p].v === v;
  const eat = v => { if (is(v)) { p++; return true; } return false; };
  const N = (k, o) => ({ k, at: here(), ...o });
  const sub = s => { if (!s.length) throw new CalcError('Syntax', { s, i: 0 }); return parse(s, { ...opt, info }).ast; };
  // what may follow a value with the × sign left out
  const implicit = t => t && (t.t === 'fn' || t.t === 'atom' || (t.t === 'op' && t.v === '(') || (t.t === 'tpl' && t.k !== 'pow'));

  function or() {
    let l = and();
    while (T[p] && T[p].t === 'op' && LOGIC.has(T[p].v)) { const op = T[p++].v; const r = and(); l = N('logic', { op, a: l, b: r }); }
    return l;
  }
  function and() {
    let l = add();
    while (eat('and')) { const r = add(); l = N('logic', { op: 'and', a: l, b: r }); }
    return l;
  }
  function add() {
    let l = mul();
    for (;;) {
      if (eat('+')) { const r = mul(); l = N('add', { a: l, b: r }); }
      else if (eat('-')) { const r = mul(); l = N('sub', { a: l, b: r }); }
      else return l;
    }
  }
  function mul() {
    let l = dot();
    for (;;) {
      if (eat('*')) { const r = dot(); l = N('mul', { a: l, b: r }); }
      else if (eat('/')) { const r = dot(); l = N('div', { a: l, b: r }); }
      else return l;
    }
  }
  function dot() {
    let l = perm();
    while (eat('•')) { const r = perm(); l = N('dot', { a: l, b: r }); }
    return l;
  }
  function perm() {
    let l = impl();
    for (;;) {
      if (eat('ℙ')) { const r = impl(); l = N('npr', { a: l, b: r }); }
      else if (eat('ℂ')) { const r = impl(); l = N('ncr', { a: l, b: r }); }
      else if (eat('∠')) { const r = impl(); l = N('polar', { a: l, b: r }); }
      else return l;
    }
  }
  function impl() {
    let l = conv();
    while (implicit(T[p])) { const r = conv(); l = N('mul', { a: l, b: r, implied: true }); }
    return l;
  }
  function conv() {
    let l = neg();
    while (T[p] && T[p].t === 'op') {
      const v = T[p].v;
      if (/^cv\d\d$/.test(v)) { p++; info.dot = true; l = N('conv', { n: +v.slice(2), a: l }); }
      else if (EST.has(v)) { p++; info.dot = true; l = N('est', { f: v, a: l }); }
      else break;
    }
    return l;
  }
  function neg() {
    if (eat('~') || eat('-')) { const a = neg(); return N('neg', { a }); }
    if (eat('+')) return neg();
    if (base && T[p] && T[p].t === 'op' && /^b[dhbo]$/.test(T[p].v)) {
      const b = { bd: 10, bh: 16, bb: 2, bo: 8 }[T[p++].v];
      if (!T[p] || T[p].t !== 'num') fail();
      return number(b);
    }
    return frac();
  }
  function frac() {
    let l = pow();
    if (!is('┘')) return l;
    info.frac = true;
    p++;
    const b = pow();
    if (eat('┘')) { const c = pow(); return N('mixed', { w: l, a: b, b: c }); }
    return N('div', { a: l, b, frac: true });
  }
  function pow() {
    let l = prim();
    for (;;) {
      const t = T[p];
      if (!t) return l;
      if (t.t === 'op' && POST.has(t.v)) { p++; l = N('post', { op: t.v, a: l }); }
      else if (t.t === 'tpl' && t.k === 'pow') { p++; l = N('pow', { a: l, b: sub(t.slots[0]) }); }
      else if (t.t === 'fn' && t.v === '^') { p++; const b = or(); close(); l = N('pow', { a: l, b }); }
      else if (t.t === 'fn' && t.v === 'ⁿ√') { p++; const b = or(); close(); l = N('root', { a: l, b }); }
      else return l;
    }
  }
  // ')' may be left out only at the very end
  function close() { if (!eat(')') && p < T.length) fail(); }

  function number(b) {
    const t = T[p++];
    if (b) {
      for (const c of t.raw) if (parseInt(c, 16) >= b) throw new CalcError('Syntax', t.at);
      return N('num', { v: baseValue(t.raw, b, t.at) });
    }
    if (t.dot) info.dot = true;
    if (!is('°')) return N('num', { v: t.v, str: t.str });
    const parts = [N('num', { v: t.v, str: t.str })];
    p++;
    while (parts.length < 3 && T[p] && T[p].t === 'num') {
      const m = T[p++];
      parts.push(N('num', { v: m.v, str: m.str }));
      if (!eat('°')) fail();
    }
    info.dms = true;
    while (parts.length < 3) parts.push(N('num', { v: 0, str: '0' }));
    return N('dms', { parts });
  }
  function prim() {
    const t = T[p];
    if (!t) fail();
    if (t.t === 'num') return number(base);
    if (t.t === 'op') {
      if (eat('(')) { const a = or(); close(); return N('paren', { a }); }
      fail();
    }
    if (t.t === 'atom') {
      p++;
      if (/^[A-FMXY]$/.test(t.v)) { if (!info.vars.includes(t.v)) info.vars.push(t.v); return N('var', { v: t.v }); }
      if (t.v === '@') return N('ans');
      if (t.v === 'π' || t.v === 'ℯ') return N('const', { v: t.v });
      if (t.v === 'ı') return N('i');
      if (t.v === 'ran') return N('ran');
      if (t.v.startsWith('cst')) { info.dot = true; return N('sci', { n: +t.v.slice(3) }); }
      if (t.v.startsWith('st_')) { info.dot = true; return N('stat', { v: t.v.slice(3) }); }
      return N('mat', { v: t.v });
    }
    if (t.t === 'tpl') {
      p++;
      const S = t.slots;
      switch (t.k) {
        case 'frac': info.frac = true; return N('div', { a: sub(S[0]), b: sub(S[1]), frac: true });
        case 'mixed': info.frac = true; return N('mixed', { w: sub(S[0]), a: sub(S[1]), b: sub(S[2]) });
        case 'root': return N('root', { a: sub(S[0]), b: sub(S[1]) });
        case 'logab': return N('logab', { a: sub(S[0]), b: sub(S[1]) });
        case 'integ': case 'diff': case 'sum': return calculus(t.k, S.map(sub), t.at);
        case 'pow': throw new CalcError('Syntax', t.at);
        default: return N('fn', { f: t.k, a: sub(S[0]) });
      }
    }
    // function with parentheses
    p++;
    if (FN1.has(t.v)) { const a = or(); close(); return N('fn', { f: t.v, a }); }
    const lim = FNM[t.v];
    if (!lim) throw new CalcError('Syntax', t.at);
    const args = [or()];
    while (eat(',')) args.push(or());
    close();
    if (args.length < lim[0] || args.length > lim[1]) throw new CalcError('Syntax', here());
    switch (t.v) {
      case 'log': return args.length === 1 ? N('fn', { f: 'log', a: args[0] }) : N('logab', { a: args[0], b: args[1] });
      case 'pol': case 'rec': info.pair = true; return N(t.v, { a: args[0], b: args[1] });
      case 'ranint': return N('ranint', { a: args[0], b: args[1] });
      default: return calculus(t.v, args, here());
    }
  }
  function calculus(k, args, at) {
    const bad = args.some(a => some(a, n => ['integ', 'diff', 'sum', 'pol', 'rec'].includes(n.k)));
    if (bad) throw new CalcError('Syntax', at);
    info.calculus = true;
    return { k, args, at };
  }

  if (!T.length) fail();
  const ast = or();
  if (p < T.length) fail();
  return { ast, info };
}

export function kids(n) {
  const r = [];
  for (const k of ['w', 'a', 'b']) if (n[k] && n[k].k) r.push(n[k]);
  if (n.args) r.push(...n.args);
  if (n.parts) r.push(...n.parts);
  return r;
}
export function some(n, f) { return f(n) || kids(n).some(k => some(k, f)); }

function baseValue(raw, b, at) {
  const v = parseInt(raw, b);
  if (b === 10) { if (v > 2147483647) throw new CalcError('Math', at); return v; }
  if (b === 2) { if (v > 0xFFFF) throw new CalcError('Math', at); return v > 0x7FFF ? v - 0x10000 : v; }
  if (v > 0xFFFFFFFF) throw new CalcError('Math', at);
  return v | 0;
}

// Does the result of this expression read as degrees-minutes-seconds?
export function isDms(n) {
  switch (n.k) {
    case 'dms': return true;
    case 'paren': case 'neg': return isDms(n.a);
    case 'add': case 'sub': return isDms(n.a) && isDms(n.b);
    case 'mul': return isDms(n.a) !== isDms(n.b);
    case 'div': return isDms(n.a) && !isDms(n.b);
    default: return false;
  }
}
