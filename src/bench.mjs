// POV 裁衣案：真实工作台 + 匠人验衣工具（侧灯试照 / 二尺七门规 / 匠人手记）+ 衣理词条实时共振。
import {el, qs, clamp} from './util';
import {OPTIONS, SPOTS, unionBox, judge1, params2, matchSynergies} from './data';
import {sfx} from './audio';
import {Bench3D} from './bench3d';

const DYE = {
  moon: {a: '#eef2e8', b: '#c2ccbe', c: '#7d8a82', hi: '#ffffff'},
  amber: {a: '#e8b96f', b: '#be853c', c: '#7d5220', hi: '#ffdf9e'},
  indigo: {a: '#7f92b5', b: '#4a5a7a', c: '#28334a', hi: '#a9bde0'},
};
const FABRIC_TEX = {brocade: .34, twill: .18, gauze: .07};

const INK = '#423020';

function cloudPath(x, y, s, op = .5, stroke = INK) {
  return `<path d="M ${x - 26 * s} ${y} q ${6 * s} ${-12 * s} ${18 * s} ${-6 * s} q ${8 * s} ${-9 * s} ${20 * s} ${1 * s} q ${14 * s} ${-4 * s} ${18 * s} ${7 * s} q ${-10 * s} ${8 * s} ${-30 * s} ${5 * s} q ${-18 * s} ${4 * s} ${-26 * s} ${-7 * s} z"
    fill="none" stroke="${stroke}" stroke-width="${1.35 * s}" stroke-opacity="${op}" stroke-linecap="round"/>`;
}

