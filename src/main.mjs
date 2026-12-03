// 《衣庄：西草市》流程
// 标题 → 开头片 → 账簿 → 第一章（接单/改衣/试身/登台）→ 账簿 → 第二章（接单/改衣/排演/上台）
// → 结尾片 → 整版报纸 → 账簿（回顾）
import {qs, el, wait, clamp, lerp, ease} from './util.mjs';
import {loadManifest, preload, bgPaths} from './assets.mjs';
import {Stage, DW, DH, worldToScreen} from './stage.mjs';
import {Hud} from './ui.mjs';
import {Bench} from './bench.mjs';
import {Silk} from './silk.mjs';
import {Cinema, MEDIA} from './media.mjs';
import {openLedger, closeLedger} from './chapters.mjs';
import {showOrder, showResult, showEnding, showPause, showArchive, closeSheet} from './sheet.mjs';
import {sfx, unlock, startAmbient, setSound, setMusic, duck, setMood} from './audio.mjs';
import {TEXT, CLUES, DEFAULT_CH1, DEFAULT_CH2, INSPECT_SPOTS, CHOICES, judge1, params2} from './data.mjs';
import {runBeatPrompt} from './rhythm.mjs';

const SAVE = 'yizhuang-v6';
const SP = (who, pose) => `sprite/${who}_${pose}.webp`;

const DYE_STYLE = {
  moon: {filter: 'brightness(1.06) contrast(1.02) saturate(0.92)', aura: 'rgba(220,235,232,.26)'},
  amber: {filter: 'sepia(0.18) saturate(1.18) brightness(1.03)', aura: 'rgba(242,196,118,.30)'},
  indigo: {filter: 'hue-rotate(14deg) saturate(1.08) brightness(0.93)', aura: 'rgba(130,158,208,.28)'},
};

const game = {
  c1: {...DEFAULT_CH1},
  c2: {...DEFAULT_CH2},
  found: {ch1: [], ch2: []},
  cards: [],
  synergies: [],
  notes: {ch1: [], ch2: []},
  stance: {ch1: null, ch2: null},
  progress: {},
  tries: 0,
  busy: false,
  lastSilk: null,
};

let stage, hud, bench, silk, cinema;

// ---------------------------------------------------------------- 存档
function save() {
  try {
    localStorage.setItem(SAVE, JSON.stringify({
      c1: game.c1, c2: game.c2, found: game.found, cards: game.cards,
      synergies: game.synergies, progress: game.progress,
    }));
  } catch {}
}
function restore() {
  try {
    const raw = localStorage.getItem(SAVE);
    if (!raw) return;
    const d = JSON.parse(raw);
    Object.assign(game.c1, d.c1 ?? {});
    Object.assign(game.c2, d.c2 ?? {});
    game.found = d.found ?? {ch1: [], ch2: []};
    game.cards = d.cards ?? [];
    game.synergies = d.synergies ?? [];
    game.progress = d.progress ?? {};
  } catch {}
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

function toast(text, ms = 3400) {
  const t = qs('#toast');
  t.textContent = text;
  t.hidden = false;
  t.classList.add('on');
  clearTimeout(t._h);
  t._h = setTimeout(() => { t.classList.remove('on'); setTimeout(() => (t.hidden = true), 320); }, ms);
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
  btn.textContent = '▾';
  btn.setAttribute('aria-label', label);
  btn.title = label;
  return new Promise((res) => {
    const go = () => { btn.hidden = true; btn.removeEventListener('click', go); removeEventListener('keydown', key); res(); };
    const key = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); go(); } };
    btn.addEventListener('click', go);
    addEventListener('keydown', key);
  });
}

// ---------------------------------------------------------------- 启动
async function boot() {
  await loadManifest();
  stage = new Stage(qs('#stage'));
  hud = new Hud();
  bench = new Bench();
  silk = new Silk();
  cinema = new Cinema();
  window.__stage = stage;
  window.__game = game;
  restore();
  bindChrome();
  await preload([...bgPaths('street'), ...bgPaths('shop')]);
  await preload(['sprite/song_stand.webp', 'sprite/axi_enter.webp']);
  qs('#boot').hidden = true;
  stage.scene('street');
  stage.cam({cx: DW / 2, cy: DH / 2, zoom: 1.02}, 0);
  stage.dust(14, {top: true});
  showTitle();
}

