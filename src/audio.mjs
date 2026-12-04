// 混合音频引擎：优先加载 assets/audio/audio-config.json 中的真实 BGM/音效/配音，
// 未配置或加载失败时平滑回退到内置 WebAudio 合成音，零 404 报错。
import {assetUrl} from './assets';

let ctx = null;
let master = null;
let noise = null;
export const state = {sound: true, music: true};

const AUDIO_BASE = assetUrl('audio/');
let config = {
  bgm: {street: null, shop: null, tense: null, stage: null},
  cueStart: {street: 0, shop: 0, tense: 12, stage: 38},
  bgmVolume: 0.68,
  duckVolume: 0.12,
  dialogueVolume: 0.42,
  sfx: {},
  sfxVolume: 0.85,
  voice: {},
  voiceVolume: 0.95,
};
let configReady = false;
let currentMood = 'shop';
let isDucked = false;
let dialogueDucking = false;
let voiceDucking = false;

// 异步读取配置，不阻塞首屏
fetch(AUDIO_BASE + 'audio-config.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((json) => {
    if (!json) return;
    config = {...config, ...json, bgm: {...config.bgm, ...(json.bgm ?? {})}, sfx: {...config.sfx, ...(json.sfx ?? {})}, voice: {...config.voice, ...(json.voice ?? {})}};
    configReady = true;
    if (state.music && (ctx || activeBgm)) syncBgmTrack(currentMood, 1200);
  })
  .catch(() => {});

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = .9;
  master.connect(ctx.destination);
  const len = ctx.sampleRate * 2;
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

export function unlock() {
  ensure();
  if (ctx?.state === 'suspended') ctx.resume();
  if (state.music) startAmbient();
}

function env(gain, t, a, d, peak = 1) {
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(peak, t + a);
  gain.gain.exponentialRampToValueAtTime(.0001, t + a + d);
}

function tone({freq = 440, type = 'sine', a = .005, d = .3, peak = .2, slide = 0, detune = 0}) {
  if (!state.sound || !ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + a + d);
  osc.detune.value = detune;
  env(gain, t, a, d, peak);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + a + d + .05);
}

function hiss({freq = 1200, q = 1, a = .004, d = .2, peak = .18, type = 'bandpass', sweep = 0}) {
  if (!state.sound || !ensure()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, t);
  filter.Q.value = q;
  if (sweep) filter.frequency.exponentialRampToValueAtTime(Math.max(120, freq * sweep), t + a + d);
  const gain = ctx.createGain();
  env(gain, t, a, d, peak);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
  src.stop(t + a + d + .05);
}

// ---------------------------------------------------------------- 外部音效缓存
const sfxPool = new Map();
function playExternalSfx(key) {
  const rel = config.sfx?.[key];
  if (!rel) return false;
  if (!state.sound) return true;
  const url = AUDIO_BASE + rel;
  let audio = sfxPool.get(url);
  if (!audio) {
    audio = new Audio(url);
    audio.preload = 'auto';
    sfxPool.set(url, audio);
  }
  const clone = audio.cloneNode(true);
  clone.volume = Math.max(0, Math.min(1, config.sfxVolume ?? 0.85));
  clone.play().catch(() => {});
  return true;
}

const wrapSfx = (key, fallback) => (...args) => {
  if (!state.sound) return;
  if (playExternalSfx(key)) return;
  fallback(...args);
};

