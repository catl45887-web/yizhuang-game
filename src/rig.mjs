// 角色骨架：把分层人物按姿态参数拼回画面。
// 母画布 1024×1536，脚点在 (512, 1508)；所有姿态都在母坐标系里做局部变换。
import {manifest, img} from './assets.mjs';
import {clamp, lerp, ease} from './util.mjs';

const FOOT = {x: 512, y: 1508};
const SILK_STRIPS = 26;

const DEFAULTS = {
  breath: 0,        // 呼吸 0..1
  headTurn: 0,      // 头转 -1..1
  lean: 0,          // 上身倾 -1..1
  sway: 0,          // 下摆摆 -1..1
  walk: 0,          // 行走相位 0..1（0 为站立）
  turn: 0,          // 转身 -1..1
  bow: 0,           // 屈身 0..1
  wingLen: 1,       // 帽翅长度倍率
  armLift: 0,       // 抬臂 0..1
  silkLen: 1,       // 长绸长度倍率
  silkWave: 0,      // 长绸波动相位
  silkAmp: .28,     // 长绸摆幅
  crouch: 0,        // 蹲
  hop: 0,           // 踮脚
};

export class Rig {
  constructor(name) {
    this.name = name;
    const data = manifest.characters[name];
    if (!data) throw new Error(`未知角色 ${name}`);
    this.w = data.w;
    this.h = data.h;
    this.layers = data.layers.map(l => ({...l, image: null}));
    this.pose = {...DEFAULTS};
    this.opacity = 1;
    this.tint = null;
  }

  get ready() { return this.layers.every(l => l.image); }

