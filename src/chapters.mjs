// 全屏电影感选章（3 层景深视差 + 分章动态氛围 + 零框线东方电影排版）
import {el, qs} from './util.mjs';
import {CHAPTERS} from './data.mjs';
import {sfx} from './audio.mjs';

const asset = (p) => new URL('../assets/' + p, import.meta.url).href;

const NUM_ZH = ['壹', '贰', '叁'];
const GRADE_ZH = {S: '甲上', A: '甲等', B: '乙等', C: '丙等'};

const CHAPTER_ART = {
  ch1: {
    bg: 'bg/dusk_00_base.webp',
    char: 'sprite/song_stand.webp',
    charClass: 'char-song',
    fg: null,
    fgClass: '',
    fx: 'dust',
    era: '冬月 · 广和楼',
    hook: '戌时开锣，后台窄门二尺七。这身宋官行头，得替周师傅把路让出来。',
    ctaNew: '入庄裁衣',
    ctaDoing: '续做此单',
    ctaDone: '重演此折',
  },
  ch2: {
    bg: 'stage4/beat2.webp',
    char: 'sprite/dancer_raise.webp',
    charClass: 'char-dancer',
    fg: 'bg/stage_31_fg_curtain_right.webp',
    fgClass: 'fg-curtain',
    fx: 'stage',
    era: '同日黄昏 · 新戏试演',
    hook: '一袭古装新戏，两条丈余长绸。风还没起，先教它认得台口与花篮。',
    ctaNew: '入庄试绸',
    ctaDoing: '续排此折',
    ctaDone: '重演此折',
  },
  ch3: {
    bg: 'bg/backstage_00_base.webp',
    char: 'sprite/song_hold.webp',
    charClass: 'char-song',
    fg: 'bg/backstage_31_fg_curtain.webp',
    fgClass: 'fg-curtain',
    fx: 'snow',
    era: '岁末 · 百戏无尽经营',
    hook: '封箱前夕各路戏班急投西草市。审单构筑衣理、登台合鼓救场、攒银元置办祖传秘宝——看你能连彩几单！',
  },
};

// ------------------------------------------------------------------ 氛围粒子 & 视差引擎
let fxRaf = 0;
let fxMode = 'dust';
let fxParticles = [];
let targetPx = 0;
let targetPy = 0;
let curPx = 0;
let curPy = 0;
let closeTimer = 0;
let cleanupListeners = null;

function createParticles(mode, w, h) {
  const count = mode === 'snow' ? 40 : mode === 'stage' ? 24 : 26;
  const list = [];
  for (let i = 0; i < count; i++) {
    const depth = 0.35 + Math.random() * 0.65;
    if (mode === 'snow') {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: (0.8 + Math.random() * 2.0) * depth,
        vx: -(0.18 + Math.random() * 0.36) * depth,
        vy: (0.34 + Math.random() * 0.68) * depth,
        a: 0.16 + Math.random() * 0.36,
        phase: Math.random() * Math.PI * 2,
        speed: 0.008 + Math.random() * 0.012,
        depth,
      });
    } else if (mode === 'stage') {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: (0.9 + Math.random() * 1.8) * depth,
        vx: (Math.random() - 0.35) * 0.22 * depth,
        vy: -(0.10 + Math.random() * 0.24) * depth,
        a: 0.14 + Math.random() * 0.32,
        phase: Math.random() * Math.PI * 2,
        speed: 0.012 + Math.random() * 0.015,
        depth,
      });
    } else {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: (0.7 + Math.random() * 1.6) * depth,
        vx: (Math.random() - 0.5) * 0.15 * depth,
        vy: -(0.08 + Math.random() * 0.20) * depth,
        a: 0.14 + Math.random() * 0.30,
        phase: Math.random() * Math.PI * 2,
        speed: 0.01 + Math.random() * 0.014,
        depth,
      });
    }
  }
  return list;
}

