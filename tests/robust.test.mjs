// Presses many random keys in every mode and checks after each one that the
// calculator is in a sensible state. The random sequence is fixed, so a
// failure can be reproduced. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initSync, Numbat, FormatType } from '../vendor/numbat/numbat_wasm.js';
import { Engine } from '../js/engine.js';
import { Calc } from '../js/calc.js';
import { draw, W, H } from '../js/lcd.js';

const file = p => readFileSync(new URL(p, import.meta.url));
initSync({ module: file('../vendor/numbat/numbat_wasm_bg.wasm') });
const engine = new Engine(() => Numbat.new(true, false, FormatType.Html), file('../numbat/fx991.nbt').toString());

const START = {
  COMP: '', 'COMP, LineIO': 'shift mode 2', CMPLX: 'mode 2', 'STAT 1-VAR': 'mode 3 1', 'STAT A+BX with FREQ': 'shift mode down 4 1 mode 3 2 1 eq 2 eq 3 eq',
  'STAT calculation': 'mode 3 2 1 eq 2 eq 3 eq down right 2 eq 4 eq 7 eq ac', 'BASE-N': 'mode 4', 'BASE-N hex': 'mode 4 pow',
  'EQN 2 unknowns': 'mode 5 1 1 1 1 eq 2 eq 3 eq 9 5 eq 3 eq', 'EQN 3 unknowns': 'mode 5 2', 'EQN quadratic': 'mode 5 3 1 eq 2 eq 3 eq', 'EQN cubic': 'mode 5 4', 'EQN, LineIO': 'shift mode 2 mode 5 1',
  MATRIX: 'mode 6 1 5 2 eq 1 eq 1 eq 1 eq', 'MATRIX calculation': 'mode 6 1 5 2 eq 1 eq 1 eq 1 eq ac', TABLE: 'mode 7', 'TABLE, LineIO': 'shift mode 2 mode 7', 'TABLE result': 'mode 7 alpha rp sq eq eq eq eq',
  VECTOR: 'mode 8 1 1 1 eq 2 eq 3 eq', 'VECTOR calculation': 'mode 8 1 1 1 eq 2 eq 3 eq ac',
  CALC: 'alpha neg add alpha dms calc', SOLVE: 'alpha rp sq sub 2 shift calc', 'SOLVE result': 'alpha rp sq sub 2 shift calc 1 eq',
};
const KEYS = ('shift shift shift alpha alpha mode on calc integ inv logab frac sqrt sq pow log ln neg neg dms hyp hyp sin cos tan rcl eng lp rp rp sd mplus ' +
  'del del del del ac ac add sub mul div dot exp ans eq eq eq eq eq eq up down left left right right 0 1 2 3 4 5 6 7 8 9 1 2 3').split(' ');
const ed = c => c.view().ed || c.view().entry || null;

// Returns a description of what is wrong, or null.
function problem(c, key) {
  const v = c.view();
  let on, off;
  try { on = draw(v, true); off = draw(v, false); } catch (e) { return 'cannot draw: ' + e.message; }
  c.wide = on.info.wide;
  if (c.screen === 'grid' && c.grid.ed && c.grid.ed.empty()) return 'editing a cell with nothing typed';
  if (c.screen === 'calc' && (c.mode === 'EQN' || c.mode === 'TABLE')) return `${c.mode} shows the calculation screen`;
  if (c.phase === 'result' && !c.res) return 'result screen without a result';
  if (c.screen === 'grid' && !c.grid) return 'grid screen without a grid';
  const e = ed(c);
  if (e) {
    const dots = [];
    for (let i = 0; i < W * H; i++) if (on.px[i] !== off.px[i]) dots.push(i % W);
    const need = 5; // a bar may share dots with the character after it
    if (dots.length < need) return `cursor not visible (${dots.length} dots${e.over ? ', overwrite' : ''}) after ${key}`;
  }
  return null;
}

// ---- cases that once went wrong ----
const run = (keys, c = new Calc(engine)) => { for (const k of keys.split(' ')) { c.press(k); assert.equal(problem(c, k), null, keys); } return c; };
const COEF = '1 1 1 eq 2 eq 3 eq 9 5 eq 3 eq 2 eq';
const answer = c => JSON.stringify(c.view());

