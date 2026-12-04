// 视频层：播放母片，按视频的时间轴显示网页字幕。
import {qs} from './util';
import {CinemaCaptions} from './cinema-captions';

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

export class Cinema {
  constructor() {
    this.root = qs('#cinema');
    this.video = qs('#cinema-video');
    this.poster = qs('#cinema-poster');
    this.captions = new CinemaCaptions(
      this.video,
      {
        spoken: {panel: qs('#cinema-sub'), text: qs('#cinema-sub .cinema-caption-text')},
        editorial: {panel: qs('#cinema-editorial'), text: qs('#cinema-editorial .cinema-caption-text')},
      },
      qs('#cinema-captions'),
    );
    this.err = qs('#cinema-err');
    this.btnPlay = qs('#cinema-play');
    this.btnMute = qs('#cinema-mute');
    this.btnSkip = qs('#cinema-skip');
    this.playbackId = 0;
    this.state = 'idle';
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
    });
    this.video.addEventListener('pause', () => {
      if (this.state === 'ended') return;
      this.state = 'paused';
      this.btnPlay.textContent = '继续';
    });
    this.video.addEventListener('ended', () => this._finish());
    this.video.addEventListener('error', () => {
      this.state = 'error';
      this.captions.clear();
      this.err.hidden = false;
      this.poster.hidden = false;
      this._fails = (this._fails ?? 0) + 1;
      // 三次都放不出来，留一句能往下走的出口，免得卡死
      if (this._fails >= 3 && !this.err.querySelector('.cine-skip')) {
        const b = document.createElement('button');
        b.className = 'btn line cine-skip';
        b.textContent = '看不成，先往下走';
        b.onclick = () => this._finish();
        this.err.append(b);
      }
    });
    this.btnPlay.onclick = () => {
      if (this.state === 'paused') this.video.play();
      else if (this.state === 'playing') this.video.pause();
      else if (this.state === 'error' && this._last) this._startVideo(this._last.src, this._last.poster);
    };
    const replay = qs('#cinema-replay');
    if (replay) replay.onclick = () => {
      if (this._last) this._startVideo(this._last.src, this._last.poster);
    };
    this.btnMute.onclick = () => {
      this.video.muted = !this.video.muted;
      this.btnMute.textContent = this.video.muted ? '声音' : '静音';
    };
    const doSkip = () => {
      if (this.root.hidden || !this._settle) return;
      this._finish();
      this.video.pause();
    };
    if (this.btnSkip) this.btnSkip.onclick = doSkip;
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !this.root.hidden) doSkip();
    });
  }

  _finish() {
    this.state = 'ended';
    this.captions.clear();
    const done = this._settle;
    this._settle = null;
    done?.();
  }

  play(src, poster) {
    const p = new Promise((resolve) => { this._settle = resolve; });
    this._startVideo(src, poster);
    return p;
  }

  _startVideo(src, poster) {
    this.captions.setClip(src);
    this._last = {src, poster};
    const attempt = ++this.playbackId;
    this.state = 'loading';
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
    this.video.play().catch(() => {
      if (attempt !== this.playbackId || this.root.hidden || this.state === 'ended' || this.state === 'error') return;
      // 自动播放被拦：等一次点击
      this.state = 'paused';
      this.btnPlay.textContent = '继续';
      this.poster.hidden = false;
    });
  }

  hide() {
    this.captions.clear();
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
