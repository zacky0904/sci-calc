import init, { Numbat, FormatType } from '../vendor/numbat/numbat_wasm.js';
import { Engine } from './engine.js';
import { Calc } from './calc.js';
import { draw, W, H } from './lcd.js';

// ---- key legends ----
// [id, face, yellow, pink, blue, extra class]; b: bracket around the pink (blue) or mode legend
const box = '<i class="bx"></i>', fr = '<i class="frc"><b></b><b></b></i>';
const FN = [
  [470, [['calc', 'CALC', 'SOLVE', '='], ['integ', `<span class="ig">∫</span><span class="ss"><i>□</i><i>□</i></span>${box}`, `<span class="dd"><u>d</u>dx</span>${box}`, ':'], null, null,
    ['inv', '<em>x</em><sup>-1</sup>', '<em>x!</em>'], ['logab', `log<sub>${box}</sub><i class="bx o"></i>`, `<span class="sg">Σ</span>${box}`]]],
  [525, [['frac', fr, `${box}${fr}`], ['sqrt', `√${box}`, `<sup>3</sup>√${box}`], ['sq', '<em>x</em><sup>2</sup>', '<em>x</em><sup>3</sup>', '', 'DEC'],
    ['pow', `<em>x</em><sup>${box}</sup>`, `<sup>▪</sup>√▫`, '', 'HEX'], ['log', 'log', `10<sup>${box}</sup>`, '', 'BIN'], ['ln', 'ln', `<em>e</em><sup>${box}</sup>`, '', 'OCT']]],
  [580, [['neg', '(−)', '<span class="vi">∠</span>', '<q>A</q>'], ['dms', '<span class="dm">∘,,,</span>', '←', '<q>B</q>'], ['hyp', 'hyp', 'Abs', '<q>C</q>'],
    ['sin', 'sin', 'sin<sup>-1</sup>', '<q>D</q>'], ['cos', 'cos', 'cos<sup>-1</sup>', '<q>E</q>'], ['tan', 'tan', 'tan<sup>-1</sup>', '<q>F</q>']]],
  [636, [['rcl', 'RCL', 'STO'], ['eng', 'ENG', '←', '<span class="vi"><em>i</em></span>'], ['lp', '(', '%'], ['rp', ')', ',', 'X'],
    ['sd', 'S⇔D', '<span class="ab">a<sup>b</sup>⁄<sub>c</sub>⇔<sup>d</sup>⁄<sub>c</sub></span>', 'Y'], ['mplus', 'M+', 'M−', 'M']]],
];
const NUM = [
  [708, [['7', '7', 'CONST'], ['8', '8', 'CONV'], ['9', '9', 'CLR'], ['del', 'DEL', 'INS', '', '', 'grn'], ['ac', 'AC', 'OFF', '', '', 'grn']]],
  [775, [['4', '4', '<q>MATRIX</q>'], ['5', '5', '<q>VECTOR</q>'], ['6', '6', ''], ['mul', '×', '<em>n</em>P<em>r</em>'], ['div', '÷', '<em>n</em>C<em>r</em>']]],
  [842, [['1', '1', '<q>STAT</q>'], ['2', '2', '<q class="v">CMPLX</q>'], ['3', '3', '<q class="b">BASE</q>'], ['add', '+', 'Pol'], ['sub', '−', 'Rec']]],
  [910, [['0', '0', 'Rnd'], ['dot', '•', 'Ran#', 'RanInt'], ['exp', '×10<sup><em>x</em></sup>', '<em>π</em>', '<em>e</em>'], ['ans', 'Ans', 'DRG▸', '', '', 'w'], ['eq', '=', '']]],
];
// Positions are measured on a 1000 px product photo; the body starts at (277, 20).
const X0 = 277, Y0 = 20;
const LABEL = { calc: 'CALC', integ: 'integral', inv: 'x to the minus 1', logab: 'log base', frac: 'fraction', sqrt: 'square root', sq: 'x squared', pow: 'power', neg: 'negative', dms: 'degrees minutes seconds', lp: 'open parenthesis', rp: 'close parenthesis', sd: 'S⇔D', mplus: 'M plus', mul: 'multiply', div: 'divide', add: 'plus', sub: 'minus', dot: 'decimal point', exp: 'times 10 to the x', eq: 'equals' };
function keyHTML([id, face, y = '', pink = '', blue = '', cls = ''], cx, cy, w, h, ly, kind) {
  const st = `left:${cx - w / 2 - X0}px;top:${cy - h / 2 - Y0}px;width:${w}px;height:${h}px`;
  const lg = `left:${cx - 38 - X0}px;top:${ly - 9 - Y0}px`;
  return `<div class="lg ${kind}" style="${lg}">${y ? `<span class="y">${y}</span>` : ''}${pink ? `<span class="p">${pink}</span>` : ''}${blue ? `<span class="bl">${blue}</span>` : ''}</div>` +
    `<button class="key ${kind} ${cls}" data-k="${id}" aria-label="${LABEL[id] || id}" style="${st}"><span>${face}</span></button>`;
}
function build(root) {
  const FX = [342, 407, 472, 536, 600, 664], NX = [348, 426, 504, 581, 659];
  let h = '';
  for (const [cy, row] of FN) row.forEach((k, i) => { if (k) h += keyHTML(k, FX[i], cy, 53, 33, cy - 26, 'fn'); });
  for (const [cy, row] of NUM) row.forEach((k, i) => { h += keyHTML(k, NX[i], cy, 64, 46, cy - 33, 'num'); });
  const round = [['shift', 340, 'SHIFT', 'y'], ['alpha', 401, 'ALPHA', 'p'], ['mode', 603, 'MODE <i class="y">SETUP</i>', 'wh'], ['on', 665, 'ON', 'wh']];
  for (const [id, x, t, c] of round) {
    h += `<div class="lg top" style="left:${x - 40 - X0}px;top:${352 - Y0}px"><span class="${c}">${t}</span></div>`;
    h += `<button class="rnd" data-k="${id}" aria-label="${id}" style="left:${x - 19 - X0}px;top:${393 - 19 - Y0}px"></button>`;
  }
  // cursor keys: each one narrows towards the centre of the pad (502, 424)
  h += `<div class="pad" style="left:${502 - 57 - X0}px;top:${424 - 43 - Y0}px"></div>`;
  for (const [id, dx, dy, w, ht] of [['up', -18, -54, 36, 48], ['down', -18, 6, 36, 48], ['left', -71, -17, 50, 34], ['right', 21, -17, 50, 34]]) {
    h += `<button class="arw ${id}" data-k="${id}" aria-label="${id}" style="left:${502 + dx - X0}px;top:${424 + dy - Y0}px;width:${w}px;height:${ht}px"></button>`;
  }
  root.innerHTML = `<div class="body">
    <svg class="name" viewBox="0 0 160 76" role="img" aria-label="TTR fx-991ES PLUS, natural display">
      <text class="n1" x="80" y="23" textLength="78" lengthAdjust="spacingAndGlyphs">TTR</text>
      <text class="n2" x="80" y="52" textLength="117" lengthAdjust="spacingAndGlyphs">fx-991ES PLUS</text>
      <text class="n3" x="80" y="70" textLength="143" lengthAdjust="spacingAndGlyphs">NATURAL DISPLAY</text>
    </svg>
    <div class="solar"><i></i></div><div class="ed2">2nd edition</div>
    <div class="bezel"><div class="lcd" role="img" aria-label="display"><div class="st"></div><canvas></canvas></div></div>
    <div class="dock l"></div><div class="dock r"></div>${h}</div>`;
}

