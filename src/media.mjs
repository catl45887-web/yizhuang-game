// 视频层：开头与结尾各一段，必看，不给跳过；只留暂停与声音。
import {qs} from './util.mjs';

export const MEDIA = {
  openingVideo: 'assets/video/opening.mp4',
  ch1Intro: 'assets/video/ch1_intro.mp4',
  endingBest: 'assets/video/ending_best.mp4',
  endingNormal: 'assets/video/ending_normal.mp4',
  endingBad: 'assets/video/ending_accident.mp4',
  bridge: 'assets/video/bridge_15s.mp4',
  openingPoster: 'assets/video/opening-poster.webp',
  endingPoster: 'assets/video/ending-poster.webp',
};

const VW = 1280, VH = 720;

// 片头同步旁白（补齐 00:07-00:18 无声历史字幕）与缺失字幕（补齐 00:23-00:31 神秘客对白）
const OPENING_AUDIO_CUES = [
  {at: 6.3, src: 'assets/audio/opening/open_01.wav', rate: 1.22},
  {at: 10.5, src: 'assets/audio/opening/open_02.wav', rate: 1.18},
  {at: 14.1, src: 'assets/audio/opening/open_03.wav', rate: 1.25},
];
const OPENING_SUB_CUES = [
  {start: 0.2, end: 3.4, text: '要真的……能飞起来。'},
  {start: 23.0, end: 26.6, text: '掌柜不在？……那正好。'},
  {start: 27.0, end: 30.8, text: '这件活，别往外说。三天后，我来取。'},
];

export class Cinema {
  constructor() {
    this.root = qs('#cinema');
    this.video = qs('#cinema-video');
    this.poster = qs('#cinema-poster');
    this.sub = qs('#cinema-sub');
    this.err = qs('#cinema-err');
    this.btnPlay = qs('#cinema-play');
    this.btnMute = qs('#cinema-mute');
    this.btnSkip = qs('#cinema-skip');
    this.state = 'idle';
    this._isOpening = false;
    this._firedCues = new Set();
    this._cueAudios = OPENING_AUDIO_CUES.map((c) => {
      const a = new Audio(c.src);
      a.preload = 'auto';
      a.preservesPitch = true;
      a.playbackRate = c.rate;
      return {...c, audio: a};
    });
    this._activeCue = null;
    this._bind();
  }

