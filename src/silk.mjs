// 势点排演：按住光点后才启鼓点条，实景绘制花篮与台口灯障碍物，拖出回身轨迹、听鼓松手。
import {el, qs, clamp, lerp} from './util';
import {VERDICT2} from './data';
import {sfx} from './audio';

const AXIS = {x: .586, y: .614};        // 轴心（相对画面）
const BASKET = {x: .81, y: .644, r: .056};
const START = -2.42;                     // 起手角
const END_A = 2.34;                      // 可拖到的最远
const SQUASH = .46;
const DWELL = 4400;                      // 鼓点走完的时间

const BEATS = [
  {k: 1, file: 'stage4/beat1.webp'},
  {k: 2, file: 'stage4/beat2.webp'},
  {k: 3, file: 'stage4/beat3.webp'},
  {k: 4, file: 'stage4/beat4.webp'},
];

export class Silk {
  constructor() {
    this.layer = qs('#silk-layer');
    this.layer.innerHTML = `
      ${BEATS.map(b => `<div class="silk-bg" data-k="${b.k}" style="background-image:url('./assets/${b.file}')"></div>`).join('')}
      <div class="silk-layer-veil"></div>
      <canvas id="silk-canvas"></canvas>
      <div class="handle" hidden><i></i></div>
      <div class="drum-meter" hidden><div class="window"></div><i class="tick"></i></div>
      <p class="silk-tip" hidden></p>
      <div class="silk-words" hidden></div>`;
    this.bgs = [...this.layer.querySelectorAll('.silk-bg')];
    this.canvas = qs('#silk-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.handle = this.layer.querySelector('.handle');
    this.meter = this.layer.querySelector('.drum-meter');
    this.meterWin = this.layer.querySelector('.drum-meter .window');
    this.tick = this.layer.querySelector('.tick');
    this.tip = this.layer.querySelector('.silk-tip');
    this.words = this.layer.querySelector('.silk-words');
    this.angle = START;
    this.dragging = false;
    this.startedDrag = false;
    this.drumT = -1;
    this.beat = 1;
    this.margin = 0;
    this.outerTrack = false;
    this.winStart = 0.56;
    this.winEnd = 0.80;
    this._bind();
  }

  _size() {
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(2, Math.round(r.width * devicePixelRatio));
    this.canvas.height = Math.max(2, Math.round(r.height * devicePixelRatio));
    this.ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    this.w = r.width; this.h = r.height;
  }

  _pt(angle, k = 1) {
    const R = Math.min(this.w, this.h) * .40 * k;
    return {
      x: AXIS.x * this.w + Math.cos(angle) * R,
      y: AXIS.y * this.h + Math.sin(angle) * R * SQUASH,
    };
  }

  _bind() {
    const down = (e) => {
      if (this.done || this.layer.hidden) return;
      if (e.target.closest('.silk-words')) return;
      this.dragging = true;
      this.handle.classList.add('grab');
      if (!this.startedDrag) {
        this.startedDrag = true;
        this.drumT = 0;
        this.tip.textContent = '顺弧拖绸，避开花篮与台口灯；鼓点落进金区时松手！';
        sfx.drum?.(false);
      }
      this._point(e);
    };
    const move = (e) => { if (this.dragging) this._point(e); };
    const up = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.handle.classList.remove('grab');
      this.release(false);
    };
    this.layer.addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    addEventListener('resize', () => { if (!this.layer.hidden) { this._size(); this._draw(); } });
  }

  _point(e) {
    const r = this.canvas.getBoundingClientRect();
    const cx = AXIS.x * r.width, cy = AXIS.y * r.height;
    const dx = (e.clientX - r.left - cx) / (Math.min(r.width, r.height) * .40);
    const dy = (e.clientY - r.top - cy) / (Math.min(r.width, r.height) * .40 * SQUASH);
    let a = Math.atan2(dy, dx);
    if (a > Math.PI / 2) a = Math.PI / 2;
    this.angle = clamp(Math.max(a, START), START, END_A);
    const k = (this.angle - START) / (END_A - START);
    const b = k < .26 ? 1 : k < .55 ? 2 : k < .82 ? 3 : 4;
    if (b !== this.beat) { this.beat = b; this._bg(b); sfx.wood?.(); }
  }

