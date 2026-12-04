// 立体裁衣案：WebGL 人台 + 参数化样衣。所有衣样选项实时落到几何与织物上。
// 无 WebGL 时由 bench.mjs 回退到平面 SVG，本模块不抛错。
import * as THREE from 'three';
import {clamp, lerp} from './util';
import {judge1, params2} from './data';

const DYE3 = {
  moon: {base: 0xd9e2da, sheen: 0xf6fffa, deep: 0x7d8a82},
  amber: {base: 0xd9a052, sheen: 0xffe3ae, deep: 0x7d5220},
  indigo: {base: 0x54688c, sheen: 0xa9bde0, deep: 0x28334a},
};
const RIBBON3 = {light: 0xf7eee0, mid: 0xead9be, heavy: 0xc89b6e};
const WING_SPAN = {long: 1.16, mid: .86, short: .56};
const SLEEVE_LEN = {short: .34, mid: .5, long: .7};
const SILK_LEN = {one: 1.5, two: 2.1, three: 2.8};

function makeTex(size, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  return t;
}

function weaveTex(fabric) {
  return makeTex(128, (g, s) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, s, s);
    const step = fabric === 'gauze' ? 5 : fabric === 'twill' ? 7 : 9;
    g.strokeStyle = 'rgba(120,120,120,.30)';
    g.lineWidth = fabric === 'brocade' ? 1.6 : 1;
    for (let i = 0; i <= s; i += step) {
      g.beginPath();
      if (fabric === 'twill') { g.moveTo(i, 0); g.lineTo(i + s * .4, s); }
      else { g.moveTo(i, 0); g.lineTo(i, s); }
      g.stroke();
    }
    if (fabric === 'brocade') {
      g.strokeStyle = 'rgba(255,255,255,.5)';
      g.lineWidth = .8;
      for (let i = 0; i <= s; i += step) { g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
    }
    if (fabric === 'gauze') {
      g.fillStyle = 'rgba(255,255,255,.35)';
      for (let y = 0; y < s; y += step) for (let x = 0; x < s; x += step) g.fillRect(x + 1, y + 1, 2, 2);
    }
  }, [5, 4]);
}

function cloud(g, x, y, s, color, alpha) {
  g.save();
  g.translate(x, y); g.scale(s, s);
  g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = 2.2; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-26, 0);
  g.quadraticCurveTo(-20, -12, -8, -6);
  g.quadraticCurveTo(0, -15, 12, -5);
  g.quadraticCurveTo(26, -9, 30, 2);
  g.quadraticCurveTo(20, 10, 0, 7);
  g.quadraticCurveTo(-18, 11, -26, 0);
  g.stroke();
  g.restore();
}

function motifTex(stitch, density, muddled, lightBase = false) {
  return makeTex(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    const gold = muddled ? 'rgba(214,196,160,.5)' : lightBase ? '#9e7a3c' : '#f3d48a';
    const ink = muddled ? 'rgba(120,104,80,.4)' : lightBase ? 'rgba(52,40,26,.9)' : 'rgba(66,48,32,.85)';
    const n = Math.round(1 + density * 3);
    if (stitch === 'dense') {
      for (let r = 0; r < n + 1; r++)
        for (let i = 0; i < n + 1; i++)
          cloud(g, 34 + i * (s - 68) / n, 30 + r * (s - 60) / n, .9, r % 2 ? gold : ink, .8);
    } else if (stitch === 'cloud') {
      cloud(g, s * .3, s * .22, 1.25, gold, .95);
      cloud(g, s * .72, s * .4, 1.0, ink, .8);
      if (density > .5) cloud(g, s * .4, s * .72, .85, gold, .7);
    } else {
      g.strokeStyle = gold; g.globalAlpha = .9; g.lineWidth = 2.4; g.setLineDash([7, 8]);
      g.beginPath(); g.moveTo(14, 8); g.lineTo(14, s - 8); g.moveTo(s - 14, 8); g.lineTo(s - 14, s - 8); g.stroke();
      g.setLineDash([]);
      if (density > .4) cloud(g, s * .5, s * .5, .8, ink, .5);
    }
  }, [2, 2]);
}

