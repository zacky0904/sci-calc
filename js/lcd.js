// The 96 × 31 dot-matrix screen: fonts, formula layout and drawing.
export const W = 96, H = 31;

// ---- fonts ----
// 5×7 glyphs as five column bytes (bit 0 = top row).
const F7 = {};
const ascii = `0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0005030000 001C224100 0041221C00 2A1C7F1C2A 08083E0808 0050300000 0808080808 0060600000 2010080402
3E4141413E 00427F4000 4261514946 2241494936 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0000360000 0056360000 0814224100 1414141414 0041221408 0201510906
324979413E 7E1111117E 7F49494936 3E41414122 7F4141221C 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E
7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543 007F414100 0204081020 0041417F00 0402010204 4040404040
0001020400 2054545478 7F48444438 3844444420 384444487F 3854545418 087E090102 0C5252523E 7F08040478 00447D4000 2040443D00 7F10284400 00417F4000 7C04180478 7C08040478 3844444438
7C14141408 081414187C 7C08040408 4854545420 043F444020 3C4040207C 1C2040201C 3C4030403C 4428102844 0C5050503C 4464544C44`.split(/\s+/);
ascii.forEach((h, i) => { F7[String.fromCharCode(32 + i)] = h.match(/../g).map(x => parseInt(x, 16)); });
const art = (ch, rows) => {
  const r = rows.split('/');
  F7[ch] = Array.from({ length: Math.max(...r.map(x => x.length)) }, (_, c) => r.reduce((b, row, y) => b | (row[c] === '#' ? 1 << y : 0), 0));
};
art('×', '...../#...#/.#.#./..#../.#.#./#...#/.....');
art('÷', '..#../...../...../#####/...../...../..#..');
art('-', '...../...../...../#####/...../...../.....');
art('π', '...../...../#####/.#.#./.#.#./.#.#./.#..#');
art('θ', '.###./#...#/#...#/#####/#...#/#...#/.###.');
art('∠', '...../...#./..#../..#../.#.../.#.../#####');
art('▸', '#..../##.../###../####./###../##.../#....');
art('◂', '....#/...##/..###/.####/..###/...##/....#');
art('▷', '#..../##.../#.#../#..#./#.#../##.../#....');
art('◁', '....#/...##/..#.#/.#..#/..#.#/...##/....#');
art('→', '...../..#../...#./#####/...#./..#../.....');
art('°', '.##../#..#./#..#./.##../...../...../.....');
art('•', '...../...../.###./.###./.###./...../.....');
art('√', '..###/..#../..#../..#../#.#../.##../..#..');
art('∫', '...#./..#.#/..#../..#../..#../#.#../.#...');
art('Σ', '#####/#..../.#.../..#../.#.../#..../#####');
art('┘', '....#/....#/....#/....#/....#/....#/#####');
art('σ', '...../...../.####/#..#./#..#./#..#./.##..');
art('μ', '...../...../#..#./#..#./#..#./###.#/#....');
art('λ', '##.../..#../..#../..#../.#.#./#...#/#...#');
art('α', '...../...../.##.#/#..#./#..#./#..#./.##.#');
art('ε', '...../...../.###./#..../.##../#..../.###.');
art('γ', '...../...../#...#/.#.#./..#../..#../..#..');
art('Φ', '..#../.###./#.#.#/#.#.#/#.#.#/.###./..#..');
art('ħ', '.#.../####./.#.../.###./.#..#/.#..#/.#..#');
art('∞', '...../...../.#.#./#.#.#/#.#.#/.#.#./.....');
art('x̄', '#####/...../#...#/.#.#./..#../.#.#./#...#');
art('ȳ', '#####/...../#...#/#...#/.####/....#/.###.');
art('x̂', '..#../.#.#./...../#...#/.#.#./.#.#./#...#');
art('ŷ', '..#../.#.#./#...#/#...#/.####/....#/.###.');
art('ᴇ', '........./........./#.#....../.#......./#.#.#.###/....#.#.#/....#.###');
art('~', '...../...../.#.../#.#.#/...#./...../.....');
art('|', '..#../..#../..#../..#../..#../..#../..#..');
art('Ⓒ', '...../...../...../...../...../...../.....');