// ---- status indicators ----
const IND = [['S', 2, 'S', 1], ['A', 11, 'A', 1], ['M', 20, 'M'], ['STO', 27, 'STO'], ['RCL', 27, 'RCL'], ['STAT', 60, 'STAT'], ['CMPLX', 60, 'CMPLX'], ['MAT', 60, 'MAT'], ['VCT', 60, 'VCT'],
  ['D', 60, 'D', 1, 1], ['R', 60, 'R', 1, 1], ['G', 60, 'G', 1, 1], ['FIX', 69, 'FIX'], ['SCI', 69, 'SCI'], ['Math', 76, 'Math'], ['down', 87, '▼'], ['up', 90.5, '▲'], ['Disp', 94, 'Disp']];
function statusHTML(ind, info) {
  const pos = { S: 1, A: 6, M: 11.5, STO: 16, RCL: 23.5, STAT: 32, CMPLX: 32, MAT: 32, VCT: 32, D: 58, R: 58, G: 58, FIX: 64, SCI: 70, Math: 76.5, down: 86, up: 89.5, Disp: 93 };
  let h = IND.filter(([id]) => ind[id]).map(([id, , t, b]) => `<span class="${b ? 'sq' : ''}${id === 'Disp' ? ' sm' : ''}" style="left:${pos[id]}%">${t}</span>`).join('');
  if (info.less) h += '<span style="left:50%">◁</span>';
  if (info.more) h += '<span style="left:54%">▷</span>';
  return h;
}

