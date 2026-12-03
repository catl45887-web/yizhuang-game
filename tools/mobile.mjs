// 移动端检查：node tools/mobile.mjs  （横屏 844×390 + 竖屏 390×844 转向提示）
import {chromium} from 'playwright';
const EXE = 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe';
const OUT = 'tools/shots';
const URL = 'http://127.0.0.1:8123/index.html';

const browser = await chromium.launch({executablePath: EXE, args: ['--autoplay-policy=no-user-gesture-required']});
const errors = [];
const notes = [];

const vis = (page, sel) => page.evaluate((s) => {
  const n = document.querySelector(s);
  if (!n || n.hidden) return false;
  const r = n.getBoundingClientRect();
  return r.width > 2 && r.height > 2 && getComputedStyle(n).opacity !== '0';
}, sel);

async function advance(page, target, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await vis(page, target)) {
      // 案上热区是等底图加载后才挂的，多等一拍
      await page.waitForTimeout(700);
      return true;
    }
    if (await vis(page, '.sheet-card .sheet-actions .btn.primary')) await page.click('.sheet-card .sheet-actions .btn.primary', {force: true}).catch(() => {});
    else if (await vis(page, '#prompt')) await page.click('#prompt', {force: true}).catch(() => {});
    else if (await vis(page, '#dialog')) await page.click('#dialog', {force: true}).catch(() => {});
    await page.waitForTimeout(260);
  }
  return false;
}

// ---------------------------------------------------------------- 横屏
{
  const page = await browser.newPage({viewport: {width: 844, height: 390}, deviceScaleFactor: 2, isMobile: true, hasTouch: true});
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[landscape·console] ' + m.text()); });
  page.on('pageerror', (e) => errors.push('[landscape·pageerror] ' + e.message));
  page.on('requestfailed', (r) => { if (!r.url().includes('favicon')) notes.push('[landscape·req] ' + r.url().split('/').pop()); });

  await page.goto(URL, {waitUntil: 'networkidle'});
  await page.waitForTimeout(1800);
  await page.screenshot({path: `${OUT}/m1-title.png`});

  const title = await page.evaluate(() => {
    const h = document.querySelector('#title-screen h1').getBoundingClientRect();
    const s = document.querySelector('.title-when').getBoundingClientRect();
    return {h1: [h.x | 0, h.y | 0, h.width | 0, h.height | 0], sub: [s.y | 0, s.height | 0], vw: innerWidth, vh: innerHeight};
  });

  await page.click('#title-screen', {force: true});
  await page.waitForTimeout(1400);
  await page.evaluate(() => document.querySelector('#cinema-video')?.dispatchEvent(new Event('ended')));
  await page.waitForTimeout(1600);
  await page.screenshot({path: `${OUT}/m2-ledger.png`});

  const ledger = await page.evaluate(() => {
    const p = document.querySelector('.ledger-paper').getBoundingClientRect();
    const rows = [...document.querySelectorAll('.ledger-row')].map(r => { const b = r.getBoundingClientRect(); return [b.y | 0, b.height | 0]; });
    return {paper: [p.y | 0, p.height | 0], rows, vh: innerHeight};
  });

  await page.click('.ledger-row', {force: true});
  await advance(page, '#bench:not([hidden])');
  await page.screenshot({path: `${OUT}/m3-bench.png`});

  const bench = await page.evaluate(() => {
    const fit = document.querySelector('.bench-fit').getBoundingClientRect();
    const hots = [...document.querySelectorAll('#bench-hot .hot')].map(h => { const b = h.getBoundingClientRect(); return [b.x | 0, b.y | 0, b.width | 0, b.height | 0]; });
    const btn = document.querySelector('#bench-primary').getBoundingClientRect();
    const out = hots.filter(h => h[0] < 0 || h[1] < 0 || h[0] + h[2] > innerWidth || h[1] + h[3] > innerHeight);
    return {fit: [fit.x | 0, fit.y | 0, fit.width | 0, fit.height | 0], hots: hots.length, hotsOut: out.length, btn: [btn.x | 0, btn.y | 0, btn.height | 0], vw: innerWidth, vh: innerHeight};
  });

  await page.click('#bench-hot .hot', {force: true});
  await page.waitForTimeout(500);
  await page.screenshot({path: `${OUT}/m4-tray.png`});
  const tray = await page.evaluate(() => {
    const t = document.querySelector('#bench-tray');
    const b = t.getBoundingClientRect();
    return {hidden: t.hidden, picks: document.querySelectorAll('#bench-tray .pick').length, box: [b.x | 0, b.y | 0, b.width | 0, b.height | 0], vh: innerHeight};
  });

  await page.click('#btn-pause', {force: true});
  await page.waitForTimeout(600);
  await page.screenshot({path: `${OUT}/m5-pause.png`});
  const paused = await page.evaluate(() => {
    const c = document.querySelector('.sheet-card.pause');
    const b = c?.getBoundingClientRect();
    return {open: !!c, box: b && [b.y | 0, b.height | 0], vh: innerHeight};
  });

  console.log('landscape', JSON.stringify({title, ledger, bench, tray, paused}));
  await page.close();
}

// ---------------------------------------------------------------- 竖屏
{
  const page = await browser.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, isMobile: true, hasTouch: true});
  page.on('pageerror', (e) => errors.push('[portrait·pageerror] ' + e.message));
  await page.goto(URL, {waitUntil: 'networkidle'});
  await page.waitForTimeout(1600);
  await page.screenshot({path: `${OUT}/m6-portrait.png`});
  const hint = await page.evaluate(() => ({
    rotate: getComputedStyle(document.querySelector('#rotate')).display,
    flat: document.body.classList.contains('flat'),
  }));
  await page.click('#rotate-ok', {force: true});
  await page.waitForTimeout(400);
  await page.screenshot({path: `${OUT}/m7-portrait-flat.png`});
  const after = await page.evaluate(() => ({rotate: getComputedStyle(document.querySelector('#rotate')).display, flat: document.body.classList.contains('flat')}));
  console.log('portrait', JSON.stringify({hint, after}));
  await page.close();
}

console.log('\nERRORS:', errors.length ? '\n' + errors.join('\n') : 'none');
if (notes.length) console.log('NOTES:', '\n' + notes.join('\n'));
await browser.close();
process.exit(errors.length ? 1 : 0);