export const sfx = {
  tap: wrapSfx('tap', () => hiss({freq: 2400, q: .8, a: .002, d: .05, peak: .07})),
  page: wrapSfx('page', () => hiss({freq: 1800, q: .6, a: .01, d: .22, peak: .13, sweep: .5})),
  stamp: wrapSfx('stamp', () => { tone({freq: 120, type: 'triangle', a: .002, d: .18, peak: .28, slide: .5}); hiss({freq: 400, a: .002, d: .09, peak: .16}); }),
  gong: wrapSfx('gong', () => {
    tone({freq: 148, type: 'sine', a: .01, d: 2.4, peak: .26, slide: .98});
    tone({freq: 223, type: 'sine', a: .01, d: 1.9, peak: .14, slide: .99});
    tone({freq: 331, type: 'sine', a: .01, d: 1.4, peak: .08});
    hiss({freq: 900, q: .4, a: .01, d: .5, peak: .1});
  }),
  drum: wrapSfx('drum', (strong = false) => {
    tone({freq: strong ? 96 : 132, type: 'sine', a: .003, d: strong ? .42 : .22, peak: strong ? .34 : .18, slide: .55});
    hiss({freq: 320, q: .7, a: .002, d: .1, peak: .1});
  }),
  wood: wrapSfx('wood', () => { tone({freq: 880, type: 'square', a: .001, d: .05, peak: .05}); tone({freq: 1320, type: 'sine', a: .001, d: .04, peak: .04}); }),
  silk: wrapSfx('silk', () => hiss({freq: 3200, q: 1.4, a: .06, d: .5, peak: .05, sweep: .4})),
  fail: wrapSfx('fail', () => { tone({freq: 220, type: 'triangle', a: .01, d: .32, peak: .16, slide: .62}); }),
  ok: wrapSfx('ok', () => { tone({freq: 392, type: 'sine', a: .01, d: .3, peak: .14}); tone({freq: 587, type: 'sine', a: .05, d: .4, peak: .1}); }),
  coin: wrapSfx('coin', () => { tone({freq: 1046, type: 'triangle', a: .002, d: .18, peak: .12}); tone({freq: 1568, type: 'sine', a: .04, d: .3, peak: .07}); }),
  // 极克制的国风轻叩拟声（无配音文件时用于对白轻点质感）
  voiceBlip: () => { tone({freq: 520 + Math.random() * 70, type: 'triangle', a: .002, d: .035, peak: .022}); },
  // 目录悬停/切章：极轻拨弦泛音（古筝/琵琶高音泛音感）
  pluck: wrapSfx('pluck', (soft = false) => {
    const base = soft ? 587.33 : 523.25; // D5 / C5 五声音阶
    const peak = soft ? .055 : .095;
    tone({freq: base, type: 'triangle', a: .002, d: soft ? .32 : .52, peak, slide: .998});
    tone({freq: base * 2, type: 'sine', a: .002, d: soft ? .22 : .38, peak: peak * .45});
    hiss({freq: 2600, q: 1.8, a: .001, d: .024, peak: peak * .35});
  }),
  // 点击「启单 · 入庄」：低沉板鼓定拍 + 开锣余韵
  curtain: wrapSfx('curtain', () => {
    // 沉实板鼓
    tone({freq: 92, type: 'sine', a: .003, d: .38, peak: .30, slide: .58});
    hiss({freq: 290, q: .9, a: .002, d: .08, peak: .11});
    // 紧随的低频铜锣余韵
    setTimeout(() => {
      if (!state.sound) return;
      tone({freq: 146.8, type: 'sine', a: .018, d: 2.1, peak: .17, slide: .985});
      tone({freq: 220.5, type: 'sine', a: .02, d: 1.6, peak: .085, slide: .992});
      tone({freq: 334, type: 'sine', a: .025, d: 1.15, peak: .04});
      hiss({freq: 820, q: .5, a: .015, d: .45, peak: .055});
    }, 65);
  }),
};

// ---------------------------------------------------------------- 外部 BGM（支持淡入淡出）
const bgmCache = new Map();
let activeBgm = null;
let activeBgmKey = null;

function targetBgmGain() {
  if (!state.music) return 0;
  if (isDucked) return config.duckVolume ?? 0.12;
  const base = config.bgmVolume ?? 0.68;
  if (voiceDucking) return base * 0.34;
  if (dialogueDucking) return Math.min(base, config.dialogueVolume ?? 0.42);
  return base;
}

function fadeAudio(audio, to, ms = 1200, onDone) {
  if (!audio) return;
  if (audio._fadeRaf) cancelAnimationFrame(audio._fadeRaf);
  const from = audio.volume;
  const start = performance.now();
  const dur = Math.max(40, ms);
  const step = (now) => {
    const k = Math.min(1, (now - start) / dur);
    audio.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k < 1) audio._fadeRaf = requestAnimationFrame(step);
    else { audio._fadeRaf = null; onDone?.(); }
  };
  audio._fadeRaf = requestAnimationFrame(step);
}

function syncBgmTrack(moodName, ms = 2400) {
  const rel = config.bgm?.[moodName];
  if (!rel) {
    // 当前场景没有外部 BGM：淡出旧外部 BGM，恢复合成底噪
    if (activeBgm) {
      const old = activeBgm;
      activeBgm = null;
      activeBgmKey = null;
      fadeAudio(old, 0, ms * 0.7, () => old.pause());
    }
    syncSynthGain();
    return false;
  }

  // 有外部 BGM：压静音合成底噪
  if (music && ctx) music.g.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
  if (activeBgmKey === moodName && activeBgm) {
    if (state.music && activeBgm.paused) activeBgm.play().catch(() => {});
    fadeAudio(activeBgm, targetBgmGain(), ms * 0.6);
    return true;
  }

  const old = activeBgm;
  if (old) fadeAudio(old, 0, ms * 0.7, () => old.pause());

  const url = AUDIO_BASE + rel;
  let next = bgmCache.get(url);
  if (!next) {
    next = new Audio(url);
    next.loop = true;
    next.preload = 'auto';
    next.volume = 0;
    bgmCache.set(url, next);
  }
  activeBgm = next;
  activeBgmKey = moodName;
  if (state.music) {
    next.volume = 0;
    const cue = config.cueStart?.[moodName] ?? 0;
    const applyCue = () => {
      if (cue > 0 && next.currentTime < 1) {
        try {
          if (!Number.isNaN(next.duration) && cue < next.duration - 6) next.currentTime = cue;
        } catch {}
      }
    };
    if (next.readyState >= 1) applyCue();
    else next.addEventListener('loadedmetadata', applyCue, {once: true});
    next.play().then(() => {
      if (activeBgm === next) fadeAudio(next, targetBgmGain(), ms);
    }).catch(() => {});
  }
  return true;
}

