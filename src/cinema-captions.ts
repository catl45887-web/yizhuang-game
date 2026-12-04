import rawTimelines from './cinema-timelines.json';
import './styles/cinema-captions.css';

const channels = ['spoken', 'editorial'] as const;
type CaptionChannel = typeof channels[number];
type Cue = readonly [startMs: number, endMs: number, text: string];
type Timeline = Readonly<Record<CaptionChannel, readonly Cue[]>>;
type Clip = Readonly<{src: string; timeline: Timeline}>;
type CaptionElements = Readonly<{panel: HTMLParagraphElement; text: HTMLSpanElement}>;

function readCues(entries: readonly (readonly (number | string)[])[]): Cue[] {
  return entries.flatMap(([start, end, text]): Cue[] => (
    typeof start === 'number' && typeof end === 'number' && typeof text === 'string'
      ? [[start, end, text]]
      : []
  ));
}

const timelines = new Map<string, Timeline>(Object.entries(rawTimelines).map(([key, timeline]) => [key, {
  spoken: readCues(timeline.spoken),
  editorial: readCues(timeline.editorial),
}]));

export class CinemaCaptions {
  private enabled = true;
  private clip: Clip | null = null;
  private frame: number | null = null;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly nodes: Record<CaptionChannel, CaptionElements>,
    private readonly toggle: HTMLButtonElement,
  ) {
    for (const event of ['loadeddata', 'timeupdate', 'seeking', 'seeked']) {
      video.addEventListener(event, () => this.sync());
    }
    video.addEventListener('playing', () => {
      this.sync();
      this.queueFrame();
    });
    video.addEventListener('pause', () => {
      this.cancelFrame();
      this.sync();
    });
    toggle.onclick = () => {
      this.enabled = !this.enabled;
      toggle.setAttribute('aria-pressed', String(this.enabled));
      toggle.textContent = this.enabled ? '字幕开' : '字幕关';
      this.sync();
      if (this.enabled) this.queueFrame();
      else this.cancelFrame();
    };
  }

  setClip(src: string): void {
    this.clear();
    const url = new URL(src, document.baseURI);
    const filename = url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
    const timeline = timelines.get(filename.replace(/\.mp4$/i, ''));
    if (!timeline) return;

    this.clip = {src: url.href, timeline};
    this.toggle.hidden = false;
  }

  clear(): void {
    this.cancelFrame();
    this.clip = null;
    this.toggle.hidden = true;
    this.sync();
  }

  private sync(): void {
    const clip = this.clip && this.enabled && this.video.currentSrc === this.clip.src
      && this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA ? this.clip : null;
    const timeMs = this.video.currentTime * 1000;

    // 按当前时间重新选字幕，拖回已播过的片段也能恢复对应文字。
    for (const channel of channels) {
      const cue = clip?.timeline[channel].find(([start, end]) => start <= timeMs && timeMs < end);
      const text = cue?.[2] ?? '';
      const {panel, text: label} = this.nodes[channel];
      if (label.textContent !== text) label.textContent = text;
      if (panel.hidden !== !text) panel.hidden = !text;
    }
  }

  private queueFrame(): void {
    if (!this.clip || !this.enabled || this.frame !== null || this.video.paused || this.video.ended
      || !this.video.requestVideoFrameCallback) return;

    this.frame = this.video.requestVideoFrameCallback(() => {
      this.frame = null;
      this.sync();
      this.queueFrame();
    });
  }

  private cancelFrame(): void {
    if (this.frame !== null) this.video.cancelVideoFrameCallback(this.frame);
    this.frame = null;
  }
}
