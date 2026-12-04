// 舞台：分层背景 + 相机 + 角色 + 粒子。所有坐标在 1672×941 的设计空间里。
import {manifest, img, remember, assetUrl} from './assets';
import {clamp, damp, ease, lerp, rng} from './util';
import {Rig, walkPose, idlePose} from './rig';

export const DW = 1672;
export const DH = 941;

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', {alpha: false});
    this.vw = 1; this.vh = 1; this.ratio = 1;
    this.camera = {cx: DW / 2, cy: DH / 2, zoom: 1, ms: 0};
    this.camFrom = null;
    this.sceneName = null;
    this.sceneFrom = null;
    this.sceneT = 1;
    this.actors = new Map();
    this.particles = [];
    this.overlay = null;
    this.safeBottom = 0;
    this.shakeAmount = 0;
    this.time = 0;
    this.paused = false;
    this.tint = null;
    this.flash = 0;
    this.last = performance.now();
    this.running = true;
    this.onFrame = null;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement ?? canvas);
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  resize() {
    const host = this.canvas.parentElement ?? document.body;
    const rect = host.getBoundingClientRect();
    this.vw = Math.max(320, Math.round(rect.width));
    this.vh = Math.max(240, Math.round(rect.height));
    this.ratio = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.vw * this.ratio);
    this.canvas.height = Math.round(this.vh * this.ratio);
    this.canvas.style.width = this.vw + 'px';
    this.canvas.style.height = this.vh + 'px';
  }

  setSafeBottom(px) { this.safeBottom = px; }

  // ---------------------------------------------------------------- 场景
  scene(name) {
    if (!manifest.backgrounds[name]) throw new Error('未知场景 ' + name);
    if (name === this.sceneName) return;
    this.sceneFrom = this.sceneName;
    this.sceneName = name;
    this.sceneT = this.sceneFrom ? 0 : 1;
  }

  cam(target, ms = 700) {
    this.camFrom = {cx: this.camera.cx, cy: this.camera.cy, zoom: this.camera.zoom, t: 0, ms};
    this.camTarget = {cx: target.cx ?? this.camera.cx, cy: target.cy ?? this.camera.cy, zoom: target.zoom ?? this.camera.zoom};
    if (!ms) Object.assign(this.camera, this.camTarget);
  }

  jump(target) {
    Object.assign(this.camera, target);
    this.camTarget = null; this.camFrom = null;
  }

  // ---------------------------------------------------------------- 角色
  async actor(name, kind, opts = {}) {
    if (this.actors.has(name)) return this.actors.get(name);
    if (kind === 'rig') {
      const rig = new Rig(opts.rig ?? 'song');
      await rig.load();
      const entry = {type: 'rig', rig, x: opts.x ?? 820, ground: opts.ground ?? 760,
        scale: opts.scale ?? 620, hidden: false, alpha: opts.alpha ?? 1, z: opts.z ?? 0,
        aura: opts.aura ?? null, idle: false, walk: false, walkDir: 1,
        seed: opts.seed ?? 0, silkSpeed: opts.silkSpeed ?? 1.1, poseBusy: false};
      this.actors.set(name, entry);
      return entry;
    }
    return null;
  }

  // 骨架姿态补间：只动数值姿态，不切图；暂停期间计时顺延。
  async poseTo(name, patch, ms = 420) {
    const a = this.actors.get(name);
    if (!a || a.type !== 'rig') return;
    const rig = a.rig;
    const keys = Object.keys(patch);
    const from = {};
    for (const k of keys) from[k] = rig.pose[k] ?? 0;
    const wasIdle = a.idle;
    a.idle = false; a.walk = false; a.poseBusy = true;
    let t0 = performance.now();
    let last = t0;
    await new Promise((res) => {
      const step = (now) => {
        if (this.paused) t0 += now - last;
        last = now;
        const k = Math.min(1, (now - t0) / ms);
        const e = ease.inOut(k);
        for (const key of keys) rig.pose[key] = lerp(from[key], patch[key], e);
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    a.poseBusy = false;
    a.idle = wasIdle;
  }

  // 定稿衣式上身：分层骨架 + 染色/绣样/尺寸姿态；旧整身切图演员自动让位。
  async costumeActor(name, who, chapter, costume, opts = {}) {
    const cur = this.get(name);
    if (cur && cur.type !== 'rig') this.remove(name);
    const a = await this.actor(name, 'rig', {rig: who, ...opts});
    a.rig.setCostume(chapter, costume);
    a.aura = opts.aura ?? null;
    a.seed = opts.seed ?? 1;
    a.silkSpeed = opts.silkSpeed ?? 1.1;
    if (opts.alpha !== undefined) a.alpha = opts.alpha;
    a.idle = true;
    return a;
  }

  sprite(name, path, opts = {}) {
    const entry = {type: 'sprite', file: path, image: img(path), x: opts.x ?? 820,
      ground: opts.ground ?? 760, scale: opts.scale ?? 560, alpha: opts.alpha ?? 1,
      hidden: false, z: opts.z ?? 0, flip: !!opts.flip};
    const image = img(path);
    if (image) entry.image = image;
    else {
      const el = new Image();
      el.onload = () => { entry.image = el; remember(path, el); };
      el.src = assetUrl(path);
    }
    this.actors.set(name, entry);
    return entry;
  }

  // 换姿态：同一位置交叉淡入，不瞬切（整身切图，不做分层拼装）。
  async swap(name, path, opts = {}, ms = 340) {
    const a = this.actors.get(name);
    if (!a) return this.sprite(name, path, opts);
    const next = {type: 'sprite', file: path, image: img(path), x: opts.x ?? a.x,
      ground: opts.ground ?? a.ground, scale: opts.scale ?? a.scale,
      alpha: 0, hidden: false, z: a.z, flip: a.flip,
      filter: opts.filter !== undefined ? opts.filter : a.filter,
      aura: opts.aura !== undefined ? opts.aura : a.aura};
    if (!next.image) {
      const el = new Image();
      await new Promise((res) => {
        el.onload = () => { next.image = el; remember(path, el); res(); };
        el.onerror = () => res();
        el.src = assetUrl(path);
      });
    } else if (next.image.decode) {
      await next.image.decode().catch(() => {});
    }
    const key = name + '#in';
    this.actors.set(key, next);
    const fromAlpha = a.alpha;
    const t0 = performance.now();
    await new Promise((res) => {
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms);
        next.alpha = k * (opts.alpha ?? 1);
        a.alpha = fromAlpha * (1 - k);
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    this.actors.delete(key);
    this.actors.delete(name);
    this.actors.set(name, next);
    return next;
  }

  // 整幅背景（四拍舞台），盖在场景之上、角色之下。
  backdrop(path, ms = 600) {
    if (!path) { this.bdFrom = this.backdropFile ? {file: this.backdropFile, a: this.bdAlpha ?? 1} : null; this.backdropFile = null; this.bdT = 0; this.bdMs = ms; return; }
    if (path === this.backdropFile) return;
    this.bdFrom = this.backdropFile ? {file: this.backdropFile, a: this.bdAlpha ?? 1} : null;
    this.backdropFile = path;
    this.bdAlpha = 0;
    this.bdT = 0;
    this.bdMs = ms;
  }

  remove(name) { this.actors.delete(name); }
  get(name) { return this.actors.get(name) ?? null; }
  clearActors() { this.actors.clear(); }

  // ---------------------------------------------------------------- 粒子
  dust(count = 26, opts = {}) {
    const rand = rng(opts.seed ?? 3);
    for (let i = 0; i < count; i++) {
      this.particles.push({
        type: 'dust',
        x: rand() * DW, y: opts.top ? rand() * DH * .7 : DH * (.2 + rand() * .7),
        vx: (rand() - .5) * 5, vy: -3 - rand() * 7,
        size: .8 + rand() * 2.1, life: 14 + rand() * 18, age: rand() * 10,
        color: opts.color ?? '244,227,190', alpha: .10 + rand() * .30,
      });
    }
  }

  petals(count = 22, opts = {}) {
    const rand = rng(Date.now() % 9999);
    for (let i = 0; i < count; i++) {
      this.particles.push({
        type: 'petal', x: opts.x ?? DW * (.25 + rand() * .5), y: opts.y ?? DH * .1,
        vx: (rand() - .5) * 40, vy: 18 + rand() * 34,
        size: 3 + rand() * 4, life: 6 + rand() * 5, age: 0,
        color: ['239,211,164', '223,174,156', '250,232,195'][i % 3],
        spin: (rand() - .5) * 3, rot: rand() * 6,
      });
    }
  }

  burst(x, y, count = 14, opts = {}) {
    const rand = rng((x * 7 + y * 13) | 0);
    for (let i = 0; i < count; i++) {
      const a = opts.angle != null ? opts.angle + (rand() - .5) * 1.2 : rand() * Math.PI * 2;
      const sp = (opts.speed ?? 90) * (.4 + rand());
      this.particles.push({
        type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20,
        size: 1.4 + rand() * 2.6, life: .5 + rand() * .8, age: 0,
        color: opts.color ?? '246,224,168',
      });
    }
  }

  shake(amount = 6) { this.shakeAmount = Math.max(this.shakeAmount, amount); }
  doFlash(a = .5) { this.flash = a; }

  // ---------------------------------------------------------------- 主循环
  loop(now) {
    if (!this.running) return;
    const dt = Math.min(.05, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) { requestAnimationFrame(this.loop); return; }
    this.time += dt;
    this.update(dt);
    this.draw();
    requestAnimationFrame(this.loop);
  }

  update(dt) {
    // 相机缓动
    if (this.camTarget) {
      const t = this.camFrom ? clamp((this.camFrom.t += dt * 1000) / (this.camFrom.ms || 1)) : 1;
      const e = ease.inOut(t);
      this.camera.cx = lerp(this.camFrom.cx, this.camTarget.cx, e);
      this.camera.cy = lerp(this.camFrom.cy, this.camTarget.cy, e);
      this.camera.zoom = lerp(this.camFrom.zoom, this.camTarget.zoom, e);
      if (t >= 1) { this.camFrom = null; this.camTarget = null; }
    }
    if (this.sceneT < 1) this.sceneT = Math.min(1, this.sceneT + dt / .55);
    if (this.bdT < 1) this.bdT = this.bdMs ? Math.min(1, this.bdT + (dt * 1000) / this.bdMs) : 1;
    if (this.bdT >= 1) this.bdAlpha = 1;
    if (this.shakeAmount > 0) this.shakeAmount = Math.max(0, this.shakeAmount - dt * 26);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.2);

    // 骨架演员：长绸相位常走；行走/待机姿态按时间驱动。
    for (const a of this.actors.values()) {
      if (a.type !== 'rig') continue;
      a.rig.pose.silkWave += dt * a.silkSpeed;
      if (a.walk) Object.assign(a.rig.pose, walkPose(this.time * 1.35, a.walkDir));
      else if (a.idle && !a.poseBusy) Object.assign(a.rig.pose, idlePose(this.time, a.seed));
    }

    // 粒子
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.age += dt;
      if (p.age > p.life) { ps.splice(i, 1); continue; }
      if (p.type === 'dust') {
        p.x += (p.vx + Math.sin(p.age * .7 + p.y) * 4) * dt;
        p.y += p.vy * dt;
        if (p.y < -20) p.y = DH + 20;
      } else if (p.type === 'petal') {
        p.x += (p.vx + Math.sin(p.age * 2 + p.y * .02) * 26) * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
      } else if (p.type === 'spark') {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.vx *= .985;
      }
    }
    this.onFrame?.(dt, this.time);
  }

  view() {
    const cover = Math.max(this.vw / DW, this.vh / DH);
    const zoom = this.camera.zoom;
    const s = cover * zoom;
    const cx = this.camera.cx, cy = this.camera.cy;
    // 底部安全区（工作台抽屉）时，画面整体上移，使主体落在可见区域中央。
    const bias = this.safeBottom / 2;
    return {s, tx: this.vw / 2 - cx * s, ty: this.vh / 2 - bias - cy * s};
  }

  draw() {
    const ctx = this.ctx;
    const {s, tx, ty} = this.view();
    const sh = this.shakeAmount;
    const jx = sh ? (Math.random() - .5) * sh : 0;
    const jy = sh ? (Math.random() - .5) * sh : 0;

    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.fillStyle = '#191720';
    ctx.fillRect(0, 0, this.vw, this.vh);

    ctx.save();
    ctx.translate(tx + jx, ty + jy);
    ctx.scale(s, s);

    // 背景后层 → 角色 → 背景前层；切景时两层同时淡入淡出。
    const from = this.sceneFrom && this.sceneT < 1 ? this.sceneFrom : null;
    if (from) this.drawScene(from, 'back', 1 - ease.out(this.sceneT), ctx);
    this.drawScene(this.sceneName, 'back', from ? ease.out(this.sceneT) : 1, ctx);

    // 四拍舞台：整幅压在场景之上、角色之下，交叉淡入
    if (this.bdFrom) this.drawBackdrop(this.bdFrom.file, this.bdFrom.a * (1 - ease.out(this.bdT)), ctx);
    if (this.backdropFile) this.drawBackdrop(this.backdropFile, ease.out(this.bdT) * this.bdAlpha, ctx);

    const list = [...this.actors.values()].filter(a => !a.hidden).sort((a, b) => (a.ground + a.z) - (b.ground + b.z));
    for (const a of list) this.drawActor(ctx, a);

    if (from) this.drawScene(from, 'front', 1 - ease.out(this.sceneT), ctx);
    this.drawScene(this.sceneName, 'front', from ? ease.out(this.sceneT) : 1, ctx);

    this.drawParticles(ctx);
    this.overlay?.(ctx, this.time);
    ctx.restore();

    if (this.tint) {
      ctx.fillStyle = this.tint;
      ctx.fillRect(0, 0, this.vw, this.vh);
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(250,238,214,${this.flash})`;
      ctx.fillRect(0, 0, this.vw, this.vh);
    }
  }

  drawScene(name, phase, alpha, ctx) {
    const bg = manifest.backgrounds[name];
    if (!bg || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const back = phase === 'back';
    for (const layer of bg.layers) {
      if ((layer.z >= 30) === back) continue;
      this.drawBgLayer(ctx, layer, this.camera.cx, this.camera.cy);
    }
    ctx.restore();
  }

  drawBgLayer(ctx, layer, cx, cy) {    const image = img(layer.file);
    if (!image) return;
    const p = layer.parallax || 1;
    const ox = (cx - DW / 2) * (1 - p) * .55;
    const oy = (cy - DH / 2) * (1 - p) * .55;
    // 图层都是整幅画布尺寸的带 alpha PNG，按画布铺满，不按内容框拉伸。
    const k = DW / (image.naturalWidth || DW);
    ctx.drawImage(image, ox, oy, image.naturalWidth * k, image.naturalHeight * k);
  }

  drawBackdrop(path, alpha, ctx) {
    const image = img(path);
    if (!image || !(alpha > 0.002)) return;
    const k = Math.max(DW / image.naturalWidth, DH / image.naturalHeight);
    const w = image.naturalWidth * k, h = image.naturalHeight * k;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, (DW - w) / 2, (DH - h) / 2, w, h);
    ctx.restore();
  }

  drawActor(ctx, a) {
    if (a.type === 'rig') {
      const rig = a.rig;
      rig.opacity = a.alpha;
      ctx.save();
      ctx.translate(a.x, a.ground);
      ctx.scale(a.scale / 1536, a.scale / 1536);
      ctx.beginPath();
      ctx.ellipse(0, 0, 300, 34, 0, 0, 7);
      ctx.fillStyle = 'rgba(24,22,34,.22)';
      ctx.fill();
      ctx.restore();
      if (a.aura && a.alpha > .02) {
        const h = a.scale;
        ctx.save();
        ctx.globalAlpha = a.alpha;
        ctx.translate(a.x, a.ground);
        const g = ctx.createRadialGradient(0, -h * .52, h * .08, 0, -h * .52, h * .55);
        g.addColorStop(0, a.aura);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -h * .52, h * .55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      rig.draw(ctx, a.x, a.ground, a.scale);
      return;
    }
    if (a.type === 'sprite' && a.image) {
      const h = a.scale;
      const w = h * a.image.width / a.image.height;
      const breath = 1 + Math.sin(this.time * 1.45 + (a.x || 0) * 0.01) * 0.0045;
      ctx.save();
      ctx.globalAlpha = a.alpha;
      ctx.translate(a.x, a.ground);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * .30, h * .022, 0, 0, 7);
      ctx.fillStyle = 'rgba(24,22,34,.20)';
      ctx.fill();
      if (a.aura) {
        const g = ctx.createRadialGradient(0, -h * .52, h * .08, 0, -h * .52, h * .55);
        g.addColorStop(0, a.aura);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -h * .52, h * .55, 0, Math.PI * 2);
        ctx.fill();
      }
      if (a.filter) ctx.filter = a.filter;
      if (a.flip) ctx.scale(-1, 1);
      ctx.scale(1 / Math.sqrt(breath), breath);
      ctx.drawImage(a.image, -w / 2, -h, w, h);
      ctx.restore();
    }
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      const lifeK = p.type === 'dust' ? 1 : 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = (p.alpha ?? .7) * Math.max(0, lifeK);
      ctx.fillStyle = `rgba(${p.color},1)`;
      if (p.type === 'petal') {
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * .55, 0, 0, 7); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
      }
      ctx.restore();
    }
  }
}

// 世界坐标 → 屏幕坐标（HUD 对齐用）。
export function worldToScreen(stage, x, y) {
  const {s, tx, ty} = stage.view();
  return {x: tx + x * s, y: ty + y * s, s};
}
export function screenToWorld(stage, x, y) {
  const {s, tx, ty} = stage.view();
  return {x: (x - tx) / s, y: (y - ty) / s, s};
}
