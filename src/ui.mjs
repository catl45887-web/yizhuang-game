// 常驻 HUD：章节、进度、工具、电影感戏文对话条（支持角色署名、逐字墨迹淡入、配音与戏文回看）。
import {qs, wait} from './util.mjs';
import {playVoice, stopVoice, setDialogueDuck, sfx} from './audio.mjs';

const SPEAKER_META = {
  '阿喜': {role: '西草市衣庄 · 伙计', seal: '伙', tone: 'axi'},
  '周师傅': {role: '广和楼 · 老生', seal: '生', tone: 'zhou'},
  '来客': {role: '匿名戏班 · 助手', seal: '客', tone: 'envoy'},
  '天女': {role: '《天女散花》· 旦角', seal: '旦', tone: 'tiannv'},
  '掌柜': {role: '西草市衣庄 · 掌柜', seal: '庄', tone: 'host'},
};

export class Hud {
  constructor() {
    this.root = qs('#hud');
    this.task = qs('#chapter-task');
    this.steps = qs('#steps');
    this.dialog = qs('#dialog');
    this.seal = qs('#dialog-seal');
    this.who = qs('#dialog-who');
    this.role = qs('#dialog-role');
    this.whoWrap = this.dialog.querySelector('.dialog-head');
    this.text = qs('#dialog-text');
    this.next = qs('#dialog-next');
    this.live = qs('#live');
    this.logBtn = qs('#dialog-log-btn');
    this.logEl = qs('#dialog-log');
    this.logList = qs('#dialog-log-list');
    this.logClose = qs('#dialog-log-close');
    this.history = [];
    this.lastSpeaker = null;
    this.skip = false;

    this.next.onclick = (e) => {
      e.stopPropagation();
      if (!this.isLogOpen()) this.skip = true;
    };
    this.dialog.addEventListener('click', (e) => {
      if (e.target.closest('#dialog-log-btn')) return;
      if (!this.isLogOpen()) this.skip = true;
    });
    if (this.logBtn) {
      this.logBtn.onclick = (e) => {
        e.stopPropagation();
        this.openLog();
      };
    }
    if (this.logClose) {
      this.logClose.onclick = (e) => {
        e.stopPropagation();
        this.closeLog();
      };
    }
    if (this.logEl) {
      this.logEl.addEventListener('click', (e) => {
        if (e.target === this.logEl) this.closeLog();
      });
    }

    addEventListener('keydown', (e) => {
      if (this.isLogOpen()) {
        if (e.code === 'Escape') {
          e.preventDefault();
          this.closeLog();
        }
        return;
      }
      if (!this.dialog.hidden && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        this.skip = true;
      }
    });
  }

  show(on = true) {
    this.root.hidden = !on;
    if (!on) {
      this.root.classList.remove('in-dialog');
      this.closeLog();
    }
  }

  isLogOpen() {
    return !!(this.logEl && !this.logEl.hidden);
  }

  openLog() {
    if (!this.logEl || !this.logList) return;
    this.logList.innerHTML = '';
    if (!this.history.length) {
      const li = document.createElement('li');
      li.className = 'dlog-empty';
      li.textContent = '尚未开言。';
      this.logList.appendChild(li);
    } else {
      for (const item of this.history) {
        const li = document.createElement('li');
        li.className = 'dlog-item' + (item.tone ? ' tone-' + item.tone : '');
        const head = document.createElement('div');
        head.className = 'dlog-who';
        head.textContent = item.who || '旁白';
        if (item.role) {
          const span = document.createElement('span');
          span.textContent = item.role;
          head.appendChild(span);
        }
        const p = document.createElement('p');
        p.textContent = item.text;
        li.append(head, p);
        this.logList.appendChild(li);
      }
    }
    this.logEl.hidden = false;
    requestAnimationFrame(() => {
      this.logEl.classList.add('on');
      this.logList.scrollTop = this.logList.scrollHeight;
    });
  }

  closeLog() {
    if (!this.logEl) return;
    this.logEl.classList.remove('on');
    this.logEl.hidden = true;
  }

