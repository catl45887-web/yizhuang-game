// 顶栏与暂停：node tools/chrome.mjs
import {chromium} from 'playwright';
const EXE = 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe';
const OUT = 'tools/shots';
const URL = 'http://127.0.0.1:8123/index.html';

const browser = await chromium.launch({executablePath: EXE, args: ['--autoplay-policy=no-user-gesture-required']});
const page = await browser.newPage({viewport: {width: 1440, height: 900}});
const errors = [];
const notes = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
page.on('requestfailed', (r) => { if (!r.url().includes('favicon')) notes.push('[req] ' + r.url().split('/').pop()); });

const vis = (sel) => page.evaluate((s) => {
  const n = document.querySelector(s);
  if (!n || n.hidden) return false;
  const r = n.getBoundingClientRect();
  return r.width > 2 && r.height > 2 && getComputedStyle(n).opacity !== '0';
}, sel);
const sleep = (ms) => page.waitForTimeout(ms);
const dbg = async (tag) => console.log(tag, JSON.stringify(await page.evaluate(() => ({
  hud: document.querySelector('#hud').hidden,
  bench: !document.querySelector('#bench').hidden,
  sheet: document.querySelector('#sheet').firstElementChild?.className ?? null,
  ledger: !document.querySelector('#ledger').hidden,
}))));
const hash = () => page.evaluate(() => {
  const c = document.querySelector('#stage');
  const d = c.toDataURL('image/png');
  let h = 0;
  for (let i = 0; i < d.length; i += 7) h = (h * 31 + d.charCodeAt(i)) | 0;
  return h;
});
async function advance(target, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await vis(target)) { await sleep(600); return true; }
    if (await vis('.sheet-card .sheet-actions .btn.primary')) await page.click('.sheet-card .sheet-actions .btn.primary', {force: true}).catch(() => {});
    else if (await vis('#prompt')) await page.click('#prompt', {force: true}).catch(() => {});
    else if (await vis('#dialog')) await page.click('#dialog', {force: true}).catch(() => {});
    await sleep(240);
  }
  return false;
}

await page.goto(URL, {waitUntil: 'networkidle'});
await sleep(1500);
await page.click('#title-screen', {force: true});
await sleep(1500);
await page.evaluate(() => document.querySelector('#cinema-video')?.dispatchEvent(new Event('ended')));
await sleep(1600);
await page.click('.ledger-row', {force: true});
const atBench = await advance('#bench:not([hidden])');

// 1) 未暂停：画面在动
await dbg('@bench');
const a1 = await hash(); await sleep(1200); const a2 = await hash();
const chromeVis = {hud: await vis('#hud'), sound: await vis('#btn-sound'), back: await vis('#btn-back'), pause: await vis('#btn-pause')};

// 2) 暂停：画面冻结
await page.click('#btn-pause', {force: true});
await sleep(700);
const pausedOpen = await vis('.sheet-card.pause');
const b1 = await hash(); await sleep(1400); const b2 = await hash();
await dbg('@pause');
await page.screenshot({path: `${OUT}/c1-pause.png`});

// 3) 暂停里翻衣谱，合上后应回到暂停
await page.evaluate(() => [...document.querySelectorAll('.pause-actions .btn')].find(b => b.textContent.includes('衣谱'))?.click());
await sleep(700);
const archiveOpen = await vis('.sheet-card.archive');
await sleep(700);
await dbg('@archive');
await page.screenshot({path: `${OUT}/c2-pause-archive.png`});
await page.evaluate(() => [...document.querySelectorAll('.sheet-actions .btn')].find(b => b.textContent.includes('合上'))?.click());
await sleep(600);
const backToPause = await vis('.sheet-card.pause');