function showTitle() {
  const t = qs('#title-screen');
  t.hidden = false;
  void t.offsetWidth;
  t.classList.add('on');
  document.body.classList.add('title-on');
  const go = async () => {
    if (t.dataset.go) return;
    t.dataset.go = '1';
    t.removeEventListener('pointerdown', go);
    removeEventListener('keydown', key);
    unlock();
    startAmbient();
    setMood('street');
    t.classList.remove('on');
    await wait(520);
    t.hidden = true;
    document.body.classList.remove('title-on');
    playOpening();
  };
  const key = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); go(); } };
  t.addEventListener('pointerdown', go);
  addEventListener('keydown', key);
}

async function playOpening() {
  setBusy(true);
  duck(true);
  await cinema.play(MEDIA.openingVideo, MEDIA.openingPoster);
  cinema.hide();
  duck(false);
  setBusy(false);
  openChapters();
}

function openChapters() {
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
  closeLedger();
  hud.show(true);
  if (id === 'ch1') {
    game.progress.ch1 = {...(game.progress.ch1 ?? {}), started: true};
    save();
    runChapter1();
  } else if (id === 'ch2') {
    game.progress.ch2 = {...(game.progress.ch2 ?? {}), started: true};
    save();
    runChapter2();
  }
}

// ---------------------------------------------------------------- 第一关
async function runChapter1() {
  chapterHead(TEXT.ch1.head);
  setSteps(0, ['接单', '改衣', '试身', '登台']);
  stage.scene('shop');
  stage.cam({cx: 900, cy: 470, zoom: 1.08}, 0);
  stage.dust(22, {top: true});
  setMood('shop');
  placeClues('shop', 'ch1');
  await preload([SP('song', 'walk'), SP('song', 'stand'), SP('axi', 'enter'), SP('axi', 'order')]);
  setBusy(true);

  // 阿喜从左边进来
  const axi = stage.sprite('axi', SP('axi', 'enter'), {x: 150, ground: 748, scale: 470, alpha: 0});
  await anim(760, (k) => {
    axi.x = lerp(150, 636, ease.out(k));
    axi.alpha = clamp(k * 2.2, 0, 1);
  });
  await stage.swap('axi', SP('axi', 'order'), {}, 260);
  await sayAll(TEXT.ch1.enter.slice(0, 1));

  // 宋官从右侧门内进来
  const song = stage.sprite('song', SP('song', 'walk'), {x: 1250, ground: 748, scale: 512, alpha: 0});
  await anim(780, (k) => {
    song.x = lerp(1250, 972, ease.out(k));
    song.alpha = clamp(k * 1.5, 0, 1);
  });
  await stage.swap('song', SP('song', 'stand'), {}, 340);
  await sayAll(TEXT.ch1.enter.slice(1));
  hud.hush();
  setBusy(false);
  await openOrderSheet(1);
  openBench1();
}

