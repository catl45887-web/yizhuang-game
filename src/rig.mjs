// 角色骨架：把分层人物按姿态参数拼回画面。
// 母画布 1024×1536，脚点在 (512, 1508)；所有姿态都在母坐标系里做局部变换。
import {manifest, img, assetUrl, load} from './assets';
import {clamp, lerp, ease} from './util';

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
  sleeveLen: 1,     // 水袖长度倍率
  bulk: 1,          // 衣身阔度倍率
};

// 染色的色相与提亮量：'color' 混合保留原画明度，再用 overlay 提亮。
const DYE_TONE = {
  moon: {color: '#b9c8c4', lift: .34},
  amber: {color: '#c98f3e', lift: .16},
  indigo: {color: '#3f5578', lift: .04},
};

let _motifTile = null;
function motifTile() {
  if (_motifTile) return _motifTile;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const m = cv.getContext('2d');
  m.lineCap = 'round';
  m.strokeStyle = 'rgba(217,183,117,.9)';
  m.lineWidth = 2.4;
  m.beginPath();
  m.arc(28, 34, 12, Math.PI * .15, Math.PI * 1.5);
  m.arc(46, 30, 8, Math.PI * .9, Math.PI * 2.3);
  m.stroke();
  m.beginPath();
  m.arc(70, 74, 10, Math.PI * .2, Math.PI * 1.6);
  m.stroke();
  m.strokeStyle = 'rgba(30,26,36,.55)';
  m.lineWidth = 1.4;
  m.beginPath();
  m.moveTo(10, 80);
  m.quadraticCurveTo(30, 66, 52, 82);
  m.stroke();
  _motifTile = cv;
  return cv;
}

// 绣样密度：密绣通身、点绣只留上身、留白只余下摆边缘。
function motifAlpha(name, stitch) {
  const body = /02_body/.test(name);
  const skirt = /01_skirt/.test(name);
  if (stitch === 'dense') return body || skirt ? .3 : .12;
  if (stitch === 'cloud') return body ? .2 : 0;
  if (stitch === 'edge') return skirt ? .1 : 0;
  return body || skirt ? .14 : 0;
}

function tintLayer(image, tone, alpha) {
  const cv = document.createElement('canvas');
  cv.width = image.width;
  cv.height = image.height;
  const g = cv.getContext('2d');
  g.drawImage(image, 0, 0);
  g.globalCompositeOperation = 'color';
  g.fillStyle = tone.color;
  g.fillRect(0, 0, cv.width, cv.height);
  if (tone.lift > 0) {
    g.globalCompositeOperation = 'overlay';
    g.fillStyle = `rgba(255,252,244,${tone.lift})`;
    g.fillRect(0, 0, cv.width, cv.height);
  }
  if (alpha > 0) {
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = alpha;
    g.fillStyle = g.createPattern(motifTile(), 'repeat');
    g.fillRect(0, 0, cv.width, cv.height);
    g.globalAlpha = 1;
  }
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(image, 0, 0);
  return cv;
}

// 整身一张图时，这些部位不该跟着衣料染色：沿用既有部件图的轮廓当遮罩。
// box 为母坐标系里的 [x0,y0,x1,y1]，与分层拼装时的落位一致。
const FLAT_KEEP = {
  song: [
    {file: 'char/song_n1_prop_staff.webp', box: [58, 127, 963, 199]},
    {file: 'char/song_00_feet.webp', box: [174, 1390, 740, 1531]},
    {file: 'char/song_03_hat.webp', box: [245, 7, 650, 176]},
    {file: 'char/song_04_head.webp', box: [386, 84, 593, 325]},
    {file: 'char/song_07_belt.webp', box: [402, 564, 608, 651]},
    {file: 'char/song_08_prop_hu_ban.webp', box: [450, 298, 555, 632]},
    {file: 'char/song_09_hand_center.webp', box: [374, 466, 507, 624]},
  ],
};

const FLAT_DILATE = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2]];

