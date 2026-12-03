// 全流程回归：截图 + 控制台错误。用法 node tools/flow.mjs
import {chromium} from 'playwright';
import fs from 'node:fs';

const EXE = 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe';
const OUT = 'tools/shots';
fs.mkdirSync(OUT, {recursive: true});

const browser = await chromium.launch({
  executablePath: EXE,
  args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'],
});
const page = await browser.newPage({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1});
const errors = [];
const notes = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
page.on('requestfailed', (r) => {
  const u = r.url();
  if (u.includes('favicon')) return;
  // 测试里用 dispatchEvent('ended') 强推视频，播放器随之中断 range 请求，属预期
  if (u.includes('/video/')) { notes.push('[req·预期中断] ' + u.split('/').pop()); return; }
  errors.push('[req] ' + u);
});

const shot = async (n) => { await page.screenshot({path: `${OUT}/${n}.png`}); console.log('· shot', n); };
const sleep = (ms) => page.waitForTimeout(ms);
const gone = async (sel) => (await page.$(sel)) === null;
const vis = async (sel) => {
  const el = await page.$(sel);
  if (!el) return false;
  return page.evaluate((s) => {
    const n = document.querySelector(s);
    if (!n || n.hidden) return false;
    const r = n.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && getComputedStyle(n).opacity !== '0';
  }, sel);
};

// 把对话点过去，直到出现 target
async function talkUntil(target, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await vis(target)) return true;
    if (await vis('#prompt')) {
      await clickSel('#prompt').catch(() => {});
      await sleep(320);
      continue;
    }
    if (await vis('#dialog')) {
      await page.click('#dialog', {force: true, timeout: 1200}).catch(() => {});
      await sleep(260);
      continue;
    }
    await sleep(350);
  }
  return false;
}

async function clickSel(sel) {
  const el = await page.$(sel);
  if (!el) throw new Error('missing ' + sel);
  await el.click({force: true});
}

async function pick(slot, id) {
  await clickSel(`.hot[data-slot="${slot}"]`);
  await sleep(320);
  await clickSel(`.pick[data-slot="${slot}"][data-pick="${id}"]`);
  await sleep(280);
}

await page.goto('http://127.0.0.1:8123/index.html', {waitUntil: 'load'});
await sleep(2400);
await shot('01-title');

// 标题 → 开头片
await page.mouse.click(720, 450);
await sleep(1200);
await shot('02-opening');
// 自动化里跳过：直接触发 ended（脚本外仍必须看完）
// MediaRecorder 产出的 webm duration 常为 Infinity，seek 不可用，直接触发 ended
await page.evaluate(() => document.querySelector('#cinema-video').dispatchEvent(new Event('ended')));
await sleep(1800);
if (!(await vis('#ledger'))) throw new Error('ledger 没有出现');
await shot('03-ledger-ch1-new');

// 第一章
await clickSel('#ledger-rows .ledger-row');
await sleep(900);
await shot('04-ch1-enter');
if (!(await talkUntil('.sheet-card.order'))) throw new Error('急帖没有出现');
await shot('05-order-sheet');
await clickSel('.sheet-actions .btn.primary');
await sleep(900);
if (!(await vis('#bench'))) throw new Error('工作台没有出现');
await shot('06-bench');
await clickSel('.hot[data-slot="fabric"]');
await sleep(400);
await shot('07-bench-tray');
await clickSel('.pick[data-slot="fabric"][data-pick="twill"]');
await sleep(300);

// 换成一套能过门的：绫、侧褶、中翅、腰系、点绣
await pick('cut', 'pleat');
await pick('wings', 'mid');
await pick('fasten', 'waist');
await pick('stitch', 'cloud');
await shot('08-bench-configured');

await clickSel('#bench-primary');
await sleep(2200);
await shot('09-ch1-tests');
await talkUntil('.sheet-card.result', 60);
await sleep(600);
if (!(await vis('.sheet-card.result'))) {
  await shot('FAIL-ch1');
  console.log(JSON.stringify(await page.evaluate(() => ({
    bench: !document.querySelector('#bench').hidden,
    dialog: document.querySelector('#dialog').hidden ? null : document.querySelector('#dialog-text').textContent,
    prompt: !document.querySelector('#prompt').hidden,
    caption: document.querySelector('#caption').textContent,
    steps: [...document.querySelectorAll('#steps li')].map(l => l.className).join('|'),
    scene: window.__stage?.sceneName,
    actors: [...(window.__stage?.actors.keys() ?? [])],
    sheet: document.querySelector('#sheet').hidden ? null : document.querySelector('#sheet .sheet-card')?.className,
  }))));
  throw new Error('第一章没有结算');
}
await shot('10-ch1-result');
await clickSel('.sheet-actions .btn.primary');
await sleep(1200);
await shot('11-ledger-ch1-done');

// 第二章
await clickSel('#ledger-rows .ledger-row:nth-child(2)');
await sleep(1200);
await shot('12-ch2-enter');
if (!(await talkUntil('.sheet-card.order'))) throw new Error('第二章急帖没有出现');
await clickSel('.sheet-actions .btn.primary');
await sleep(900);
if (!(await vis('#bench'))) throw new Error('第二章工作台没有出现');
await shot('13-bench2');
await pick('silk', 'two');
await pick('tie', 'wrist');
await pick('weight', 'mid');
await shot('14-bench2-configured');
await clickSel('#bench-primary');
await sleep(1600);
if (!(await vis('#silk-layer'))) throw new Error('势点没有出现');
await shot('15-silk-start');

// 拖一条路：从轴心向左下拖到接近台口
const box = await page.evaluate(() => {
  const c = document.querySelector('#silk-canvas').getBoundingClientRect();
  return {x: c.left, y: c.top, w: c.width, h: c.height};
});
const ax = box.x + box.w * .586, ay = box.y + box.h * .614;
const R = Math.min(box.w, box.h) * .40;
await page.mouse.move(ax, ay);
await page.mouse.down();
for (let i = 0; i <= 20; i++) {
  const a = -2.42 + (i / 20) * (2.34 + 2.42);
  await page.mouse.move(ax + Math.cos(a) * R, ay + Math.sin(a) * R * .46);
  await sleep(30);
}
await shot('16-silk-path');
await page.mouse.up();
await sleep(700);
await shot('17-silk-verdict');
await clickSel('.words-actions .btn.primary');
await sleep(900);
if (await vis('#prompt')) await clickSel('#prompt');
await sleep(9000);
await shot('18-ch2-show');
await talkUntil('.sheet-card.result', 80);
await sleep(500);
await shot('19-ch2-result');
await clickSel('.sheet-actions .btn.primary');
await sleep(1500);
await shot('20-ending-video');
await page.evaluate(() => document.querySelector('#cinema-video').dispatchEvent(new Event('ended')));
await sleep(2200);
await shot('21-newspaper');
await clickSel('.news-photo .veil');
await sleep(1200);
await shot('22-newspaper-revealed');
await clickSel('.news-tools .btn:not(.ghost)');
await sleep(1200);
await shot('23-dashboard');

console.log('\nERRORS:', errors.length ? '\n' + errors.join('\n') : 'none');
if (notes.length) console.log('NOTES:', '\n' + notes.join('\n'));
await browser.close();
process.exit(errors.length ? 1 : 0);
