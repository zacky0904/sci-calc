// Expression editor. An expression is a tree: a slot (array of nodes) holds
// characters {k:'c',s,d} and templates {k,slots}. `s` is the token the parser
// reads, `d` is what the LCD shows ({^..} raised, {_..} lowered).

export const TSLOTS = { frac: 2, mixed: 3, sqrt: 1, cbrt: 1, root: 2, pow: 1, pow10: 1, epow: 1, logab: 2, abs: 1, integ: 3, diff: 2, sum: 3 };
const BYTES = { mixed: 13, frac: 9, integ: 8, sum: 8, diff: 6, logab: 6, root: 4, cbrt: 4, sqrt: 4, pow: 4, pow10: 4, epow: 4, abs: 4 };
// Templates that can take an existing value as their argument (SHIFT INS).
// The number is the slot that receives it.
const WRAP = { frac: 0, mixed: 0, integ: 0, logab: 1, diff: 0, sum: 0, root: 1, pow10: 0, epow: 0, sqrt: 0, pow: 0, cbrt: 0, abs: 0 };
const POSTFIX = ['²', '³', '⁻', '!', '%', '°', 'ᵈ', 'ʳ', 'ᵍ'];
export const NO_REPEAT = ['²', '³', '⁻'];

const mkSlot = parent => { const a = []; a.parent = parent; return a; };
const mkT = k => { const n = { k, slots: [] }; for (let i = 0; i < TSLOTS[k]; i++) n.slots.push(mkSlot(n)); return n; };
function cloneSlot(s, parent) {
  const c = mkSlot(parent);
  for (const n of s) {
    let m;
    if (n.k === 'c') m = { k: 'c', s: n.s, d: n.d };
    else { m = { k: n.k, slots: [] }; m.slots = n.slots.map(x => cloneSlot(x, m)); }
    m.in = c; c.push(m);
  }
  return c;
}
const isDigit = n => n.k === 'c' && /^([0-9.ᴇ]|[Ⓐ-Ⓕ])$/.test(n.s);
const opens = n => n.k === 'c' && n.s.endsWith('(');
export const slotBytes = s => s.reduce((t, n) => t + (n.k === 'c' ? 1 : BYTES[n.k] + n.slots.reduce((u, x) => u + slotBytes(x), 0)), 0);

export class Editor {
  constructor() { this.clear(); this.over = false; }
  clear() { this.root = mkSlot(null); this.cur = { s: this.root, i: 0 }; this.ins = false; }
  empty() { return this.root.length === 0; }
  load(root) { this.root = cloneSlot(root, null); this.end(); }
  snapshot() { return cloneSlot(this.root, null); }
  home() { this.cur = { s: this.root, i: 0 }; }
  end() { this.cur = { s: this.root, i: this.root.length }; }
  bytes() { return slotBytes(this.root); }
  depth() { let d = 0, s = this.cur.s; while (s.parent) { d++; s = s.parent.in; } return d; }
  prev() { return this.cur.s[this.cur.i - 1]; }

  ch(s, d) {
    if (this.bytes() >= 99) return false;
    const { s: slot, i } = this.cur, p = slot[i - 1];
    // x², x³, x⁻¹ and powers cannot follow one another.
    if (NO_REPEAT.includes(s) && p && ((p.k === 'c' && NO_REPEAT.includes(p.s)) || p.k === 'pow')) return false;
    const n = { k: 'c', s, d: d ?? s, in: slot };
    if (this.over && i < slot.length) slot[i] = n; else slot.splice(i, 0, n);
    this.cur.i++; this.ins = false;
    return true;
  }