// ---------------------------------------------------------------- 剧情配音（按需加载 + 返回句柄供字幕同步）
const voiceCache = new Map();
let currentVoice = null;
// 第二章重录交付：来客是青年男声、独立于天女，四句归来客；阿喜补录整句。
// 键为「说话人:现台词」，值指向重录后的实际音频文件。
const VOICE_OVERRIDE = {
  '来客:掌柜的，我家先生今晚试演新戏，嘱我带画卷和白绸来。一回身，绸尾总慢半拍，还会扫到右边的花篮，劳烦把长度和固定点调一下。': 'voice/ch2_01_envoy.wav',
  '阿喜:原来是替名角递的无名急帖。先在案上试一遍，再去台口看轨迹。': 'voice/ch2_02_axi.wav',
  '来客:这幅敦煌残卷上，飞天的飘带不是死垂着的——人先转，风后到。绸太短铺不满台口，太长又怕扫着台口灯。': 'voice/ch2_ins_scroll.wav',
  '来客:西草市果然懂规矩。外头守旧派都等着看笑话，今晚这身衣裳，就托付给掌柜了。': 'voice/ch2_rep_calm.wav',
  '来客:说得好！古装新戏本就要让衣裳跟着身子飞起来——咱们这就上案。': 'voice/ch2_rep_fly.wav',
};

export function stopVoice() {
  if (currentVoice) {
    try { currentVoice.pause(); currentVoice.currentTime = 0; } catch {}
    currentVoice = null;
  }
  if (voiceDucking) {
    voiceDucking = false;
    refreshMix(400);
  }
}

export function playVoice(voiceId, {who = '', text = ''} = {}) {
  stopVoice();
  if (!state.sound || !config.voice) return null;
  const rel =
    (voiceId && VOICE_OVERRIDE[voiceId]) ||
    (who && text && VOICE_OVERRIDE[`${who}:${text}`]) ||
    (voiceId && config.voice[voiceId]) ||
    (who && text && config.voice[`${who}:${text}`]) ||
    (text && config.voice[text]) ||
    null;
  if (!rel) return null;

  const url = AUDIO_BASE + rel;
  let audio = voiceCache.get(url);
  if (!audio) {
    audio = new Audio(url);
    audio.preload = 'auto';
    voiceCache.set(url, audio);
  }
  try { audio.currentTime = 0; } catch {}
  audio.volume = Math.max(0, Math.min(1, config.voiceVolume ?? 0.95));
  audio.preservesPitch = true;
  audio.playbackRate = who === '周师傅' ? 1.12 : 1.02;
  currentVoice = audio;
  voiceDucking = true;
  refreshMix(260);
  audio.onended = () => {
    if (currentVoice === audio) {
      currentVoice = null;
      voiceDucking = false;
      refreshMix(500);
    }
  };
  audio.play().catch(() => {
    if (currentVoice === audio) {
      currentVoice = null;
      voiceDucking = false;
      refreshMix(300);
    }
  });
  return audio;
}

// ---------------------------------------------------------------- 内置合成底噪（兜底）
let music = null;
const MOOD = {
  shop: {root: 146.83, fifth: 220.0, cut: 520, wind: .022, pluck: [0, 3, 5, 7, 10], gap: [2600, 5200]},
  street: {root: 130.81, fifth: 196.0, cut: 420, wind: .030, pluck: [0, 2, 5, 7, 9], gap: [3000, 6000]},
  stage: {root: 174.61, fifth: 261.63, cut: 760, wind: .014, pluck: [0, 2, 4, 7, 9], gap: [1800, 3800]},
  tense: {root: 138.59, fifth: 207.65, cut: 380, wind: .018, pluck: [0, 1, 5, 6, 8], gap: [3400, 6400]},
};
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3, 10 / 3, 4];

