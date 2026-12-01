// Key-by-key checks against the worked examples in the official
// fx-991ES PLUS (2nd edition) user's guide. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initSync, Numbat, FormatType } from '../vendor/numbat/numbat_wasm.js';
import { Engine } from '../js/engine.js';
import { Calc, plainText } from '../js/calc.js';
import { draw } from '../js/lcd.js';
import { FACE, OVER } from '../js/legends.js';
import { step, ink, ghost, RISE, FALL, snapScale, snapShift, dotSize, gapInk, cover, ghostDot, Panel } from '../js/panel.js';

const file = p => readFileSync(new URL(p, import.meta.url));
initSync({ module: file('../vendor/numbat/numbat_wasm_bg.wasm') });
const engine = new Engine(() => Numbat.new(true, false, FormatType.Html), file('../numbat/fx991.nbt').toString());

// Short names for keys; numbers such as 12.5 are typed digit by digit.
const K = { S: 'shift', A: 'alpha', '=': 'eq', '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '(': 'lp', ')': 'rp', '~': 'neg', '>': 'right', '<': 'left', '^': 'up', v: 'down', E: 'exp' };
function keys(c, text) {
  for (const t of text.trim().split(/\s+/)) {
    if (/^[0-9.]+$/.test(t)) for (const d of t) c.press(d === '.' ? 'dot' : d);
    else c.press(K[t] || t);
  }
}
function screen(c) {
  const v = c.view();
  if (v.kind === 'menu') return v.lines.map(plainText).join('|');
  if (v.kind === 'solved') return `${v.name}=${plainText(v.x)} L-R=${plainText(v.lr)}`;
  if (v.kind === 'grid') return (v.title ? v.title + ' ' : '') + v.cells.map(r => r.join(',')).join('/') + ' ' + plainText(v.value);
  return v.lines.map(plainText).join('|');
}
const LINE = 'S mode 2 ', RAD = 'S mode 4 ';
function run(name, cases) {
  test(name, async t => {
    for (const [text, want] of cases) {
      await t.test(`${text} -> ${want}`, () => {
        const c = new Calc(engine);
        keys(c, text);
        assert.equal(screen(c), want);
      });
    }
  });
}

run('basic input and forms', [
  ['4 * sin 30 ) * ( 30 + 10 * 3 ) =', '120'],
  ['4 sin 30 ) ( 30 + 10 * 3 =', '120'],
  ['frac 2 + sqrt 2 > v 1 + sqrt 2 =', '√(2)'],
  ['10 sqrt 2 > + 15 * 3 sqrt 3 =', '45√(3)+10√(2)'],
  ['99 sqrt 999 =', '3129.089165'],
  ['1 + 7 frac 6 =', '13┘6'],
  ['S exp / 6 =', '1┘6π'],
  ['S exp / 6 = sd', '0.5235987756'],
  ['( sqrt 2 > + 2 ) * sqrt 3 =', '√(6)+2√(3)'],
  ['( sqrt 2 > + 2 ) * sqrt 3 = sd', '5.913591358'],
  [LINE + '1 / 5 =', '0.2'],
  [LINE + '1 / 5 = sd', '1┘5'],
  [LINE + '1 - 4 frac 5 =', '1┘5'],
  [LINE + '1 - 4 frac 5 = sd', '0.2'],
  [LINE + '1 / 200 =', '5ᴇ-3'],
  [LINE + 'S mode 8 2 1 / 200 =', '0.005'],
  ['1 / 200 =', '1┘200'],
  ['S mode 1 2 1 / 200 =', '5ᴇ-3'],
  ['~ 2 sq =', '-4'],
  ['( ~ 2 ) sq =', '4'],
  ['0.1 + 0.2 - 0.3 =', '0'],
  ['6 / 2 ( 1 + 2 ) =', '1'],
]);

run('fractions, percent, sexagesimal, statements, ENG', [
  ['2 frac 3 > + 1 frac 2 =', '7┘6'],
  ['frac 2 v 3 > + frac 1 v 2 =', '7┘6'],
  [LINE + '2 frac 3 + 1 frac 2 =', '7┘6'],
  ['4 - S frac 3 > 1 v 2 =', '1┘2'],
  [LINE + '4 - 3 frac 1 frac 2 =', '1┘2'],
  ['7 frac 2 = S sd', '3┘1┘2'],
  ['150 * 20 S ( =', '30'],
  ['660 / 880 S ( =', '75'],
  ['2500 + 2500 * 15 S ( =', '2875'],
  ['3500 - 3500 * 25 S ( =', '2625'],
  ['2 dms 20 dms 30 dms + 0 dms 39 dms 30 dms =', '3°0°0°'],
  ['2 dms 15 dms 18 dms =', '2°15°18°'],
  ['2 dms 15 dms 18 dms = dms', '2.255'],
  ['2 dms 15 dms 18 dms = dms dms', '2°15°18°'],
  ['3 + 3 A integ 3 * 3 =', '6'],
  ['3 + 3 A integ 3 * 3 = =', '9'],
  ['1234 = eng', '1.234ᴇ3'],
  ['1234 = eng eng', '1234ᴇ0'],
  ['123 = S eng', '0.123ᴇ3'],
  ['123 = S eng S eng', '0.000123ᴇ6'],
]);

run('history, replay and memory', [
  ['1 + 1 = 2 + 2 = 3 + 3 = ^', '4'],
  ['1 + 1 = 2 + 2 = 3 + 3 = ^ ^', '2'],
  ['1 + 1 = 2 + 2 = 3 + 3 = ^ ^ v', '4'],
  ['4 * 3 + 2 = < del del - 7 =', '5'],
  [LINE + '3 * 4 = / 30 =', '0.4'],
  ['123 + 456 = 789 - ans =', '210'],
  ['3 + 5 S rcl neg', '8'],
  ['3 + 5 S rcl neg A neg * 10 =', '80'],
  ['3 + 5 S rcl neg A neg * 10 = rcl neg', '8'],
  ['0 S rcl mplus 10 * 5 mplus 10 + 5 S mplus', '15'],
  ['0 S rcl mplus 10 * 5 mplus 10 + 5 S mplus rcl mplus', '35'],
]);

run('functions', [
  [LINE + 'sin 30 ) =', '0.5'],
  [LINE + 'S sin 0.5 ) =', '30'],
  ['sin 15 ) =', '√(6)-√(2)┘4'],
  ['hyp 1 1 ) =', '1.175201194'],
  ['hyp 5 1 ) =', '0'],
  ['( S exp / 2 ) S ans 2 =', '90'],
  ['50 S ans 3 =', '45'],
  ['S mode 7 3 S ln 5 > * 2 =', '2.97ᴇ2'],
  ['log 1000 ) =', '3'],
  ['log 2 S ) 16 ) =', '4'],
  ['logab 2 > 16 =', '4'],
  ['logab 2 > 4 S sq =', '6'],
  ['logab 2 > 4 > S sq =', '8'],
  ['S mode 7 3 ln 90 ) =', '4.50ᴇ0'],
  ['1.2 * 10 pow 3 =', '1200'],
  ['( 1 + 1 ) pow 2 + 2 =', '16'],
  ['( 5 sq ) S sq =', '15625'],
  ['S pow 5 > 32 =', '2'],
  [LINE + '5 S pow 32 ) =', '2'],
  ['S mode 6 3 sqrt 2 > * 3 =', '3√(2)'],
  ['S mode 6 3 sqrt 2 > * 3 S =', '4.243'],
  [LINE + 'S sqrt 5 ) + S sqrt ~ 27 ) =', '-1.290024053'],
  [LINE + '( 3 inv - 4 inv ) inv =', '12'],
  ['2 sq sq =', '4'],
  ['( 5 + 3 ) S inv =', '40320'],
  ['S hyp 2 - 7 > * 2 =', '10'],
  ['10 S mul 4 =', '5040'],
  ['10 S div 4 =', '210'],
  ['S mode 6 3 10 / 3 * 3 S =', '10.000'],
  [LINE + 'S mode 6 3 S 0 10 / 3 ) * 3 =', '9.999'],
  ['S add sqrt 2 > S ) sqrt 2 > ) =', 'r=2,θ=45'],
  ['S sub sqrt 2 > S ) 45 ) =', 'X=1,Y=1'],
  [LINE + 'S add sqrt 2 ) S ) sqrt 2 ) ) =', 'r=2|θ=45'],
]);

run('integration, differentiation, sums', [
  ['integ ln A ) ) > 1 ^ A exp =', '1'],
  [LINE + 'integ 1 / A ) sq S ) 1 S ) 5 S ) 1 E ~ 7 ) =', '0.8'],
  [RAD + 'integ ( sin A ) ) + cos A ) ) ) sq > 0 ^ S exp =', 'π'],
  [RAD + 'S integ sin A ) ) > frac S exp v 2 =', '0'],
  [LINE + 'S integ 3 A ) sq - 5 A ) + 2 S ) 2 S ) 1 E ~ 12 ) =', '7'],
  ['S logab A ) + 1 > 1 ^ 5 =', '20'],
  [LINE + 'S logab A ) + 1 S ) 1 S ) 5 ) =', '20'],
]);

run('moving between f(x) and the limits', [
  ['integ A ) ^ 2 v 0 =', '2'],
  ['integ A ) v 0 ^ 2 =', '2'],
  ['integ A ) > 0 > 2 =', '2'],
  ['integ ^ 2 v 0 < < A ) =', '2'],
  ['integ A ) frac 2 ^ ^ 2 v 0 =', '1'],
  ['S logab A ) ^ 5 v 1 =', '15'],
  ['S logab A ) v 1 ^ 5 =', '15'],
]);
test('the cursor is visible in front of an integral', () => {
  const c = new Calc(engine);
  keys(c, 'integ 5 < <');
  assert.equal(c.ed.cur.s, c.ed.root);
  const on = draw(c.view(), true).px, off = draw(c.view(), false).px;
  const dots = on.reduce((n, v, i) => n + (v && !off[i] ? 1 : 0), 0);
  assert.equal(dots, 18); // the whole 2 × 9 bar
});

run('CALC and SOLVE', [
  ['3 A neg + A dms calc 5 = 10 =', '25'],
  ['3 A neg + A dms calc 5 = 10 = calc 7 = 20 =', '41'],
  ['mode 2 A neg + A dms eng S 2 3 calc sqrt 3 ) = 1 =', '2∠30'],
  ['mode 2 A neg + A dms eng S 2 3 calc sqrt 3 ) = 1 = = 1 = sqrt 3 ) =', '2∠60'],
  ['A sd A calc A neg A ) sq + A dms S calc 0 = 1 = ~ 2 = 1 =', 'X=1.414213562 L-R=0'],
  ['A sd A calc A ) sq - A ) + 1 S calc 3 = 1 =', 'X=2 L-R=0'],
  ['A sd A calc A ) sq - A ) + 1 S calc 3 = 1 = = 7 = =', 'X=3 L-R=0'],
  ['A sd A calc A ) sq - A ) + 1 S calc 3 = 1 = = 7 = = = 13 = =', 'X=4 L-R=0'],
  ['A neg + 1 S calc', 'Variable ERROR||[AC]  :Cancel|[◂][▸]:Goto'],
]);

run('constants and conversions', [
  ['S 7 28 =', '299792458'],
  ['1 frac sqrt S 7 32 S 7 33 =', '299792458'],
  [LINE + '5 S 8 02 =', '1.968503937'],
  [LINE + '100 S 8 22 =', '3.527396584'],
  [LINE + '~ 31 S 8 38 =', '-23.8'],
]);

run('CMPLX', [
  ['mode 2 ( 2 + 6 eng ) / ( 2 eng ) =', '3-i'],
  ['mode 2 2 S neg 45 =', '√(2)+√(2)i'],
  ['S mode v 3 2 mode 2 sqrt 2 > + sqrt 2 > eng =', '2∠45'],
  ['mode 2 ( 1 - eng ) inv =', '1┘2+1┘2i'],
  ['mode 2 ( 1 + eng ) sq + ( 1 - eng ) sq =', '0'],
  ['mode 2 S 2 2 2 + 3 eng ) =', '2-3i'],
  ['mode 2 S hyp 1 + eng =', '√(2)'],
  ['mode 2 S 2 1 1 + eng ) =', '45'],
  ['mode 2 sqrt 2 > + sqrt 2 > eng S 2 3 =', '2∠45'],
  ['mode 2 2 S neg 45 S 2 4 =', '√(2)+√(2)i'],
]);

const REG = 'S mode v 4 2 S mode 6 3 mode 3 2 20 = 110 = 200 = 290 = v > 3150 = 7310 = 8800 = 9310 = ';
const NORMAL = 'S mode v 4 1 S mode 6 3 mode 3 1 0 = 1 = 2 = 3 = 4 = 5 = 6 = 7 = 9 = 10 = v > 1 = 2 = 1 = 2 = 2 = 2 = 3 = 4 = 2 = 1 = ';
const FREQ = 'S mode v 4 1 mode 3 1 1 = 2 = 3 = 4 = 5 = v > 1 = 2 = 3 = 2 = ';
run('STAT', [
  [FREQ + 'ac S 1 4 2 =', '3'],
  [FREQ + 'ac S 1 4 3 =', '1.154700538'],
  [REG + 'ac S 1 5 3 =', '0.923'],
  [REG + 'ac S 1 1 4 ac S 1 5 3 =', '0.998'],
  [REG + 'ac S 1 1 4 ac S 1 5 1 =', '-3857.984'],
  [REG + 'ac S 1 1 4 ac S 1 5 2 =', '2357.532'],
  [REG + 'ac S 1 1 4 ac ~ 130 S 1 5 4 =', '4.861'],
  [NORMAL + 'ac 3 S 1 5 4 =', '-0.762'],
  [NORMAL + 'ac 3 S 1 5 4 = S 1 5 1 ans ) =', '0.223'],
  // y = 1 + 2x + 3x²
  ['mode 3 3 0 = 1 = 2 = 3 = v > 1 = 6 = 17 = 34 = ac S 1 5 3 =', '3'],
  ['mode 3 3 0 = 1 = 2 = 3 = v > 1 = 6 = 17 = 34 = ac 17 S 1 5 4 =', '2'],
]);

run('STAT editor', [
  ['mode 3 2 170 = 173 = 179 =', '173,0/179,0/, '],
  ['mode 3 2 170 = 173 = 179 = v > 66 = 68 = 75 =', '173,68/179,75/, '],
]);

run('BASE-N', [
  ['mode 4 log 11 + 1 =', 'Bin|0000000000000100'],
  ['mode 4 pow 1 tan + 1 =', 'Hex|00000020'],
  ['mode 4 ln 7 + 1 =', 'Oct|00000000010'],
  ['mode 4 S 3 v 1 10 + S 3 v 2 10 + S 3 v 3 10 + S 3 v 4 10 =', 'Dec|36'],
  ['mode 4 15 * 37 =', 'Dec|555'],
  ['mode 4 15 * 37 = pow', 'Hex|0000022B'],
  ['mode 4 15 * 37 = pow log', 'Bin|0000001000101011'],
  ['mode 4 15 * 37 = pow log ln', 'Oct|00000001053'],
  ['mode 4 log 1010 S 3 1 1100 =', 'Bin|0000000000001000'],
  ['mode 4 log 1011 S 3 2 11010 =', 'Bin|0000000000011011'],
  ['mode 4 log 1010 S 3 3 1100 =', 'Bin|0000000000000110'],
  ['mode 4 log 1111 S 3 4 101 =', 'Bin|1111111111110101'],
  ['mode 4 log S 3 5 1010 ) =', 'Bin|1111111111110101'],
  ['mode 4 log S 3 6 101101 ) =', 'Bin|1111111111010011'],
  ['mode 4 7 / 2 =', 'Dec|3'],
]);

const Q1 = 'mode 5 3 1 = 1 = 3 frac 4 = = ';
run('EQN', [
  ['mode 5 1 1 = 2 = 3 = 2 = 3 = 4 = =', '-1'],
  ['mode 5 1 1 = 2 = 3 = 2 = 3 = 4 = = v', '2'],
  ['mode 5 2 1 = ~ 1 = 1 = 2 = 1 = 1 = ~ 1 = 0 = ~ 1 = 1 = 1 = 4 = =', '1'],
  ['mode 5 2 1 = ~ 1 = 1 = 2 = 1 = 1 = ~ 1 = 0 = ~ 1 = 1 = 1 = 4 = = v v', '3'],
  [Q1, '-1┘2+√(2)┘2i'],
  [Q1 + 'v', '-1┘2-√(2)┘2i'],
  ['mode 5 3 1 = ~ 2 sqrt 2 ) = 2 = =', '√(2)'],
  ['mode 5 4 1 = ~ 2 = ~ 1 = 2 = =', '-1'],
  ['mode 5 4 1 = ~ 2 = ~ 1 = 2 = = v', '2'],
  ['mode 5 4 1 = ~ 2 = ~ 1 = 2 = = v v', '1'],
  ['mode 5 3 1 = ~ 1 = ~ 1 = =', '1+√(5)┘2'],
]);

const MA = 'mode 6 1 5 2 = 1 = 1 = 1 = S 4 2 2 5 2 = ~ 1 = ~ 1 = 2 = ac ';
const MC = MA + 'S 4 1 3 4 1 = 0 = ~ 1 = 0 = ~ 1 = 1 = ac ';
run('MATRIX', [
  [MA + 'S 4 3 * S 4 4 =', 'Ans 3,0/1,1 3'],
  [MA + 'S 4 3 + S 4 4 =', 'Ans 4,0/0,3 4'],
  [MA + '3 * S 4 3 =', 'Ans 6,3/3,3 6'],
  [MA + 'S 4 7 S 4 3 ) =', '1'],
  [MC + 'S 4 8 S 4 5 ) =', 'Ans 1,0/0,-1/-1,1 1'],
  [MA + 'S 4 3 inv =', 'Ans 1,-1/-1,2 1'],
  [MA + 'S hyp S 4 4 ) =', 'Ans 2,1/1,2 2'],
  [MA + 'S 4 3 sq =', 'Ans 5,3/3,2 5'],
  [MA + 'S 4 3 S sq =', 'Ans 13,8/8,5 13'],
  [MC + 'S 4 3 + S 4 5 =', 'Dimension ERROR||[AC]  :Cancel|[◂][▸]:Goto'],
]);

const VA = 'mode 8 1 2 1 = 2 = S 5 2 2 2 3 = 4 = ac ';
const VC = VA + 'S 5 1 3 1 2 = ~ 1 = 2 = ac ';
run('VECTOR', [
  [VA + 'S 5 3 + S 5 4 =', 'Ans 4,6 4'],
  [VA + '3 * S 5 3 =', 'Ans 3,6 3'],
  [VA + '3 * S 5 3 = - S 5 4 =', 'Ans 0,2 0'],
  [VA + 'S 5 3 S 5 7 S 5 4 =', '11'],
  [VA + 'S 5 3 * S 5 4 =', 'Ans 0,0,-2 0'],
  [VC + 'S hyp S 5 5 ) =', '3'],
  ['S mode 6 3 ' + VA + '( S 5 3 S 5 7 S 5 4 ) / ( S hyp S 5 3 ) S hyp S 5 4 ) ) =', '0.984'],
  ['S mode 6 3 ' + VA + '( S 5 3 S 5 7 S 5 4 ) / ( S hyp S 5 3 ) S hyp S 5 4 ) ) = S cos ans ) =', '10.305'],
]);

run('TABLE', [
  ['mode 7 A ) sq + 1 frac 2 = ~ 1 = 1 = 0.5 =', '-1,1.5/-0.5,0.75/0,0.5 -1'],
  ['mode 7 A ) = 1 = 31 = 1 =', 'Insufficient MEM||[AC]  :Cancel|[◂][▸]:Goto'],
]);

run('errors and limits', [
  ['1 / 0 =', 'Math ERROR||[AC]  :Cancel|[◂][▸]:Goto'],
  ['14 / 0 * 2 = < < 1', ''],
  ['tan 90 ) =', 'Math ERROR||[AC]  :Cancel|[◂][▸]:Goto'],
  ['2 + * 3 =', 'Syntax ERROR||[AC]  :Cancel|[◂][▸]:Goto'],
  ['70 S inv =', 'Math ERROR||[AC]  :Cancel|[◂][▸]:Goto'],
  ['0 pow 0 =', 'Math ERROR||[AC]  :Cancel|[◂][▸]:Goto'],
  ['( ~ 8 ) pow 1 frac 3 =', '-2'],
]);

test('the cursor goes to the error: 14÷0×2', () => {
  const c = new Calc(engine);
  keys(c, '14 / 0 * 2 = > < 1 =');
  assert.equal(screen(c), '14┘5');
});
test('STO and M+ keep the expression on screen', () => {
  const c = new Calc(engine);
  keys(c, '10 * 5 mplus');
  assert.equal(plainText(c.view().input), '10×5M+');
});
test('power off shows the logo, then a blank screen; ON starts again', () => {
  const c = new Calc(engine);
  keys(c, '5 S rcl neg S ac');
  assert.equal(c.view().kind, 'splash');
  const { px } = draw(c.view());
  assert.ok(px.some(Boolean));
  for (let y = 0; y < 31; y++) assert.ok(!px[y * 96] && !px[y * 96 + 95], 'the logo is inside the screen');
  c.splash = false; // what the page does after a moment
  assert.equal(c.view().kind, 'off');
  assert.ok(!draw(c.view()).px.some(Boolean));
  keys(c, '1');
  assert.equal(c.view().kind, 'off');
  keys(c, 'on A neg =');
  assert.equal(screen(c), '5');
});
test('every key has its legend', () => {
  const ids = [...readFileSync(new URL('../js/main.js', import.meta.url), 'utf8').matchAll(/^  \[\d+, \[(.*)\]\],$/gm)]
    .flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]));
  assert.equal(ids.length, 42);
  for (const id of ids) {
    assert.ok(FACE[id], `nothing printed on ${id}`);
    if (id !== '6' && id !== 'eq') assert.ok(OVER[id], `nothing printed above ${id}`);
  }
  assert.ok(!/NaN|undefined/.test(JSON.stringify([FACE, OVER])));
});
test('LCD dots darken quickly, fade more slowly, and settle', () => {
  assert.ok(RISE < FALL);
  const on = step(0, 1, 50), off = 1 - step(1, 0, 50);
  assert.ok(on > off && off > 0, 'still partly dark after 50 ms');
  let v = 1;
  for (let t = 0; t < 600; t += 16) v = step(v, 0, 16);
  assert.equal(v, 0);
  assert.equal(step(0.3, 1, Infinity), 1);
  // the frame rate must not change the speed
  let a = 1, b = 1;
  for (let i = 0; i < 6; i++) a = step(a, 0, 16);
  for (let i = 0; i < 12; i++) b = step(b, 0, 8);
  assert.ok(Math.abs(a - b) < 1e-9);
});
test('every contrast step changes the display', () => {
  for (let c = 0; c < 10; c++) assert.ok(ink(c + 1) > ink(c) && ghost(c + 1) > ghost(c));
  assert.ok(ink(10) <= 1 && ghost(5) < 0.05 && ghost(10) < 0.25);
});
test('long input is marked on its own line', () => {
  const c = new Calc(engine);
  keys(c, '12345678901234567890');
  assert.ok(draw(c.view(), false).info.less);
  keys(c, '>'); // wraps to the beginning
  const r = draw(c.view(), false);
  assert.ok(r.info.more && !r.info.less);
  assert.equal(r.px[4 * 96 + 94], 1, 'tip of the arrow');
});
test('input stops at 99 bytes', () => {
  const c = new Calc(engine);
  for (let i = 0; i < 120; i++) c.press('1');
  assert.equal(c.ed.bytes(), 99);
});

