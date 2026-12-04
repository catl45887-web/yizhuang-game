// 《衣庄：西草市》流程
// 新单：标题 → 开头片 → 第一章（接单/改衣/试身/登台）→ 账簿 → 第二章（接单/改衣/排演/上台）
// → 结尾片 → 整版报纸 → 账簿（回顾）
import {qs, el, wait, clamp, lerp, ease} from './util';
import {loadManifest, preload, bgPaths, manifest} from './assets';
import {Stage, DW, DH, worldToScreen} from './stage';
import {Hud} from './ui';
import {Bench} from './bench';
import {Silk} from './silk';
import {Cinema, MEDIA} from './media';
import {openLedger, closeLedger} from './chapters';
import {showOrder, showResult, showEnding, showPause, showArchive, closeSheet} from './sheet';
import {sfx, unlock, startAmbient, setSound, setMusic, duck, setMood} from './audio';
import {TEXT, CLUES, DEFAULT_CH1, DEFAULT_CH2, INSPECT_SPOTS, CHOICES, judge1, params2} from './data';
import {runBeatPrompt, setRhythmPaused} from './rhythm';
import {runEndlessMode, hideRogueBar} from './roguelike';
import {getSaveCheckpoint, readSave, writeSave, clearSave} from './save';
import {loadTitleFont} from './font';
import './styles/tailwind.css';
import './styles/ink.css';
import '@fontsource-variable/noto-serif-sc';

const SP = (who, pose) => `sprite/${who}_${pose}.webp`;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const DYE_STYLE = {
  moon: {filter: 'brightness(1.06) contrast(1.02) saturate(0.92)', aura: 'rgba(220,235,232,.26)'},
  amber: {filter: 'sepia(0.18) saturate(1.18) brightness(1.03)', aura: 'rgba(242,196,118,.30)'},
  indigo: {filter: 'hue-rotate(14deg) saturate(1.08) brightness(0.93)', aura: 'rgba(130,158,208,.28)'},
};

// 定稿后的衣式上身：分层骨架 + 染色/绣样/翅长袖长绸长，替代整身切图。
async function costumeRig(name, who, chapter, costume, opts = {}) {
  await ensure(manifest.characters[who].layers.map(l => l.file));
  return stage.costumeActor(name, who, chapter, costume, opts);
}

const BASE1 = {armLift: .15, turn: 0, sway: 0, lean: 0, headTurn: 0, hop: 0, crouch: 0};
const TEST1_POSE = {
  fit: ok => ({...BASE1, ...(ok ? {armLift: 1, lean: -.06, headTurn: .12} : {armLift: .42, lean: .18, headTurn: -.1})}),
  door: ok => ({...BASE1, turn: .55, sway: .3, lean: .1, armLift: .25, headTurn: ok ? .1 : -.15}),
  turn: ok => ({...BASE1, turn: -.65, sway: ok ? -.35 : -.55, lean: ok ? 0 : .2, armLift: .4}),
  light: ok => ({...BASE1, armLift: .18, breath: .6, headTurn: ok ? 0 : .15, lean: ok ? 0 : .12}),
};
const SHOW1_POSE = {
  walk: {...BASE1, armLift: .2},
  side: {...BASE1, turn: .55, sway: .3, lean: .12, armLift: .25},
  raise: {...BASE1, armLift: 1, lean: -.08, headTurn: .12},
  turn: {...BASE1, turn: -.7, sway: -.4, armLift: .5},
  stand: {...BASE1, armLift: .3, breath: .6},
};
const SHOW2_POSE = {
  raise: {...BASE1, armLift: 1, lean: -.06, sway: .15},
  turn: {...BASE1, turn: .6, sway: .4, armLift: .55},
  spin: {...BASE1, turn: -.85, sway: -.5, armLift: .8, hop: .3},
  lift: {...BASE1, armLift: .75, hop: .35, turn: .2},
  rest: {...BASE1, armLift: .15, breath: .5},
};
const SILK_SPEED = {light: 2.2, mid: 1.5, heavy: .9};

const game = {
  c1: {...DEFAULT_CH1},
  c2: {...DEFAULT_CH2},
  found: {ch1: [], ch2: []},
  cards: [],
  synergies: [],
  notes: {ch1: [], ch2: []},
  stance: {ch1: null, ch2: null},
  progress: {},
  checkpoint: 'ch1',
  tries: 0,
  busy: false,
  lastSilk: null,
};

let stage, hud, bench, silk, cinema;
let chapterRun = 0;

// ---------------------------------------------------------------- 存档
let storageNoted = false;
function noticeStorage(issue) {
  if (issue === 'ok' || storageNoted) return;
  storageNoted = true;
  const msg = issue === 'full'
    ? '浏览器存储已满，本局进度暂无法落盘。清理站点数据后可恢复保存。'
    : issue === 'corrupt'
      ? '旧存档读不出，已按新单开戏；不影响本次游玩。'
      : '浏览器禁用了本地存储，本局进度只留在内存里，刷新即失。';
  const note = el('div', {class: 'yz-note fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 max-w-[92vw]'},
    el('span', {text: msg}),
    el('button', {class: 'yz-btn shrink-0', type: 'button', text: '知道了', onclick: () => note.remove()}),
  );
  qs('#app').append(note);
}

function save() {
  const data = {
    c1: game.c1, c2: game.c2, found: game.found, cards: game.cards,
    synergies: game.synergies, progress: game.progress, checkpoint: game.checkpoint,
  };
  noticeStorage(writeSave(data));
}
function restore() {
  const {data, issue} = readSave();
  noticeStorage(issue);
  if (!data) return false;
  Object.assign(game.c1, data.c1 ?? {});
  Object.assign(game.c2, data.c2 ?? {});
  game.found = {ch1: data.found?.ch1 ?? [], ch2: data.found?.ch2 ?? []};
  game.cards = Array.isArray(data.cards) ? data.cards : [];
  game.synergies = Array.isArray(data.synergies) ? data.synergies : [];
  game.progress = data.progress ?? {};
  game.checkpoint = getSaveCheckpoint(data);
  return true;
}

function recordSynergy(s) {
  if (!s || game.synergies.includes(s.id)) return;
  game.synergies.push(s.id);
  save();
  toast(`悟得衣理词条【${s.name}】：${s.desc}`, 4200);
}

// ---------------------------------------------------------------- 小工具
function chapterHead(text) { qs('#chapter-task').textContent = text; }