function shadowTex() {
  return makeTex(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(18,10,6,.62)');
    r.addColorStop(.55, 'rgba(18,10,6,.30)');
    r.addColorStop(1, 'rgba(18,10,6,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  });
}

function labelTex(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '28px "Noto Serif SC", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color; g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 衣身：肩→腰→摆的椭圆扫掠管，侧褶用径向波纹。
function robeGeo({h, rTop, rWaist, rHem, waist = .42, pleat = 0, rz = .62, seg = 44, rings = 24}) {
  const pos = [], uv = [], idx = [];
  const sm = t => t * t * (3 - 2 * t);
  for (let j = 0; j <= rings; j++) {
    const v = j / rings;
    const r = v < waist
      ? lerp(rTop, rWaist, sm(v / waist))
      : lerp(rWaist, rHem, Math.pow((v - waist) / (1 - waist), 1.3));
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, a = u * Math.PI * 2;
      const pl = pleat ? Math.cos(a * 10) * pleat * Math.max(0, (v - waist) / (1 - waist)) : 0;
      pos.push(Math.cos(a) * (r + pl), (1 - v) * h, Math.sin(a) * (r * rz + pl * .6));
      uv.push(u * 3, v * 2);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export interface Bench3DView {
  auto: boolean; dist: number; lampDir: number; lampPower: number;
  sheen: number; emb: number; wire: boolean; tryOn: boolean;
}

export class Bench3D {
  host: HTMLElement;
  ok = false;
  active = false;
  chapter = 1;
  costume: any = {};
  tools = {lamp: false, gauge: false, ruler: false};
  view: Bench3DView = {auto: true, dist: 3.1, lampDir: 32, lampPower: 1.15, sheen: .55, emb: .6, wire: false, tryOn: false};
  onPick: ((slot: string) => void) | null = null;
  renderer!: THREE.WebGLRenderer;
  canvas!: HTMLCanvasElement;
  scene!: THREE.Scene;
  camera!: THREE.PerspectiveCamera;
  target!: THREE.Vector3;
  key!: THREE.SpotLight;
  rim!: THREE.DirectionalLight;
  fill!: THREE.PointLight;
  root!: THREE.Group;
  garment!: THREE.Group;
  knob!: THREE.Object3D;
  dust!: THREE.Points;
  overlayGroup!: THREE.Group;
  beam!: THREE.Object3D;
  figure!: THREE.Group;
  hat!: THREE.Group;
  wingsMesh!: THREE.Mesh;
  motifMesh!: THREE.Mesh;
  ribbons!: THREE.Mesh[];
  robeMat!: THREE.MeshStandardMaterial;
  innerMat!: THREE.MeshStandardMaterial;
  trimMat!: THREE.MeshStandardMaterial;
  motifMat!: THREE.MeshStandardMaterial;
  ribbonMat!: THREE.MeshStandardMaterial;
  _structKey = '';
  _raf = 0;
  _theta = .5; _phi = 1.32; _dist = 3.5;
  _tTheta = .5; _tPhi = 1.32; _tDist = 3.1;
  _drag: {x: number; y: number; moved: number} | null = null;
  _time = 0;
  _last = 0;
  _ro!: ResizeObserver;

  constructor(host: HTMLElement) {
    this.host = host;
    this.ok = false;
    this.active = false;
    this.chapter = 1;
    this.costume = {};
    this.tools = {lamp: false, gauge: false, ruler: false};
    this.view = {auto: true, dist: 3.1, lampDir: 32, lampPower: 1.15, sheen: .55, emb: .6, wire: false, tryOn: false};
    this.onPick = null;
    this._structKey = '';
    this._raf = 0;
    this._theta = .5; this._phi = 1.32; this._dist = 3.1;
    this._tTheta = .5; this._tPhi = 1.32; this._tDist = 3.1;
    this._drag = null;
    this._time = 0;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
    } catch { return; }
    if (!renderer.getContext()) return;
    this.renderer = renderer;
    this.ok = true;
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .92;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.canvas = renderer.domElement;
    this.canvas.className = 'bench3d-canvas';
    this.canvas.setAttribute('aria-label', '立体样衣：拖动旋转，滚轮推近');
    host.append(this.canvas);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x17111c, .055);
    this.camera = new THREE.PerspectiveCamera(38, 1, .1, 60);
    this.target = new THREE.Vector3(0, 1.02, 0);

    this.scene.add(new THREE.HemisphereLight(0xfff0d8, 0x241c2c, .45));
    this.key = new THREE.SpotLight(0xffd9a0, 30, 0, .62, .65, 1.7);
    this.scene.add(this.key, this.key.target);
    this.rim = new THREE.DirectionalLight(0x8fa8d8, 1.0);
    this.rim.position.set(-3, 3.4, -3.2);
    this.scene.add(this.rim);
    this.fill = new THREE.PointLight(0xff9a4a, 3.5, 9, 1.8);
    this.fill.position.set(1.6, .8, 1.8);
    this.scene.add(this.fill);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.garment = new THREE.Group();
    this.root.add(this.garment);

    // 人台木座
    const wood = new THREE.MeshStandardMaterial({color: 0x6b4a33, roughness: .82, metalness: .04});
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.028, .034, .62, 12), wood);
    pole.position.y = .31;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.3, .36, .07, 24), wood);
    base.position.y = .035;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.075, 16, 12), wood);
    knob.position.y = 1.66;
    this.knob = knob;
    this.root.add(pole, base, knob);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 32),
      new THREE.MeshBasicMaterial({map: shadowTex(), transparent: true, depthWrite: false}));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = .012;
    this.root.add(shadow);

    // 浮尘
    const dn = 110, dp = new Float32Array(dn * 3);
    for (let i = 0; i < dn; i++) {
      dp[i * 3] = (Math.random() - .5) * 3.4;
      dp[i * 3 + 1] = Math.random() * 2.6;
      dp[i * 3 + 2] = (Math.random() - .5) * 3.4;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({
      color: 0xf4e3be, size: .022, transparent: true, opacity: .5,
      depthWrite: false, blending: THREE.AdditiveBlending}));
    this.scene.add(this.dust);

    this.overlayGroup = new THREE.Group();
    this.scene.add(this.overlayGroup);

    this._bindInput();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(host);
    this.resize();
    this.setCostume(1, {});
  }

  resize() {
    if (!this.ok) return;
    const w = Math.max(80, this.host.clientWidth), h = Math.max(80, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setActive(on) {
    this.active = on;
    if (on && !this._raf) {
      this._last = performance.now();
      const loop = (now) => {
        if (!this.active) { this._raf = 0; return; }
        const dt = Math.min(.05, (now - this._last) / 1000);
        this._last = now;
        this._tick(dt);
        this._raf = requestAnimationFrame(loop);
      };
      this._raf = requestAnimationFrame(loop);
    }
    if (!on && this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
  }

  _bindInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this._drag = {x: e.clientX, y: e.clientY, moved: 0};
    });
    c.addEventListener('pointermove', (e) => {
      if (!this._drag) return;
      const dx = e.clientX - this._drag.x, dy = e.clientY - this._drag.y;
      this._drag.x = e.clientX; this._drag.y = e.clientY;
      this._drag.moved += Math.abs(dx) + Math.abs(dy);
      this._tTheta -= dx * .0062;
      this._tPhi = clamp(this._tPhi - dy * .0042, .72, 1.62);
    });
    const up = (e) => {
      if (this._drag && this._drag.moved < 5) this._pick(e);
      this._drag = null;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', () => { this._drag = null; });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this._tDist = clamp(this._tDist + e.deltaY * .0022, 2.3, 6.2);
    }, {passive: false});
  }

  _pick(e) {
    if (!this.onPick) return;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects(this.garment.children, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.slot) o = o.parent;
      if (o?.userData.slot) { this.onPick(o.userData.slot); return; }
    }
  }

  setView(patch) {
    Object.assign(this.view, patch);
    this._tDist = this.view.dist;
    if (this.hat) this.hat.position.y = this.chapter === 1 ? (this.view.tryOn ? 1.78 : 1.50) : (this.view.tryOn ? 1.72 : 1.52);
    this._applyMaterials();
  }

  resetView() {
    this.setView({auto: true, dist: 3.1, lampDir: 32, lampPower: 1.15, sheen: .55, emb: .6, wire: false, tryOn: false});
    this._tTheta = .5; this._tPhi = 1.32;
  }

  randomView() {
    this.setView({
      lampDir: Math.round(Math.random() * 360),
      lampPower: .7 + Math.random() * 1.1,
      sheen: Math.random(),
      emb: .25 + Math.random() * .75,
      dist: 2.8 + Math.random() * 2.2,
    });
    this._tTheta = Math.random() * Math.PI * 2;
    this._tPhi = .95 + Math.random() * .5;
  }

  snapshot() {
    if (!this.ok) return null;
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL('image/png');
  }

  setTools(tools) {
    this.tools = {...this.tools, ...tools};
    this._applyOverlays();
    this._applyMaterials();
  }

  setCostume(chapter, costume) {
    this.chapter = chapter;
    this.costume = {...costume};
    const c = this.costume;
    const key = chapter === 1
      ? `1|${c.cut}|${c.fabric}`
      : `2|${c.sleeve}|${c.silk}|${c.weight}`;
    if (key !== this._structKey) {
      this._structKey = key;
      this._buildGarment();
    }
    this._applyMaterials();
    this._applyOverlays();
  }

  _clearGroup(g) {
    for (const child of [...g.children]) {
      g.remove(child);
      child.traverse?.(o => {
        o.geometry?.dispose?.();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.map?.dispose?.(); m.dispose?.(); });
      });
    }
  }

  _buildGarment() {
    this._clearGroup(this.garment);
    this.ribbons = [];
    this.wingsMesh = null;
    const c = this.costume;
    const ch = this.chapter;
    const dye = DYE3[ch === 1 ? (c.dye ?? 'moon') : 'moon'];
    this.robeMat = new THREE.MeshPhysicalMaterial({
      color: dye.base, roughness: .6, metalness: 0,
      sheen: .6, sheenColor: new THREE.Color(dye.sheen), sheenRoughness: .45,
      side: THREE.DoubleSide, map: weaveTex(c.fabric ?? 'brocade'),
    });
    this.motifMat = new THREE.MeshBasicMaterial({
      map: motifTex(c.stitch ?? 'dense', this.view.emb, false, ch === 1 ? (c.dye ?? 'moon') === 'moon' : true),
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.trimMat = new THREE.MeshStandardMaterial({color: 0xd9b775, roughness: .45, metalness: .35});
    this.innerMat = new THREE.MeshStandardMaterial({color: 0xf6ecda, roughness: .7, side: THREE.DoubleSide});

    const add = (mesh, slot) => { mesh.userData.slot = slot; this.garment.add(mesh); return mesh; };

    if (ch === 1) {
      const bulk = {mantle: 1, fitted: .84, pleat: .92}[c.cut ?? 'mantle'] ?? 1;
      const pleat = c.cut === 'pleat' ? .035 : 0;
      const body = new THREE.Mesh(robeGeo({
        h: 1.42, rTop: .3 * bulk, rWaist: (c.cut === 'fitted' ? .235 : .285) * bulk,
        rHem: .4 * bulk + (c.cut === 'mantle' ? .05 : 0), pleat,
      }), this.robeMat);
      body.position.y = .12;
      add(body, 'cut');
      const over = new THREE.Mesh(body.geometry, this.motifMat);
      over.position.copy(body.position); over.scale.setScalar(1.006);
      this.garment.add(over);
      this.motifMesh = over;

      for (const dir of [-1, 1]) {
        const sl = new THREE.Mesh(robeGeo({h: .62, rTop: .1, rWaist: .15, rHem: .21, waist: .3, rz: .85}), this.robeMat);
        sl.position.set(dir * .28 * bulk, 1.34, 0);
        sl.rotation.z = dir * -2.55;
        add(sl, 'fabric');
      }
      // 交领
      for (const dir of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(.055, .42, .02), this.innerMat);
        col.position.set(dir * .075, 1.32, .19);
        col.rotation.z = dir * .32;
        col.rotation.x = -.12;
        add(col, 'dye');
      }
      const belt = new THREE.Mesh(new THREE.TorusGeometry(.285 * bulk, .035, 10, 32), this.robeMat);
      belt.rotation.x = Math.PI / 2; belt.position.y = .72; belt.scale.z = .7;
      add(belt, 'fasten');
      const knot = new THREE.Mesh(
        c.fasten === 'loop' ? new THREE.TorusGeometry(.05, .016, 8, 18) : new THREE.BoxGeometry(.09, .07, .05),
        this.trimMat);
      knot.position.set(c.fasten === 'waist' ? 0 : .16, .70, c.fasten === 'waist' ? -.2 : .16);
      add(knot, 'fasten');
      // 幞头与展角
      const hat = new THREE.Group();
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.13, .155, .15, 20), new THREE.MeshStandardMaterial({color: 0x2c2420, roughness: .6}));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(.12, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), cap.material);
      dome.position.y = .07;
      const wings = new THREE.Mesh(new THREE.BoxGeometry(1, .028, .05), new THREE.MeshStandardMaterial({color: 0x322823, roughness: .55}));
      wings.position.y = .02;
      this.wingsMesh = wings;
      hat.add(cap, dome, wings);
      hat.position.y = this.view.tryOn ? 1.78 : 1.50;
      hat.userData.slot = 'wings';
      this.garment.add(hat);
      this.hat = hat;
    } else {
      const body = new THREE.Mesh(robeGeo({h: 1.34, rTop: .24, rWaist: .21, rHem: .33, rz: .66}), this.robeMat);
      body.position.y = .16;
      add(body, 'weight');
      const over = new THREE.Mesh(body.geometry, this.motifMat);
      over.position.copy(body.position); over.scale.setScalar(1.006);
      this.garment.add(over);
      this.motifMesh = over;
      const skirt = new THREE.Mesh(robeGeo({h: .78, rTop: .25, rWaist: .3, rHem: .42, waist: .2, rz: .7, pleat: .02}), this.robeMat);
      skirt.position.y = .1;
      add(skirt, 'weight');
      const reach = SLEEVE_LEN[c.sleeve ?? 'short'] ?? .34;
      for (const dir of [-1, 1]) {
        const sl = new THREE.Mesh(robeGeo({h: reach, rTop: .06, rWaist: .085, rHem: .13, waist: .35, rz: .9}), this.innerMat);
        sl.position.set(dir * .24, 1.4, 0);
        sl.rotation.z = dir * -1.35;
        add(sl, 'sleeve');
      }
      const belt = new THREE.Mesh(new THREE.TorusGeometry(.215, .028, 10, 30), this.trimMat);
      belt.rotation.x = Math.PI / 2; belt.position.y = .74; belt.scale.z = .7;
      add(belt, 'tie');
      // 长绸：两条可波动的绸带
      const len = SILK_LEN[c.silk ?? 'one'] ?? 1.5;
      const rcol = RIBBON3[c.weight ?? 'mid'] ?? RIBBON3.mid;
      this.ribbonMat = new THREE.MeshPhysicalMaterial({
        color: rcol, roughness: .5, sheen: 1, sheenColor: new THREE.Color(0xfff6e0),
        side: THREE.DoubleSide, transparent: true, opacity: .96});
      for (const dir of [-1, 1]) {
        const geo = new THREE.PlaneGeometry(.15, len, 1, 44);
        geo.translate(0, -len / 2, 0);
        const m = new THREE.Mesh(geo, this.ribbonMat);
        m.position.set(dir * .2, 1.02, dir * .06);
        m.userData.base = geo.attributes.position.array.slice();
        m.userData.dir = dir;
        m.userData.len = len;
        add(m, 'silk');
        this.ribbons.push(m);
      }
      const crown = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.1, .02, 8, 22), this.trimMat);
      ring.rotation.x = Math.PI / 2;
      crown.add(ring);
      for (let i = -1; i <= 1; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(.02, .14, 8), this.trimMat);
        spike.position.set(i * .06, .08, 0);
        spike.rotation.z = -i * .3;
        crown.add(spike);
      }
      crown.position.y = this.view.tryOn ? 1.72 : 1.52;
      crown.userData.slot = 'turn';
      this.garment.add(crown);
      this.hat = crown;
    }

    // 试穿时的头与颈
    this.figure = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({color: 0xe8c39a, roughness: .65});
    const head = new THREE.Mesh(new THREE.SphereGeometry(.145, 20, 16), skin);
    head.position.y = 1.62;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, .12, 12), skin);
    neck.position.y = 1.5;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(.15, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({color: 0x1d1712, roughness: .5}));
    hair.position.y = 1.66;
    this.figure.add(head, neck, hair);
    this.figure.visible = false;
    this.garment.add(this.figure);
    this._applyTryOn();
  }

  _applyTryOn() {
    if (!this.figure) return;
    this.figure.visible = this.view.tryOn;
    this.knob.visible = false;
    if (this.hat) this.hat.position.y = this.view.tryOn ? (this.chapter === 1 ? 1.8 : 1.76) : (this.chapter === 1 ? 1.78 : 1.72);
  }

  _applyMaterials() {
    if (!this.robeMat) return;
    const c = this.costume;
    const dye = DYE3[this.chapter === 1 ? (c.dye ?? 'moon') : 'moon'];
    const gloss = this.chapter === 1 ? ({brocade: 2, twill: 3, gauze: 1}[c.fabric ?? 'brocade'] ?? 2) : 2;
    this.robeMat.color.setHex(dye.base);
    this.robeMat.sheenColor.setHex(dye.sheen);
    this.robeMat.roughness = clamp(.78 - gloss * .07 - this.view.sheen * .3, .18, .85);
    this.robeMat.sheenRoughness = clamp(.7 - this.view.sheen * .5, .15, .8);
    this.robeMat.wireframe = this.view.wire;
    if (this.motifMesh) {
      this.motifMesh.visible = !this.view.wire;
      const muddled = this.tools.lamp && this.chapter === 1 && !judge1(c, {ruler: this.tools.ruler}).light;
      this.motifMat.map?.dispose();
      this.motifMat.map = motifTex(c.stitch ?? 'dense', this.view.emb, muddled, this.chapter === 1 ? (c.dye ?? 'moon') === 'moon' : true);
      this.motifMat.opacity = muddled ? .3 : .95;
      this.motifMat.needsUpdate = true;
    }
    if (this.wingsMesh) this.wingsMesh.scale.x = WING_SPAN[c.wings ?? 'long'] ?? 1;
    if (this.ribbonMat) {
      this.ribbonMat.color.setHex(RIBBON3[c.weight ?? 'mid'] ?? RIBBON3.mid);
      this.ribbonMat.roughness = clamp(.72 - this.view.sheen * .35, .2, .8);
      this.ribbonMat.wireframe = this.view.wire;
    }
    this._applyTryOn();
    // 灯位
    const a = (this.tools.lamp ? 205 : this.view.lampDir) * Math.PI / 180;
    const h = this.tools.lamp ? 1.0 : 2.3;
    this.key.position.set(Math.cos(a) * 3.1, h, Math.sin(a) * 3.1);
    this.key.target.position.set(0, 1, 0);
    this.key.intensity = 60 * this.view.lampPower * (this.tools.lamp ? .8 : 1);
    this.fill.intensity = 6 * this.view.lampPower;
  }

  _applyOverlays() {
    this._clearGroup(this.overlayGroup);
    const c = this.costume;
    if (this.beam) { this.beam = null; }
    if (this.tools.lamp) {
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(1.05, 2.9, 24, 1, true),
        new THREE.MeshBasicMaterial({color: 0xffd98a, transparent: true, opacity: .1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending}));
      const a = 205 * Math.PI / 180;
      beam.position.set(Math.cos(a) * 1.7, 1.15, Math.sin(a) * 1.7);
      beam.lookAt(0, .9, 0);
      beam.rotateX(-Math.PI / 2);
      this.overlayGroup.add(beam);
      this.beam = beam;
    }
    if (!this.tools.gauge) return;
    if (this.chapter === 1) {
      const j = judge1(c, {ruler: this.tools.ruler});
      const half = (j.doorLimit / 66) * .62;
      const col = j.door ? 0x7fc296 : 0xe06c58;
      for (const dir of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(.016, 2.05),
          new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: .6, side: THREE.DoubleSide, depthWrite: false}));
        p.position.set(dir * half, 1.02, 0);
        this.overlayGroup.add(p);
      }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: labelTex(`广和楼窄门 · 二尺七${this.tools.ruler ? '（旧尺余量）' : ''}`, j.door ? '#9fd8b4' : '#f0a08c'), transparent: true, depthWrite: false}));
      sp.scale.set(1.5, .375, 1);
      sp.position.set(0, 2.16, 0);
      this.overlayGroup.add(sp);
    } else {
      const p = params2(c);
      const r = clamp(p.radius / 330, .7, 1.35) * .95;
      const col = p.radius > 370 ? 0xe06c58 : p.radius < 275 ? 0xdfb468 : 0x7fc296;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .012, 8, 64),
        new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: .7, depthWrite: false}));
      ring.rotation.x = Math.PI / 2; ring.position.y = .34;
      this.overlayGroup.add(ring);
      const basket = new THREE.Group();
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(.11, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        new THREE.MeshStandardMaterial({color: 0xa8763e, roughness: .8}));
      const handle = new THREE.Mesh(new THREE.TorusGeometry(.09, .012, 6, 18, Math.PI), bowl.material);
      handle.position.y = .02;
      basket.add(bowl, handle);
      basket.position.set(r * .82, .34, r * .5);
      this.overlayGroup.add(basket);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: labelTex('花篮', '#f0a08c'), transparent: true, depthWrite: false}));
      sp.scale.set(.6, .15, 1);
      sp.position.set(r * .82, .62, r * .5);
      this.overlayGroup.add(sp);
    }
  }

  _tick(dt) {
    this._time += dt;
    const t = this._time;
    if (this.view.auto && !this._drag) this._tTheta += dt * .16;
    const k = 1 - Math.exp(-9 * dt);
    this._theta += (this._tTheta - this._theta) * k;
    this._phi += (this._tPhi - this._phi) * k;
    this._dist += (this._tDist - this._dist) * k;
    this.camera.position.set(
      this.target.x + Math.sin(this._phi) * Math.sin(this._theta) * this._dist,
      this.target.y + Math.cos(this._phi) * this._dist,
      this.target.z + Math.sin(this._phi) * Math.cos(this._theta) * this._dist);
    this.camera.lookAt(this.target);

    // 呼吸与绸带波动
    const breath = 1 + Math.sin(t * 1.35) * (this.view.tryOn ? .008 : .003);
    this.garment.scale.set(1 / Math.sqrt(breath), breath, 1 / Math.sqrt(breath));
    this.garment.rotation.y = Math.sin(t * .5) * (this.view.tryOn ? .05 : .012);
    const c = this.costume;
    const amp = ({light: .3, mid: .18, heavy: .09}[c.weight ?? 'mid'] ?? .18) * (this.view.tryOn ? 1.25 : .8);
    const damp = 1 - ({wrist: 0, ring: .25, waist: .5}[c.tie ?? 'waist'] ?? .5) * .4;
    for (const m of this.ribbons ?? []) {
      const pos = m.geometry.attributes.position;
      const base = m.userData.base;
      const len = m.userData.len;
      const dir = m.userData.dir;
      for (let i = 0; i < pos.count; i++) {
        const y = base[i * 3 + 1];
        const u = clamp(-y / len, 0, 1);
        const w = Math.pow(u, 1.25);
        pos.array[i * 3] = base[i * 3] + Math.sin(u * 3.4 + t * 1.7 + dir) * amp * w * damp * dir
          + Math.sin(t * .6) * .06 * w;
        pos.array[i * 3 + 2] = base[i * 3 + 2] + Math.cos(u * 2.6 + t * 1.3 + dir * 2) * amp * .7 * w;
      }
      pos.needsUpdate = true;
      m.geometry.computeVertexNormals();
    }
    // 浮尘
    const dp = this.dust.geometry.attributes.position;
    for (let i = 0; i < dp.count; i++) {
      dp.array[i * 3 + 1] += dt * .05;
      dp.array[i * 3] += Math.sin(t * .4 + i) * dt * .02;
      if (dp.array[i * 3 + 1] > 2.7) dp.array[i * 3 + 1] = 0;
    }
    dp.needsUpdate = true;
    if (this.beam) this.beam.material.opacity = .08 + Math.sin(t * 7.3) * .015 + Math.sin(t * 2.1) * .01;
    this.renderer.render(this.scene, this.camera);
  }
}