// 3×5 glyphs for exponents, subscripts and table cells.
const F5 = {};
const tiny = '0###/#.#/#.#/#.#/###|1.#./##./.#./.#./###|2###/..#/###/#../###|3###/..#/###/..#/###|4#.#/#.#/###/..#/..#|5###/#../###/..#/###|6###/#../###/#.#/###|7###/..#/..#/..#/..#|8###/#.#/###/#.#/###|9###/#.#/###/..#/###|-.../.../###/.../...|+.../.#./###/.#./...|..../.../.../.../.#.|,.../.../.../.#./#..|A.#./#.#/###/#.#/#.#|B##./#.#/##./#.#/##.|C.##/#../#../#../.##|D##./#.#/#.#/#.#/##.|E###/#../##./#../###|F###/#../##./#../#..|O###/#.#/#.#/#.#/###|Q###/#.#/#.#/###/..#|R##./#.#/##./#.#/#.#|X#.#/#.#/.#./#.#/#.#|Y#.#/#.#/.#./.#./.#.|N#.#/###/###/#.#/#.#|(.#./#../#../#../.#.|).#./..#/..#/..#/.#.|a.../##./.##/#.#/###|b#../##./#.#/#.#/##.|c.../.##/#../#../.##|d..#/.##/#.#/#.#/.##|e.../###/###/#../.##|g.../###/#.#/###/.##|n.../##./#.#/#.#/#.#|p.../##./#.#/##./#..|r.../.##/#../#../#..|s.../.##/##./.##/##.|x.../#.#/.#./#.#/...|m.../###/###/#.#/#.#|μ.../#.#/#.#/##./#..|∞.../###/#.#/###/...|ᴇ.../###/##./#../###|=.../###/.../###/...| .../.../.../.../...';
for (const g of tiny.split('|')) F5[[...g][0]] = g.slice(1).split('/');

// Large 5×9 characters are the 5×7 ones with two rows repeated; signs keep
// their shape and are centred instead.
const KEEP = new Set('+-×÷=.,:;°•▸◂→∠πᴇ^∞√┘');
const LOW = new Set('gpqyj');
function rows9(ch, g) {
  const at = y => g.map(c => (c >> y) & 1);
  const blank = g.map(() => 0);
  if (ch === '°') return [0, 1, 2, 3, 4, 5, 6].map(at).concat([blank, blank]);
  if ('.,'.includes(ch)) return [blank, blank, ...[0, 1, 2, 3, 4, 5, 6].map(at)];
  if (KEEP.has(ch)) return [blank, ...[0, 1, 2, 3, 4, 5, 6].map(at), blank];
  return (LOW.has(ch) ? [0, 1, 2, 3, 4, 4, 5, 5, 6] : [0, 1, 1, 2, 3, 4, 5, 5, 6]).map(at);
}

// ---- layout boxes: w, a (rows above the axis), b (rows below), draw(p,x,y) ----
// y is the axis row.
const glyph = (ch, size) => {
  if (size === 5) {
    const g = F5[ch] || F5[ch.toUpperCase()];
    if (!g) return glyph(ch, 7);
    return { w: 4, a: 2, b: 2, draw: (p, x, y) => g.forEach((r, j) => [...r].forEach((c, i) => c === '#' && p(x + i, y - 2 + j))) };
  }
  const g = F7[ch] || F7['?'];
  if (size === 7) return { w: g.length + 1, a: 3, b: 3, draw: (p, x, y) => g.forEach((c, i) => { for (let j = 0; j < 7; j++) if ((c >> j) & 1) p(x + i, y - 3 + j); }) };
  const r = rows9(ch, g);
  return { w: g.length + 1, a: 4, b: 4, draw: (p, x, y) => r.forEach((row, j) => row.forEach((on, i) => on && p(x + i, y - 4 + j))) };
};
const split = s => {
  const out = [];
  for (const m of s.matchAll(/\{([\^_])([^}]*)\}|(x̄|x̂|.)/gu)) out.push(m[1] ? [m[1], m[2]] : ['', m[3]]);
  return out;
};
function row(list) {
  const w = list.reduce((t, b) => t + b.w, 0);
  return { w, a: Math.max(0, ...list.map(b => b.a)), b: Math.max(0, ...list.map(b => b.b)), draw: (p, x, y) => { for (const b of list) { b.draw(p, x, y); x += b.w; } } };
}
const shiftBox = (b, up) => ({ w: b.w, a: b.a + up, b: Math.max(0, b.b - up), draw: (p, x, y) => b.draw(p, x, y - up) });
function text(s, size) {
  return row(split(s).map(([t, v]) => {
    if (!t) return glyph(v, size);
    const small = row([...v].map(c => glyph(c, 5)));
    return shiftBox(small, t === '^' ? (size === 9 ? 3 : 2) : (size === 9 ? -3 : -2));
  }));
}
const line = (p, x0, y0, x1, y1) => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) p(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n));
};