  _bg(n) {
    this.bgs.forEach((d) => d.classList.toggle('on', Number(d.dataset.k) === n));
  }

  setEffects({margin = 0, outerTrack = false, windowBonus = 0} = {}) {
    this.margin = margin;
    this.outerTrack = outerTrack;
    const extra = clamp(windowBonus / 1000, 0, 0.08);
    this.winStart = 0.56 - extra * 0.5;
    this.winEnd = 0.80 + extra * 0.5;
    if (this.meterWin) {
      this.meterWin.style.left = `${this.winStart * 100}%`;
      this.meterWin.style.width = `${(this.winEnd - this.winStart) * 100}%`;
    }
  }

  async run(p) {
    this.p = p;
    this.done = false;
    this.startedDrag = false;
    this.dragging = false;
    this.angle = START;
    this.beat = 1;
    this._bg(1);
    this.layer.hidden = false;
    this.words.hidden = true;
    this.words.innerHTML = '';
    this.tip.hidden = false;
    this.meter.hidden = false;
    this.handle.hidden = false;
    this.tick.style.left = '0%';
    this.drumT = -1; // 按住光点后才启鼓点条，不提前偷跑！
    this.paused = false;
    this._lastT = 0;
    if (this.meterWin) {
      this.meterWin.style.left = `${this.winStart * 100}%`;
      this.meterWin.style.width = `${(this.winEnd - this.winStart) * 100}%`;
    }
    this._size();
    await new Promise((r) => setTimeout(r, 30));
    this._size();
    this._draw();
    this._loop();
    this.tip.textContent = '按住金色光点开始拖绸（按住后鼓点条才走动），避开右侧花篮与台口灯，合鼓松手。';
    this._raf = requestAnimationFrame(this._tick);
    return new Promise((res) => { this._resolve = res; });
  }

  _tick = (now) => {
    if (this.done) return;
    if (this.paused) { this._lastT = 0; }
    else if (this.drumT >= 0) {
      // 时间戳驱动：120Hz/60Hz 下鼓点窗口一致
      const dt = this._lastT ? Math.min(64, now - this._lastT) : 16;
      this._lastT = now;
      this.drumT += dt;
      const k = clamp(this.drumT / DWELL, 0, 1);
      this.tick.style.left = `${k * 100}%`;
      if (k >= 1) { this.drumT = -1; this.release(true); return; }
    } else this._lastT = 0;
    this._raf = requestAnimationFrame(this._tick);
  };

  setPaused(v) { this.paused = !!v; this._lastT = 0; }

  _loop = () => {
    if (this.done) return;
    if (!this.paused) this._draw();
    this._rafDraw = requestAnimationFrame(this._loop);
  };

