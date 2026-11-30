// LCD ghosting. Real passive LCD dots are slow and are never fully clear:
//  - a dot takes a moment to darken and longer to fade (trails);
//  - a dot that is off still shows faintly while the power is on, more so as
//    the contrast is turned up (background ghost).
import { W, H } from './lcd.js';

export const RISE = 40, FALL = 95; // time constants in ms
const DOT = 8;

// Darkness of lit and unlit dots for a contrast of 0 (light) to 10 (dark).
export const ink = contrast => 1 - 0.4 * (1 - contrast / 10) ** 2;
export const ghost = contrast => 0.006 * 1.42 ** contrast;

// One dot (0 = clear, 1 = dark) moving towards its target over dt ms.
export function step(level, target, dt) {
  const next = target + (level - target) * Math.exp(-dt / (target > level ? RISE : FALL));
  return Math.abs(next - target) < 0.01 ? target : next;
}

export class Panel {
  // still: () => true when animation should be skipped
  constructor(canvas, still = () => false) {
    canvas.width = W * DOT; canvas.height = H * DOT;
    this.g = canvas.getContext('2d');
    this.still = still;
    this.level = new Float32Array(W * H);
    this.target = new Uint8Array(W * H);
    this.lit = 1; this.base = 0; this.baseTarget = 0;
    this.frame = 0; this.last = 0; this.stale = true;
    this.tick = this.tick.bind(this);
  }
  // px: dots to show; power: false when the calculator is off
  show(px, contrast, power) {
    const lit = ink(contrast), base = power ? ghost(contrast) : 0;
    if (lit !== this.lit || base !== this.baseTarget) this.stale = true;
    this.lit = lit; this.baseTarget = base;
    this.target.set(px);
    if (this.still()) { this.advance(Infinity); return; }
    if (!this.frame) { this.last = performance.now(); this.frame = requestAnimationFrame(this.tick); }
  }
  tick(now) {
    const dt = Math.max(0, now - this.last);
    this.last = now;
    this.frame = this.advance(dt) ? requestAnimationFrame(this.tick) : 0;
  }
  // Moves every dot on by dt ms, redraws what changed, and returns whether
  // anything is still changing.
  advance(dt) {
    const { g, level, target } = this;
    if (this.base !== this.baseTarget) {
      const d = this.baseTarget - this.base;
      this.base = Math.abs(d) < 0.001 ? this.baseTarget : this.base + d * (1 - Math.exp(-dt / FALL));
      this.stale = true;
    }
    const all = this.stale;
    let busy = this.base !== this.baseTarget;
    this.stale = false;
    g.fillStyle = '#14201f';
    for (let i = 0; i < level.length; i++) {
      const moving = level[i] !== target[i];
      if (!moving && !all) continue;
      if (moving) { level[i] = step(level[i], target[i], dt); if (level[i] !== target[i]) busy = true; }
      const x = (i % W) * DOT, y = Math.floor(i / W) * DOT;
      g.clearRect(x, y, DOT, DOT);
      g.globalAlpha = this.base + (this.lit - this.base) * level[i];
      g.fillRect(x, y, DOT - 1, DOT - 1);
    }
    g.globalAlpha = 1;
    return busy;
  }
}

// ---- status indicators ----
// Every indicator is its own segment on the glass: [id, text, left %, boxed]
const IND = [['S', 'S', 0, 1], ['A', 'A', 4.2, 1], ['M', 'M', 8.6], ['STO', 'STO', 12.4], ['RCL', 'RCL', 18.6], ['STAT', 'STAT', 25], ['CMPLX', 'CMPLX', 32.2],
  ['MAT', 'MAT', 42], ['VCT', 'VCT', 48.4], ['D', 'D', 54.8, 1], ['R', 'R', 59.2, 1], ['G', 'G', 63.6, 1], ['FIX', 'FIX', 67.6], ['SCI', 'SCI', 72.6],
  ['Math', 'Math', 77.9], ['down', '▼', 85], ['up', '▲', 88.6], ['Disp', 'Disp', 92.6]];
export class Status {
  constructor(el) {
    el.innerHTML = IND.map(([id, t, x, box]) => `<span data-i="${id}" class="${box ? 'sq' : ''}" style="left:${x}%">${t}</span>`).join('');
    this.el = el;
    this.seg = [...el.children];
  }
  show(ind, contrast, power) {
    this.el.style.setProperty('--lit', ink(contrast));
    this.el.style.setProperty('--ghost', power ? ghost(contrast) : 0);
    for (const s of this.seg) {
      s.classList.toggle('on', !!ind[s.dataset.i]);
      s.setAttribute('aria-hidden', String(!ind[s.dataset.i]));
    }
  }
}