function sayAll(lines) {
  return lines.reduce((p, l) => p.then(() => hud.say(l.who, l.text)), Promise.resolve());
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
  setSteps(1, ['接单', '改衣', '试身', '登台']);
  hud.hush();
  bench.open({
    chapter: 1,
    costume: game.c1,
    title: TEXT.ch1.bench.title,
    hint: hint ?? TEXT.ch1.bench.hint,
    primary: TEXT.ch1.bench.primary,
    onPrimary: () => {
      game.c1 = {...bench.costume};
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
    if (!hot) return;
    hot.classList.add('pulse');
    bench.openTray(slot, hot);
  }, 340);
}

// 门幅余量：捡到旧木尺后，过门的容许宽一点（立刻生效）
function rulerFound() { return game.found.ch1.includes('ruler'); }

function judgeStage1() {
  const j = judge1(game.c1);
  const door = j.span <= (rulerFound() ? 72 : 66);
  const list = [
    {key: 'fit', ok: j.fit}, {key: 'door', ok: door},
    {key: 'turn', ok: j.turn}, {key: 'light', ok: j.light},
  ];
  return {j, list, all: list.every(x => x.ok), mark: j.mark};
}

const FIX_OF = {fit: 'fabric', door: 'wings', turn: 'fasten', light: 'stitch'};

async function runTests1() {
  setSteps(2, ['接单', '改衣', '试身', '登台']);
  setBusy(true);
  const {list} = judgeStage1();
  if (stage.get('axi')) await stage.swap('axi', SP('axi', 'inspect'), {x: 566, ground: 748}, 300);
  await stage.swap('song', SP('song', 'stand'), {}, 300);

  for (let i = 0; i < TEXT.ch1.tests.length; i++) {
    const t = TEXT.ch1.tests[i];
    const ok = list[i].ok;
    await stage.cam(t.key === 'fit' ? {cx: 1000, cy: 420, zoom: 1.32}
      : t.key === 'door' ? {cx: 1010, cy: 470, zoom: 1.26}
      : t.key === 'turn' ? {cx: 1000, cy: 480, zoom: 1.28}
      : {cx: 980, cy: 430, zoom: 1.30}, 720);
    await stage.swap('song', SP('song', ok ? t.pose : (t.key === 'door' ? 'side' : t.pose)), {}, 340);
    const song = stage.get('song');
    await wait(200);

    // 每次都有一个具体的小动作，不是纯切图
    if (t.key === 'fit') {
      await anim(640, (k) => { song.y = song.ground - Math.sin(k * Math.PI) * 7; });
      song.y = song.ground;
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
    const budget = 3 + (game.found.ch1.includes('playbill') ? 2 : 0);
    hud.hush();
    if (game.tries >= budget) {
      // 时间不够了，只能带着这一处上台——这才有「事故」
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
  setSteps(3, ['接单', '改衣', '试身', '登台']);
  setBusy(true);
  hud.hush();
  await clickToContinue('送他登台');
  await preload([...bgPaths('stage'), SP('song', 'raise'), SP('song', 'turn'), SP('song', 'side')]);
  stage.clearActors();
  stage.scene('stage');
  stage.cam({cx: 880, cy: 470, zoom: 1.04}, 900);
  setMood('stage');
  await wait(760);
  stage.petals(18);

  const beats = [
    {pose: 'walk', x: 420, ground: 812, scale: 600, sfx: 'wood'},
    {pose: 'raise', x: 780, ground: 812, scale: 600, sfx: 'drum'},
    {pose: 'turn', x: 880, ground: 812, scale: 600, sfx: 'drum'},
    {pose: 'side', x: 900, ground: 812, scale: 600, sfx: 'wood'},
    {pose: 'stand', x: 900, ground: 812, scale: 600, sfx: 'gong'},
  ];

  // 第一拍：从侧幕走进灯下
  let act = stage.sprite('perf', SP('song', 'walk'), {x: 240, ground: 812, scale: 600, alpha: 0});
  sfx.wood?.();
  await anim(1500, (k) => {
    act.alpha = clamp(k * 2.4, 0, 1);
    act.x = lerp(240, beats[0].x, ease.out(k));
  });
  beatCaption(TEXT.ch1.show.beats[0], 900);

  for (let i = 1; i < beats.length; i++) {
    const b = beats[i];
    sfx[b.sfx]?.(b.sfx === 'gong');
    stage.shake(b.sfx === 'gong' ? 6 : b.sfx === 'drum' ? 2 : 0);
    await anim(700, (k) => { act.x = lerp(act.x, b.x, ease.inOut(k)); });
    act = await stage.swap('perf', SP('song', b.pose), {x: b.x, ground: 812, scale: 600}, 320);
    beatCaption(TEXT.ch1.show.beats[i], 950);
    await wait(420);
  }
  await wait(420);
  await stage.cam({cx: 880, cy: 440, zoom: 1.14}, 1000);
  await wait(620);
  setBusy(false);
  finishChapter1();
}

function ch1Kind() {
  const {all, mark} = judgeStage1();
  if (!all) return 'bad';
  return mark >= 6 ? 'best' : 'normal';
}

function finishChapter1() {
  const {list, mark, all} = judgeStage1();
  const kind = ch1Kind();
  const t = TEXT.ch1.result[kind];
  const g = kind === 'best' ? (mark >= 7 ? 'S' : 'A') : kind === 'normal' ? 'B' : 'C';
  const prev = game.progress.ch1 ?? {};
  game.progress.ch1 = {
    ...prev, done: true, started: true, kind,
    bestGrade: rankMax(prev.bestGrade, g),
    clues: game.found.ch1.length,
  };
  if (all && !game.cards.includes('hat')) game.cards.push('hat');
  if (mark >= 6 && !game.cards.includes('met')) game.cards.push('met');
  save();
  setMood('shop');
  showResult({
    seal: kind === 'bad' ? '误' : '过',
    title: t.title,
    body: t.body,
    grade: game.progress.ch1.bestGrade,
    rows: list.map((x) => ({
      label: VERDICT_LABEL[x.key], ok: x.ok,
      text: x.ok ? VERDICT_TEXT[x.key].ok : VERDICT_TEXT[x.key].no,
    })),
    clueCount: game.found.ch1.length, clueTotal: 2,
    nextLabel: '回账簿',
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
  const order = ['C', 'B', 'A', 'S'];
  if (!a) return b;
  return order.indexOf(b) > order.indexOf(a) ? b : a;
}

// ---------------------------------------------------------------- 第二关
async function runChapter2() {
  chapterHead(TEXT.ch2.head);
  setSteps(0, ['接单', '改衣', '排演', '上台']);
  stage.clearActors();
  stage.backdrop(null, 300);
  stage.scene('dusk');
  stage.cam({cx: 900, cy: 470, zoom: 1.06}, 0);
  stage.dust(18, {top: true, color: '238,206,168'});
  setMood('shop');
  placeClues('dusk', 'ch2');
  await preload([SP('dancer', 'stand'), SP('axi', 'greet')]);
  setBusy(true);

  const axi = stage.sprite('axi', SP('axi', 'greet'), {x: 604, ground: 748, scale: 470, alpha: 0});
  await anim(560, (k) => { axi.alpha = k; });
  const dancer = stage.sprite('dancer', SP('dancer', 'stand'), {x: 1160, ground: 806, scale: 560, alpha: 0});
  await anim(900, (k) => {
    dancer.x = lerp(1160, 1004, ease.out(k));
    dancer.alpha = clamp(k * 1.5, 0, 1);
  });
  await sayAll(TEXT.ch2.enter);
  hud.hush();
  setBusy(false);
  await openOrderSheet(2);
  openBench2();
}

function openBench2(hint, focusSlot) {
  setSteps(1, ['接单', '改衣', '排演', '上台']);
  hud.hush();
  bench.open({
    chapter: 2,
    costume: game.c2,
    title: TEXT.ch2.bench.title,
    hint: hint ?? TEXT.ch2.bench.hint,
    primary: TEXT.ch2.bench.primary,
    onPrimary: () => {
      game.c2 = {...bench.costume};
      save();
      bench.close();
      runRehearsal();
    },
  });
  focusHot(focusSlot);
}

async function runRehearsal() {
  setSteps(2, ['接单', '改衣', '排演', '上台']);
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
  setSteps(3, ['接单', '改衣', '排演', '上台']);
  setBusy(true);
  hud.hush();
  await clickToContinue('上台');
  await preload(['stage4/beat1.webp', 'stage4/beat2.webp', 'stage4/beat3.webp', 'stage4/beat4.webp',
    SP('dancer', 'raise'), SP('dancer', 'turn'), SP('dancer', 'spin'), SP('dancer', 'rest')]);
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
  await wait(700);

  // 四拍：整幅舞台换，人跟着换姿；接着刚才那条路走，不是轮播
  for (let i = 0; i < poses.length; i++) {
    stage.backdrop(`stage4/beat${i + 1}.webp`, 700);
    sfx[i === poses.length - 1 ? 'gong' : 'drum']?.(i === poses.length - 1);
    stage.shake(i === poses.length - 1 ? 5 : 1.5);
    if (i === 0) {
      const d = stage.sprite('dancer', SP('dancer', poses[i]), {x: 880, ground: 806, scale: 600, alpha: 0});
      await anim(900, (k) => { d.alpha = clamp(k * 2, 0, 1); });
    } else {
      await stage.swap('dancer', SP('dancer', poses[i]), {x: 880, ground: 806, scale: 600}, 520);
    }
    if (i === 1) stage.petals(18);
    beatCaption(kind === 'bad' && i === 2 ? '绸搭上了花篮' : (TEXT.ch2.show.beats?.[i] ?? ''), 950);
    await wait(900);
  }
  clearClues();
  await wait(500);
  setBusy(false);
  finishChapter2(res, kind);
}

function finishChapter2(res, kind) {
  const t = TEXT.ch2.result[kind];
  const g = kind === 'best' ? (res.drum ? 'S' : 'A') : kind === 'normal' ? 'B' : 'C';
  const prev = game.progress.ch2 ?? {};
  game.progress.ch2 = {
    ...prev, done: true, started: true, kind,
    bestGrade: rankMax(prev.bestGrade, g),
    clues: game.found.ch2.length,
  };
  if (kind !== 'bad' && !game.cards.includes('silk')) game.cards.push('silk');
  save();
  showResult({
    seal: kind === 'bad' ? '险' : '成',
    title: t.title,
    body: t.body,
    grade: game.progress.ch2.bestGrade,
    rows: [
      {label: '势', ok: res.shi, text: res.shi ? '绸走得够满' : '绸没铺开'},
      {label: '净', ok: res.jing, text: res.jing ? '绕开了花篮' : '搭上了花篮'},
      {label: '险', ok: res.safe, text: res.safe ? '没擦到台口的灯' : '差一点扫到灯'},
      {label: '合鼓', ok: res.drum, text: res.drum ? '松手正合鼓点' : '松手差了半拍'},
    ],
    clueCount: game.found.ch2.length, clueTotal: 2,
    nextLabel: '收场',
    archive: (back) => openArchive(back),
    onNext: () => { closeSheet(); runEnding(kind); },
  });
}

// ---------------------------------------------------------------- 结尾
async function runEnding(kind) {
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
  const src = kind === 'best' ? MEDIA.endingBest : kind === 'bad' ? MEDIA.endingBad : MEDIA.endingNormal;
  duck(true);
  await cinema.play(src, MEDIA.endingPoster);
  cinema.hide();
  duck(false);
  setBusy(false);
  showNewspaper(kind);
}

function showNewspaper(kind) {
  const n = TEXT.newspaper;
  const body = kind === 'best' ? n.best : kind === 'bad' ? n.bad : n.normal;
  showEnding({
    headline: body.head,
    lead: body.body,
    date: '中华民国六年五月二十七日　星期日',
    grade: kind === 'best' ? 'A' : kind === 'normal' ? 'B' : 'C',
    onReveal: () => {
      if (!game.cards.includes('met')) { game.cards.push('met'); save(); }
      sfx.page?.();
    },
    onArchive: () => openArchive(),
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

function resetGame() {
  localStorage.removeItem(SAVE);
  game.c1 = {...DEFAULT_CH1};
  game.c2 = {...DEFAULT_CH2};
  game.found = {ch1: [], ch2: []};
  game.cards = [];
  game.progress = {};
  game.tries = 0;
  game.lastSilk = null;
  bench.close();
  qs('#silk-layer').hidden = true;
  closeLedger();
  closeSheet();
  hud.show(false);
  hud.hush();
  clearClues();
  stage.clearActors();
  stage.backdrop(null, 200);
  stage.scene('street');
  showTitle();
}

// ---------------------------------------------------------------- 彩蛋
function placeClues(sceneName, chapterKey) {
  const host = qs('#clue-hit');
  host.innerHTML = '';
  const list = (CLUES[chapterKey] ?? []).filter((c) => c.scene === sceneName);
  for (const c of list) {
    if (game.found[chapterKey].includes(c.id)) continue;
    const b = el('button', {class: 'clue-hit', 'data-id': c.id, 'aria-label': c.label, title: '看看'});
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
    });
    host._raf = requestAnimationFrame(tick);
  };
  tick();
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
  btn.remove();
  sfx.coin?.();
  // 只提醒，不开档案；立刻改玩法
  const eff = c.effect;
  toast(`拾到线索：${c.title}　${eff}`, 3800);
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
    onClose: () => go?.(),
  });
}

function openPause(backLabel, onBack) {
  const soundOn = qs('#btn-sound').getAttribute('aria-pressed') === 'true';
  showPause({
    sound: soundOn,
    onToggleSound: () => toggleSound(),
    onResume: () => { closeSheet(); stage.paused = false; duck(false); },
    onBack,
    backLabel,
    onRestart: () => { stage.paused = false; resetGame(); },
    onArchive: () => openArchive(() => openPause(backLabel, onBack)),
  });
  stage.paused = true;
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
  qs('#btn-pause').onclick = () => openPause('回到账簿', () => { stage.paused = false; openChapters(); });
  qs('#btn-archive').onclick = () => {
    stage.paused = true;
    duck(true);
    openArchive(() => { stage.paused = false; duck(false); });
  };
  qs('#btn-sound').onclick = toggleSound;
  qs('#btn-back').onclick = () => openPause('回到账簿', () => { stage.paused = false; openChapters(); });

  const rotateOk = qs('#rotate-ok');
  if (rotateOk) rotateOk.onclick = () => {
    document.body.classList.add('flat');
    try { sessionStorage.setItem('yizhuang-flat', '1'); } catch {}
  };
  try { if (sessionStorage.getItem('yizhuang-flat')) document.body.classList.add('flat'); } catch {}
}

boot();