function startEngine(root, canvas) {
  stopEngine();
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let w = 0;
  let h = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = root.clientWidth || window.innerWidth;
    h = root.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxParticles = createParticles(fxMode, w, h);
  };
  resize();

  const onMove = (e) => {
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    targetPx = Math.max(-1, Math.min(1, nx));
    targetPy = Math.max(-1, Math.min(1, ny));
  };
  const onLeave = () => {
    targetPx = 0;
    targetPy = 0;
  };

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', onMove, {passive: true});
  document.addEventListener('mouseleave', onLeave);

  let lastMode = fxMode;
  const tick = () => {
    curPx += (targetPx - curPx) * 0.055;
    curPy += (targetPy - curPy) * 0.055;
    root.style.setProperty('--px', curPx.toFixed(4));
    root.style.setProperty('--py', curPy.toFixed(4));

    if (lastMode !== fxMode) {
      lastMode = fxMode;
      fxParticles = createParticles(fxMode, w, h);
    }

    ctx.clearRect(0, 0, w, h);
    for (const p of fxParticles) {
      p.phase += p.speed;
      p.x += p.vx + Math.sin(p.phase) * (fxMode === 'snow' ? 0.28 : 0.14);
      p.y += p.vy;

      const drawX = p.x - curPx * 18 * p.depth;
      const drawY = p.y - curPy * 12 * p.depth;

      if (p.y < -12) { p.y = h + 12; p.x = Math.random() * w; }
      if (p.y > h + 12) { p.y = -12; p.x = Math.random() * w; }
      if (p.x < -12) p.x = w + 12;
      if (p.x > w + 12) p.x = -12;

      const pulse = 0.55 + 0.45 * Math.sin(p.phase * 1.4);
      const alpha = p.a * pulse;

      if (fxMode === 'snow') {
        ctx.fillStyle = `rgba(232, 236, 245, ${alpha.toFixed(3)})`;
      } else if (fxMode === 'stage') {
        ctx.fillStyle = `rgba(248, 214, 152, ${alpha.toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(238, 198, 134, ${alpha.toFixed(3)})`;
      }
      ctx.beginPath();
      ctx.arc(drawX, drawY, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    fxRaf = requestAnimationFrame(tick);
  };
  fxRaf = requestAnimationFrame(tick);

  return () => {
    window.removeEventListener('resize', resize);
    window.removeEventListener('pointermove', onMove);
    document.removeEventListener('mouseleave', onLeave);
  };
}

function stopEngine() {
  if (fxRaf) {
    cancelAnimationFrame(fxRaf);
    fxRaf = 0;
  }
}

export function openLedger({progress, mode = 'play', soundOn = true, onToggleSound, onPick, onArchive, onRestart}) {
  const root = qs('#ledger');
  clearTimeout(closeTimer);
  closeTimer = 0;
  if (cleanupListeners) {
    cleanupListeners();
    cleanupListeners = null;
  }

  const safe = progress ?? {};
  const body = qs('#ledger-rows');
  const foot = qs('#ledger-foot');
  const preview = qs('#ledger-preview');
  const bgHost = qs('#ledger-stage');
  const veil = qs('#ledger-veil');
  const soundBtn = qs('#ledger-sound');
  const fxCanvas = qs('#ledger-fx');

  body.innerHTML = '';
  foot.innerHTML = '';
  preview.innerHTML = '';
  bgHost.innerHTML = '';
  root.dataset.mode = mode;

  if (soundBtn) {
    soundBtn.setAttribute('aria-pressed', String(!!soundOn));
    soundBtn.onclick = () => {
      const next = onToggleSound ? onToggleSound() : soundBtn.getAttribute('aria-pressed') !== 'true';
      soundBtn.setAttribute('aria-pressed', String(!!next));
      if (next) sfx.pluck?.(true);
    };
  }

  root.hidden = false;
  requestAnimationFrame(() => root.classList.add('on'));

  let unlocked = true;
  const items = CHAPTERS.map((ch, idx) => {
    const rec = safe[ch.id] ?? {};
    const locked = ch.endless ? false : (ch.locked || !unlocked);
    if (!ch.locked && !ch.endless) unlocked = unlocked && rec.done === true;
    const state = locked ? 'lock' : rec.done ? 'done' : rec.started ? 'doing' : 'new';
    return {ch, idx, rec, locked, state, art: CHAPTER_ART[ch.id] ?? CHAPTER_ART.ch3};
  });

  const bgLayers = items.map((it) => {
    const bgWrap = el('div', {class: 'cine-layer-bg'},
      el('img', {class: 'cine-bg-img', src: asset(it.art.bg), alt: ''}),
    );
    const charWrap = it.art.char ? el('div', {class: `cine-layer-char ${it.art.charClass}`},
      el('div', {class: 'cine-char-glow', 'aria-hidden': 'true'}),
      el('img', {class: 'cine-bg-char', src: asset(it.art.char), alt: ''}),
    ) : null;
    const fgWrap = it.art.fg ? el('div', {class: `cine-layer-fg ${it.art.fgClass}`},
      el('img', {class: 'cine-bg-fg', src: asset(it.art.fg), alt: ''}),
    ) : null;

    const layer = el('div', {class: `cine-bg-layer${it.locked ? ' is-locked' : ''}`, 'data-ch': it.ch.id},
      bgWrap,
      charWrap,
      fgWrap,
    );
    bgHost.append(layer);
    return layer;
  });

  let activeIdx = items.findIndex((it) => it.state === 'doing');
  if (activeIdx < 0) activeIdx = items.findIndex((it) => it.state === 'new');
  if (activeIdx < 0) activeIdx = Math.max(0, items.findLastIndex((it) => !it.locked));

  fxMode = items[activeIdx].art.fx;
  const unbindParallax = startEngine(root, fxCanvas);

  let entering = false;
  let lastHoverSfxAt = 0;
  let veilTimer = 0;
  const rowEls = [];

  function enterChapter(it) {
    if (entering || it.locked || it.ch.locked) return;
    entering = true;
    sfx.curtain?.();
    closeLedger();
    setTimeout(() => {
      onPick?.(it.ch.id);
    }, 240);
  }

  function pulseCta() {
    const cta = preview.querySelector('.cine-cta:not(:disabled)');
    if (!cta) return;
    cta.classList.remove('nudge');
    void cta.offsetWidth;
    cta.classList.add('nudge');
  }

  function triggerVeil() {
    if (!veil) return;
    clearTimeout(veilTimer);
    veil.classList.remove('flash');
    void veil.offsetWidth;
    veil.classList.add('flash');
    veilTimer = setTimeout(() => veil.classList.remove('flash'), 540);
  }

  function renderPreview(it, animate = true) {
    const {ch, rec, locked, state, art} = it;

    // 已通关评级：无框题跋落款，极雅致
    const gradeText = rec.done && rec.bestGrade ? (GRADE_ZH[rec.bestGrade] ?? `${rec.bestGrade}等`) : null;
    const gradeMark = gradeText ? el('span', {class: 'cine-grade-mark', text: gradeText}) : null;

    // 操作入口：无框电影级微光文字按钮（第三章留白不放按钮）
    let actionBlock = null;
    if (!ch.locked) {
      const ctaText = locked
        ? '先完前折'
        : state === 'done' ? art.ctaDone : state === 'doing' ? art.ctaDoing : art.ctaNew;

      const enterBtn = el('button', {
        class: `cine-cta${locked ? ' is-disabled' : ''}`,
        disabled: locked,
        onclick: () => enterChapter(it),
      },
        el('span', {class: 'cta-text', text: ctaText}),
        !locked ? el('span', {class: 'cta-arrow', text: '→', 'aria-hidden': 'true'}) : null,
      );

      const recordBadge = ch.endless && (rec.bestDay || rec.bestSilver)
        ? el('p', {class: 'cine-endless-rec', text: `最高连单 ${rec.bestDay ?? 0} · 最高赏银 ${rec.bestSilver ?? 0} 两`})
        : null;
      actionBlock = el('div', {class: 'cine-actions'}, enterBtn, recordBadge);
    }

    const inner = el('div', {class: `cine-detail${animate ? ' in' : ''}`},
      el('p', {class: 'cine-era', text: art.era}),
      el('div', {class: 'cine-title-row'},
        el('h3', {class: 'cine-title', text: ch.title}),
        gradeMark,
      ),
      el('p', {class: 'cine-hook', text: art.hook}),
      actionBlock,
    );
    preview.innerHTML = '';
    preview.append(inner);
  }

  function select(idx, playSound = true) {
    if (idx < 0 || idx >= items.length) return;
    if (activeIdx === idx && playSound) return;
    activeIdx = idx;
    fxMode = items[idx].art.fx;
    rowEls.forEach((r, i) => {
      r.classList.toggle('active', i === idx);
      r.setAttribute('aria-current', i === idx ? 'true' : 'false');
    });
    bgLayers.forEach((l, i) => l.classList.toggle('on', i === idx));
    if (playSound) {
      sfx.pluck?.(false);
      triggerVeil();
    }
    renderPreview(items[idx], true);
  }

  for (const it of items) {
    const {ch, idx, rec, locked} = it;
    const row = el('li', {
      class: `ledger-row${locked ? ' locked' : ''}${rec.done ? ' done' : ''}${idx === activeIdx ? ' active' : ''}`,
      tabindex: '0',
      'aria-current': idx === activeIdx ? 'true' : 'false',
      onmouseenter: () => {
        const now = performance.now();
        if (idx !== activeIdx && now - lastHoverSfxAt > 120) {
          lastHoverSfxAt = now;
          sfx.pluck?.(true);
        }
      },
      onclick: () => {
        if (activeIdx !== idx) {
          select(idx, true);
        } else {
          pulseCta();
        }
      },
      ondblclick: () => {
        if (!locked && !ch.locked) enterChapter(it);
      },
      onkeydown: (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          if (activeIdx !== idx) select(idx, true);
          else if (!locked && !ch.locked) enterChapter(it);
        }
      },
    },
      el('span', {class: 'row-no', text: NUM_ZH[idx] ?? ch.no}),
      el('h3', {class: 'row-title', text: ch.title}),
    );
    rowEls.push(row);
    body.append(row);
  }

  const onKeyDown = (e) => {
    if (root.hidden || !root.classList.contains('on')) return;
    if (qs('#sheet') && !qs('#sheet').hidden) return;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      const next = (activeIdx + 1) % items.length;
      select(next, true);
      rowEls[next]?.focus({preventScroll: true});
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      const prev = (activeIdx - 1 + items.length) % items.length;
      select(prev, true);
      rowEls[prev]?.focus({preventScroll: true});
    }
  };
  window.addEventListener('keydown', onKeyDown);

  cleanupListeners = () => {
    clearTimeout(veilTimer);
    window.removeEventListener('keydown', onKeyDown);
    unbindParallax?.();
  };

  bgLayers.forEach((l, i) => l.classList.toggle('on', i === activeIdx));
  renderPreview(items[activeIdx], false);

  const total = Object.values(safe).reduce((n, r) => n + (r?.clues ?? 0), 0);
  foot.append(el('span', {class: 'ledger-note', text: `旧物 ${total} / 4`}));
  if (mode === 'play') {
    foot.append(
      el('button', {class: 'cine-foot-btn', text: '衣谱', onclick: () => { sfx.pluck?.(false); onArchive?.(); }}),
    );
  } else {
    foot.append(
      el('button', {class: 'cine-foot-btn', text: '衣谱', onclick: () => { sfx.pluck?.(false); onArchive?.(); }}),
      el('button', {class: 'cine-foot-btn', text: '重开', onclick: () => { sfx.curtain?.(); onRestart?.(); }}),
    );
  }
  return root;
}

export function closeLedger() {
  const root = qs('#ledger');
  clearTimeout(closeTimer);
  stopEngine();
  if (cleanupListeners) {
    cleanupListeners();
    cleanupListeners = null;
  }
  if (root.hidden) return;
  root.classList.remove('on');
  closeTimer = setTimeout(() => {
    root.hidden = true;
    closeTimer = 0;
  }, 480);
}