test('LCD dots are whole screen pixels at every size and zoom', () => {
  const dot = 342 / 96;
  for (const dpr of [1, 1.1, 1.25, 1.5, 1.75, 2, 2.625, 3]) {
    for (let max = 0.3; max <= 1.5; max += 0.013) {
      const k = snapScale(max, dot, dpr), pitch = k * dot * dpr;
      assert.ok(k <= max + 1e-6 && Math.abs(pitch - Math.round(pitch)) < 1e-9 && pitch >= 1);
      assert.ok((Math.round(pitch) + 1) / (dot * dpr) > max, 'the largest size that fits');
      const at = (snapShift(max * 100, 55 * k, dpr) + 55 * k) * dpr;
      assert.ok(Math.abs(at - Math.round(at)) < 1e-9);
    }
  }
  // a size that already fits exactly is kept
  for (let n = 1; n < 12; n++) assert.ok(Math.abs(snapScale(n / dot, dot, 1) * dot - n) < 1e-9);
  assert.equal(snapScale(0.1, dot, 1), 0.1); // far too small: no whole pitch
  assert.deepEqual([1, 2, 3, 4, 8].map(dotSize), [1, 2, 2, 3, 7]);
  assert.deepEqual([1, 2, 3, 4, 6, 8, 12].map(gapInk), [0, 0, 0.625, 0.5, 0.25, 0, 0]);
  // strokes are equally heavy at every size that needs ink in the gap
  for (let pitch = 3; pitch <= 8; pitch++) assert.ok(Math.abs(cover(pitch) - (7 / 8) ** 2) < 1e-12);
});