test('EQN: a cell emptied or cancelled while editing does not block =', () => {
  const want = answer(run('mode 5 1 ' + COEF + ' eq'));
  for (const extra of ['2 del', 'hyp ac', 'hyp 1 del', 'shift 7 ac', 'shift 8 ac', 'shift 7 0 1 del', 'neg del', 'shift del', '7 ac']) {
    const c = run(`mode 5 1 ${COEF} ${extra}`);
    assert.equal(c.grid.ed, null, extra);
    run('eq', c);
    assert.equal(c.screen, 'roots', extra);
    assert.equal(answer(c), want, extra);
    assert.ok(Math.abs(c.roots[0].re - 5 / 143) < 1e-12);
  }
});
test('hyp and CONST still type into a cell', () => {
  assert.ok(Math.abs(run('mode 5 1 hyp 1 1 rp eq').coef[0][0].v - Math.sinh(1)) < 1e-9);
  assert.equal(run('mode 5 1 shift 7 2 8 eq').coef[0][0].v, 299792458);
});
test('OFF then ON, and ON alone, return to the start of the mode', () => {
  for (const on of ['on', 'shift ac on']) {
    for (const start of ['mode 5 1', `mode 5 1 ${COEF} eq`]) {
      const c = run(`${start} ${on}`);
      assert.deepEqual([c.mode, c.screen, c.menu.counts[0]], ['EQN', 'menu', 4]);
      assert.equal(run('1', c).screen, 'grid');
    }
    assert.deepEqual((c => [c.mode, c.screen])(run(`mode 7 alpha rp ${on}`)), ['TABLE', 'func']);
  }
});
test('MODE, SETUP and CLR over a type menu come back to it', () => {
  for (const mode of ['5', '3']) {
    for (const keys of ['mode ac', 'shift mode ac', 'shift mode 4', 'shift mode 2', 'shift mode down 6 right ac']) {
      const c = run(`mode ${mode} ${keys}`);
      assert.deepEqual([c.screen, c.menu.counts[0]], ['menu', mode === '5' ? 4 : 8], keys);
      assert.equal(run('1', c).screen, 'grid', keys);
    }
  }
});
test('errors in EQN and TABLE lead back to the same screen', () => {
  for (const k of ['ac', 'left']) {
    assert.equal(run(`mode 5 1 eq ${k}`).screen, 'grid');
    assert.equal(run(`mode 5 1 neg eq ${k}`).screen, 'grid');
    assert.equal(run(`mode 7 alpha rp eq 5 eq 1 eq eq ${k}`).screen, 'func');
  }
});
test('overwrite is only for Linear Display, and its cursor is fully visible', () => {
  assert.equal(run('mode 5 1 1 2 shift del').grid.ed.over, false);
  for (const start of ['shift mode 2', 'shift mode 2 mode 5 1', 'shift mode 2 alpha neg calc', 'mode 3 1']) {
    for (const keys of ['2', '2 2 left', '1 2 left left', '2 '.repeat(25).trim(), '2 '.repeat(25) + 'left left']) {
      const c = run(`${start} ${keys} shift del`), a = draw(c.view(), true).px, b = draw(c.view(), false).px;
      assert.equal(a.filter((d, i) => d !== b[i]).length, 5, `${start} ${keys}`);
    }
  }
  // changing to Natural Display ends overwrite
  assert.equal(run('shift mode 2 1 shift del shift mode 1 1').ed.over, false);
  assert.equal(run('shift mode 2 mode 5 1 1 2 shift del shift mode 1 1').grid.ed.over, false);
});
test('▷ does not cover the cursor', () => {
  run('rp dms 2 del ans left left inv 1 sq ln log dms frac left logab');
  run('ln ln logab ans sub sub logab frac');
  run('mul right sin 4 ln 4 7 ln frac add sub');
});

function makeRandom(seed) { let s = seed; return n => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return (s >> 8) % n; }; }
const logged = [];
const realError = console.error;

for (const [name, start] of Object.entries(START)) {
  test(`random keys: ${name}`, () => {
    const found = new Map();
    console.error = (...a) => logged.push(a.map(x => (x && x.stack) || String(x)).join(' ').slice(0, 300));
    try {
      for (let run = 0; run < 60; run++) {
        const rnd = makeRandom(1000 + run * 7919 + name.length);
        const c = new Calc(engine), seq = start ? start.split(' ') : [];
        seq.forEach(k => c.press(k));
        const note = what => { const id = what.replace(/\d+/g, '#'); if (!found.has(id)) found.set(id, `${what}\n     keys: ${seq.slice(-14).join(' ')}`); };
        for (let i = 0; i < 40; i++) {
          const k = KEYS[rnd(KEYS.length)];
          seq.push(k); c.press(k);
          const bad = problem(c, k);
          if (bad) { note(bad); break; }
          if (logged.length) { note('internal error: ' + logged.splice(0)[0]); break; }
        }
        // an error must lead back to editing
        if (c.shift) c.press('shift');
        if (c.alpha) c.press('alpha');
        if (!c.off && c.phase === 'error' && c.screen === 'calc') {
          c.press('left');
          if (c.phase === 'error') note('◀ does not leave the error message');
        }
        // AC must always get out of menus, prompts and messages
        if (!c.off) {
          for (let i = 0; i < 6; i++) c.press('ac');
          if (!['calc', 'grid', 'func', 'menu'].includes(c.screen) || (c.screen === 'calc' && c.phase !== 'edit')) note(`AC stays on "${c.screen}/${c.phase}"`);
          const bad = problem(c, 'ac');
          if (bad) note('after AC: ' + bad);
        }
        // OFF and ON must come back to a working screen of the same mode
        const mode = c.mode;
        c.press('on'); problem(c, 'on'); c.press('shift'); c.press('ac'); c.press('on');
        if (c.off) note('ON does not switch on');
        const bad = problem(c, 'on');
        if (bad) note('after OFF and ON: ' + bad);
        if (c.mode !== mode) note(`OFF and ON changed the mode from ${mode} to ${c.mode}`);
      }
    } finally { console.error = realError; }
    assert.equal([...found.values()].join('\n  '), '');
  });
}