  tpl(k) {
    if (this.bytes() + BYTES[k] > 99 || this.depth() >= 8) return false;
    const { s, i } = this.cur, p = s[i - 1];
    if (k === 'pow' && p && ((p.k === 'c' && NO_REPEAT.includes(p.s)) || p.k === 'pow')) return false;
    const n = mkT(k); n.in = s;
    if (this.ins && WRAP[k] !== undefined) {
      const len = this.rightOperand(s, i), tgt = n.slots[WRAP[k]];
      for (const m of s.splice(i, len)) { m.in = tgt; tgt.push(m); }
      s.splice(i, 0, n); this.ins = false;
      const at = k === 'root' || k === 'logab' ? n.slots[0] : k === 'frac' && tgt.length ? n.slots[1] : tgt;
      this.cur = { s: at, i: 0 };
      return true;
    }
    this.ins = false;
    if (k === 'frac') {
      // 2 [frac] puts the 2 in the numerator and moves to the denominator.
      const len = this.leftOperand(s, i);
      if (len) {
        for (const m of s.splice(i - len, len)) { m.in = n.slots[0]; n.slots[0].push(m); }
        s.splice(i - len, 0, n); this.cur = { s: n.slots[1], i: 0 };
        return true;
      }
    }
    s.splice(i, 0, n); this.cur = { s: n.slots[0], i: 0 };
    return true;
  }
  leftOperand(s, i) {
    let j = i;
    while (j > 0 && ((s[j - 1].k === 'c' && POSTFIX.includes(s[j - 1].s)) || s[j - 1].k === 'pow')) j--;
    if (j === 0) return 0;
    const n = s[j - 1];
    if (isDigit(n)) { while (j > 0 && isDigit(s[j - 1])) j--; return i - j; }
    if (n.k === 'c' && n.s === ')') {
      let d = 0;
      while (j > 0) { j--; if (s[j].k === 'c' && s[j].s === ')') d++; if (opens(s[j]) && --d === 0) return i - j; }
      return 0;
    }
    if (n.k !== 'c') return i - j + 1;
    return /^([A-FMXY]|π|ℯ|@|ı|cst\d+|mat\w+|vct\w+)$/.test(n.s) ? i - j + 1 : 0;
  }
  rightOperand(s, i) {
    if (i >= s.length) return 0;
    if (opens(s[i])) {
      let d = 0, j = i;
      for (; j < s.length; j++) { if (opens(s[j])) d++; else if (s[j].k === 'c' && s[j].s === ')' && --d === 0) return j - i + 1; }
      return j - i;
    }
    if (isDigit(s[i])) { let j = i; while (j < s.length && isDigit(s[j])) j++; return j - i; }
    return 1;
  }

  left() {
    const { s, i } = this.cur;
    if (i > 0) {
      const n = s[i - 1];
      if (n.k !== 'c') { const l = n.slots[n.slots.length - 1]; this.cur = { s: l, i: l.length }; } else this.cur = { s, i: i - 1 };
      return;
    }
    const node = s.parent;
    if (!node) return this.end();
    const x = node.slots.indexOf(s);
    if (x > 0) { const ps = node.slots[x - 1]; this.cur = { s: ps, i: ps.length }; } else this.cur = { s: node.in, i: node.in.indexOf(node) };
  }
  right() {
    const { s, i } = this.cur;
    if (i < s.length) { const n = s[i]; this.cur = n.k !== 'c' ? { s: n.slots[0], i: 0 } : { s, i: i + 1 }; return; }
    const node = s.parent;
    if (!node) return this.home();
    const x = node.slots.indexOf(s);
    this.cur = x < node.slots.length - 1 ? { s: node.slots[x + 1], i: 0 } : { s: node.in, i: node.in.indexOf(node) + 1 };
  }
  vert(dir) {
    let s = this.cur.s;
    while (s.parent) {
      const node = s.parent, x = node.slots.indexOf(s); let to = -1;
      if (node.k === 'frac') to = dir < 0 ? (x === 1 ? 0 : -1) : (x === 0 ? 1 : -1);
      if (node.k === 'mixed') to = dir < 0 ? (x === 2 ? 1 : -1) : (x === 1 ? 2 : -1);
      if (node.k === 'integ' || node.k === 'sum') {
        // slots: 0 = f(x), 1 = lower limit, 2 = upper limit
        to = dir < 0 ? (x === 2 ? -1 : 2) : (x === 1 ? -1 : 1);
        if (to >= 0 && x === 0) { const t = node.slots[to]; this.cur = { s: t, i: t.length }; return true; }
      }
      if (to >= 0) { const t = node.slots[to]; this.cur = { s: t, i: Math.min(this.cur.i, t.length) }; return true; }
      s = node.in;
    }
    return false;
  }
  del() {
    const { s, i } = this.cur;
    this.ins = false;
    if (this.over && i < s.length) { s.splice(i, 1); return; }
    if (i > 0) {
      const n = s[i - 1];
      if (n.k === 'c' || n.slots.every(x => !x.length)) { s.splice(i - 1, 1); this.cur.i--; } else { const l = n.slots[n.slots.length - 1]; this.cur = { s: l, i: l.length }; }
      return;
    }
    const node = s.parent;
    if (!node) return;
    if (node.slots.indexOf(s) === 0 || node.slots.every(x => !x.length)) {
      const ps = node.in, j = ps.indexOf(node), keep = [];
      for (const sl of node.slots) for (const m of sl) { m.in = ps; keep.push(m); }
      ps.splice(j, 1, ...keep); this.cur = { s: ps, i: j };
    } else this.left();
  }
}