// 整身图的绣样密度：上身一段、下摆一段，中间过渡（对应原来的躯干/下裙两层）。
function flatMotif(stitch) {
  if (stitch === 'dense') return [.3, .3];
  if (stitch === 'cloud') return [.2, 0];
  if (stitch === 'edge') return [0, .1];
  return [.14, .14];
}

// 只染衣料：整图上色后，用「原图 alpha 减去部件 alpha」把颜色限制在衣身上。
function tintFlat(image, tone, stitch, keep) {
  const w = image.width, h = image.height;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.drawImage(image, 0, 0);
  g.globalCompositeOperation = 'color';
  g.fillStyle = tone.color;
  g.fillRect(0, 0, w, h);
  if (tone.lift > 0) {
    g.globalCompositeOperation = 'overlay';
    g.fillStyle = `rgba(255,252,244,${tone.lift})`;
    g.fillRect(0, 0, w, h);
  }
  const [top, bottom] = flatMotif(stitch);
  if (top > 0 || bottom > 0) {
    const mc = document.createElement('canvas');
    mc.width = w; mc.height = h;
    const m = mc.getContext('2d');
    m.fillStyle = m.createPattern(motifTile(), 'repeat');
    m.fillRect(0, 0, w, h);
    const grad = m.createLinearGradient(0, h * .1, 0, h * .98);
    grad.addColorStop(0, `rgba(255,255,255,${top})`);
    grad.addColorStop(.42, `rgba(255,255,255,${top})`);
    grad.addColorStop(.56, `rgba(255,255,255,${bottom})`);
    grad.addColorStop(1, `rgba(255,255,255,${bottom})`);
    m.globalCompositeOperation = 'destination-in';
    m.fillStyle = grad;
    m.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-atop';
    g.drawImage(mc, 0, 0);
  }
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(image, 0, 0);
  const parts = keep.filter(k => k.image);
  if (parts.length) {
    // 部件轮廓外扩 2px 盖住整身图的抗锯齿边，再把 alpha 四次方：
    // 淡阴影（如颌下投影）不该挡住衣料染色，只有实心的帽/脸/手/道具才留原色。
    const pc = document.createElement('canvas');
    pc.width = w; pc.height = h;
    const pg = pc.getContext('2d');
    for (const [dx, dy] of FLAT_DILATE) {
      for (const k of parts) pg.drawImage(k.image, k.box[0] + dx, k.box[1] + dy);
    }
    pg.globalCompositeOperation = 'destination-in';
    pg.drawImage(pc, 0, 0);
    pg.drawImage(pc, 0, 0);
    const mask = document.createElement('canvas');
    mask.width = w; mask.height = h;
    const mg = mask.getContext('2d');
    mg.drawImage(image, 0, 0);
    mg.globalCompositeOperation = 'destination-out';
    mg.drawImage(pc, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0);
  }
  return cv;
}

export class Rig {
  constructor(name) {
    this.name = name;
    const data = manifest.characters[name];
    if (!data) throw new Error(`未知角色 ${name}`);
    this.w = data.w;
    this.h = data.h;
    this.layers = data.layers.map(l => ({...l, image: null, flat: /complete_actor/.test(l.name)}));
    this.flat = this.layers.some(l => l.flat);
    // 整身图染色时借既有部件轮廓留出帽、脸、手、道具，素材本身不改。
    this.keep = this.flat ? (FLAT_KEEP[name] ?? []).map(k => ({...k, image: null})) : [];
    this.pose = {...DEFAULTS};
    this.opacity = 1;
    this.tint = null;
  }

  get ready() { return this.layers.every(l => l.image); }

  load() {
    const jobs = this.layers.map(l => new Promise(resolve => {
      const cached = img(l.file);
      if (cached) { l.image = cached; resolve(); return; }
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => { l.image = image; resolve(); };
      image.onerror = () => resolve();
      image.src = assetUrl(l.file);
    }));
    for (const k of this.keep) jobs.push(load(k.file).then(im => { k.image = im; }));
    return Promise.all(jobs);
  }

  set(patch) { Object.assign(this.pose, patch); return this; }
  reset() { this.pose = {...DEFAULTS}; return this; }