export function garmentSvg(chapter, c, tools = {}) {
  const dye = DYE[c.dye ?? 'moon'];
  const fab = c.fabric ?? 'brocade';
  const cutId = c.cut ?? 'mantle';
  const wide = {mantle: 1, fitted: .86, pleat: .94}[cutId] ?? 1;
  const drape = {mantle: 2, fitted: 8, pleat: 13}[cutId] ?? 2;
  const stitch = c.stitch ?? 'dense';
  const W = 520, H = 560;
  const cx = 262;
  const shoulderY = chapter === 1 ? 210 : 196;
  const hemY = 486;
  const halfW = 84 * wide;
  const sleeveLen = chapter === 1
    ? {short: 52, mid: 74, long: 96}[c.sleeve] ?? 84
    : {short: 64, mid: 86, long: 112}[c.sleeve ?? 'short'];
  const drop = chapter === 1 ? 86 : 128;

  const j1 = chapter === 1 ? judge1(c, {ruler: tools.ruler}) : null;
  const p2 = chapter === 2 ? params2(c) : null;
  const lampOn = !!tools.lamp;
  const gaugeOn = !!tools.gauge;
  const muddled = lampOn && chapter === 1 && j1 && !j1.light;

  const body = `M ${cx - halfW} ${shoulderY}
    C ${cx - halfW - 4} ${shoulderY + 80} ${cx - halfW - 6 - drape} ${hemY - 46} ${cx - halfW - 2 - drape} ${hemY}
    Q ${cx} ${hemY + 12} ${cx + halfW + 2 + drape} ${hemY}
    C ${cx + halfW + 6 + drape} ${hemY - 46} ${cx + halfW + 4} ${shoulderY + 80} ${cx + halfW} ${shoulderY}
    Q ${cx} ${shoulderY - 10} ${cx - halfW} ${shoulderY} Z`;

  const sleeve = (dir) => {
    const sx = cx + dir * halfW;
    const ex = sx + dir * sleeveLen;
    return `M ${sx} ${shoulderY + 2}
      L ${ex} ${shoulderY + 18}
      L ${ex - dir * 2} ${shoulderY + drop + 12}
      L ${sx - dir * 16} ${shoulderY + drop - 10}
      L ${sx - dir * 8} ${shoulderY + 44} Z`;
  };

  const beltY = shoulderY + (chapter === 1 ? 152 : 146);
  const neck = `M ${cx - 32} ${shoulderY - 8} L ${cx + 30} ${shoulderY - 6} L ${cx + 4} ${shoulderY + 64} L ${cx - 24} ${shoulderY + 60} Z`;

  const folds = [];
  for (let i = -2; i <= 2; i++) {
    const x = cx + i * (halfW / 2.4);
    folds.push(`<path d="M ${x} ${beltY + 20} Q ${x + i * 4} ${hemY - 70} ${x + i * 7} ${hemY - 10}"
      fill="none" stroke="${dye.c}" stroke-opacity=".34" stroke-width="1.3"/>`);
  }
  if (cutId === 'pleat' && chapter === 1) {
    folds.push(`<path d="M ${cx - halfW + 6} ${beltY + 16} L ${cx - halfW - 4} ${hemY - 8} M ${cx + halfW - 6} ${beltY + 16} L ${cx + halfW + 4} ${hemY - 8}"
      stroke="${dye.hi}" stroke-opacity=".48" stroke-width="1.6" stroke-dasharray="6 4"/>`);
  }

  const embStroke = lampOn && !muddled ? '#f3d48a' : INK;
  const embOp = muddled ? .22 : lampOn ? .82 : .50;
  const embroidery = [];
  if (stitch === 'dense') {
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 3; i++)
        embroidery.push(cloudPath(cx - 44 + i * 44, shoulderY + 96 + r * 58, .62, embOp, embStroke));
  } else if (stitch === 'cloud') {
    embroidery.push(cloudPath(cx - 30, shoulderY + 54, .74, embOp + .1, embStroke), cloudPath(cx + 40, shoulderY + 96, .60, embOp, embStroke));
  } else {
    embroidery.push(`<path d="M ${cx - halfW + 12} ${shoulderY + 54} L ${cx - halfW + 12} ${hemY - 16}
      M ${cx + halfW - 12} ${shoulderY + 54} L ${cx + halfW - 12} ${hemY - 16}"
      stroke="${embStroke}" stroke-opacity="${embOp + .12}" stroke-width="1.5" stroke-dasharray="4 6"/>`);
  }

  let head = '';
  if (chapter === 1) {
    const span = {long: 192, mid: 142, short: 96}[c.wings ?? 'long'];
    const hx = cx, hy = shoulderY - 62;
    head = `<g transform="translate(${hx} ${hy})">
      <path d="M -23 30 L -23 2 Q 0 -20 23 2 L 23 30 Z" fill="#2c2420" fill-opacity=".82" stroke="${INK}" stroke-width="1.4"/>
      <path d="M -16 12 Q 0 2 16 12" fill="none" stroke="#d8bc82" stroke-opacity=".65" stroke-width="1.2"/>
      <rect x="${-span * .5}" y="7" width="${span}" height="10" rx="4" fill="#322823" fill-opacity=".86" stroke="#c8a86b" stroke-width="1.2"/>
      <path d="M ${-span * .5 + 6} 12 L ${span * .5 - 6} 12" stroke="#f0d9a8" stroke-opacity=".38" stroke-width="1"/>
    </g>`;
  } else {
    head = `<g transform="translate(${cx} ${shoulderY - 62})">
      <circle cx="0" cy="0" r="10" fill="#d9b574" fill-opacity=".28" stroke="#9e7a3c" stroke-width="1.4"/>
      <path d="M -16 4 Q 0 -16 16 4" fill="none" stroke="#8e6a32" stroke-width="1.5"/>
      <path d="M -6 -9 L 0 -26 M 7 -9 L 13 -24" stroke="#b99049" stroke-width="1.4"/>
      <path d="M -13 -2 q -8 -12 -2 -20 M 13 -2 q 8 -12 2 -20" fill="none" stroke="#a68041" stroke-opacity=".6" stroke-width="1.1"/>
    </g>`;
  }

  const ribbons = chapter === 2 ? (() => {
    const len = {one: .70, two: 1.0, three: 1.34}[c.silk ?? 'one'];
    const ribbonColor = c.weight === 'light' ? '#f7eee0' : c.weight === 'heavy' ? '#c89b6e' : '#ead9be';
    return `<path d="M ${cx + halfW + 6} ${shoulderY + 66}
      C ${cx + halfW + 110 * len} ${shoulderY + 40} ${cx + halfW + 168 * len} ${shoulderY + 176}
      ${cx + halfW + 112 * len} ${shoulderY + 268}"
      fill="none" stroke="${ribbonColor}" stroke-opacity=".88" stroke-width="${c.weight === 'heavy' ? 9 : 6.5}" stroke-linecap="round"/>
      <path d="M ${cx + halfW + 6} ${shoulderY + 66}
      C ${cx + halfW + 106 * len} ${shoulderY + 44} ${cx + halfW + 160 * len} ${shoulderY + 178}
      ${cx + halfW + 106 * len} ${shoulderY + 266}"
      fill="none" stroke="${INK}" stroke-opacity=".28" stroke-width="1.2" stroke-dasharray="5 7"/>`;
  })() : '';

  // 验衣工具叠加：门规比尺 / 台口弧线（极细鎏金标尺，去生硬虚线感）
  let gaugeOverlay = '';
  if (gaugeOn && chapter === 1 && j1) {
    const halfDoor = (j1.doorLimit / 66) * 78;
    const col = j1.door ? '#7fc296' : '#e06c58';
    gaugeOverlay = `<g class="svg-gauge">
      <line x1="${cx - halfDoor}" y1="116" x2="${cx - halfDoor}" y2="504" stroke="${col}" stroke-width="1.25" stroke-dasharray="4 5" opacity=".78"/>
      <line x1="${cx + halfDoor}" y1="116" x2="${cx + halfDoor}" y2="504" stroke="${col}" stroke-width="1.25" stroke-dasharray="4 5" opacity=".78"/>
      <text x="${cx}" y="126" text-anchor="middle" fill="${col}" font-size="12" letter-spacing="1.5" font-family="Noto Serif SC, serif" opacity=".92">
        广和楼窄门 · 二尺七${tools.ruler ? '（旧尺余量）' : ''}
      </text>
    </g>`;
  } else if (gaugeOn && chapter === 2 && p2) {
    const r = clamp((p2.radius / 330) * 140, 96, 192);
    const col = p2.radius > 370 ? '#e06c58' : p2.radius < 275 ? '#dfb468' : '#7fc296';
    gaugeOverlay = `<g class="svg-gauge">
      <ellipse cx="${cx}" cy="${shoulderY + 150}" rx="${r}" ry="${r * 0.52}" fill="none" stroke="${col}" stroke-width="1.25" stroke-dasharray="4 5" opacity=".78"/>
      <circle cx="${cx + 158}" cy="${shoulderY + 168}" r="15" fill="rgba(224,108,88,.16)" stroke="#e06c58" stroke-width="1.1" stroke-dasharray="3 3" opacity=".82"/>
      <text x="${cx + 158}" y="${shoulderY + 195}" text-anchor="middle" fill="#e06c58" font-size="11" letter-spacing="1" font-family="Noto Serif SC, serif" opacity=".9">花篮</text>
    </g>`;
  }

  // 侧灯试照模拟
  const lampOverlay = lampOn ? `
    <g pointer-events="none">
      <polygon points="40,96 290,96 470,520 120,520" fill="url(#lampBeam)" opacity=".72"/>
      ${muddled ? `<rect x="${cx - halfW}" y="${shoulderY + 40}" width="${halfW * 2}" height="210" fill="rgba(220,188,128,.24)" filter="url(#muddle)"/>` : ''}
      <text x="${cx}" y="520" text-anchor="middle" fill="#f3d28f" font-size="12.5" font-family="Noto Serif SC, serif" opacity=".95">
        ${muddled ? '侧灯试照：花纹与底色挤成一片' : '侧灯试照：光影清透，纹样层次分明'}
      </text>
    </g>` : '';

  const shapes = `<g>
    <path d="${sleeve(-1)}"/><path d="${sleeve(1)}"/><path d="${body}"/>
  </g>`;

  return `<svg viewBox="0 96 ${W} 436" role="img" aria-label="当前衣样">
    <defs>
      <filter id="clothShadow" x="-10%" y="-10%" width="120%" height="120%">
        <feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#140c06" flood-opacity=".36"/>
      </filter>
      <filter id="muddle"><feGaussianBlur stdDeviation="2.6"/></filter>
      <pattern id="weave" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(${fab === 'twill' ? 38 : 0})">
        <line x1="0" y1="0" x2="0" y2="8" stroke="${dye.c}" stroke-opacity="${.08 + FABRIC_TEX[fab] * .34}" stroke-width="${fab === 'brocade' ? 1.5 : 0.85}"/>
        ${fab === 'brocade' ? `<line x1="0" y1="0" x2="8" y2="0" stroke="${dye.hi}" stroke-opacity=".12" stroke-width="0.8"/>` : ''}
      </pattern>
      <linearGradient id="wash" x1="0" y1="0" x2=".85" y2="1">
        <stop offset="0" stop-color="${dye.hi}" stop-opacity=".90"/>
        <stop offset=".32" stop-color="${dye.a}" stop-opacity=".86"/>
        <stop offset=".76" stop-color="${dye.b}" stop-opacity=".88"/>
        <stop offset="1" stop-color="${dye.c}" stop-opacity=".90"/>
      </linearGradient>
      <radialGradient id="silkSheen" cx="38%" cy="28%" r="65%">
        <stop offset="0" stop-color="#fff9ec" stop-opacity=".26"/>
        <stop offset=".55" stop-color="#fff4db" stop-opacity=".06"/>
        <stop offset="1" stop-color="#1a1109" stop-opacity=".12"/>
      </radialGradient>
      <linearGradient id="lampBeam" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ffd98a" stop-opacity=".46"/>
        <stop offset=".6" stop-color="#f2ba63" stop-opacity=".16"/>
        <stop offset="1" stop-color="#f2ba63" stop-opacity="0"/>
      </linearGradient>
    </defs>

    <g filter="url(#clothShadow)">
      <g fill="url(#wash)">${shapes}</g>
      <g fill="url(#weave)" opacity=".88">${shapes}</g>
      <g fill="url(#silkSheen)">${shapes}</g>
      <g stroke="${dye.c}" stroke-width="0.85" stroke-linejoin="round" fill="none" opacity=".36">${shapes}</g>
    </g>

    <!-- 领与衽（柔和工笔淡墨线） -->
    <path d="${neck}" fill="#f6ecda" fill-opacity=".48" stroke="${dye.c}" stroke-width="0.85" stroke-opacity=".42"/>
    <path d="M ${cx - 33} ${shoulderY - 9} L ${cx + 4} ${shoulderY + 62}" fill="none" stroke="${INK}" stroke-width="1" stroke-opacity=".42"/>
    <path d="M ${cx + 29} ${shoulderY - 7} L ${cx + 4} ${shoulderY + 62}" fill="none" stroke="${INK}" stroke-width="0.85" stroke-opacity=".30"/>

    <!-- 腰带 -->
    <rect x="${cx - halfW - 6}" y="${beltY}" width="${halfW * 2 + 12}" height="19" rx="3" fill="${dye.c}" fill-opacity=".64" stroke="#d9b775" stroke-width="0.85" stroke-opacity=".55"/>
    <path d="M ${cx - halfW - 6} ${beltY + 6} L ${cx + halfW + 6} ${beltY + 6} M ${cx - halfW - 6} ${beltY + 13} L ${cx + halfW + 6} ${beltY + 13}" stroke="#f4e2bc" stroke-opacity=".28" stroke-width="0.8"/>

    ${folds.join('')}
    <g ${muddled ? 'filter="url(#muddle)"' : ''}>${embroidery.join('')}</g>
    ${ribbons}
    ${head}
    ${gaugeOverlay}
    ${lampOverlay}
  </svg>`;
}