  _bind() {
    this.video.addEventListener('loadeddata', () => {
      this.state = 'playing';
      this.poster.hidden = true;
      this.err.hidden = true;
    });
    this.video.addEventListener('playing', () => {
      this.state = 'playing';
      this.poster.hidden = true;
      this.btnPlay.textContent = '暂停';
      if (this._activeCue && this._activeCue.paused && !this._activeCue.ended) {
        this._activeCue.muted = this.video.muted;
        this._activeCue.play().catch(() => {});
      }
    });
    this.video.addEventListener('pause', () => {
      if (this.state === 'ended') return;
      this.state = 'paused';
      this.btnPlay.textContent = '继续';
      if (this._activeCue && !this._activeCue.paused) this._activeCue.pause();
    });
    this.video.addEventListener('timeupdate', () => {
      if (!this._isOpening || this.root.hidden) return;
      const t = this.video.currentTime;
      // 同步旁白触发
      for (let i = 0; i < this._cueAudios.length; i++) {
        const c = this._cueAudios[i];
        if (!this._firedCues.has(i) && t >= c.at && t < c.at + 1.5) {
          this._firedCues.add(i);
          if (this._activeCue && this._activeCue !== c.audio) {
            try { this._activeCue.pause(); this._activeCue.currentTime = 0; } catch {}
          }
          c.audio.currentTime = 0;
          c.audio.muted = this.video.muted;
          c.audio.volume = 0.96;
          c.audio.preservesPitch = true;
          c.audio.playbackRate = c.rate;
          this._activeCue = c.audio;
          c.audio.play().catch(() => {});
        }
      }
      // 同步缺失字幕显示
      if (this.sub) {
        const hit = OPENING_SUB_CUES.find((s) => t >= s.start && t <= s.end);
        if (hit) {
          if (this.sub.textContent !== hit.text) this.sub.textContent = hit.text;
          this.sub.hidden = false;
          this.sub.classList.add('on');
        } else {
          this.sub.classList.remove('on');
          this.sub.hidden = true;
        }
      }
    });
    this.video.addEventListener('ended', () => {
      this.state = 'ended';
      this._stopCues();
      this._settle?.();
    });
    this.video.addEventListener('error', () => {
      this.state = 'error';
      this.err.hidden = false;
      this.poster.hidden = false;
      this._fails = (this._fails ?? 0) + 1;
      // 三次都放不出来，留一句能往下走的出口，免得卡死
      if (this._fails >= 3 && !this.err.querySelector('.cine-skip')) {
        const b = document.createElement('button');
        b.className = 'btn line cine-skip';
        b.textContent = '看不成，先往下走';
        b.onclick = () => { this._settle?.(); };
        this.err.append(b);
      }
    });
    this.btnPlay.onclick = () => {
      if (this.state === 'paused') this.video.play();
      else if (this.state === 'playing') this.video.pause();
      else if (this.state === 'error') this.play(this._last?.src, this._last?.poster);
    };
    const replay = qs('#cinema-replay');
    if (replay) replay.onclick = () => this.play(this._last?.src, this._last?.poster);
    this.btnMute.onclick = () => {
      this.video.muted = !this.video.muted;
      if (this._activeCue) this._activeCue.muted = this.video.muted;
      this.btnMute.textContent = this.video.muted ? '声音' : '静音';
    };
    const doSkip = () => {
      if (this.root.hidden || !this._settle) return;
      this.state = 'ended';
      this._stopCues();
      this.video.pause();
      const done = this._settle;
      this._settle = null;
      done();
    };
    if (this.btnSkip) this.btnSkip.onclick = doSkip;
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !this.root.hidden) doSkip();
    });
  }

  _stopCues() {
    if (this._activeCue) {
      try { this._activeCue.pause(); this._activeCue.currentTime = 0; } catch {}
      this._activeCue = null;
    }
    this._firedCues.clear();
    if (this.sub) {
      this.sub.classList.remove('on');
      this.sub.hidden = true;
      this.sub.textContent = '';
    }
  }

  // 返回 Promise：视频放完（ended）才 resolve。
  play(src, poster) {
    this._stopCues();
    this._isOpening = typeof src === 'string' && src.includes('opening');
    this._last = {src, poster};
    this.root.hidden = false;
    this.err.hidden = true;
    this.poster.hidden = false;
    document.body.classList.add('cinema-on');
    if (poster) this.poster.style.backgroundImage = `url("${poster}")`;
    else this.poster.style.backgroundImage = '';
    this.video.muted = false;
    this.btnMute.textContent = '静音';
    this.video.src = src;
    this.video.load();
    const p = new Promise((resolve) => { this._settle = resolve; });
    this.video.play().catch(() => {
      // 自动播放被拦：等一次点击
      this.state = 'paused';
      this.btnPlay.textContent = '继续';
      this.poster.hidden = false;
    });
    return p;
  }

  hide() {
    this._stopCues();
    this._isOpening = false;
    this.video.pause();
    this.video.removeAttribute('src');
    this.root.hidden = true;
    document.body.classList.remove('cinema-on');
    this.state = 'idle';
  }

  // 抽一帧当 poster（离线构建时也可用）
  static capture(src) {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      v.src = src; v.muted = true; v.playsInline = true;
      v.onloadeddata = () => {
        v.currentTime = Math.min(2, (v.duration || 4) * .1);
      };
      v.onseeked = () => {
        const c = document.createElement('canvas');
        c.width = VW; c.height = VH;
        c.getContext('2d').drawImage(v, 0, 0, VW, VH);
        resolve(c.toDataURL('image/webp', .8));
      };
      v.onerror = () => resolve(null);
    });
  }
}