// cur: {s, i, w, over} (see cursorOf); mark(x, y, h) receives the cursor position while drawing
function slotBox(s, size, cur, mark) {
  if (!s.length && s.parent && s.parent.slots) {
    const h = size === 9 ? 3 : size === 7 ? 3 : 2, w = size === 5 ? 3 : 5;
    return { w: w + 1, a: h, b: h, draw: (p, x, y) => {
      if (cur && cur.s === s) { mark(x + 1, y, h); return; }
      for (let i = 0; i < w; i++) { p(x + i, y - h); p(x + i, y + h); }
      for (let j = -h; j <= h; j++) { p(x, y + j); p(x + w - 1, y + j); }
    } };
  }
  const half = size === 9 ? 4 : size === 7 ? 3 : 2, list = [];
  let prev = null;
  for (let i = 0; i <= s.length; i++) {
    if (cur && cur.s === s && cur.i === i) {
      // make room where the cursor would be hidden: at the end, at the left edge, before a template
      const room = i === s.length || (!cur.over && ((i === 0 && !s.parent) || s[i].k !== 'c'));
      list.push({ w: room ? Math.max(3, cur.w) : 0, a: half, b: half, draw: (p, x, y) => mark(room ? x : x - 1, y, half) });
    }
    if (i < s.length) { const b = nodeBox(s[i], size, cur, mark, prev); list.push(b); prev = b; }
  }
  if (!list.length) return { w: 0, a: half, b: half, draw: () => {} };
  return row(list);
}
function fraction(n, d) {
  const w = Math.max(n.w, d.w) + 1;
  return { w: w + 1, a: n.a + n.b + 2, b: d.a + d.b + 2, draw: (p, x, y) => {
    n.draw(p, x + 1 + Math.floor((w - n.w) / 2), y - 2 - n.b);
    line(p, x, y, x + w - 1, y);
    d.draw(p, x + 1 + Math.floor((w - d.w) / 2), y + 2 + d.a);
  } };
}
function radical(c, index) {
  const lead = index ? Math.max(0, index.w - 2) : 0;
  return { w: lead + 5 + c.w + 1, a: Math.max(c.a + 2, index ? index.a + index.b + 3 : 0), b: c.b, draw: (p, x, y) => {
    if (index) index.draw(p, x, y - 1 - index.b);
    x += lead;
    const top = y - c.a - 2, bot = y + c.b;
    p(x, bot - 2); line(p, x + 1, bot - 1, x + 1, bot); line(p, x + 2, bot - 1, x + 3, top + 1); line(p, x + 3, top, x + 4 + c.w, top);
    c.draw(p, x + 5, y);
  } };
}
function parens(c) {
  return { w: c.w + 6, a: c.a, b: c.b, draw: (p, x, y) => {
    const t = y - c.a, b = y + c.b, r = x + c.w + 3;
    line(p, x + 1, t + 2, x + 1, b - 2); p(x + 2, t + 1); p(x + 2, b - 1);
    c.draw(p, x + 4, y);
    line(p, r + 1, t + 2, r + 1, b - 2); p(r, t + 1); p(r, b - 1);
  } };
}
function nodeBox(n, size, cur, mark, prev) {
  if (n.k === 'c') return text(n.d, size);
  const small = size === 9 ? 7 : 5;
  const S = (i, z) => slotBox(n.slots[i], z, cur, mark);
  const raise = b => shiftBox(b, Math.max((prev ? prev.a : size === 9 ? 4 : 3) - 1, 2) + b.b - (b.a + b.b > 5 ? 1 : 0));
  switch (n.k) {
    case 'frac': return fraction(S(0, size === 9 ? 7 : size), S(1, size === 9 ? 7 : size));
    case 'mixed': return row([S(0, size), fraction(S(1, size === 9 ? 7 : size), S(2, size === 9 ? 7 : size))]);
    case 'sqrt': return radical(S(0, size));
    case 'cbrt': return radical(S(0, size), text('3', 5));
    case 'root': return radical(S(1, size), S(0, 5));
    case 'pow': return raise(S(0, small));
    case 'pow10': prev = text('10', size); return row([prev, raise(S(0, small))]);
    case 'epow': prev = text('e', size); return row([prev, raise(S(0, small))]);
    case 'logab': return row([text('log', size), shiftBox(S(0, 5), -3), parens(S(1, size))]);
    case 'abs': {
      const c = S(0, size);
      return { w: c.w + 6, a: c.a, b: c.b, draw: (p, x, y) => { line(p, x + 1, y - c.a, x + 1, y + c.b); c.draw(p, x + 3, y); line(p, x + c.w + 3, y - c.a, x + c.w + 3, y + c.b); } };
    }
    case 'integ': {
      const f = S(0, size), lo = S(1, small), hi = S(2, small), dx = text('dx', size);
      const lw = Math.max(lo.w, hi.w), hb = Math.max(3, f.a - 2), lt = Math.max(1, f.b - 3);
      const a = hb + hi.a + hi.b + 1, b = lt + lo.a + lo.b;
      return { w: 5 + lw + f.w + dx.w, a, b, draw: (p, x, y) => {
        p(x + 4, y - a + 1); p(x + 3, y - a); line(p, x + 2, y - a + 1, x + 2, y + b - 1); p(x + 1, y + b); p(x, y + b - 1);
        hi.draw(p, x + 5, y - a + hi.a); lo.draw(p, x + 5, y + b - lo.b);
        f.draw(p, x + 5 + lw, y); dx.draw(p, x + 5 + lw + f.w, y);
      } };
    }
    case 'diff': {
      const sub = row([text('x=', 5), S(1, 5)]), body = parens(S(0, size));
      const bar = { w: 2, a: body.a, b: body.b + 3, draw: (p, x, y) => line(p, x, y - body.a, x, y + body.b + 3) };
      return row([fraction(text('d', small), text('dx', small)), body, bar, shiftBox(sub, -(body.b + 1))]);
    }
    case 'sum': {
      const hi = S(2, 5), lo = row([text('x=', 5), S(1, 5)]), sg = glyph('Σ', 9), body = parens(S(0, size));
      const w = Math.max(hi.w, lo.w, sg.w);
      const s = { w: w + 1, a: 5 + hi.a + hi.b + 1, b: 5 + lo.a + lo.b + 1, draw: (p, x, y) => {
        hi.draw(p, x + Math.floor((w - hi.w) / 2), y - 6 - hi.b);
        sg.draw(p, x + Math.floor((w - sg.w) / 2), y);
        lo.draw(p, x + Math.floor((w - lo.w) / 2), y + 6 + lo.a);
      } };
      return row([s, body]);
    }
  }
  return text('?', size);
}