// ---- start ----
const root = document.getElementById('app');
build(root);
const body = root.firstElementChild, canvas = root.querySelector('canvas'), status = root.querySelector('.st'), lcd = root.querySelector('.lcd');
const DOT = 8;
canvas.width = W * DOT; canvas.height = H * DOT;
const g = canvas.getContext('2d');
let calc = null, blink = true, lastKey = Date.now();

function paint() {
  const v = calc.view(), { px, info } = draw(v, blink);
  calc.wide = info.wide;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#14201f';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[y * W + x]) g.fillRect(x * DOT, y * DOT, DOT - 1, DOT - 1);
  status.innerHTML = statusHTML(v.ind, info);
  lcd.style.setProperty('--ink', 0.55 + calc.contrast * 0.09);
  lcd.classList.toggle('off', v.kind === 'off');
}
function press(k) {
  if (!calc) return;
  lastKey = Date.now(); blink = true;
  const was = calc.off;
  calc.press(k);
  if (calc.off && !was) splash();
  paint();
}
// The name shows for a moment when the power goes off, then the LCD is blank.
let splashTimer = 0;
function splash() {
  clearTimeout(splashTimer);
  splashTimer = setTimeout(() => { calc.splash = false; paint(); }, 1200);
}
function fit() {
  const k = Math.min((innerWidth - 12) / body.offsetWidth, (innerHeight - 12) / body.offsetHeight, 1.5);
  root.style.transform = `translate(-50%, -50%) scale(${k})`;
}
addEventListener('resize', fit);
fit();

root.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
const KM = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '(': 'lp', ')': 'rp', '^': 'pow', '.': 'dot', Enter: 'eq', '=': 'eq', Backspace: 'del', Delete: 'del', Escape: 'ac',
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.matches(':focus-visible[data-k]')) return;
  const k = /^[0-9]$/.test(e.key) ? e.key : KM[e.key];
  if (!k) return;
  e.preventDefault();
  press(k);
});

try {
  const [nbt] = await Promise.all([
    fetch('numbat/fx991.nbt').then(r => { if (!r.ok) throw new Error('numbat/fx991.nbt: ' + r.status); return r.text(); }),
    init(),
  ]);
  let store = null;
  try { store = window.localStorage; } catch (_) { /* blocked */ }
  calc = new Calc(new Engine(() => Numbat.new(true, false, FormatType.Html), nbt), store);
  window.calc = calc;
  root.dataset.ready = '1';
  paint();
  setInterval(() => {
    if (!calc.off && Date.now() - lastKey > 600000) { calc.powerOff(); splash(); } // auto power off
    blink = !blink; paint();
  }, 500);
} catch (e) {
  console.error(e);
  status.innerHTML = '<span style="left:2%">Numbat failed to load. Open this page through a web server.</span>';
}