function setSteps(i, labels) {
  const ol = qs('#steps');
  if (ol.dataset.labels !== (labels ?? []).join()) {
    ol.innerHTML = '';
    for (const l of labels ?? []) {
      const li = el('li', {}, el('i'));
      li.dataset.label = l;
      ol.append(li);
    }
    ol.dataset.labels = (labels ?? []).join();
  }
  [...ol.children].forEach((li, k) => {
    li.classList.toggle('now', k === i);
    li.classList.toggle('done', k < i);
  });
}

function caption(text, ms = 1500) {
  const p = qs('#caption');
  p.textContent = text;
  p.classList.remove('beat');
  p.classList.add('on');
  return wait(ms).then(() => { p.classList.remove('on'); return wait(320); });
}
function beatCaption(text, ms = 900) {
  const p = qs('#caption');
  p.textContent = text;
  p.classList.add('on', 'beat');
  setTimeout(() => p.classList.remove('on'), ms);
}

let toastHold, toastFade;
function toast(text, ms = 3400, tone = 'notice') {
  const t = qs('#toast');
  const status = qs('#event-status');
  clearTimeout(toastHold);
  clearTimeout(toastFade);
  t.dataset.tone = tone;
  t.textContent = text;
  status.textContent = text;
  t.hidden = false;
  t.classList.add('on');
  toastHold = setTimeout(() => {
    t.classList.remove('on');
    toastFade = setTimeout(() => {
      t.hidden = true;
      status.textContent = '';
    }, reducedMotion.matches ? 0 : 320);
  }, ms);
}

function setBusy(v) { game.busy = v; if (v) qs('#prompt').hidden = true; }

