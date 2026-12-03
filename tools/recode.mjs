// 用 Chromium 把原片重录成低码率 webm：本机没有 ffmpeg，这是唯一可行的压缩路径。
// 用法：node tools/recode.mjs opening.mp4
import {chromium} from 'playwright';
import fs from 'node:fs';

const name = process.argv[2] ?? 'opening.mp4';
const src = `http://127.0.0.1:8124/${name}`;
const stem = name.replace(/\.mp4$/, '');
const out = `D:/yizhuang/game/assets/video/${stem}.webm`;
fs.mkdirSync('D:/yizhuang/game/assets/video', {recursive: true});

const browser = await chromium.launch({
  executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe',
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({acceptDownloads: true, viewport: {width: 1280, height: 720}});
const page = await ctx.newPage();
page.on('console', m => console.log('[page]', m.text()));
await page.goto('http://127.0.0.1:8124/', {waitUntil: 'domcontentloaded'});

const info = await page.evaluate(async ({src}) => {
  const v = document.createElement('video');
  v.src = src; v.crossOrigin = 'anonymous'; v.playsInline = true;
  v.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;background:#000';
  document.body.appendChild(v);
  await new Promise((res, rej) => {
    v.onloadedmetadata = res;
    v.onerror = () => rej(new Error('load error ' + v.error?.code));
  });
  // 画布只用来保持帧率输出，画面直接用原片流
  const stream = v.captureStream(24);
  const track = stream.getVideoTracks()[0];
  const st = track.getSettings();
  const rec = new MediaRecorder(stream, {
    mimeType: 'video/webm;codecs=vp9,opus',
    videoBitsPerSecond: 700000,
    audioBitsPerSecond: 64000,
  });
  window.__chunks = [];
  rec.ondataavailable = e => { if (e.data.size) window.__chunks.push(e.data); };
  window.__rec = rec;
  rec.start(1000);
  await v.play();
  window.__video = v;
  return {dur: v.duration, w: st.width, h: st.height, tracks: stream.getTracks().map(t => t.kind)};
}, {src});
console.log('source', info);

// 等播完
await page.waitForFunction(() => {
  const v = window.__video;
  return v && (v.ended || (v.duration && v.currentTime >= v.duration - 0.15));
}, null, {timeout: (info.dur + 30) * 1000});

const blobUrl = await page.evaluate(async () => {
  window.__rec.stop();
  await new Promise(r => { window.__rec.onstop = r; });
  const blob = new Blob(window.__chunks, {type: 'video/webm'});
  window.__size = blob.size;
  return URL.createObjectURL(blob);
});

const dl = page.waitForEvent('download');
await page.evaluate((u) => {
  const a = document.createElement('a');
  a.href = u; a.download = 'out.webm';
  document.body.appendChild(a); a.click();
}, blobUrl);
const download = await dl;
await download.saveAs(out);
const size = fs.statSync(out).size;
console.log(`${stem}: ${(size / 1048576).toFixed(2)} MB  (${info.dur.toFixed(1)}s, ${info.w}x${info.h})`);
await browser.close();