function syncSynthGain(sec = 0.4) {
  if (!ctx || !music) return;
  if (!state.music || activeBgm) {
    music.g.gain.setTargetAtTime(0, ctx.currentTime, sec);
    return;
  }
  const g = isDucked ? 0.16 : voiceDucking ? 0.42 : 0.9;
  music.g.gain.setTargetAtTime(g, ctx.currentTime, sec);
}

function refreshMix(ms = 400) {
  if (activeBgm) fadeAudio(activeBgm, targetBgmGain(), ms);
  syncSynthGain(ms / 1000);
}

function startAmbient() {
  if (!ensure() || !state.music) return;
  if (!music) {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(master);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    lp.Q.value = .7;
    lp.connect(g);
    const voices = [0, 1].map((i) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = i ? 220 : 146.83;
      o.detune.value = i ? 6 : -5;
      const vg = ctx.createGain();
      vg.gain.value = i ? .05 : .075;
      o.connect(vg).connect(lp);
      o.start();
      return o;
    });

    const windF = ctx.createBiquadFilter();
    windF.type = 'bandpass';
    windF.frequency.value = 900;
    windF.Q.value = .5;
    const windG = ctx.createGain();
    windG.gain.value = .022;
    const wind = ctx.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    wind.connect(windF).connect(windG).connect(g);
    wind.start();
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = .06;
    const windLfoG = ctx.createGain();
    windLfoG.gain.value = .012;
    windLfo.connect(windLfoG).connect(windG.gain);
    windLfo.start();

    music = {g, lp, voices, windG, windF, windLfo, mood: currentMood, timer: null};
    schedulePluck();
  }
  setMood(currentMood, 0);
  if (!syncBgmTrack(currentMood, 1600)) {
    syncSynthGain(1.6);
  }
}

function pluck() {
  if (!music || !state.music || activeBgm) return;
  const t = ctx.currentTime;
  const base = MOOD[music.mood].root;
  const step = PENTA[Math.floor(Math.random() * PENTA.length)];
  const f = base * (Math.random() < .35 ? step * 2 : step);
  const o = ctx.createOscillator();
  o.type = Math.random() < .5 ? 'triangle' : 'sine';
  o.frequency.setValueAtTime(f, t);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = f * 2.2;
  bp.Q.value = .9;
  const vg = ctx.createGain();
  const peak = .028 + Math.random() * .022;
  vg.gain.setValueAtTime(0, t);
  vg.gain.linearRampToValueAtTime(peak, t + .012);
  vg.gain.exponentialRampToValueAtTime(.0001, t + 1.9 + Math.random() * .8);
  o.connect(bp).connect(vg).connect(music.g);
  o.start(t);
  o.stop(t + 3);

  if (Math.random() < .28) {
    const w = ctx.createOscillator();
    w.type = 'square';
    w.frequency.value = 780 + Math.random() * 120;
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0, t + .02);
    wg.gain.linearRampToValueAtTime(.012, t + .028);
    wg.gain.exponentialRampToValueAtTime(.0001, t + .14);
    w.connect(wg).connect(music.g);
    w.start(t + .02);
    w.stop(t + .2);
  }
}

function schedulePluck() {
  if (!music) return;
  const [a, b] = MOOD[music.mood].gap;
  music.timer = setTimeout(() => { pluck(); schedulePluck(); }, a + Math.random() * (b - a));
}

export function setMood(name, ms = 2400) {
  if (!MOOD[name]) return;
  currentMood = name;
  if (music && ctx) {
    music.mood = name;
    const m = MOOD[name];
    const t = ctx.currentTime;
    const tau = Math.max(0.05, ms / 1000 / 3);
    music.lp.frequency.setTargetAtTime(m.cut, t, tau);
    music.voices[0].frequency.setTargetAtTime(m.root, t, tau);
    music.voices[1].frequency.setTargetAtTime(m.fifth, t, tau);
    music.windG.gain.setTargetAtTime(m.wind, t, tau);
  }
  if (configReady || activeBgm) syncBgmTrack(name, ms);
}

export function setMusic(on) {
  state.music = on;
  if (!ensure()) return;
  if (!on) {
    if (activeBgm) fadeAudio(activeBgm, 0, 350, () => activeBgm?.pause());
    music?.g.gain.setTargetAtTime(0, ctx.currentTime, .3);
    if (music?.timer) { clearTimeout(music.timer); music.timer = null; }
  } else {
    if (!music) startAmbient();
    else {
      if (!syncBgmTrack(currentMood, 600)) {
        syncSynthGain(0.6);
        music.timer ?? schedulePluck();
      }
    }
  }
}

export function setSound(on) {
  state.sound = on;
  if (!on) stopVoice();
}

export function duck(on) {
  isDucked = !!on;
  refreshMix(350);
}

export function setDialogueDuck(on) {
  dialogueDucking = !!on;
  refreshMix(450);
}

export {startAmbient};