// 4) 声音（暂停面板里的按钮；顶栏此时可能不显示）
const soundBefore = await page.getAttribute('#btn-sound', 'aria-pressed');
await page.evaluate(() => [...document.querySelectorAll('.pause-actions .btn')].find(b => b.textContent.includes('声音'))?.click());
await sleep(500);
const soundAfter = await page.getAttribute('#btn-sound', 'aria-pressed');
const soundLabel = await page.evaluate(() => [...document.querySelectorAll('.pause-actions .btn')].find(b => b.textContent.includes('声音'))?.textContent);
await page.evaluate(() => [...document.querySelectorAll('.pause-actions .btn')].find(b => b.textContent.includes('声音'))?.click());
await sleep(400);

// 5) 继续：画面恢复
await page.evaluate(() => [...document.querySelectorAll('.pause-actions .btn')].find(b => b.textContent.trim() === '继续')?.click());
await sleep(700);
await dbg('@resume');
const c1 = await hash(); await sleep(1200); const c2 = await hash();
const resumed = await vis('#bench:not([hidden])') && !(await vis('.sheet-card'));

// 6) 返回键 → 暂停面板 → 回到账簿
const beforeBack = await page.evaluate(() => ({
  hudHidden: document.querySelector('#hud').hidden,
  sheet: !document.querySelector('#sheet').hidden,
  sheetKind: document.querySelector('#sheet').firstElementChild?.className ?? null,
  bench: !document.querySelector('#bench').hidden,
  backRect: document.querySelector('#btn-back').getBoundingClientRect().toJSON(),
}));
console.log('beforeBack', JSON.stringify(beforeBack));
await page.click('#btn-back', {force: true});
await sleep(600);
await page.screenshot({path: `${OUT}/c3-back.png`});
await page.evaluate(() => [...document.querySelectorAll('.pause-actions .btn')].find(b => b.textContent.includes('回到账簿'))?.click());
await sleep(1300);
const atLedger = await vis('#ledger:not([hidden])');
await page.screenshot({path: `${OUT}/c4-ledger-back.png`});

// 7) 再进一次，确认没被冻住
await page.click('.ledger-row', {force: true});
const again = await advance('#bench:not([hidden])');
await sleep(1000);
const d1 = await hash(); await sleep(1200); const d2 = await hash();

// 8) 衣谱按钮在游戏中不冻死
await page.click('#btn-archive', {force: true});
await sleep(700);
await page.evaluate(() => [...document.querySelectorAll('.sheet-actions .btn')].find(b => b.textContent.includes('合上'))?.click());
await sleep(700);
const e1 = await hash(); await sleep(1200); const e2 = await hash();

// 9) 存档续玩：重载页面后账簿应保留进度
await page.reload({waitUntil: 'networkidle'});
await sleep(1600);
await page.click('#title-screen', {force: true});
await sleep(1500);
await page.evaluate(() => document.querySelector('#cinema-video')?.dispatchEvent(new Event('ended')));
await sleep(1600);
const saved = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.ledger-row')].map(r => ({
    state: r.querySelector('.row-state')?.textContent,
    meta: r.querySelector('.row-meta')?.textContent ?? '',
  }));
  const store = localStorage.getItem('yizhuang-v6');
  return {rows, hasSave: !!store, keys: store ? Object.keys(JSON.parse(store)) : []};
});

console.log(JSON.stringify({
  atBench,
  chromeVis,
  movingBeforePause: a1 !== a2,
  pausedOpen,
  frozenWhilePaused: b1 === b2,
  archiveOpen,
  backToPause,
  sound: [soundBefore, soundAfter, soundLabel],
  resumed,
  movingAfterResume: c1 !== c2,
  atLedger,
  runsAgain: again && d1 !== d2,
  movingAfterArchive: e1 !== e2,
  saved,
}, null, 1));
console.log('\nERRORS:', errors.length ? '\n' + errors.join('\n') : 'none');
if (notes.length) console.log('NOTES:', '\n' + notes.join('\n'));
await browser.close();
process.exit(errors.length ? 1 : 0);
