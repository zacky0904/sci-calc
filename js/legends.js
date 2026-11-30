// Everything printed on and above the keys, drawn as SVG with coordinates
// measured on product photos (1 unit = 1 px of the 453 px wide body).
//   FACE[id]: printed on the key;       origin = centre of the key
//   OVER[id]: printed above the key;    origin = middle of the key's top edge
// Text widths are fixed with textLength, so the layout does not depend on
// which fonts a device has.

const text = (cls, x, y, size, s, w) =>
  `<text class="${cls}" x="${x}" y="${y}" font-size="${size}"${w ? ` textLength="${w}" lengthAdjust="spacingAndGlyphs"` : ''}>${s}</text>`;
const line = (cls, d, sw = 1.1) => `<path class="${cls} o" stroke-width="${sw}" d="${d}"/>`;
const solid = (cls, x, y, w, h) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
const open = (cls, x, y, w, h, sw = 1.1) => `<rect class="${cls} o" stroke-width="${sw}" x="${x + sw / 2}" y="${y + sw / 2}" width="${w - sw}" height="${h - sw}"/>`;
const dot = (cls, x, y, r) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`;
// a heavy comma: a round head with a tail; (x, y) is the centre of the head
const comma = (cls, x, y, r) => `<path class="${cls}" d="M${x + r} ${y}a${r} ${r} 0 1 0 ${-1.15 * r} ${0.98 * r}q${-0.1 * r} ${0.95 * r} ${-1.05 * r} ${1.5 * r}q${2.2 * r} ${-0.35 * r} ${2.2 * r} ${-2.48 * r}z"/>`;
// ⇔ between x0 and x1
const both = (cls, x0, x1, y, h, sw = 1) => {
  const t = h * 0.5, a = h * 0.8;
  return line(cls, `M${x0 + t} ${y - t / 2}H${x1 - t}M${x0 + t} ${y + t / 2}H${x1 - t}M${x0 + a} ${y - h / 2 - 0.6}L${x0} ${y}L${x0 + a} ${y + h / 2 + 0.6}M${x1 - a} ${y - h / 2 - 0.6}L${x1} ${y}L${x1 - a} ${y + h / 2 + 0.6}`, sw);
};
const arrow = line('y', 'M-13 -8.6H-6', 1.2) + '<path class="y" d="M-20 -8.6L-12.8 -11.4V-5.8Z"/>';
// brackets that run down to the key
const bracket = (cls, x0, x1, top, end = 1) => line(cls, `M${x0} 1V${top}h3.4M${x1} ${end}V${top}h-3.4`, 1.2);
const letter = s => bracket('b', 6.6, 25.6, -7.1, 3) + text('p', 16.1, -4.7, 12.4, s);

const Y = (x, s, w, size = 12.8, y = -4.6) => text('y', x, y, size, s, w);

export const OVER = {
  calc: Y(-8.9, 'SOLVE', 35) + line('p', 'M13.9 -10.5H25.3M13.9 -6.8H25.3', 1.2),
  integ: text('y', -15.5, -14.6, 8.8, 'd') + line('y', 'M-22 -13H-9.1') + text('y', -18, -4.6, 8.8, 'd') + text('y i', -12.8, -4.6, 10.5, 'x') +
    solid('y', -5.4, -15.9, 7.4, 5) + dot('p', 15.3, -14, 1.9) + dot('p', 15.3, -7.8, 1.9),
  inv: text('y i', -2.4, -4.6, 19, 'x') + text('y i', 6, -4.6, 16, '!'),
  logab: open('y', -10.4, -22, 8.4, 3.2, 1) + line('y', 'M-2.7 -15.6V-17.4H-9.4L-5.6 -13.1L-9.4 -8.8H-2.7V-10.6', 1.1) + open('y', -10.4, -7.5, 8.4, 3.2, 1) + solid('y', -0.5, -15.8, 7.9, 4.8),
  frac: solid('y', -11.7, -13, 6.9, 5.2) + line('y', 'M-2.8 -10.4H12') + open('y', 0.5, -17.4, 8.7, 4.2, 1) + open('y', 0.5, -7.6, 8.7, 4.2, 1),
  sqrt: text('y', -5.2, -11, 9.6, '3') + line('y', 'M-6 -8.2L-4.5 -9L-1.8 -3.9L1 -11.8H8.4') + solid('y', 2.5, -9.4, 5.9, 5.5),
  sq: text('y i', -19, -4.6, 20, 'x') + text('y', -10, -10.4, 9.8, '3') + text('b', 11.6, -4.6, 12.8, 'DEC', 26),
  pow: solid('y', -24.9, -16.8, 5, 5) + line('y', 'M-22.2 -9.6L-20.7 -10.2L-18 -4.6L-15.3 -13.8H-6.9') + open('y', -12.4, -10.6, 5.6, 5, 1.1) + text('b', 13, -4.6, 12.8, 'HEX', 24),
  log: Y(-19.1, '10', 11.4) + solid('y', -12.4, -16.5, 5, 5) + text('b', 16.3, -4.6, 12.8, 'BIN', 20),
  ln: text('y i', -21.6, -4.6, 19, 'e') + solid('y', -15.8, -17.6, 5.6, 5.4) + text('b', 10.3, -4.6, 12.8, 'OCT', 27),
  neg: line('y', 'M-9.1 -12.4L-16.6 -5.2H-8.1', 1.2) + bracket('v', -22.4, -3.2, -7.1) + letter('A'),
  dms: arrow + letter('B'),
  hyp: Y(-14, 'Abs', 22) + letter('C'),
  sin: Y(-17.6, 'sin', 16) + text('y', -6.1, -10, 8.8, '−1', 7) + letter('D'),
  cos: Y(-15.2, 'cos', 19.6) + text('y', -1, -10, 8.8, '−1', 7) + letter('E'),
  tan: Y(-15.8, 'tan', 18) + text('y', -2.4, -10, 8.8, '−1', 7) + letter('F'),
  rcl: Y(1, 'STO', 25),
  eng: arrow + text('v i bd', 17, -4.6, 17, 'i'),
  lp: Y(0, '%', 12),
  rp: comma('y', -15.4, -9.6, 2.2) + text('p', 18.3, -4.6, 12.8, 'X'),
  sd: text('y', -23, -5.6, 11, 'a') + text('y', -14.3, -11.6, 9.4, 'b') + line('y', 'M-19 -9.6H-9.6', 1) + text('y', -14.3, -2, 9.4, 'c') + both('y', -7.9, 2.5, -9.6, 4.6, 0.9) +
    text('y', 8.4, -11.6, 9.4, 'd') + line('y', 'M3.7 -9.6H13', 1) + text('y', 8.4, -2, 9.4, 'c') + text('p', 22, -4.6, 12.8, 'Y'),
  mplus: text('y', -17, -4.6, 12.8, 'M') + line('y', 'M-10.6 -9.2H-4.6', 1.2) + text('p', 18, -4.6, 12.8, 'M'),

  7: Y(0, 'CONST', 44), 8: Y(0, 'CONV', 38), 9: Y(0, 'CLR', 23.5), del: Y(0, 'INS', 21.5), ac: Y(0, 'OFF', 25.5),
  4: bracket('w', -24.6, 24.8, -8) + Y(0.7, 'MATRIX', 39), 5: bracket('w', -25.6, 26, -8) + Y(0, 'VECTOR', 43),
  mul: Y(0, 'nPr', 18.6), div: Y(0, 'nCr', 20.8),
  1: bracket('w', -19.8, 20, -8) + Y(0.4, 'STAT', 28.4), 2: bracket('v', -25.8, 26, -8) + Y(0, 'CMPLX', 42), 3: bracket('b', -20.4, 20.4, -8) + Y(0, 'BASE', 31.6),
  add: Y(0, 'Pol', 16.2), sub: Y(0, 'Rec', 20.4),
  0: Y(0.4, 'Rnd', 22.4), dot: Y(-19.4, 'Ran#', 28.6) + text('p', 19.2, -4.6, 12.8, 'RanInt', 31.8),
  exp: text('y i', -15, -4.6, 16.5, 'π') + text('p i bd', 18.6, -4.6, 17.5, 'e'),
  ans: Y(-4.8, 'DRG', 27) + '<path class="y" d="M11 -13.6L18.8 -9.1L11 -4.6Z"/>',

  // above the round buttons; origin = centre of the button
  shift: Y(0, 'SHIFT', 34.6, 13, -28), alpha: text('p', 0, -28, 13, 'ALPHA', 40),
  mode: text('w', -20.8, -28, 13, 'MODE', 32.4) + Y(16.8, 'SETUP', 33.6, 13, -28), on: text('w', 0.6, -28, 13, 'ON', 21),
};

const F = (s, w, size = 19, y = 6.8, x = 0) => text('f', x, y, size, s, w);
const D = s => text('f dg', 0, 14.2, 40, s);
const op = d => line('f', d, 1.9);
export const FACE = {
  calc: F('CALC', 41, 18.5),
  integ: line('f', 'M-17.2 8.6C-15 10.4 -13.8 8.4 -13 5.6L-10.6 -4.2C-9.9 -7.2 -8.8 -8.8 -6.8 -7.4', 1.4) + open('f', -3.6, -8, 6.4, 5.8, 1.2) + open('f', -8, 4.2, 6, 5.8, 1.2) + solid('f', 4.4, -0.6, 12.8, 6.4),
  inv: text('f i', -1, 6.8, 29, 'x') + text('f', 12, -2, 10.6, '−1', 8),
  logab: F('log', 24.6, 19, 6.8, -9.4) + solid('f', 4.4, 0.9, 5.9, 5.9) + open('f', 12, -6.8, 6, 13.6, 1.1),
  frac: solid('f', -6.3, -9.2, 12.6, 6) + line('f', 'M-10 0H10', 1.3) + open('f', -6.3, 3.8, 12.6, 6.2, 1.2),
  sqrt: line('f', 'M-10.4 1.2L-8.4 0.3L-4.9 7.4L-0.5 -6.4H10.6', 1.4) + solid('f', 2.5, -0.4, 8.1, 7.8),
  sq: text('f i', -2.5, 7.4, 30, 'x') + text('f', 10, -0.6, 11.4, '2'),
  pow: text('f i', -3, 7.4, 30, 'x') + solid('f', 6.5, -8.6, 7.5, 6.8),
  log: F('log', 27, 20.5), ln: F('ln', 14.6, 20.5),
  neg: text('f', -12.2, 6.2, 20, '(') + line('f', 'M-6 0.4H6', 1.5) + text('f', 12.2, 6.2, 20, ')'),
  dms: `<circle class="f o" stroke-width="1.5" cx="-15" cy="0.2" r="3.4"/>` + comma('f', -4.2, -1.6, 2.6) + comma('f', 8, -1.6, 2.6) + comma('f', 15.6, -1.6, 2.6),
  hyp: F('hyp', 31, 20, 6), sin: F('sin', 24, 20), cos: F('cos', 30, 20), tan: F('tan', 28, 20),
  rcl: F('RCL', 37, 19.6), eng: F('ENG', 41.4, 19.6),
  lp: text('f', 0, 6, 20, '('), rp: text('f', 0, 6, 20, ')'),
  sd: F('S', 8.6, 19, 6.8, -16.6) + both('f', -9.8, 7.4, 0, 6.6, 1.2) + F('D', 12, 19, 6.8, 15.4),
  mplus: F('M', 16, 19.6, 6.8, -7.2) + line('f', 'M3.4 0H15M9.2 -5.8V5.8', 1.6),

  del: F('DEL', 45.6, 26.5, 9.4), ac: F('AC', 35.6, 26.5, 9.4), ans: F('Ans', 41.4, 25.5, 9.2),
  mul: op('M-9.8 -9.8L9.8 9.8M9.8 -9.8L-9.8 9.8'), div: op('M-11.6 0H11.6') + dot('f', 0, -7.8, 2.5) + dot('f', 0, 7.8, 2.5),
  add: op('M-11.5 0H11.5M0 -11.5V11.5'), sub: op('M-11.6 0H11.6'), eq: op('M-11.6 -4H11.6M-11.6 4H11.6'),
  dot: dot('f', 0, 0, 4),
  exp: line('f', 'M-23 0L-13.8 9M-13.8 0L-23 9', 1.6) + F('10', 24, 24.5, 9.2, 0.2) + text('f i', 17.6, -1.6, 21, 'x'),
};
for (let i = 0; i < 10; i++) FACE[i] = D(String(i));

export const over = (id, x, y) => (OVER[id] ? `<svg class="lg" data-for="${id}" aria-hidden="true" style="left:${x}px;top:${y}px">${OVER[id]}</svg>` : '');
export const face = id => `<svg class="fc" aria-hidden="true">${FACE[id]}</svg>`;