  // 把工作台定稿的衣式落到人物上：染色、绣样、翅长、袖长、绸长与摆幅。
  setCostume(chapter, c) {
    const key = chapter + '|' + JSON.stringify(c);
    if (key === this._costumeKey) return this;
    this._costumeKey = key;
    const tone = DYE_TONE[chapter === 1 ? c.dye : 'moon'] ?? DYE_TONE.moon;
    const garment = chapter === 1
      ? /^(01_skirt|02_body|0[56]_arm_screen|00_complete_actor)/
      : /^(01_skirt|02_body|0[67]_arm_screen|05_red_ribbon|00_complete_actor)/;
    const stitch = chapter === 1 ? c.stitch : undefined;
    for (const layer of this.layers) {
      // 整身图只在配了部件遮罩时才染色（周师傅）；天女整图保留原画色彩。
      layer.tinted = layer.image && garment.test(layer.name)
        ? (layer.flat
          ? (this.keep.length ? tintFlat(layer.image, tone, stitch, this.keep) : null)
          : tintLayer(layer.image, tone, motifAlpha(layer.name, stitch)))
        : null;
    }
    const p = this.pose;
    if (chapter === 1) {
      p.wingLen = {long: 1, mid: .74, short: .5}[c.wings] ?? 1;
      p.bulk = {mantle: 1.05, fitted: .96, pleat: .9}[c.cut] ?? 1;
      p.sleeveLen = 1;
      p.silkLen = 1;
      p.silkAmp = .28;
    } else {
      p.wingLen = 1;
      p.bulk = 1;
      p.sleeveLen = {short: .82, mid: 1, long: 1.22}[c.sleeve] ?? 1;
      p.silkLen = {one: 1, two: 1.32, three: 1.66}[c.silk] ?? 1;
      p.silkAmp = {light: .42, mid: .28, heavy: .16}[c.weight] ?? .28;
    }
    return this;
  }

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
    const image = layer.flat ? layer.image : (layer.tinted || layer.image);
    const role = layer.role;
    const name = layer.name;

    ctx.save();

    // 整身一张图：没有可单独变换的部件，改以脚点为轴做整体呼吸、倾身与挪步。
    if (layer.flat) {
      ctx.translate(FOOT.x, FOOT.y);
      ctx.rotate(p.lean * .014 + p.sway * .006);
      ctx.scale((1 + p.breath * .004) * p.bulk, 1 - p.breath * .006 + p.crouch * .02);
      ctx.translate(-FOOT.x, -FOOT.y);
      ctx.translate(p.lean * 5 + p.turn * 7, p.crouch * 6 - p.hop * 3);
    }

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
      ctx.scale((1 + p.breath * .004) * p.bulk, 1 - p.breath * .006);
      ctx.translate(-ax, -ay);
      ctx.translate(p.lean * 5, p.crouch * 6 - p.hop * 2);
    }

    // 下裙：整体微摆 + 底部横向错位。
    if (name === '01_skirt') {
      ctx.translate(ax, ay);
      ctx.rotate(p.sway * .012 + p.turn * .05);
      ctx.scale((1 + Math.abs(p.sway) * .008) * p.bulk, 1 + p.crouch * .03);
      ctx.translate(-ax, -ay);
      ctx.translate(p.turn * 9 + p.sway * 4, p.crouch * 5);
    }

    // 广袖：绕肩抬落；垂袖摆幅小些，避免与衣身脱开。
    if (/arm_screen/.test(name)) {
      const dir = /left/.test(name) ? -1 : 1;
      ctx.translate(ax, ay);
      ctx.rotate(p.armLift * (dir < 0 ? .07 : .1) * dir * (p.turn ? .6 : 1));
      ctx.scale(1, p.sleeveLen);
      ctx.translate(-ax, -ay);
      ctx.translate(p.lean * 4, p.crouch * 5);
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
    if (layer.flat && layer.tinted) ctx.drawImage(layer.tinted, 0, 0);
    ctx.restore();
  }

  // 长绸：按水平条带做行位移，锚点固定在顶端，越往下越自由。
  drawSilk(ctx, layer, p) {
    const [bx, by, bw, bh] = layer.box;
    const image = layer.tinted || layer.image;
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
