// 基础工具：缓动、几何、DOM。无依赖。

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, v) => (b === a ? 0 : clamp((v - a) / (b - a)));
export const round = (v, n = 1) => Math.round(v * n) / n;

export const ease = {
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  inOut: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outQuad: t => 1 - (1 - t) * (1 - t),
  outBack: t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
  smooth: t => t * t * (3 - 2 * t),
};

// 阻尼跟随，用于相机与角色。
export const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

export const wait = ms => new Promise(r => setTimeout(r, ms));

// 可中断的等待：状态切换时立即结束。
export class Gate {
  timers = new Set<ReturnType<typeof setTimeout>>();
  resolvers = new Set<() => void>();
  constructor() { this.timers = new Set(); this.resolvers = new Set(); }
  hold(ms) {
    return new Promise<void>(resolve => {
      const id = setTimeout(() => { this.timers.delete(id); this.resolvers.delete(resolve); resolve(); }, ms);
      this.timers.add(id); this.resolvers.add(resolve);
    });
  }
  // 等到条件为真（每帧轮询）或超时。
  until(fn, ms = 4000) {
    return new Promise<void>(resolve => {
      const start = performance.now();
      const tick = () => {
        if (fn() || performance.now() - start > ms) return resolve();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  flush() {
    for (const id of this.timers) clearTimeout(id);
    for (const r of this.resolvers) r();
    this.timers.clear(); this.resolvers.clear();
  }
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k.startsWith('data-') || k === 'role' || k === 'aria-label' || k === 'aria-live' || k === 'aria-hidden') node.setAttribute(k, v);
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) node.append(c);
  return node;
}

export const qs = (sel, root = document) => root.querySelector(sel);

// 三次贝塞尔求值（用于轨迹绘制与碰撞判定）。
export function cubic(p0, p1, p2, p3, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}
export function cubicTangent(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  };
}

export function segDist(ax, ay, bx, by, px, py) {
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = clamp(t, 0, 1);
  const x = ax + dx * t, y = ay + dy * t;
  return { d: Math.hypot(px - x, py - y), t, x, y };
}

// 手感用的随机数（可复现）。
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isTouch = () => matchMedia('(hover: none)').matches;
