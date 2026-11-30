import init, { Numbat, FormatType } from '../vendor/numbat/numbat_wasm.js';
import { Engine } from './engine.js';
import { Calc } from './calc.js';
import { draw, W } from './lcd.js';
import { Panel, Status, snapScale, snapShift } from './panel.js';
import { over, face } from './legends.js';

// ---- keys ---- (what is printed on them is in legends.js)
const FN = [
  [470, ['calc', 'integ', null, null, 'inv', 'logab']],
  [525, ['frac', 'sqrt', 'sq', 'pow', 'log', 'ln']],
  [580, ['neg', 'dms', 'hyp', 'sin', 'cos', 'tan']],
  [636, ['rcl', 'eng', 'lp', 'rp', 'sd', 'mplus']],
];
const NUM = [
  [708, ['7', '8', '9', 'del', 'ac']],
  [775, ['4', '5', '6', 'mul', 'div']],
  [842, ['1', '2', '3', 'add', 'sub']],
  [910, ['0', 'dot', 'exp', 'ans', 'eq']],
];
// Positions are measured on a 1000 px product photo; the body starts at (277, 20).
const X0 = 277, Y0 = 20;
const LABEL = { calc: 'CALC', integ: 'integral', inv: 'x to the minus 1', logab: 'log base', frac: 'fraction', sqrt: 'square root', sq: 'x squared', pow: 'power', neg: 'negative', dms: 'degrees minutes seconds', lp: 'open parenthesis', rp: 'close parenthesis', sd: 'S⇔D', rcl: 'RCL', eng: 'ENG', del: 'DEL', ac: 'AC', ans: 'Ans', mplus: 'M plus', mul: 'multiply', div: 'divide', add: 'plus', sub: 'minus', dot: 'decimal point', exp: 'times 10 to the x', eq: 'equals' };
function build(root) {
  const FX = [342, 407, 472, 536, 600, 664], NX = [348, 426, 504, 581, 659];
  let legends = '', h = '';
  const key = (id, cx, cy, w, ht, kind) => {
    legends += over(id, cx - X0, cy - ht / 2 - Y0);
    h += `<button class="key ${kind}${id === 'del' || id === 'ac' ? ' grn' : ''}" data-k="${id}" aria-label="${LABEL[id] || id}" style="left:${cx - w / 2 - X0}px;top:${cy - ht / 2 - Y0}px;width:${w}px;height:${ht}px">${face(id)}</button>`;
  };
  for (const [cy, row] of FN) row.forEach((id, i) => { if (id) key(id, FX[i], cy, 53, 33, 'fn'); });
  for (const [cy, row] of NUM) row.forEach((id, i) => key(id, NX[i], cy, 64, 46, 'num'));
  for (const [id, x] of [['shift', 340], ['alpha', 401], ['mode', 603], ['on', 665]]) {
    legends += over(id, x - X0, 393 - Y0);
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
    <div class="dock l"></div><div class="dock r"></div>${legends}${h}</div>`;
}

// ---- start ----
const root = document.getElementById('app');
build(root);
const body = root.firstElementChild, canvas = root.querySelector('canvas'), status = root.querySelector('.st'), lcd = root.querySelector('.lcd');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const panel = new Panel(canvas, () => calm.matches || document.hidden);
const lamps = new Status(status);
let calc = null, blink = true, lastKey = Date.now();

// Not every change of devicePixelRatio (browser zoom, another screen) sends a
// resize event, so paint() also checks.
const layout = () => [innerWidth, innerHeight, devicePixelRatio].join();
let fitted = '';
function paint() {
  if (layout() !== fitted) fit();
  const v = calc.view(), { px, info } = draw(v, blink);
  calc.wide = info.wide;
  const power = v.kind !== 'off';
  panel.show(px, calc.contrast, power);
  lamps.show(v.ind, calc.contrast, power);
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
// Size of a dot and where the dots start inside the body, before scaling.
const at = canvas.getBoundingClientRect(), outer = body.getBoundingClientRect();
const dots = { size: at.width / W, x: at.left - outer.left, y: at.top - outer.top };
function fit() {
  fitted = layout();
  const dpr = devicePixelRatio, max = Math.min((innerWidth - 12) / body.offsetWidth, (innerHeight - 12) / body.offsetHeight, 1.5);
  const k = snapScale(max, dots.size, dpr);
  const left = snapShift((innerWidth - body.offsetWidth * k) / 2, dots.x * k, dpr);
  const top = snapShift((innerHeight - body.offsetHeight * k) / 2, dots.y * k, dpr);
  root.style.transform = `translate(${left}px, ${top}px) scale(${k})`;
  panel.resize();
}
addEventListener('resize', fit);
fit();

root.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return;
  if (e.detail > 0) b.blur(); // after a click, Enter on the keyboard is =, not this key again
  press(b.dataset.k);
});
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
  status.innerHTML = '<span class="on" style="left:0">Numbat failed to load. Open this page through a web server.</span>';
}
