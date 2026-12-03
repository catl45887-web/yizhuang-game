// 从成片里抽一帧做 poster（不依赖 ffmpeg）。
import {chromium} from 'playwright';
import fs from 'node:fs';

const EXE = 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe';
const jobs = [
  ['opening.webm', 'opening-poster.webp', 6],
  ['ending_best.webm', 'ending-poster.webp', 8],
];

const browser = await chromium.launch({executablePath: EXE});
const page = await browser.newPage();
await page.goto('http://127.0.0.1:8123/index.html');
await page.waitForTimeout(800);

for (const [src, out, t] of jobs) {
  const data = await page.evaluate(async ({src, t}) => {
    const v = document.createElement('video');
    v.src = './assets/video/' + src;
    v.muted = true;
    v.playsInline = true;
    await new Promise((res, rej) => {
      v.onloadeddata = res;
      v.onerror = rej;
      setTimeout(res, 8000);
    });
    v.currentTime = Math.min(t, (v.duration || t) * .4);
    await new Promise((res) => { v.onseeked = res; setTimeout(res, 4000); });
    const c = document.createElement('canvas');
    c.width = v.videoWidth || 1280;
    c.height = v.videoHeight || 720;
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', .82);
  }, {src, t});
  const b64 = data.split(',')[1];
  const buf = Buffer.from(b64, 'base64');
  fs.writeFileSync('assets/video/' + out, buf);
  console.log(out, (buf.length / 1024).toFixed(0) + ' KB');
}

await browser.close();