  _drawObstacles(ctx, danger) {
    // 1. 真实绘制右侧花篮障碍物
    const b = this._basketPt();
    const br = BASKET.r * this.w;
    ctx.save();
    // 警戒虚线圈
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = danger ? 2.4 : 1.3;
    ctx.strokeStyle = danger ? 'rgba(232,92,64,.95)' : 'rgba(232,174,116,.48)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, br + 8, (br + 8) * SQUASH, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 竹编花篮剪影与花枝
    ctx.fillStyle = danger ? 'rgba(180,58,42,.55)' : 'rgba(54,36,24,.78)';
    ctx.strokeStyle = danger ? '#f0826c' : '#d6b072';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(b.x - 18, b.y - 4);
    ctx.lineTo(b.x + 18, b.y - 4);
    ctx.lineTo(b.x + 12, b.y + 18);
    ctx.lineTo(b.x - 12, b.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 提梁
    ctx.beginPath();
    ctx.arc(b.x, b.y - 4, 17, Math.PI, 0);
    ctx.stroke();
    // 几朵点彩落花
    for (const [ox, oy, col] of [[-7, -9, '#e7a896'], [2, -13, '#f2d39c'], [9, -8, '#df8f7d']]) {
      ctx.beginPath();
      ctx.arc(b.x + ox, b.y + oy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    }
    ctx.fillStyle = danger ? '#ff9d8a' : 'rgba(246,226,188,.85)';
    ctx.font = '12px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('花篮（忌碰）', b.x, b.y + 34);
    ctx.restore();

    // 2. 底部台口煤油灯警戒线
    const lampY = this.h * .86;
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = 'rgba(242,188,98,.48)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(this.w * .16, lampY);
    ctx.lineTo(this.w * .84, lampY);
    ctx.stroke();
    ctx.setLineDash([]);
    // 3 盏微光台口灯
    for (const lx of [.32, .52, .72]) {
      const x = this.w * lx;
      const g = ctx.createRadialGradient(x, lampY + 4, 0, x, lampY + 4, 24);
      g.addColorStop(0, 'rgba(255,220,145,.82)');
      g.addColorStop(1, 'rgba(255,200,110,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, lampY + 4, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff0c8';
      ctx.beginPath();
      ctx.arc(x, lampY + 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(244,214,158,.78)';
    ctx.font = '11px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('台口煤油灯（不许扫灯）', this.w * .52, lampY + 24);
    ctx.restore();
  }

  _draw() {
    const ctx = this.ctx;
    if (!this.w) this._size();
    ctx.clearRect(0, 0, this.w, this.h);
    const p = this.p ?? {radius: 330};
    const tracks = this.outerTrack ? 4 : 3;
    const ringK = [.30, .64, 1, 1.28];
    const hasGoldSyn = (p.synergies ?? []).length > 0;
    const colors = hasGoldSyn
      ? ['218,198,224', '242,224,186', '252,216,136', '208,236,214']
      : ['198,188,214', '228,214,228', '246,228,192', '208,226,214'];

    const danger = this._danger();
    this._drawObstacles(ctx, danger);

    // 可走的整段：细虚点
    for (let i = 0; i <= 40; i++) {
      const q = this._pt(lerp(START, END_A, i / 40));
      ctx.beginPath();
      ctx.arc(q.x, q.y, 1.3, 0, 7);
      ctx.fillStyle = 'rgba(246,232,206,.26)';
      ctx.fill();
    }

    // 已走过的一段：三条（或四条）不同延迟的轨迹
    for (let i = 0; i < tracks; i++) {
      const k = ringK[i];
      const pts = [];
      const n = 46;
      const lag = i * .05;
      const to = lerp(START, this.angle, 1 - lag);
      const rad = k + (i === tracks - 1 ? (p.radius - 330) / 1400 : 0);
      for (let j = 0; j <= n; j++) pts.push(this._pt(lerp(START, to, j / n), rad));
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const stroke = (w, color) => {
        ctx.beginPath();
        pts.forEach((q, j) => (j ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.lineWidth = w;
        ctx.strokeStyle = color;
        ctx.stroke();
      };
      stroke(9 + i * 2, 'rgba(22,14,22,.4)');
      const g = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
      const a0 = i === tracks - 1 ? .14 : .26;
      g.addColorStop(0, `rgba(${colors[i]},${a0})`);
      g.addColorStop(.6, `rgba(${colors[i]},.84)`);
      g.addColorStop(1, `rgba(${colors[i]},1)`);
      stroke(i === tracks - 1 && this.outerTrack ? 2.8 : 5 + i * 2.4, g);
      // 会扫到花篮的段落压赤色
      for (let j = 0; j < pts.length - 1; j++) {
        const m = {x: (pts[j].x + pts[j + 1].x) / 2, y: (pts[j].y + pts[j + 1].y) / 2};
        if (this._nearBasket(m, i === 2 ? .045 : .065)) {
          ctx.beginPath();
          ctx.moveTo(pts[j].x, pts[j].y);
          ctx.lineTo(pts[j + 1].x, pts[j + 1].y);
          ctx.lineWidth = 7 + i * 2;
          ctx.strokeStyle = 'rgba(218,84,58,.94)';
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 落点光
    const q = this._pt(this.angle);
    const glow = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 58);
    glow.addColorStop(0, 'rgba(255,240,200,.92)');
    glow.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(q.x, q.y, 58, 0, 7); ctx.fill();
    this.handle.style.transform = `translate(${q.x}px, ${q.y}px)`;
  }

  _basketPt() { return {x: BASKET.x * this.w, y: BASKET.y * this.h}; }

  _nearBasket(pt, pad) {
    const b = this._basketPt();
    const totalMargin = this.margin + (this.p?.silkMarginBonus ?? 0);
    return Math.hypot(pt.x - b.x, pt.y - b.y) < BASKET.r * this.w + pad * this.w - totalMargin * this.w;
  }

  _danger() {
    const p = this.p ?? {radius: 330};
    const rad = 1 + (p.radius - 330) / 1400;
    for (let i = 0; i <= 40; i++) {
      if (this._nearBasket(this._pt(lerp(START, this.angle, i / 40), rad), .008)) return true;
    }
    return false;
  }

  evaluate(drumOk) {
    const swept = this.angle - START;
    const shi = swept >= 1.45;
    const hit = this._danger();
    const p = this.p ?? {radius: 330};
    const rad = 1 + (p.radius - 330) / 1400;
    const low = (() => {
      for (let i = 0; i <= 40; i++) {
        const q = this._pt(lerp(START, this.angle, i / 40), rad);
        if (q.y > this.h * .86) return true;
      }
      return false;
    })();
    return {shi, jing: !hit, safe: !low, drum: drumOk, pass: shi && !hit && !low && drumOk, swept};
  }

  release(forced) {
    if (this.done) return;
    this.done = true;
    cancelAnimationFrame(this._raf);
    cancelAnimationFrame(this._rafDraw);
    this.drumT = -1;
    this.tip.hidden = true;
    this.meter.hidden = true;
    this.handle.hidden = true;
    const k = parseFloat(this.tick.style.left || '0') / 100;
    const drumOk = forced ? false : (k >= this.winStart && k <= this.winEnd);
    const res = this.evaluate(drumOk);
    sfx[res.pass ? 'ok' : 'fail']?.();
    this._verdict(res);
  }

  _verdict(res) {
    this.words.hidden = false;
    this.words.innerHTML = '';
    for (const [k, ok] of [['shi', res.shi], ['jing', res.jing], ['xian', res.safe], ['drum', res.drum]]) {
      const v = VERDICT2[k];
      this.words.append(el('div', {class: `word ${ok ? 'ok' : 'no'}`},
        el('b', {text: v.label}), el('span', {text: ok ? v.ok : v.no})));
    }
    this.words.append(el('div', {class: 'words-actions'},
      el('button', {class: 'btn ghost', text: '再走一遍', onclick: () => this.retry()}),
      el('button', {class: 'btn line', text: '回案上', onclick: () => this._finish('back', res)}),
      el('button', {class: 'btn primary', text: '就这样上台', onclick: () => this._finish('go', res)}),
    ));
  }

  retry() {
    this.done = false;
    this.startedDrag = false;
    this.dragging = false;
    this.words.hidden = true;
    this.handle.hidden = false;
    this.meter.hidden = false;
    this.tip.hidden = false;
    this.tip.textContent = '按住金色光点开始拖绸，避开花篮与台口灯，合鼓松手。';
    this.angle = START;
    this.beat = 1;
    this._bg(1);
    this.tick.style.left = '0%';
    this.drumT = -1;
    this._loop();
    this._raf = requestAnimationFrame(this._tick);
  }

  _finish(kind, res) {
    cancelAnimationFrame(this._raf);
    cancelAnimationFrame(this._rafDraw);
    this.words.hidden = true;
    this.layer.hidden = true;
    const resolve = this._resolve;
    this._resolve = null;
    resolve?.({...res, kind});
  }

  close() {
    cancelAnimationFrame(this._raf);
    cancelAnimationFrame(this._rafDraw);
    this.dragging = false;
    this.startedDrag = false;
    this.done = true;
    this.drumT = -1;
    this.tip.hidden = true;
    this.meter.hidden = true;
    this.handle.hidden = true;
    this.words.hidden = true;
    this.layer.hidden = true;
    this._resolve = null;
  }
}