export class Bench {
  constructor() {
    this.root = qs('#bench');
    this.stage = qs('#bench-stage');
    this.bg = qs('#bench-bg');
    this.hots = qs('#bench-hot');
    this.tray = qs('#bench-tray');
    this.garment = qs('#garment');
    this.title = qs('#bench-title');
    this.hint = qs('#bench-hint');
    this.primary = qs('#bench-primary');
    this.summary = qs('#bench-summary');
    this.chapter = 1;
    this.costume = {};
    this.openSlot = null;
    this._onPrimary = null;
    this._onSynergy = null;
    this.tools = {lamp: false, gauge: false, notesOpen: false, ruler: false};
    this.notes = [];
    this._seenSyn = new Set();

    // 动态挂载验衣工具栏与手记抽屉
    this.toolBar = el('div', {class: 'bench-tools', id: 'bench-tools'});
    this.noteDrawer = el('div', {class: 'bench-notes', id: 'bench-notes', hidden: true});
    this.root.append(this.toolBar, this.noteDrawer);

    // 立体试衣：WebGL 可用时常驻控制台；不可用则回退平面 SVG
    this.view3d = new Bench3D(this.garment);
    this.view3d.onPick = (slot) => { sfx.tap?.(); this.openTray(slot, null); };
    this.rail3d = el('div', {class: 'yz-rail bench3d-rail', id: 'bench3d-rail', hidden: !this.view3d.ok});
    qs('#bench-foot').prepend(this.rail3d);
    if (this.view3d.ok) {
      this.garment.classList.add('is3d');
      document.body.classList.add('bench3d-on');
      this.buildRail();
    }

    // 窄屏热区偏小：顶部补一排 ≥44px 的部件入口，与母图热区等效
    this.slotBar = el('div', {class: 'bench-slots', id: 'bench-slots'});
    this.root.append(this.slotBar);
    this.slotBar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-slot]');
      if (b) { sfx.tap?.(); this.openTray(b.dataset.slot, null); }
    });

    this.hots.addEventListener('click', (e) => {
      const b = e.target.closest('[data-slot]');
      if (b) { sfx.tap?.(); this.openTray(b.dataset.slot, b); }
    });
    this.tray.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-pick]');
      if (pick) { this.pick(pick.dataset.slot, pick.dataset.pick); return; }
      if (e.target.closest('[data-close]')) this.closeTray();
    });
    this.primary.onclick = () => { sfx.stamp?.(); this._onPrimary?.(); };
    addEventListener('resize', () => this.openSlot && this._place());
  }

  open({chapter, costume, title, hint, primary, notes = [], ruler = false, onSynergy, onPrimary}) {
    this.chapter = chapter;
    this.costume = {...costume};
    this.notes = notes;
    this.slotBar.innerHTML = '';
    for (const s of SPOTS['ch' + chapter]) {
      this.slotBar.append(el('button', {class: 'yz-btn', type: 'button', text: s.label, 'data-slot': s.slot}));
    }
    this._onPrimary = onPrimary;
    this._onSynergy = onSynergy;
    this.tools = {lamp: false, gauge: false, notesOpen: false, ruler};
    this._seenSyn = new Set(matchSynergies(chapter, costume).map(s => s.id));
    this.root.dataset.ch = String(chapter);
    if (this.bg) {
      this.bg.src = chapter === 2 ? './assets/bench/bench_ch2.webp' : './assets/bench/bench.webp';
      this.bg.alt = chapter === 2 ? '第二章舞衣裁衣案' : '裁衣案';
    }
    this.title.textContent = title;
    this.hint.textContent = hint;
    this.primary.textContent = primary;
    this.root.hidden = false;
    document.body.classList.add('bench-on');
    requestAnimationFrame(() => this.root.classList.add('on'));
    this.buildTools();
    this.buildHots();
    this.render();
    this.view3d.setActive(true);
  }

  close() {
    this.root.classList.remove('on');
    document.body.classList.remove('bench-on');
    this.closeTray();
    this.noteDrawer.hidden = true;
    this.view3d.setActive(false);
    setTimeout(() => { this.root.hidden = true; }, 260);
  }

  // 常驻立体控制台：拨杆即改即见，不藏进设置弹层
  buildRail() {
    const v = this.view3d;
    const rail = this.rail3d;
    rail.innerHTML = '';
    const toggle = (key, label) => el('button', {
      class: 'yz-toggle', type: 'button', text: label,
      'aria-pressed': String(v.view[key]),
      onclick: () => {
        v.setView({[key]: !v.view[key]});
        sfx.tap?.();
        this.syncRail();
      },
    });
    const slider = (key, label, min, max, step) => {
      const input = el('input', {
        class: 'yz-slider', type: 'range', min: String(min), max: String(max), step: String(step),
        value: String(v.view[key]), 'aria-label': label,
      });
      input.addEventListener('input', () => { v.setView({[key]: parseFloat(input.value)}); });
      return el('label', {class: 'yz-slider-cell'}, el('span', {text: label}), input);
    };
    const act = (label, fn) => el('button', {class: 'yz-btn', type: 'button', text: label, onclick: () => { sfx.tap?.(); fn(); this.syncRail(); }});
    rail.append(
      el('div', {class: 'yz-rail-head'},
        el('span', {class: 'yz-rail-title', text: '立体试衣 · 匠人镜'}),
        el('span', {class: 'yz-rail-tip', text: '拖转 · 滚轮推近 · 点衣身换料'}),
      ),
      el('div', {class: 'yz-rail-row'},
        toggle('tryOn', '上身试穿'),
        toggle('auto', '自动环视'),
        toggle('wire', '线稿骨架'),
        act('重置', () => v.resetView()),
        act('随机', () => v.randomView()),
        act('存照', () => {
          const url = v.snapshot();
          if (!url) return;
          const a = el('a', {href: url, download: 'yizhuang-3d.png'});
          a.click();
          sfx.page?.();
        }),
      ),
      el('div', {class: 'yz-rail-sliders'},
        slider('dist', '视距', 2.3, 6.2, .05),
        slider('lampDir', '灯向', 0, 360, 1),
        slider('lampPower', '灯强', 0, 2.5, .05),
        slider('sheen', '光泽', 0, 1, .02),
        slider('emb', '绣密', 0, 1, .02),
      ),
    );
    this.syncRail();
  }

  syncRail() {
    const v = this.view3d;
    this.rail3d.querySelectorAll('.yz-toggle').forEach((b, i) => {
      const keys = ['tryOn', 'auto', 'wire'];
      b.setAttribute('aria-pressed', String(v.view[keys[i]]));
    });
    this.rail3d.querySelectorAll('.yz-slider').forEach((s, i) => {
      const keys = ['dist', 'lampDir', 'lampPower', 'sheen', 'emb'];
      s.value = String(v.view[keys[i]]);
    });
  }

  buildTools() {
    this.toolBar.innerHTML = '';
    const mkBtn = (key, label, onClick) => {
      const b = el('button', {
        class: `btool${this.tools[key] ? ' on' : ''}`,
        type: 'button',
        text: label,
        onclick: () => { sfx.tap?.(); onClick(); this.buildTools(); this.render(); },
      });
      return b;
    };
    if (this.chapter === 1) {
      this.toolBar.append(
        mkBtn('gauge', '二尺七门规', () => { this.tools.gauge = !this.tools.gauge; }),
        mkBtn('lamp', '侧灯试照', () => { this.tools.lamp = !this.tools.lamp; }),
      );
    } else {
      this.toolBar.append(
        mkBtn('gauge', '台口花篮图', () => { this.tools.gauge = !this.tools.gauge; }),
      );
    }
    const noteCount = this.notes.length;
    this.toolBar.append(
      mkBtn('notesOpen', `匠人手记${noteCount ? ` (${noteCount})` : ''}`, () => {
        this.tools.notesOpen = !this.tools.notesOpen;
        this.renderNotes();
      }),
    );
    this.renderNotes();
  }

  renderNotes() {
    this.noteDrawer.hidden = !this.tools.notesOpen;
    if (!this.tools.notesOpen) return;
    this.noteDrawer.innerHTML = '';
    this.noteDrawer.append(el('h4', {text: '匠人手记 · 探微所得'}));
    if (!this.notes.length) {
      const emptyTip = this.chapter === 1
        ? '尚无手记。可凭二尺七门规与侧灯自行推演衣理。'
        : '尚无手记。可凭台口花篮图自行推演长绸走位。';
      this.noteDrawer.append(el('p', {class: 'bn-empty', text: emptyTip}));
    } else {
      const ul = el('ul');
      for (const n of this.notes) ul.append(el('li', {text: n}));
      this.noteDrawer.append(ul);
    }
  }

  buildHots() {
    this.hots.innerHTML = '';
    const spots = SPOTS[`ch${this.chapter}`];
    for (const spot of spots) {
      const box = unionBox(spot.at);
      if (spot.card) {
        this.hots.append(el('img', {
          class: 'spot-card',
          src: `./assets/${spot.card.file}`,
          alt: spot.label,
          style: `left:${box.x * 100}%;top:${box.y * 100}%;width:${box.w * 100}%;height:${box.h * 100}%;`,
        }));
      }
      const b = el('button', {
        class: `hot${this.costume[spot.slot] ? ' set' : ''}${spot.tag === 'in' ? ' tag-in' : ''}`,
        'data-slot': spot.slot,
        style: `left:${box.x * 100}%;top:${box.y * 100}%;width:${box.w * 100}%;height:${box.h * 100}%;`,
        'aria-label': `${spot.label}：${OPTIONS[spot.slot][this.costume[spot.slot]].label}`,
      }, el('span', {class: 'hot-tag', text: spot.label}));
      this.hots.append(b);
    }
  }

  openTray(slot, btn) {
    if (this.openSlot === slot) { this.closeTray(); return; }
    this.openSlot = slot;
    this.hots.querySelectorAll('.hot').forEach(h => h.classList.toggle('on', h.dataset.slot === slot));
    const opts = OPTIONS[slot];
    this.tray.innerHTML = '';
    const spot = SPOTS[`ch${this.chapter}`].find(s => s.slot === slot);
    this.tray.dataset.label = spot ? `${spot.label} · ${spot.hint}` : '';
    for (const [id, o] of Object.entries(opts)) {
      this.tray.append(el('button', {
        class: `pick${this.costume[slot] === id ? ' on' : ''}`,
        'data-pick': id, 'data-slot': slot,
      },
        el('img', {src: `./assets/${o.swatch}`, alt: o.label}),
        el('b', {text: o.label}),
        el('em', {text: o.note}),
      ));
    }
    this.tray.append(el('button', {class: 'tray-x', 'data-close': '1', text: '×', 'aria-label': '收起'}));
    this.tray.hidden = false;
    this.tray.dataset.slot = slot;
    this._place(btn);
  }

  _place(btn) {
    const b = btn ?? this.hots.querySelector(`.hot[data-slot="${this.openSlot}"]`);
    if (!b) return;
    const r = b.getBoundingClientRect();
    const tr = this.tray.getBoundingClientRect();
    let x = r.left + r.width / 2 - tr.width / 2;
    x = clamp(x, 16, innerWidth - tr.width - 16);
    let y = r.bottom + 12;
    if (y + tr.height > innerHeight - 16) y = Math.max(16, r.top - tr.height - 12);
    this.tray.style.left = `${x}px`;
    this.tray.style.top = `${y}px`;
  }

  closeTray() {
    this.openSlot = null;
    this.tray.hidden = true;
    this.hots.querySelectorAll('.hot').forEach(h => h.classList.remove('on'));
  }

  pick(slot, id) {
    this.costume[slot] = id;
    sfx.silk?.();
    this.closeTray();
    this.buildHots();
    this.render(true);
  }

  render(fromPick = false) {
    if (this.view3d.ok) {
      this.view3d.setCostume(this.chapter, this.costume);
      this.view3d.setTools(this.tools);
    } else {
      this.garment.innerHTML = garmentSvg(this.chapter, this.costume, this.tools);
    }
    this.garment.classList.remove('pulse');
    void this.garment.offsetWidth;
    this.garment.classList.add('pulse');
    const names = (this.chapter === 1
      ? ['fabric', 'cut', 'wings', 'dye', 'fasten', 'stitch']
      : ['sleeve', 'silk', 'tie', 'weight', 'turn']
    ).map(s => OPTIONS[s][this.costume[s]]?.short ?? '—');
    this.summary.textContent = names.join(' · ');

    // 底部区域彻底告别剧透，升级为「衣理词条」实时共振印章栏
    const note = qs('#bench-note');
    if (note) {
      const syns = matchSynergies(this.chapter, this.costume);
      note.innerHTML = '';
      if (syns.length) {
        note.dataset.tone = 'ok';
        for (const s of syns) {
          const isNew = fromPick && !this._seenSyn.has(s.id);
          if (isNew) {
            this._seenSyn.add(s.id);
            sfx.coin?.();
            this._onSynergy?.(s);
          }
          const badge = el('span', {
            class: `syn-badge tier-${s.tier}${isNew ? ' pop' : ''}`,
            title: `${s.name}：${s.desc}`,
          }, el('i', {text: s.tier === 'crimson' ? '险' : '韵'}), el('b', {text: s.name}));
          note.append(badge);
        }
      } else {
        note.dataset.tone = '';
        note.textContent = '细配料、版、系、绣，可成独特衣理（用右侧门规/侧灯试看）';
      }
    }
  }
}