function anim(ms, fn) {
  const t0 = performance.now();
  return new Promise((res) => {
    const step = (now) => {
      const k = clamp((now - t0) / ms, 0, 1);
      fn(k);
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}

function clickToContinue(label = '继续') {
  const btn = qs('#prompt');
  btn.hidden = false;
  btn.innerHTML = `<span class="prompt-label">${label}</span><span class="prompt-arrow" aria-hidden="true">▸</span>`;
  btn.setAttribute('aria-label', label);
  btn.title = label;
  return new Promise((res) => {
    const go = () => { btn.hidden = true; btn.removeEventListener('click', go); removeEventListener('keydown', key); res(); };
    const key = (e) => {
      if (e.code !== 'Space' && e.code !== 'Enter') return;
      if (e.defaultPrevented || e.repeat || btn.hidden || stage.paused) return;
      if (e.target?.closest?.('button, a[href], input, select, textarea, [contenteditable]')) return;
      e.preventDefault();
      btn.click();
    };
    btn.addEventListener('click', go);
    addEventListener('keydown', key);
  });
}

// ---------------------------------------------------------------- 启动
async function ensure(paths) {
  const missing = await preload(paths);
  if (missing.length) showAssetRetry(missing, paths);
  return missing;
}

let retryNote = null;
function showAssetRetry(missing, paths) {
  retryNote?.remove();
  retryNote = el('div', {class: 'yz-note fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 max-w-[92vw]'},
    el('span', {text: `有 ${missing.length} 件素材没加载出来，画面可能缺件。`}),
    el('button', {
      class: 'yz-btn shrink-0', type: 'button', text: '重试',
      onclick: () => { retryNote?.remove(); retryNote = null; ensure(paths); },
    }),
  );
  qs('#app').append(retryNote);
}

async function boot() {
  loadTitleFont();
  await loadManifest();
  stage = new Stage(qs('#stage'));
  hud = new Hud();
  bench = new Bench();
  silk = new Silk();
  cinema = new Cinema();
  window.__stage = stage;
  window.__game = game;
  const hasSave = restore();
  bindChrome();
  await ensure([...bgPaths('street'), ...bgPaths('shop')]);
  await ensure(['sprite/song_stand.webp', 'sprite/axi_enter.webp']);
  qs('#boot').hidden = true;
  stage.scene('street');
  stage.cam({cx: DW / 2, cy: DH / 2, zoom: 1.02}, 0);
  stage.dust(14, {top: true});
  showTitle(hasSave);
}

let stopTitleFx = null;

function startTitleFx() {
  stopTitleFx?.();
  const canvas = qs('#title-fx');
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let w = 0, h = 0, raf = 0;
  let motes = [];
  const makeMotes = () => {
    const list = [];
    const count = 56;
    for (let i = 0; i < count; i++) {
      const isGold = i < 34;
      const depth = 0.35 + Math.random() * 0.65;
      list.push({
        isGold,
        x: Math.random() * w,
        y: Math.random() * h,
        r: (isGold ? 0.9 + Math.random() * 2.1 : 0.7 + Math.random() * 1.6) * depth,
        vx: (isGold ? (Math.random() - 0.42) * 0.28 : -(0.16 + Math.random() * 0.34)) * depth,
        vy: (isGold ? -(0.12 + Math.random() * 0.32) : (0.28 + Math.random() * 0.52)) * depth,
        a: isGold ? 0.22 + Math.random() * 0.48 : 0.14 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
        speed: 0.012 + Math.random() * 0.018,
      });
    }
    return list;
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    motes = makeMotes();
  };
  resize();
  window.addEventListener('resize', resize);

  const t0 = performance.now();
  const drawSilk = (now, yRatio, amp, freq, phaseShift, colorA, colorB, width) => {
    const t = (now - t0) * 0.00045 + phaseShift;
    const grad = ctx.createLinearGradient(0, h * yRatio, w, h * yRatio);
    grad.addColorStop(0, 'rgba(216,184,119,0)');
    grad.addColorStop(0.24, colorA);
    grad.addColorStop(0.55, colorB);
    grad.addColorStop(0.84, colorA);
    grad.addColorStop(1, 'rgba(216,184,119,0)');
    ctx.save();
    ctx.beginPath();
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const x = k * w;
      const y = h * yRatio + Math.sin(k * Math.PI * freq + t) * amp + Math.cos(k * Math.PI * 1.4 - t * 0.7) * (amp * 0.38);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = grad;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.filter = 'blur(8px)';
    ctx.stroke();
    ctx.restore();
  };

  const tick = (now) => {
    ctx.clearRect(0, 0, w, h);
    // 两条极轻的流金丝绸光带（呼应戏衣长绸与暖灯气韵）
    drawSilk(now, 0.62, 26, 2.2, 0.2, 'rgba(226, 174, 92, 0.11)', 'rgba(248, 214, 146, 0.18)', 22);
    drawSilk(now, 0.38, 20, 1.8, 2.1, 'rgba(182, 74, 52, 0.08)', 'rgba(232, 184, 108, 0.13)', 16);

    for (const p of motes) {
      p.phase += p.speed;
      p.x += p.vx + Math.sin(p.phase) * 0.18;
      p.y += p.vy;
      if (p.y < -14) { p.y = h + 14; p.x = Math.random() * w; }
      if (p.y > h + 14) { p.y = -14; p.x = Math.random() * w; }
      if (p.x < -14) p.x = w + 14;
      if (p.x > w + 14) p.x = -14;
      const alpha = p.a * (0.48 + 0.52 * Math.sin(p.phase * 1.5));
      if (p.isGold) {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.2);
        g.addColorStop(0, `rgba(255, 236, 184, ${alpha.toFixed(3)})`);
        g.addColorStop(0.45, `rgba(226, 176, 94, ${(alpha * 0.45).toFixed(3)})`);
        g.addColorStop(1, 'rgba(226, 176, 94, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(234, 240, 250, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    ctx.clearRect(0, 0, w, h);
  };
}

function showTitle(hasSave = false) {
  const t = qs('#title-screen');
  const start = qs('#title-start');
  const label = qs('#title-start-label');
  const restart = qs('#title-restart');
  const warning = qs('#title-restart-warning');
  let confirming = false;
  const setConfirmation = (active) => {
    confirming = active;
    label.textContent = active ? '确认重新开始' : hasSave ? '恢复存档' : '入庄 · 启幕';
    restart.textContent = active ? '取消' : '重新开始';
    warning.hidden = !active;
    if (active) start.setAttribute('aria-describedby', warning.id);
    else start.removeAttribute('aria-describedby');
  };
  restart.hidden = !hasSave;
  setConfirmation(false);

  delete t.dataset.go;
  t.hidden = false;
  void t.offsetWidth;
  t.classList.add('on');
  document.body.classList.add('title-on');
  stopTitleFx = startTitleFx();
  const go = async (next) => {
    if (t.dataset.go) return;
    t.dataset.go = '1';
    t.onclick = start.onclick = restart.onclick = null;
    removeEventListener('keydown', key);
    unlock();
    startAmbient();
    setMood('street');
    t.classList.remove('on');
    await wait(520);
    stopTitleFx?.();
    stopTitleFx = null;
    t.hidden = true;
    document.body.classList.remove('title-on');
    next();
  };
  const key = (e) => {
    if (e.defaultPrevented || e.repeat) return;
    if (confirming && e.code === 'Escape') {
      e.preventDefault();
      setConfirmation(false);
      restart.focus();
      return;
    }
    if (hasSave || (e.code !== 'Space' && e.code !== 'Enter')) return;
    if (e.target?.closest?.('button, a[href], input, select, textarea')) return;
    e.preventDefault();
    go(playOpening);
  };
  start.onclick = () => {
    if (confirming) go(() => resetGame(playOpening));
    else go(hasSave ? resumeSavedGame : playOpening);
  };
  restart.onclick = () => {
    setConfirmation(!confirming);
    restart.focus();
  };
  t.onclick = hasSave ? null : (e) => {
    if (!e.target.closest('button')) go(playOpening);
  };
  addEventListener('keydown', key);
}

function resumeSavedGame() {
  if (game.checkpoint !== 'ending') {
    startChapter(game.checkpoint);
    return;
  }
  const {kind, lastGrade} = game.progress.ch2;
  const ending = lastGrade === 'S+' ? 'legend' : kind === 'best' || kind === 'bad' ? kind : 'normal';
  showNewspaper(ending, lastGrade);
}

async function playOpening() {
  setBusy(true);
  duck(true);
  await cinema.play(MEDIA.openingVideo, MEDIA.openingPoster);
  cinema.hide();
  duck(false);
  setBusy(false);
  startChapter('ch1');
}

function cleanupTransientLayers() {
  for (const sel of ['#inspect-layer', '#choice-layer', '#rhythm-layer', '#market-layer']) {
    const node = qs(sel);
    if (!node) continue;
    if (typeof node._cleanup === 'function') {
      try { node._cleanup(); } catch {}
      node._cleanup = null;
    }
    node.hidden = true;
    node.innerHTML = '';
  }
  hideRogueBar?.();
  clearClues();
}

function openChapters() {
  chapterRun += 1;
  cleanupTransientLayers();
  closeSheet();
  bench.close();
  silk.close();
  hud.show(false);
  hud.hush();
  stage.paused = false;
  duck(false);
  stage.clearActors();
  stage.backdrop(null, 300);
  stage.scene('street');
  stage.cam({cx: DW / 2, cy: DH / 2, zoom: 1.02}, 900);
  setMood('street');
  openLedger({
    progress: game.progress,
    soundOn: qs('#btn-sound').getAttribute('aria-pressed') === 'true',
    onToggleSound: () => {
      toggleSound();
      return qs('#btn-sound').getAttribute('aria-pressed') === 'true';
    },
    onPick: (id) => startChapter(id),
    onArchive: () => openArchive(),
  });
}

function startChapter(id) {
  const run = ++chapterRun;
  cleanupTransientLayers();
  closeLedger();
  hud.show(true);
  if (id === 'ch1') {
    game.checkpoint = 'ch1';
    game.progress.ch1 = {...(game.progress.ch1 ?? {}), started: true};
    save();
    runChapter1(run);
  } else if (id === 'ch2') {
    game.checkpoint = 'ch2';
    game.progress.ch2 = {...(game.progress.ch2 ?? {}), started: true};
    save();
    runChapter2();
  } else if (id === 'ch3') {
    game.checkpoint = 'ending';
    game.progress.ch3 = {...(game.progress.ch3 ?? {}), started: true};
    save();
    runEndlessMode({
      stage, hud, bench, game, save, toast,
      onRecordSynergy: recordSynergy,
      archive: (back) => openArchive(back),
      onExit: () => openChapters(),
    });
  }
}

// ---------------------------------------------------------------- 探微辨症（后台/暗室实景探查）
async function runInspect(chapterKey, sceneName, titleText) {
  const spots = INSPECT_SPOTS[chapterKey] ?? [];
  if (!spots.length) return;
  clearClues();
  if (sceneName) {
    await ensure(bgPaths(sceneName));
    stage.clearActors();
    stage.scene(sceneName);
    stage.cam({cx: DW / 2, cy: DH / 2, zoom: 1.02}, 700);
  }
  await caption(titleText, 1200);

  return new Promise((resolve) => {
    let host = qs('#inspect-layer');
    if (!host) {
      host = el('div', {id: 'inspect-layer'});
      qs('#app')?.append(host);
    }
    host.innerHTML = '';
    host.hidden = false;

    const checked = new Set();
    const banner = el('div', {class: 'inspect-bar'},
      el('span', {class: 'ib-title', text: '探微辨症 · 点查暗处细节，记入匠人手记'}),
      el('span', {class: 'ib-count', text: `已查 0 / ${spots.length}`}),
      el('button', {
        class: 'btn primary ib-go',
        type: 'button',
        text: '入案改衣 ▸',
        onclick: () => done(),
      }),
    );
    const pinsHost = el('div', {class: 'inspect-pins'});
    host.append(pinsHost, banner);

    const pins = [];
    for (const sp of spots) {
      const btn = el('button', {
        class: 'inspect-pin',
        type: 'button',
        'data-id': sp.id,
      }, el('i'), el('span', {text: sp.label}));
      btn.onclick = async () => {
        if (game.busy) return;
        setBusy(true);
        sfx.pluck?.(false);
        if (sp.focus) stage.cam(sp.focus, 580);
        await hud.say(sp.who, sp.text);
        hud.hush();
        stage.cam({cx: DW / 2, cy: DH / 2, zoom: 1.02}, 520);
        checked.add(sp.id);
        btn.classList.add('done');
        if (!game.notes[chapterKey].includes(sp.note)) {
          game.notes[chapterKey].push(sp.note);
        }
        banner.querySelector('.ib-count').textContent = `已查 ${checked.size} / ${spots.length}`;
        toast(`记入手记：${sp.note}`, 3200, 'clue');
        setBusy(false);
        if (checked.size >= spots.length) {
          const goBtn = banner.querySelector('.ib-go');
          if (goBtn) {
            goBtn.classList.add('is-ready');
            goBtn.textContent = '线索齐备 · 入案改衣 ▸';
          }
          setTimeout(() => done(), 1600);
        }
      };
      pinsHost.append(btn);
      pins.push({sp, btn});
    }

    let raf = 0;
    const tick = () => {
      for (const {sp, btn} of pins) {
        const pt = worldToScreen(stage, sp.at.x, sp.at.y);
        btn.style.left = `${pt.x}px`;
        btn.style.top = `${pt.y}px`;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      host._cleanup = null;
      host.hidden = true;
      host.innerHTML = '';
      resolve();
    };
    host._cleanup = () => {
      finished = true;
      cancelAnimationFrame(raf);
    };
  });
}

// ---------------------------------------------------------------- 第一关
async function runChapter1(run) {
  // 返回戏目后，不再推进上一轮开场。
  const isCurrent = () => run === chapterRun;
  game.tries = 0;
  chapterHead(TEXT.ch1.head);
  setSteps(0, ['接单', '探微', '改衣', '试身', '登台']);
  stage.scene('shop');
  stage.cam({cx: 900, cy: 470, zoom: 1.08}, 0);
  stage.dust(22, {top: true});
  setMood('shop');
  placeClues('shop', 'ch1');
  await ensure([SP('song', 'walk'), SP('song', 'stand'), SP('axi', 'enter'), SP('axi', 'order')]);
  if (!isCurrent()) return;
  setBusy(true);

  // 阿喜从左边进来
  const axi = stage.sprite('axi', SP('axi', 'enter'), {x: 150, ground: 748, scale: 470, alpha: 0});
  await anim(760, (k) => {
    axi.x = lerp(150, 636, ease.out(k));
    axi.alpha = clamp(k * 2.2, 0, 1);
  });
  if (!isCurrent()) return;
  await stage.swap('axi', SP('axi', 'order'), {}, 260);
  if (!await sayAll(TEXT.ch1.enter.slice(0, 1), isCurrent)) return;

  // 宋官从右侧门内进来
  const song = stage.sprite('song', SP('song', 'walk'), {x: 1250, ground: 748, scale: 512, alpha: 0});
  await anim(780, (k) => {
    song.x = lerp(1250, 972, ease.out(k));
    song.alpha = clamp(k * 1.5, 0, 1);
  });
  if (!isCurrent()) return;
  await stage.swap('song', SP('song', 'stand'), {}, 340);
  if (!await sayAll(TEXT.ch1.enter.slice(1), isCurrent)) return;
  hud.hush();

  // 关键态度抉择
  setBusy(false);
  const pick = await hud.choose(CHOICES.ch1.prompt, CHOICES.ch1.options);
  if (!isCurrent()) return;
  game.stance.ch1 = pick.effect;
  setBusy(true);
  await hud.say(pick.reply.who, pick.reply.text);
  if (!isCurrent()) return;
  hud.hush();
  setBusy(false);

  await openOrderSheet(1);
  if (!isCurrent()) return;
  setSteps(1, ['接单', '探微', '改衣', '试身', '登台']);
  await runInspect('ch1', 'backstage', '先赴广和楼后台，查明窄门与旧衣症结');
  if (!isCurrent()) return;
  // 回到衣庄铺面准备试身
  stage.scene('shop');
  stage.cam({cx: 900, cy: 470, zoom: 1.08}, 0);
  stage.sprite('axi', SP('axi', 'inspect'), {x: 566, ground: 748, scale: 470, alpha: 1});
  stage.sprite('song', SP('song', 'stand'), {x: 972, ground: 748, scale: 512, alpha: 1});
  placeClues('shop', 'ch1');
  openBench1();
}

async function sayAll(lines, isCurrent = () => true) {
  for (const line of lines) {
    if (!isCurrent()) return false;
    await hud.say(line.who, line.text, {voice: line.voice});
  }
  return isCurrent();
}

function openOrderSheet(ch) {
  return new Promise((res) => {
    const t = ch === 1 ? TEXT.ch1 : TEXT.ch2;
    sfx.page?.();
    showOrder({
      data: t.order,
      chapter: ch,
      dayLabel: ch === 1 ? '民国六年 · 冬月 · 上午' : '同日 · 黄昏',
      onAccept: () => { sfx.stamp?.(); closeSheet(); res(); },
    });
  });
}

function openBench1(hint, focusSlot) {
  setSteps(2, ['接单', '探微', '改衣', '试身', '登台']);
  hud.hush();
  bench.open({
    chapter: 1,
    costume: game.c1,
    title: TEXT.ch1.bench.title,
    hint: hint ?? TEXT.ch1.bench.hint,
    primary: TEXT.ch1.bench.primary,
    notes: game.notes.ch1,
    ruler: rulerFound(),
    onSynergy: (s) => recordSynergy(s),
    onPrimary: () => {
      game.c1 = {...bench.costume};
      judge1(game.c1, {ruler: rulerFound()}).synergies.forEach(recordSynergy);
      save();
      bench.close();
      runTests1();
    },
  });
  focusHot(focusSlot);
}

function focusHot(slot) {
  if (!slot) return;
  setTimeout(() => {
    const hot = qs(`.hot[data-slot="${slot}"]`);
    if (!hot || bench.openSlot) return;
    hot.classList.add('pulse');
    bench.openTray(slot, hot);
  }, 340);
}

// 门幅余量：捡到旧木尺后，过门的容许宽一点（立刻生效）
function rulerFound() { return game.found.ch1.includes('ruler'); }

function judgeStage1() {
  const j = judge1(game.c1, {ruler: rulerFound()});
  const list = [
    {key: 'fit', ok: j.fit}, {key: 'door', ok: j.door},
    {key: 'turn', ok: j.turn}, {key: 'light', ok: j.light},
  ];
  return {j, list, all: list.every(x => x.ok), mark: j.mark, synergies: j.synergies};
}

const FIX_OF = {fit: 'fabric', door: 'wings', turn: 'fasten', light: 'stitch'};

async function runTests1() {
  setSteps(3, ['接单', '探微', '改衣', '试身', '登台']);
  setBusy(true);
  const {list} = judgeStage1();
  const ds = DYE_STYLE[game.c1.dye] ?? DYE_STYLE.moon;
  if (stage.get('axi')) await stage.swap('axi', SP('axi', 'inspect'), {x: 566, ground: 748}, 300);
  const song = await costumeRig('song', 'song', 1, game.c1, {x: 972, ground: 748, scale: 512, aura: ds.aura});
  song.alpha = 0;
  await anim(300, (k) => { song.alpha = k; });

  for (let i = 0; i < TEXT.ch1.tests.length; i++) {
    const t = TEXT.ch1.tests[i];
    const ok = list[i].ok;
    await stage.cam(t.key === 'fit' ? {cx: 1000, cy: 420, zoom: 1.32}
      : t.key === 'door' ? {cx: 1010, cy: 470, zoom: 1.26}
      : t.key === 'turn' ? {cx: 1000, cy: 480, zoom: 1.28}
      : {cx: 980, cy: 430, zoom: 1.30}, 720);
    await stage.poseTo('song', TEST1_POSE[t.key](ok), 340);
    await wait(200);

    // 每次都有一个具体的小动作，不是纯切图
    if (t.key === 'fit') {
      const g0 = song.ground;
      await anim(640, (k) => { song.ground = g0 - Math.sin(k * Math.PI) * 7; });
      song.ground = g0;
    } else if (t.key === 'door') {
      await anim(780, (k) => { song.x = lerp(972, 1014, ease.inOut(k)); });
    } else if (t.key === 'turn') {
      await anim(560, (k) => { song.alpha = 1 - Math.sin(k * Math.PI) * .30; });
      song.alpha = 1;
    } else {
      await wait(460);
    }

    if (ok) {
      sfx.wood?.();
      await hud.say(t.who, t.ok);
      hud.hush();
      continue;
    }

    sfx.fail?.();
    await hud.say(t.who, t.no);
    game.tries += 1;
    const budget = 3 + (game.found.ch1.includes('playbill') ? 2 : 0) + (game.stance.ch1?.extraTries ?? 0);
    hud.hush();
    if (game.tries >= budget) {
      await caption('后台在催场。这一处，只能这样了。', 1900);
      break;
    }
    await wait(220);
    setBusy(false);
    openBench1(`他说：${t.no}　案上这一处再改改，或者换一样。`,
      FIX_OF[t.key]);
    return;
  }
  setBusy(false);
  await runShow1();
}

async function runShow1() {
  setSteps(4, ['接单', '探微', '改衣', '试身', '登台']);
  setBusy(true);
  hud.hush();
  await clickToContinue('送他登台');
  await ensure(bgPaths('stage'));
  clearClues();
  stage.clearActors();
  stage.scene('stage');
  stage.cam({cx: 880, cy: 470, zoom: 1.04}, 900);
  setMood('stage');
  await wait(700);
  stage.petals(18);

  const {synergies} = judgeStage1();
  const winBonus = synergies.reduce((n, s) => n + (s.bonus?.windowMs ?? 0), 0);
  let hasCrisisSave = synergies.some((s) => s.bonus?.crisisSave);
  const ds = DYE_STYLE[game.c1.dye] ?? DYE_STYLE.moon;

  const beats = [
    {pose: 'walk', x: 420, ground: 812, scale: 600, sfx: 'wood'},
    {pose: 'side', x: 640, ground: 812, scale: 600, rhythm: true, crisis: true,
      label: '二尺七窄门', crisisLabel: '突发险情 · 侧风掀帘！合鼓稳住帽翅！'},
    {pose: 'raise', x: 780, ground: 812, scale: 600, rhythm: true, label: '抬臂亮相'},
    {pose: 'turn', x: 880, ground: 812, scale: 600, sfx: 'drum'},
    {pose: 'stand', x: 900, ground: 812, scale: 600, rhythm: true, isFinale: true, label: '大锣定格'},
  ];

  // 第一拍：从侧幕走进灯下
  let act = await costumeRig('perf', 'song', 1, game.c1, {x: 240, ground: 812, scale: 600, alpha: 0, aura: ds.aura, seed: 2});
  act.walk = true;
  sfx.wood?.();
  await anim(1200, (k) => {
    act.alpha = clamp(k * 2.4, 0, 1);
    act.x = lerp(240, beats[0].x, ease.out(k));
  });
  act.walk = false;
  await stage.poseTo('perf', SHOW1_POSE.walk, 300);
  beatCaption(TEXT.ch1.show.beats[0], 850);

  const rhythmResults = [];
  for (let i = 1; i < beats.length; i++) {
    const b = beats[i];
    act.walk = true;
    await anim(560, (k) => { act.x = lerp(act.x, b.x, ease.inOut(k)); });
    act.walk = false;
    await stage.poseTo('perf', SHOW1_POSE[b.pose], 280);
    if (b.rhythm) {
      const res = await runBeatPrompt({
        stage,
        label: b.label,
        durationMs: b.crisis ? 1480 : 1580,
        perfectMs: 135 + winBonus * 0.5,
        goodMs: 265 + winBonus,
        crisis: b.crisis,
        crisisLabel: b.crisisLabel,
        crisisSave: b.crisis && hasCrisisSave,
        isFinale: b.isFinale,
      });
      if (res.grade === 'saved') hasCrisisSave = false;
      rhythmResults.push(res);
    } else {
      sfx[b.sfx]?.(b.sfx === 'gong');
      stage.shake(b.sfx === 'gong' ? 6 : b.sfx === 'drum' ? 2 : 0);
      beatCaption(TEXT.ch1.show.beats[i], 850);
      await wait(420);
    }
  }
  await wait(360);
  await stage.cam({cx: 880, cy: 440, zoom: 1.14}, 900);
  await wait(520);
  setBusy(false);
  finishChapter1(rhythmResults);
}

function ch1Kind() {
  const {all, mark} = judgeStage1();
  if (!all) return 'bad';
  return mark >= 6 ? 'best' : 'normal';
}

function finishChapter1(rhythmResults = []) {
  const {list, mark, all, synergies} = judgeStage1();
  const kind = ch1Kind();
  const t = TEXT.ch1.result[kind];
  const perfects = rhythmResults.filter((r) => r.grade === 'perfect').length;
  const rhythmScore = rhythmResults.reduce((n, r) => n + r.score, 0) * (game.stance.ch1?.scoreMult ?? 1);
  const synScore = synergies.reduce((n, s) => n + (s.bonus?.score ?? 0), 0);
  const totalScore = (all ? 55 : 20) + mark * 4 + rhythmScore + synScore;
  const g = !all ? 'C' : (totalScore >= 145 && perfects >= 2 && synergies.length >= 1) ? 'S+'
    : totalScore >= 120 ? 'S' : totalScore >= 95 ? 'A' : 'B';

  const prev = game.progress.ch1 ?? {};
  game.progress.ch1 = {
    ...prev, done: true, started: true, kind,
    bestGrade: rankMax(prev.bestGrade, g),
    clues: game.found.ch1.length,
  };
  if (all && !game.cards.includes('hat')) game.cards.push('hat');
  if (mark >= 6 && !game.cards.includes('met')) game.cards.push('met');
  game.checkpoint = game.progress.ch2?.done === true ? 'ending' : 'ch2';
  save();
  setMood('shop');
  showResult({
    seal: g === 'S+' ? '绝' : kind === 'bad' ? '误' : '过',
    title: g === 'S+' ? '满堂喝彩' : t.title,
    body: t.body,
    grade: g,
    synergies,
    rhythmText: rhythmResults.length ? `锣鼓合拍 · 绝 ${perfects} / ${rhythmResults.length}` : '',
    rows: list.map((x) => ({
      label: VERDICT_LABEL[x.key], ok: x.ok,
      text: x.ok ? VERDICT_TEXT[x.key].ok : VERDICT_TEXT[x.key].no,
    })),
    clueCount: game.found.ch1.length, clueTotal: 2,
    nextLabel: '返回戏目',
    archive: (back) => openArchive(back),
    onNext: () => { closeSheet(); openChapters(); },
  });
}

const VERDICT_LABEL = {fit: '抬臂', door: '侧过门', turn: '小转身', light: '灯下站定'};
const VERDICT_TEXT = {
  fit: {ok: '手到眉，袖口不牵', no: '袖根牵住，抬不到眉'},
  door: {ok: '侧身过去，翅不碰帘', no: '翅尖撞门'},
  turn: {ok: '下摆跟脚收住', no: '下摆慢半拍'},
  light: {ok: '纹样退得开', no: '灯下花挤成一片'},
};

function rankMax(a, b) {
  const order = ['C', 'B', 'A', 'S', 'S+'];
  if (!a) return b;
  return order.indexOf(b) > order.indexOf(a) ? b : a;
}

// ---------------------------------------------------------------- 第二关
async function runChapter2() {
  chapterHead(TEXT.ch2.head);
  setSteps(0, ['接单', '探微', '改衣', '排演', '上台']);
  stage.clearActors();
  stage.backdrop(null, 300);
  stage.scene('dusk');
  stage.cam({cx: 900, cy: 470, zoom: 1.06}, 0);
  stage.dust(18, {top: true, color: '238,206,168'});
  setMood('shop');
  placeClues('dusk', 'ch2');
  await ensure([...bgPaths('dusk'), SP('envoy', 'stand'), SP('axi', 'greet')]);
  setBusy(true);

  const axi = stage.sprite('axi', SP('axi', 'greet'), {x: 604, ground: 748, scale: 470, alpha: 0});
  await anim(560, (k) => { axi.alpha = k; });
  const envoy = stage.sprite('envoy', SP('envoy', 'stand'), {x: 1160, ground: 760, scale: 525, alpha: 0});
  await anim(900, (k) => {
    envoy.x = lerp(1160, 992, ease.out(k));
    envoy.alpha = clamp(k * 1.5, 0, 1);
  });
  await sayAll(TEXT.ch2.enter);
  hud.hush();

  // 关键态度抉择
  setBusy(false);
  const pick = await hud.choose(CHOICES.ch2.prompt, CHOICES.ch2.options);
  game.stance.ch2 = pick.effect;
  setBusy(true);
  await hud.say(pick.reply.who, pick.reply.text);
  hud.hush();
  setBusy(false);

  await openOrderSheet(2);
  setSteps(1, ['接单', '探微', '改衣', '排演', '上台']);
  await runInspect('ch2', null, '趁着黄昏微光，细查飞天残卷与旧绸结');
  placeClues('dusk', 'ch2');
  openBench2();
}

function openBench2(hint, focusSlot) {
  setSteps(2, ['接单', '探微', '改衣', '排演', '上台']);
  hud.hush();
  bench.open({
    chapter: 2,
    costume: game.c2,
    title: TEXT.ch2.bench.title,
    hint: hint ?? TEXT.ch2.bench.hint,
    primary: TEXT.ch2.bench.primary,
    notes: game.notes.ch2,
    onSynergy: (s) => recordSynergy(s),
    onPrimary: () => {
      game.c2 = {...bench.costume};
      params2(game.c2).synergies.forEach(recordSynergy);
      save();
      bench.close();
      runRehearsal();
    },
  });
  focusHot(focusSlot);
}

async function runRehearsal() {
  setSteps(3, ['接单', '探微', '改衣', '排演', '上台']);
  setBusy(true);
  hud.hush();
  const p = params2(game.c2);
  stage.clearActors();
  stage.scene('dusk');
  stage.cam({cx: 900, cy: 500, zoom: 1}, 600);
  setMood('tense');
  silk.setEffects({
    margin: game.found.ch2.includes('knot') ? .016 : 0,
    outerTrack: game.found.ch2.includes('fragment'),
    windowBonus: (p.windowBonus ?? 0) + (game.stance.ch2?.windowBonus ?? 0),
  });
  await wait(300);
  const res = await silk.run(p);
  setBusy(false);
  if (res.kind === 'back') {
    openBench2('绸的路可以再改。改完再上台口看一遍。');
    return;
  }
  game.lastSilk = res;
  await runShow2(res, p);
}

async function runShow2(res, p) {
  setSteps(4, ['接单', '探微', '改衣', '排演', '上台']);
  setBusy(true);
  hud.hush();
  await clickToContinue('上台');
  await ensure(['stage4/beat1.webp', 'stage4/beat2.webp', 'stage4/beat3.webp', 'stage4/beat4.webp']);
  hud.hush();
  const kind = res.pass ? 'best' : (res.shi && res.jing && res.safe ? 'normal' : 'bad');
  const poses = kind === 'bad'
    ? ['raise', 'turn', 'rest', 'rest']
    : kind === 'best' ? ['raise', 'turn', 'spin', 'rest'] : ['raise', 'turn', 'lift', 'rest'];

  stage.clearActors();
  stage.scene('stage');
  stage.cam({cx: 900, cy: 500, zoom: 1.04}, 800);
  setMood('stage');
  placeClues('stage', 'ch2');
  await wait(650);

  const syns = p.synergies ?? [];
  const winBonus = (p.windowBonus ?? 0) + (game.stance.ch2?.windowBonus ?? 0);
  let hasCrisisSave = syns.some((s) => s.bonus?.crisisSave);
  const aura = syns.length ? 'rgba(248,224,168,.30)' : 'rgba(232,218,240,.22)';

  const rhythmResults = [];
  for (let i = 0; i < poses.length; i++) {
    stage.backdrop(`stage4/beat${i + 1}.webp`, 650);
    if (i === 0) {
      const d = await costumeRig('dancer', 'dancer', 2, game.c2,
        {x: 880, ground: 806, scale: 600, alpha: 0, aura, seed: 3, silkSpeed: SILK_SPEED[game.c2.weight] ?? 1.5});
      await stage.poseTo('dancer', SHOW2_POSE[poses[i]], 420);
      sfx.drum?.(false);
      await anim(800, (k) => { d.alpha = clamp(k * 2, 0, 1); });
      beatCaption(TEXT.ch2.show.beats?.[0] ?? '抬袖', 850);
      await wait(520);
    } else {
      await stage.poseTo('dancer', SHOW2_POSE[poses[i]], 420);
      if (i === 1) stage.petals(18);
      const isCrisis = i === 2;
      const isFinale = i === 3;
      const r = await runBeatPrompt({
        stage,
        label: TEXT.ch2.show.beats?.[i] ?? '合鼓',
        durationMs: isCrisis ? 1460 : 1580,
        perfectMs: 135 + winBonus * 0.5,
        goodMs: 265 + winBonus,
        crisis: isCrisis,
        crisisLabel: '突发险情 · 花篮偏位半寸！合鼓提腕绕过！',
        crisisSave: isCrisis && hasCrisisSave,
        isFinale,
      });
      if (r.grade === 'saved') hasCrisisSave = false;
      rhythmResults.push(r);
    }
  }
  clearClues();
  await wait(420);
  setBusy(false);
  finishChapter2(res, kind, p, rhythmResults);
}

function finishChapter2(res, kind, p = {}, rhythmResults = []) {
  const t = TEXT.ch2.result[kind];
  const syns = p.synergies ?? [];
  const perfects = rhythmResults.filter((r) => r.grade === 'perfect').length;
  const rhythmScore = rhythmResults.reduce((n, r) => n + r.score, 0);
  const synScore = syns.reduce((n, s) => n + (s.bonus?.score ?? 0) + (game.stance.ch2?.synergyBonus ?? 0), 0);
  const totalScore = (kind === 'best' ? 60 : kind === 'normal' ? 40 : 15) + rhythmScore + synScore;
  const g = kind === 'bad' ? 'C' : (totalScore >= 140 && perfects >= 2 && syns.length >= 1) ? 'S+'
    : (kind === 'best' && res.drum) ? 'S' : kind === 'best' ? 'A' : 'B';

  const prev = game.progress.ch2 ?? {};
  game.progress.ch2 = {
    ...prev, done: true, started: true, kind,
    bestGrade: rankMax(prev.bestGrade, g),
    clues: game.found.ch2.length,
    lastGrade: g,
  };
  if (kind !== 'bad' && !game.cards.includes('silk')) game.cards.push('silk');
  game.checkpoint = 'ending';
  save();
  showResult({
    seal: g === 'S+' ? '绝' : kind === 'bad' ? '险' : '成',
    title: g === 'S+' ? '名动前门' : t.title,
    body: t.body,
    grade: g,
    synergies: syns,
    rhythmText: rhythmResults.length ? `锣鼓合拍 · 绝 ${perfects} / ${rhythmResults.length}` : '',
    rows: [
      {label: '势', ok: res.shi, text: res.shi ? '绸走得够满' : '绸没铺开'},
      {label: '净', ok: res.jing, text: res.jing ? '绕开了花篮' : '搭上了花篮'},
      {label: '险', ok: res.safe, text: res.safe ? '没擦到台口的灯' : '差一点扫到灯'},
      {label: '合鼓', ok: res.drum, text: res.drum ? '松手正合鼓点' : '松手差了半拍'},
    ],
    clueCount: game.found.ch2.length, clueTotal: 2,
    nextLabel: '收场',
    archive: (back) => openArchive(back),
    onNext: () => { closeSheet(); runEnding(g === 'S+' ? 'legend' : kind, g); },
  });
}

// ---------------------------------------------------------------- 结尾
async function runEnding(kind, grade = 'A') {
  setBusy(true);
  hud.show(false);
  hud.hush();
  clearClues();
  stage.clearActors();
  stage.backdrop(null, 300);
  stage.scene('street');
  stage.cam({cx: DW / 2, cy: DH / 2, zoom: 1.02}, 0);
  setMood('street');
  await wait(320);
  const src = (kind === 'best' || kind === 'legend') ? MEDIA.endingBest : kind === 'bad' ? MEDIA.endingBad : MEDIA.endingNormal;
  duck(true);
  await cinema.play(src, MEDIA.endingPoster);
  cinema.hide();
  duck(false);
  setBusy(false);
  showNewspaper(kind, grade);
}

function showNewspaper(kind, grade) {
  const n = TEXT.newspaper;
  const body = kind === 'legend' ? n.legend : kind === 'best' ? n.best : kind === 'bad' ? n.bad : n.normal;
  showEnding({
    headline: body.head,
    lead: body.body,
    date: '中华民国六年五月二十七日　星期日',
    grade: grade ?? (kind === 'best' ? 'A' : kind === 'normal' ? 'B' : 'C'),
    onReveal: () => {
      if (!game.cards.includes('met')) { game.cards.push('met'); save(); }
      sfx.page?.();
    },
    onArchive: () => openArchive(() => showNewspaper(kind, grade)),
    onEndless: () => startChapter('ch3'),
    onNext: () => {
      closeSheet();
      hud.show(false);
      stage.clearActors();
      stage.backdrop(null, 300);
      stage.scene('street');
      setMood('street');
      openLedger({
        progress: game.progress,
        mode: 'dashboard',
        soundOn: qs('#btn-sound').getAttribute('aria-pressed') === 'true',
        onToggleSound: () => {
          toggleSound();
          return qs('#btn-sound').getAttribute('aria-pressed') === 'true';
        },
        onPick: (id) => startChapter(id),
        onArchive: () => openArchive(),
        onRestart: () => resetGame(),
      });
    },
  });
}

function resetGame(afterReset = showTitle) {
  chapterRun += 1;
  clearSave();
  game.c1 = {...DEFAULT_CH1};
  game.c2 = {...DEFAULT_CH2};
  game.found = {ch1: [], ch2: []};
  game.cards = [];
  game.synergies = [];
  game.notes = {ch1: [], ch2: []};
  game.stance = {ch1: null, ch2: null};
  game.progress = {};
  game.checkpoint = 'ch1';
  game.tries = 0;
  game.lastSilk = null;
  bench.close();
  hideRogueBar();
  qs('#silk-layer').hidden = true;
  closeLedger();
  closeSheet();
  hud.show(false);
  hud.hush();
  clearClues();
  stage.clearActors();
  stage.backdrop(null, 200);
  stage.scene('street');
  afterReset();
}

// ---------------------------------------------------------------- 彩蛋
const cluePointer = {x: -1e4, y: -1e4};
const trackCluePointer = (e) => { cluePointer.x = e.clientX; cluePointer.y = e.clientY; };
document.addEventListener('pointermove', trackCluePointer, {passive: true});
document.addEventListener('pointerdown', trackCluePointer, {passive: true});

function placeClues(sceneName, chapterKey) {
  const host = qs('#clue-hit');
  host.innerHTML = '';
  const list = (CLUES[chapterKey] ?? []).filter((c) => c.scene === sceneName);
  for (const c of list) {
    if (game.found[chapterKey].includes(c.id)) continue;
    const b = el('button', {class: 'clue-hit', 'data-id': c.id, 'aria-label': `线索：${c.label}`, title: '看看'});
    b.innerHTML = '<i class="clue-halo"></i><i class="clue-mote m1"></i><i class="clue-mote m2"></i><i class="clue-mote m3"></i><b class="clue-tag">线索</b>';
    host.append(b);
    b.onclick = () => takeClue(chapterKey, c, b);
  }
  host.hidden = false;
  cancelAnimationFrame(host._raf ?? 0);
  const tick = () => {
    [...host.children].forEach((b) => {
      const c = list.find((x) => x.id === b.dataset.id);
      if (!c) return;
      const sp = worldToScreen(stage, c.at.x, c.at.y);
      b.style.left = `${sp.x}px`;
      b.style.top = `${sp.y}px`;
      // 指针靠近时线索"醒过来"：光晕收紧、亮度提升、签条浮现
      const d = Math.hypot(sp.x - cluePointer.x, sp.y - cluePointer.y);
      const near = Math.max(0, Math.min(1, 1 - d / 240));
      b.style.setProperty('--near', near.toFixed(2));
      b.classList.toggle('is-near', near > 0.5);
    });
    host._raf = requestAnimationFrame(tick);
  };
  tick();
}

function clueBurst(x, y) {
  const host = qs('#app');
  if (!host) return;
  const w = el('div', {class: 'clue-wave'});
  w.style.left = `${x}px`;
  w.style.top = `${y}px`;
  host.append(w);
  setTimeout(() => w.remove(), 950);
}

function clearClues() {
  const host = qs('#clue-hit');
  cancelAnimationFrame(host._raf ?? 0);
  host.innerHTML = '';
  host.hidden = true;
}

function takeClue(chapterKey, c, btn) {
  if (game.found[chapterKey].includes(c.id)) return;
  game.found[chapterKey].push(c.id);
  if (!reducedMotion.matches) {
    const r = btn.getBoundingClientRect();
    clueBurst(r.left + r.width / 2, r.top + r.height / 2);
    stage.burst(c.at.x, c.at.y, 12, {color: '250,224,158', speed: 105});
  }
  btn.remove();
  sfx.coin?.();
  // 只提醒，不开档案；立刻改玩法
  const eff = c.effect;
  toast(`拾到线索：${c.title}　${eff}`, 3800, 'clue');
  if (chapterKey === 'ch1' && c.id === 'ruler') {
    // 门幅余量当场生效：试身时多算一指
  }
  if (chapterKey === 'ch2') {
    silk.setEffects({
      margin: game.found.ch2.includes('knot') ? .016 : 0,
      outerTrack: game.found.ch2.includes('fragment'),
    });
  }
  save();
}

// ---------------------------------------------------------------- 弹层
function openArchive(back) {
  const go = typeof back === 'function' ? back : null;
  showArchive({
    found: game.found,
    cards: game.cards,
    clues: CLUES,
    synergies: game.synergies,
    onClose: () => go?.(),
  });
}

function resumeWorld() { stage.paused = false; silk.setPaused(false); setRhythmPaused(false); duck(false); }

function openPause(backLabel, onBack) {
  const soundOn = qs('#btn-sound').getAttribute('aria-pressed') === 'true';
  showPause({
    sound: soundOn,
    onToggleSound: () => toggleSound(),
    onResume: () => { closeSheet(); resumeWorld(); },
    onBack,
    backLabel,
    onRestart: () => { resumeWorld(); resetGame(); },
    onArchive: () => openArchive(() => openPause(backLabel, onBack)),
  });
  stage.paused = true;
  silk.setPaused(true);
  setRhythmPaused(true);
  duck(true);
}

function toggleSound() {
  const btn = qs('#btn-sound');
  const on = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', String(on));
  setSound(on);
  setMusic(on);
}

// ---------------------------------------------------------------- 顶栏
function bindChrome() {
  qs('#btn-pause').onclick = () => openPause('回到账簿', () => { resumeWorld(); openChapters(); });
  qs('#btn-archive').onclick = () => {
    stage.paused = true;
    silk.setPaused(true);
    setRhythmPaused(true);
    duck(true);
    openArchive(() => { stage.paused = false; silk.setPaused(false); setRhythmPaused(false); duck(false); });
  };
  qs('#btn-sound').onclick = toggleSound;
  qs('#btn-back').onclick = () => openPause('回到账簿', () => { resumeWorld(); openChapters(); });

  const rotateOk = qs('#rotate-ok');
  if (rotateOk) rotateOk.onclick = () => {
    document.body.classList.add('flat');
    try { sessionStorage.setItem('yizhuang-flat', '1'); } catch {}
  };
  try { if (sessionStorage.getItem('yizhuang-flat')) document.body.classList.add('flat'); } catch {}
}

boot();