  load() {
    return Promise.all(this.layers.map(l => new Promise(resolve => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => { l.image = image; resolve(); };
      image.onerror = () => resolve();
      image.src = new URL(l.file, new URL('../assets/', import.meta.url)).href;
    })));
  }

  set(patch) { Object.assign(this.pose, patch); return this; }
  reset() { this.pose = {...DEFAULTS}; return this; }

  // x, ground 为世界坐标；scale 为「母画布 1536 高」对应多少世界单位。
  draw(ctx, x, ground, scale) {
    const p = this.pose;
    const s = scale / 1536;
    ctx.save();
    ctx.globalAlpha = this.opacity;
    ctx.translate(x, ground);
    if (p.turn) ctx.rotate(p.turn * .028);
    ctx.scale(s, s);
    ctx.translate(-FOOT.x, -FOOT.y);

    for (const layer of this.layers) {
      if (!layer.image) continue;
      this.drawLayer(ctx, layer, p);
    }
    ctx.restore();
  }

  drawLayer(ctx, layer, p) {
    const [bx, by, bw, bh] = layer.box;
    const [ax, ay] = layer.anchor;
    const image = layer.image;
    const role = layer.role;
    const name = layer.name;

    ctx.save();

    // 头与发冠：绕颈点轻转。
    if (/head|_crown/.test(name)) {
      ctx.translate(ax, ay);
      ctx.rotate(p.headTurn * .055 - p.lean * .02);
      ctx.translate(-ax, -ay);
    }

    // 乌纱帽：跟头，略滞后。
    if (name === '03_hat') {
      ctx.translate(ax, ay);
      ctx.rotate(p.headTurn * .07);
      ctx.translate(-ax, -ay);
    }

    // 展角（帽翅）：以帽心为轴按倍率伸缩，并随头微转。
    if (role === 'wing') {
      const cx = (bx + bw / 2);
      ctx.translate(cx, ay);
      ctx.rotate(p.headTurn * .09);
      ctx.scale(p.wingLen, 1);
      ctx.translate(-cx, -ay);
      if (p.wingLen < .999) {
        // 缩短时补一段帽后短翅，遮住裁切边。
        ctx.globalAlpha *= .98;
      }
    }

    // 躯干：呼吸与倾身。
    if (name === '02_body') {
      ctx.translate(ax, ay);
      ctx.rotate(p.lean * .02);
      ctx.scale(1 + p.breath * .004, 1 - p.breath * .006);
      ctx.translate(-ax, -ay);
      ctx.translate(p.lean * 5, p.crouch * 6 - p.hop * 2);
    }

    // 下裙：整体微摆 + 底部横向错位。
    if (name === '01_skirt') {
      ctx.translate(ax, ay);
      ctx.rotate(p.sway * .012 + p.turn * .05);
      ctx.scale(1 + Math.abs(p.sway) * .008, 1 + p.crouch * .03);
      ctx.translate(-ax, -ay);
      ctx.translate(p.turn * 9 + p.sway * 4, p.crouch * 5);
    }

    // 广袖：绕肩抬落。
    if (/arm_screen/.test(name)) {
      const dir = /left/.test(name) ? -1 : 1;
      ctx.translate(ax, ay);
      ctx.rotate(p.armLift * .22 * dir * (p.turn ? .6 : 1));
      ctx.translate(-ax, -ay);
    }

    // 腰带、笏板、手：跟躯干。
    if (name === '07_belt' || name === '08_prop_hu_ban' || name === '09_hand_center' || name === '05_red_ribbon') {
      ctx.translate(p.lean * 4, p.crouch * 5);
    }

    if (name === '00_feet') {
      ctx.translate(p.turn * 6, -p.hop * 4);
    }

    if (role === 'silkLower' || role === 'silkUpper') {
      this.drawSilk(ctx, layer, p);
      ctx.restore();
      return;
    }

    ctx.translate(bx, by);
    ctx.drawImage(image, 0, 0);
    ctx.restore();
  }

  // 长绸：按水平条带做行位移，锚点固定在顶端，越往下越自由。
  drawSilk(ctx, layer, p) {
    const [bx, by, bw, bh] = layer.box;
    const image = layer.image;
    const lower = layer.role === 'silkLower';
    const amp = (lower ? 1 : -1) * p.silkAmp * (0.55 + Math.abs(p.turn) * 1.5);
    const stretch = p.silkLen;
    const phase = p.silkWave + (lower ? 1.9 : 0);
    const dir = lower ? 1 : -1;
    const n = SILK_STRIPS;

    ctx.save();
    ctx.translate(bx, by);
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n;
      const w0 = (u) => {
        const k = Math.pow(u, 1.25);
        return amp * 26 * k * Math.sin(u * 3.5 + phase) * dir
          + p.turn * 22 * k * dir;
      };
      const dx0 = w0(u0), dx1 = w0(u1);
      const sy0 = u0 * bh * stretch, sy1 = u1 * bh * stretch;
      const dy = Math.sin(u0 * 4 + phase * .7) * amp * 10 * u0 * p.silkLen;
      const sh = Math.max(1, (sy1 - sy0) + 1);
      ctx.save();
      ctx.translate(dx0, sy0 + dy);
      ctx.transform(1, 0, (dx1 - dx0) / (sh * .98 + 1), 1, 0, 0);
      ctx.drawImage(image, 0, u0 * image.height, image.width,
        Math.min(image.height - u0 * image.height, image.height / n + 1.5),
        0, 0, bw, sh);
      ctx.restore();
    }
    ctx.restore();
  }
}

// 简易姿态混合：走动时上下起伏与摆裙。
export function walkPose(t, dir = 1) {
  const phase = t * Math.PI * 2;
  return {
    walk: 1,
    breath: .5 + .5 * Math.sin(phase),
    sway: Math.sin(phase) * dir,
    hop: Math.max(0, Math.sin(phase * 2)) * .6,
    lean: Math.sin(phase) * .5 * dir,
  };
}

export function idlePose(t, seed = 0) {
  const a = Math.sin(t * 1.1 + seed);
  const b = Math.sin(t * .63 + seed * 2.1);
  return {
    breath: (a * .5 + .5),
    headTurn: b * .28,
    sway: a * .18,
    lean: b * .1,
  };
}
