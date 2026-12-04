// 登台锣鼓踩拍与临场险情救场引擎（支持顿帧、金光、满堂喝彩漂浮书法字）
import {el, qs, clamp} from './util';
import {sfx} from './audio';

const CHEERS = ['好！', '绝！', '满堂彩！', '妙极！', '稳！'];

let paused = false;
export function setRhythmPaused(v) { paused = !!v; }

function ensureLayer() {
  let root = qs('#rhythm-layer');
  if (!root) {
    root = el('div', {id: 'rhythm-layer', hidden: true});
    qs('#app')?.append(root);
  }
  return root;
}

export function spawnCheer(text, tone = 'gold') {
  const host = qs('#app');
  if (!host) return;
  const node = el('div', {class: `stage-cheer tone-${tone}`, text});
  const rx = 38 + Math.random() * 24;
  const ry = 28 + Math.random() * 18;
  node.style.left = `${rx}%`;
  node.style.top = `${ry}%`;
  host.append(node);
  requestAnimationFrame(() => node.classList.add('on'));
  setTimeout(() => node.remove(), 1150);
}

/**
 * 单拍锣鼓互动：光珠向目标眼位收拢，按 Space/Enter 或点击屏幕合拍。
 * @returns {Promise<{grade: 'perfect'|'good'|'saved'|'miss', score: number}>}
 */
export function runBeatPrompt({
  stage,
  label = '亮相',
  cueText = '按 空格 / 点击 合鼓',
  durationMs = 1550,
  targetK = 0.78,
  perfectMs = 130,
  goodMs = 260,
  crisis = false,
  crisisLabel = '',
  crisisSave = false,
  isFinale = false,
} = {}) {
  const root = ensureLayer();
  root.hidden = false;
  root.classList.toggle('is-crisis', !!crisis);
  const perfHalf = clamp((perfectMs / durationMs) * 100, 3, 14);
  const goodHalf = clamp((goodMs / durationMs) * 100, 7, 24);
  const targetPct = targetK * 100;

  root.innerHTML = `
    <div class="rhythm-card">
      ${crisis ? `<p class="rhythm-crisis">${crisisLabel || '突发险情 · 稳住身段！'}</p>` : ''}
      <div class="rhythm-head">
        <b class="rhythm-label">${label}</b>
        <span class="rhythm-cue">${cueText}</span>
      </div>
      <div class="rhythm-track">
        <div class="rhythm-good" style="left:${targetPct - goodHalf}%;width:${goodHalf * 2}%"></div>
        <div class="rhythm-perf" style="left:${targetPct - perfHalf}%;width:${perfHalf * 2}%"></div>
        <i class="rhythm-target" style="left:${targetPct}%"></i>
        <i class="rhythm-bead" style="left:0%"></i>
      </div>
      <p class="rhythm-verdict" aria-live="polite"></p>
    </div>`;

  const bead = root.querySelector('.rhythm-bead');
  const verdictEl = root.querySelector('.rhythm-verdict');
  const card = root.querySelector('.rhythm-card');
  requestAnimationFrame(() => root.classList.add('on'));

  return new Promise((resolve) => {
    let elapsed = 0;
    let last = 0;
    let settled = false;
    let tick1 = false, tick2 = false;
    let raf = 0;

    const finish = (grade) => {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      root.removeEventListener('pointerdown', onDown);
      qs('#stage')?.removeEventListener('pointerdown', onDown);

      let score = 0;
      if (grade === 'perfect') {
        score = crisis ? 30 : 25;
        verdictEl.textContent = isFinale ? '大锣收势 · 满堂彩！' : crisis ? '化险为夷 · 满堂喝彩！' : '满堂彩 · 绝！';
        verdictEl.dataset.tone = 'perfect';
        card.classList.add('hit-perfect');
        if (isFinale) sfx.gong?.();
        else sfx.drum?.(true);
        sfx.coin?.();
        stage?.shake(isFinale ? 9 : 6);
        stage?.doFlash(isFinale ? .34 : .22);
        stage?.petals(isFinale ? 26 : 12);
        stage?.burst(860, 440, isFinale ? 28 : 16, {color: '250,224,158', speed: 140});
        spawnCheer(isFinale ? '满堂彩！' : CHEERS[Math.floor(Math.random() * 4)], 'gold');
      } else if (grade === 'good') {
        score = crisis ? 18 : 15;
        verdictEl.textContent = crisis ? '险中稳住！' : '合拍 · 稳';
        verdictEl.dataset.tone = 'good';
        card.classList.add('hit-good');
        if (isFinale) sfx.gong?.();
        else sfx.drum?.(false);
        stage?.shake(2.5);
        stage?.burst(860, 460, 8, {color: '238,214,168', speed: 90});
        spawnCheer('稳！', 'jade');
      } else if (grade === 'saved') {
        score = 16;
        verdictEl.textContent = '匠艺活扣 · 自动卸力救场！';
        verdictEl.dataset.tone = 'good';
        card.classList.add('hit-good');
        sfx.ok?.();
        stage?.shake(3);
        spawnCheer('巧救！', 'jade');
      } else {
        score = 4;
        verdictEl.textContent = crisis ? '险象环生 · 差点失手' : '差了半拍';
        verdictEl.dataset.tone = 'miss';
        card.classList.add('hit-miss');
        sfx.fail?.();
        stage?.shake(4);
        spawnCheer('险…', 'miss');
      }

      setTimeout(() => {
        root.classList.remove('on', 'is-crisis');
        setTimeout(() => {
          root.hidden = true;
          resolve({grade, score});
        }, 180);
      }, 420);
    };

    const triggerHit = () => {
      if (settled || paused) return;
      // 防止刚弹出来误触
      if (elapsed < 160) return;
      const targetTime = durationMs * targetK;
      const diff = Math.abs(elapsed - targetTime);
      if (diff <= perfectMs) finish('perfect');
      else if (diff <= goodMs) finish('good');
      else finish(crisisSave ? 'saved' : 'miss');
    };

    const onKey = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        triggerHit();
      }
    };
    const onDown = (e) => {
      if (e.target.closest('.tools, #sheet, #bench')) return;
      triggerHit();
    };

    addEventListener('keydown', onKey);
    root.addEventListener('pointerdown', onDown);
    qs('#stage')?.addEventListener('pointerdown', onDown);

    const step = (now) => {
      if (settled) return;
      // 时间戳累加：暂停期间鼓点停走，120Hz/60Hz 窗口一致
      if (paused) last = 0;
      else {
        const dt = last ? Math.min(64, now - last) : 16;
        last = now;
        elapsed += dt;
      }
      const k = clamp(elapsed / durationMs, 0, 1);
      bead.style.left = `${k * 100}%`;
      if (!tick1 && k >= 0.26) { tick1 = true; sfx.wood?.(); }
      if (!tick2 && k >= 0.52) { tick2 = true; sfx.wood?.(); }
      if (k >= 1) {
        finish(crisisSave ? 'saved' : 'miss');
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  });
}