  // 对话：电影暗幕 + 逐字墨迹淡入，点一下或按空格继续；支持配音（voiceId 或按台词匹配）。
  async say(who, text, opts = {}) {
    stopVoice();
    const wasHidden = this.dialog.hidden;
    const meta = who ? (SPEAKER_META[who] ?? {role: '', tone: 'default'}) : {role: '', tone: 'narrator'};
    const speakerChanged = who !== this.lastSpeaker;
    this.lastSpeaker = who ?? null;

    this.dialog.hidden = false;
    this.dialog.dataset.tone = meta.tone;
    if (wasHidden) void this.dialog.offsetWidth;
    this.dialog.classList.add('on');
    this.root.classList.add('in-dialog');

    this.who.textContent = who ?? '';
    this.who.hidden = !who;
    if (this.seal) {
      this.seal.textContent = meta.seal || (who ? who[0] : '');
      this.seal.hidden = !who;
    }
    if (this.role) {
      this.role.textContent = meta.role;
      this.role.hidden = !meta.role;
    }
    if (this.whoWrap) {
      this.whoWrap.hidden = !who;
      if (speakerChanged && who) {
        this.whoWrap.classList.remove('enter');
        void this.whoWrap.offsetWidth;
        this.whoWrap.classList.add('enter');
      }
    }
    this.dialog.classList.toggle('has-who', !!who);
    this.live.textContent = text;
    this.text.innerHTML = '';
    this.next.hidden = true;
    this.next.classList.remove('ready');
    this.skip = false;

    this.history.push({who: who || '', role: meta.role, tone: meta.tone, text});
    if (this.history.length > 40) this.history.shift();

    const voiceAudio = playVoice(opts.voice ?? null, {who, text});
    setDialogueDuck(true);
    const chars = [...text];
    if (voiceAudio) {
      // 有配音：字幕逐字严格跟随语音真实播放进度（音画同步）
      let shown = 0;
      const t0 = performance.now();
      await new Promise((res) => {
        const step = () => {
          if (this.skip || this.dialog.hidden) { res(); return; }
          let ratio = 0;
          if (voiceAudio.ended) {
            ratio = 1;
          } else if (voiceAudio.duration && !Number.isNaN(voiceAudio.duration) && voiceAudio.duration > 0.2) {
            ratio = Math.min(1, voiceAudio.currentTime / (voiceAudio.duration * 0.93));
          } else {
            ratio = Math.min(0.95, (performance.now() - t0) / Math.max(900, chars.length * 140));
          }
          const target = Math.min(chars.length, Math.max(shown, Math.ceil(ratio * chars.length)));
          while (shown < target) {
            const span = document.createElement('span');
            span.className = 'dlg-ch';
            span.textContent = chars[shown++];
            this.text.appendChild(span);
          }
          if (shown >= chars.length || voiceAudio.ended) { res(); return; }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    } else {
      const speed = opts.speed ?? 24;
      for (let i = 0; i < chars.length; i++) {
        if (this.skip) {
          this.text.textContent = text;
          break;
        }
        const span = document.createElement('span');
        span.className = 'dlg-ch';
        span.textContent = chars[i];
        this.text.appendChild(span);
        if (i % 6 === 0 && !/[，。！？、；：“”‘’…—\s]/.test(chars[i])) {
          sfx.voiceBlip?.();
        }
        if (i % 2 === 0) await wait(speed);
      }
    }
    this.text.textContent = text;
    this.next.hidden = false;
    requestAnimationFrame(() => this.next.classList.add('ready'));

    await new Promise((res) => {
      const start = performance.now();
      const tick = () => {
        if (this.dialog.hidden) { this.skip = false; res(); return; }
        if (this.skip && !this.isLogOpen()) { this.skip = false; res(); return; }
        if (!this.isLogOpen() && performance.now() - start > (opts.max ?? 60000)) { res(); return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    stopVoice();
    this.skip = false;
  }

  hush() {
    stopVoice();
    setDialogueDuck(false);
    this.lastSpeaker = null;
    this.dialog.classList.remove('on');
    this.root.classList.remove('in-dialog');
    this.closeLog();
    this.dialog.hidden = true;
  }

  // 关键节点态度抉择（宣纸暗金抉择签，支持 1/2 快捷键与点击）
  choose(promptText, options) {
    return new Promise((resolve) => {
      let host = qs('#choice-layer');
      if (!host) {
        host = document.createElement('div');
        host.id = 'choice-layer';
        this.root.appendChild(host);
      }
      host.innerHTML = '';
      host.hidden = false;
      const box = document.createElement('div');
      box.className = 'choice-box';
      const p = document.createElement('p');
      p.className = 'choice-prompt';
      p.textContent = promptText;
      box.appendChild(p);
      const list = document.createElement('div');
      list.className = 'choice-list';

      let done = false;
      const pick = (opt) => {
        if (done) return;
        done = true;
        removeEventListener('keydown', onKey);
        sfx.pluck?.(false);
        host.classList.remove('on');
        setTimeout(() => {
          host.hidden = true;
          host.innerHTML = '';
          resolve(opt);
        }, 200);
      };

      options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice-btn';
        btn.innerHTML = `<span class="cb-idx">${i + 1}</span><div class="cb-body"><b>${opt.label}</b></div>`;
        btn.onclick = () => pick(opt);
        list.appendChild(btn);
      });
      box.appendChild(list);
      host.appendChild(box);
      requestAnimationFrame(() => host.classList.add('on'));

      const onKey = (e) => {
        if (e.key === '1' && options[0]) { e.preventDefault(); pick(options[0]); }
        else if (e.key === '2' && options[1]) { e.preventDefault(); pick(options[1]); }
      };
      addEventListener('keydown', onKey);
    });
  }
}

// 全局猫眼丝绒流光（Cat-Eye Velvet Sheen）：鼠标滑过任意统一按钮/牌匾时，实时驱动表面珠光与边缘流光。
const CATEYE_SEL = '.title-cta, #prompt, .order-cta, .choice-btn, .btn.primary, .btn.line, .dlog-close, .ib-go, .mkt-card';
let lastCatEyeEl = null;

document.addEventListener('pointermove', (e) => {
  const el = e.target?.closest?.(CATEYE_SEL) ?? null;
  if (lastCatEyeEl && lastCatEyeEl !== el) {
    lastCatEyeEl.classList.remove('cateye-on');
  }
  lastCatEyeEl = el;
  if (!el || el.disabled) return;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return;
  const rx = (e.clientX - r.left) / r.width;
  const ry = (e.clientY - r.top) / r.height;
  el.style.setProperty('--mx', (rx * 100).toFixed(2) + '%');
  el.style.setProperty('--my', (ry * 100).toFixed(2) + '%');
  el.style.setProperty('--ang', (104 + (rx - 0.5) * 34).toFixed(1) + 'deg');
  el.classList.add('cateye-on');
}, {passive: true});

document.addEventListener('pointerleave', () => {
  if (lastCatEyeEl) {
    lastCatEyeEl.classList.remove('cateye-on');
    lastCatEyeEl = null;
  }
});