// ---- screens ----
// Draws a view into a Uint8Array of W × H dots. Returns layout facts
// ({wide, more, less}) the calculator and status line need.
export function draw(v, blink = true) {
  const px = new Uint8Array(W * H), info = { wide: 0, more: false, less: false };
  const clip = (x0, x1) => (x, y) => { if (x >= x0 && x <= x1 && y >= 0 && y < H && x >= 0 && x < W) px[y * W + x] = 1; };
  const p = clip(0, W - 1);
  const clear = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) px[y * W + x] = 0; };
  const invert = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) px[y * W + x] ^= 1; };
  const flip = (x, y) => invert(x, y, x, y);
  const right = (nodes, bottom, size = 9) => { const b = slotBox(nodes, size); b.draw(p, W + 1 - b.w, bottom - b.b); return b; };

  const entry = (ed, bottom, size = 9) => { // one-line editor, scrolled to keep the cursor visible
    const cur = cursorOf(ed);
    let at = null;
    const b = slotBox(ed.root, size, cur, (x, y, h) => { at = { x, y, h }; });
    b.draw(() => {}, 0, 0);
    b.draw(p, Math.min(b.w < W ? W - b.w : 0, W - cur.w - at.x), bottom - (size === 9 ? 4 : 3));
    if (blink) cursor(p, flip, at.x, at.y, at.h, ed);
  };

  switch (v.kind) {
    case 'off': return { px, info };
    case 'splash': logo(p); return { px, info };
    case 'menu': v.lines.forEach((l, i) => slotBox(l, 7).draw(p, 0, 3 + i * 8)); return { px, info };
    case 'solved': {
      const b = slotBox(v.input, 9), up = Math.min(b.a, 5);
      b.draw(p, 0, up);
      clear(0, 10, W, H);
      text(v.name + '=', 9).draw(p, 0, 15); right(v.x, 19);
      text('L-R=', 9).draw(p, 0, 26); right(v.lr, 30);
      return { px, info };
    }
    case 'grid': return grid(v);
  }

  // calculation screen
  const size = 9, ed = v.ed, cur = ed ? cursorOf(ed) : null;
  let at = null;
  const build = mark => {
    const b = slotBox(v.input, size, cur, mark);
    return v.prefix ? row([slotBox(v.prefix, size), b]) : b;
  };
  const probe = build((x, y, h) => { at = { x, y, h }; });
  probe.draw(() => {}, 0, probe.a);
  let ox = 0, oy = 0;
  if (at) {
    // keep the cursor on the screen and clear of ▷
    const end = at.x + cur.w, long = probe.w > W;
    if (end > (long ? W - 7 : W)) ox = Math.max(end - W, long ? Math.min(end - (W - 7), probe.w - W + 1) : 0);
    if (at.x < 0) ox = at.x;
    if (at.y + at.h > H - 1) oy = at.y + at.h - (H - 1);
    if (at.y - at.h - oy < 0) oy = at.y - at.h;
  }
  info.less = ox > 0; info.more = probe.w - ox > W;
  const lines = v.lines || [];
  build(() => {}).draw(p, -ox, probe.a - oy);
  if (at && blink) cursor(p, flip, at.x - ox, at.y - oy, at.h, ed);
  // ◁ ▷ on the input line: the expression goes on beyond the screen
  const ay = Math.max(4, Math.min(H - 5, at ? at.y - oy : probe.a - oy));
  if (info.less) { clear(0, ay - 4, 5, ay + 4); glyph('◁', 7).draw(p, 0, ay); }
  if (info.more) { clear(W - 6, ay - 4, W - 1, ay + 4); glyph('▷', 7).draw(p, W - 5, ay); }

  if (v.entry) { clear(0, 20, W, H); entry(v.entry, H - 1); return { px, info }; }
  let bottom = H - 1;
  for (let i = lines.length - 1; i >= 0; i--) {
    const b = slotBox(lines[i], 9), full = b.w - 1;
    if (full > W && v.math !== undefined && lines.length === 1) {
      info.wide = full - W + 6;
      const off = Math.min(v.scroll || 0, info.wide);
      clear(0, bottom - b.a - b.b - 1, W, bottom);
      b.draw(clip(0, W - 7), -off, bottom - b.b);
      if (off < info.wide) glyph('▸', 7).draw(p, W - 5, bottom - 4);
    } else {
      const x = W - full;
      clear(x - 2, bottom - b.a - b.b - 1, W, bottom);
      b.draw(p, x, bottom - b.b);
    }
    bottom -= b.a + b.b + 2;
  }
  return { px, info };

  function grid(g) {
    const n = g.heads ? g.heads.length : Math.max(...g.cells.map(r => r.length));
    const x0 = g.numbers ? 6 : g.title ? 14 : 4, cw = 26, top = g.heads ? 6 : 2;
    const tiny5 = s => text(s, 5);
    if (g.title) tiny5(g.title).draw(p, 0, 2);
    const left = x0 + 2, edge = left + n * cw;
    if (g.heads) g.heads.forEach((h, i) => { const b = tiny5(h); b.draw(p, left + i * cw + Math.floor((cw - b.w) / 2), 2); });
    const rows = g.cells.length, y1 = top + rows * 6 - 1;
    if (g.numbers) for (let r = 0; r < rows; r++) { const b = tiny5(String(g.top + r + 1)); b.draw(p, x0 - b.w + 1, top + 2 + r * 6); }
    g.cells.forEach((cells, r) => cells.forEach((s, c) => {
      const b = tiny5(s), xr = left + (c + 1) * cw - 2;
      b.draw(p, xr - b.w + 1, top + 2 + r * 6);
    }));
    if (g.bars) for (let i = 0; i <= n; i++) line(p, left + i * cw - 1, g.heads ? 0 : top, left + i * cw - 1, top + 17);
    if (g.brackets) {
      if (g.leftEdge !== false) { line(p, left - 1, top - 1, left - 1, y1); p(left, top - 1); p(left, y1); }
      if (g.rightEdge !== false) { line(p, Math.min(edge, W - 1), top - 1, Math.min(edge, W - 1), y1); p(Math.min(edge, W - 1) - 1, top - 1); p(Math.min(edge, W - 1) - 1, y1); }
    }
    const sx = left + g.c * cw + 1, sy = top + g.r * 6;
    invert(sx, sy - (sy > top ? 1 : 0), Math.min(sx + cw - 3, W - 3), sy + 5 - (g.r < rows - 1 ? 1 : 0));
    const vb = slotBox(g.ed ? g.ed.root : g.value, 7);
    clear(W - vb.w - 2, H - 7, W, H - 1);
    if (g.ed) { clear(0, H - 7, W, H - 1); entry(g.ed, H - 1, 7); } else vb.draw(p, W + 1 - vb.w, H - 4);
    return { px, info };
  }
}
// The Taiwan Tech Racing logo for power off: a slanted block and two lines of
// slanted text, in the proportions of the original.
function logo(p) {
  const x0 = 2, y0 = 4, rows = 22;
  for (let y = 0; y < rows; y++) {
    const s = Math.round((rows - 1 - y) * 4.6 / (rows - 1));
    for (let x = 0; x < 17; x++) p(x0 + s + x, y0 + y);
  }
  const write = (t, y) => {
    let x = x0 + 28;
    for (const ch of t) {
      if (ch === ' ') { x += 4; continue; }
      F7[ch].forEach((c, i) => { for (let j = 0; j < 7; j++) if ((c >> j) & 1) p(x + i + (j < 3 ? 1 : 0), y + j); });
      x += 6;
    }
  };
  write('TAIWAN TECH', y0);
  write('RACING', y0 + rows - 7);
  // ® after RACING, centred on that line
  ['..#####..', '.#.....#.', '#..##...#', '#..#.#..#', '#..##...#', '#..#.#..#', '#..#.#..#', '.#.....#.', '..#####..']
    .forEach((r, j) => [...r].forEach((c, i) => c === '#' && p(x0 + 69 + i, y0 + rows - 8 + j)));
}
// The cursor with its width in dots.
const cursorOf = ed => ({ ...ed.cur, over: ed.over, w: ed.over ? 6 : ed.ins ? 5 : ed.bytes() >= 89 ? 4 : 2 });
// The overwrite cursor inverts its dots, so it also shows on a lit character.
function cursor(p, flip, x, y, h, ed) {
  if (ed.over) { for (let i = 0; i < 5; i++) flip(x + 1 + i, y + h); return; }
  if (ed.bytes() >= 89) { for (let i = 0; i < 4; i++) for (let j = -h; j <= h; j++) p(x + i, y + j); return; }
  if (ed.ins) { for (let i = 0; i < 4; i++) for (let j = -i; j <= i; j++) p(x + 4 - i, y + j); return; }
  for (let j = -h; j <= h; j++) { p(x, y + j); p(x + 1, y + j); }
}