test('the background ghost is equally dark at every size', () => {
  for (let pitch = 2; pitch <= 16; pitch++) {
    for (let c = 0; c <= 10; c++) {
      const dot = ghostDot(ghost(c), pitch), average = dot * cover(pitch);
      assert.ok(Math.abs(average - ghostDot(ghost(c), 8) * (7 / 8) ** 2) < 1e-12);
      assert.ok(dot < ink(c) * 0.5, 'unlit dots stay much lighter than lit ones');
    }
  }
});

test('ghost, fading and lit dots have exactly the same place and shape', () => {
  for (let pitch = 1; pitch <= 12; pitch++) {
    // ink in every screen pixel
    const w = 96 * pitch, ink = new Float64Array(w * 31 * pitch), hits = new Uint8Array(ink.length);
    const g = { clearRect() {}, fillRect(x, y, dx, dy) {
      for (let b = y; b < y + dy; b++) for (let a = x; a < x + dx; a++) { ink[b * w + a] = this.globalAlpha; hits[b * w + a]++; }
    } };
    const panel = Object.create(Panel.prototype);
    const level = new Float32Array(96 * 31), target = new Uint8Array(96 * 31);
    level.fill(1, 0, 96); target.fill(1, 0, 96); // lit
    level.fill(0.5, 96, 192); // fading; the rest are ghosts
    Object.assign(panel, { g, level, target, pitch, lit: 0.9, base: 0.03, baseTarget: 0.03, stale: true });
    panel.advance(16);
    const size = dotSize(pitch), part = n => (n < size ? 1 : gapInk(pitch));
    let same = true;
    for (let y = 0; y < 31 * pitch; y++) {
      for (let x = 0; x < w; x++) {
        const px = x % pitch, py = y % pitch, dot = ink[(y - py) * w + x - px];
        if (!(dot > 0) || hits[y * w + x] > 1 || Math.abs(ink[y * w + x] - dot * part(px) * part(py)) > 1e-12) same = false;
      }
    }
    assert.ok(same, `pitch ${pitch}`);
    assert.ok(ink[0] > ink[w * pitch] && ink[w * pitch] > ink[w * pitch * 2], 'lit > fading > ghost');
  }
});
