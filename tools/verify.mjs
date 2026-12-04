// 运行时验收：无头 Chromium 走真实流程，抓控制台报错与截图。
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {homedir} from 'node:os';

const EXE = resolve(homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const URL = process.env.URL ?? 'http://localhost:5173/';
const OUT = resolve(process.env.OUT_DIR ?? 'tools/shots');
mkdirSync(OUT, {recursive: true});

const errors = [];
const browser = await chromium.launch({
  executablePath: EXE,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({viewport: {width: 1280, height: 800}});
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('requestfailed', r => {
  const t = r.failure()?.errorText ?? '';
  if (t.includes('ERR_ABORTED')) return; // 跳过视频时主动中断加载，属预期
  errors.push('reqfail: ' + r.url() + ' ' + t);
});

const shot = n => page.screenshot({path: resolve(OUT, n + '.png')});
const clickIfVisible = async (sel) => {
  const loc = page.locator(sel).first();
  if (await loc.isVisible().catch(() => false)) { await loc.click(); return true; }
  return false;
};
const enterChapterOne = async () => {
  const start = page.getByRole('button', {name: '入庄 · 启幕', exact: true});
  await start.waitFor();
  assert.equal(await page.locator('#title-restart').isHidden(), true);
  await start.click();
  await page.locator('#cinema-skip').click();
  await page.waitForSelector('#hud:not([hidden]) #dialog:not([hidden])', {timeout: 20000});
  assert.equal(await page.locator('#chapter-task').textContent(), '第一章 · 一单急帖');
  assert.equal(await page.locator('#ledger').isHidden(), true);
};
const advanceDialog = async (max = 120) => {
  for (let i = 0; i < max; i++) {
    if (await page.locator('#bench:not([hidden])').isVisible().catch(() => false)) return 'bench';
    const inspectGo = page.locator('#inspect-layer:not([hidden]) .ib-go').first();
    if (await inspectGo.isVisible().catch(() => false)) { await inspectGo.click(); await page.waitForTimeout(300); continue; }
    const sheetBtn = page.locator('#sheet:not([hidden]) .btn.primary').first();
    if (await sheetBtn.isVisible().catch(() => false)) { await sheetBtn.click(); await page.waitForTimeout(250); continue; }
    const choiceBtn = page.locator('#choice-layer:not([hidden]) .choice-list button').first();
    if (await choiceBtn.isVisible().catch(() => false)) { await choiceBtn.click(); await page.waitForTimeout(250); continue; }
    const next = page.locator('#dialog-next');
    if (await next.isVisible().catch(() => false)) { await next.click(); await page.waitForTimeout(150); continue; }
    if (await page.locator('#dialog:not([hidden])').isVisible().catch(() => false)) {
      await page.locator('#dialog-text').click(); await page.waitForTimeout(120); continue;
    }
    await page.waitForTimeout(250);
  }
  await shot('debug-state');
  console.log('overlays:', await page.evaluate(() => [...document.querySelectorAll('#sheet,#dialog,#bench,#cinema,#ledger')].map(e => e.id + (e.hidden ? ':hidden' : ':shown')).join(' ')));
  return 'timeout';
};

await page.goto(URL, {waitUntil: 'load'});
await page.waitForSelector('#title-screen', {state: 'visible', timeout: 20000});
await page.waitForTimeout(1200);
await shot('01-title');

await enterChapterOne();
await shot('02-chapter-one');
const reached = await advanceDialog();
console.log('after ch1 opening:', reached);
await page.waitForSelector('#bench:not([hidden])', {timeout: 20000});
await page.waitForTimeout(1500);
await shot('03-bench3d');

const gl = await page.evaluate(() => {
  const c = document.querySelector('#garment canvas');
  if (!c) return {canvas: false};
  const g = c.getContext('webgl2') || c.getContext('webgl');
  return {canvas: true, w: c.width, h: c.height, ctx: !!g};
});
console.log('3d canvas:', JSON.stringify(gl));
const railCount = await page.locator('#bench3d-rail button, #bench3d-rail input').count();
console.log('rail controls:', railCount);

// 滑杆即改即见
await page.locator('#bench3d-rail input[aria-label="视距"]').fill('5.4');
await page.waitForTimeout(500);
await shot('04-bench3d-zoom');
await page.locator('#bench3d-rail button', {hasText: '上身试穿'}).click();
await page.waitForTimeout(700);
await shot('05-bench3d-tryon');

// 换料联动
await page.locator('.hot[data-slot="fabric"]').click();
await page.waitForTimeout(300);
await page.locator('#bench-tray .pick').nth(1).click();
await page.waitForTimeout(700);
await shot('06-bench3d-fabric');
console.log('summary:', await page.locator('#bench-summary').textContent());

// 360px 边界
await page.setViewportSize({width: 360, height: 740});
await page.waitForTimeout(800);
await clickIfVisible('#rotate-ok');
await page.waitForTimeout(500);
const overflow = await page.evaluate(() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth}));
console.log('360 overflow:', JSON.stringify(overflow));
await shot('07-mobile-bench');

// 回桌面：换染色与翅长 → 定稿 → 试身 → 登台，验收「衣式上身」
await page.setViewportSize({width: 1280, height: 800});
await page.waitForTimeout(600);
const pickSlot = async (slot, idx) => {
  const tray = page.locator('#bench-tray');
  const hot = page.locator(`.hot[data-slot="${slot}"]`);
  for (let attempt = 0; attempt < 3; attempt++) {
    const open = await tray.isVisible().catch(() => false);
    const cur = open ? await tray.getAttribute('data-slot') : null;
    if (open && cur === slot) break;
    await hot.click();
    await page.waitForTimeout(500);
  }
  await page.locator('#bench-tray .pick').nth(idx).click();
  await page.waitForTimeout(250);
};
await pickSlot('dye', 1);
await pickSlot('wings', 2);
await shot('08-bench-costume');
console.log('costume summary:', await page.locator('#bench-summary').textContent());
await page.locator('#bench-primary').click();
await page.waitForTimeout(1600);
await shot('09-tests-rig');
console.log('rig diag:', JSON.stringify(await page.evaluate(() => {
  const a = window.__stage.get('song');
  if (!a) return {actor: null};
  return {type: a.type, alpha: a.alpha, x: a.x, ground: a.ground, scale: a.scale,
    layers: a.rig ? a.rig.layers.map(l => [l.name, !!l.image, !!l.tinted]) : null};
})));

const hitBeat = async () => {
  await page.waitForFunction(() => {
    const b = document.querySelector('.rhythm-bead');
    const t = document.querySelector('.rhythm-target');
    if (!b || !t) return false;
    return Math.abs(parseFloat(b.style.left) - parseFloat(t.style.left)) < 2.5;
  }, null, {timeout: 9000, polling: 25});
  await page.keyboard.press('Space');
  await page.waitForSelector('#rhythm-layer', {state: 'hidden', timeout: 9000}).catch(() => {});
};

let sawShow = false, sawResult = false;
for (let i = 0; i < 90; i++) {
  if (await page.locator('#bench:not([hidden])').isVisible().catch(() => false)) {
    for (const [slot, idx] of [['fabric', 2], ['cut', 2], ['wings', 2], ['fasten', 2], ['stitch', 2]]) await pickSlot(slot, idx);
    await page.locator('#bench-primary').click();
    await page.waitForTimeout(700);
    continue;
  }
  if (await page.locator('#rhythm-layer:not([hidden])').isVisible().catch(() => false)) {
    if (!sawShow) {
      sawShow = true;
      const b0 = await page.evaluate(() => document.querySelector('.rhythm-bead')?.style.left);
      // 立即以 DOM click 暂停：locator 的可操作性等待会让 1.55s 的鼓点自然走完
      await page.evaluate(() => document.querySelector('#btn-pause').click());
      await page.waitForSelector('#sheet:not([hidden])', {timeout: 3000});
      const b1 = await page.evaluate(() => document.querySelector('.rhythm-bead')?.style.left);
      const v1 = await page.evaluate(() => document.querySelector('.rhythm-verdict')?.textContent);
      await page.waitForTimeout(700);
      const b2 = await page.evaluate(() => document.querySelector('.rhythm-bead')?.style.left);
      console.log('rhythm pause freeze:', b1 === b2 && !v1, 'b0:', b0, b1, b2, 'verdict:', JSON.stringify(v1));
      await page.evaluate(() => document.querySelector('#sheet .btn.primary').click());
      await page.waitForTimeout(450);
      await shot('10-show-rig');
      await page.setViewportSize({width: 1000, height: 700});
      await page.waitForTimeout(350);
      await page.setViewportSize({width: 1280, height: 800});
      await page.waitForTimeout(350);
    }
    await hitBeat();
    continue;
  }
  if (await page.locator('#sheet:not([hidden])').isVisible().catch(() => false)) {
    await page.waitForTimeout(600);
    await shot('11-result');
    sawResult = true;
    await page.locator('#sheet .btn.primary').first().click();
    await page.waitForTimeout(600);
    break;
  }
  if (await page.locator('#prompt:not([hidden])').isVisible().catch(() => false)) {
    await page.locator('#prompt').click();
    await page.waitForTimeout(500);
    continue;
  }
  if (await page.locator('#dialog:not([hidden])').isVisible().catch(() => false)) {
    const next = page.locator('#dialog-next');
    if (await next.isVisible().catch(() => false)) await next.click();
    else await page.locator('#dialog-text').click();
    await page.waitForTimeout(150);
    continue;
  }
  await page.waitForTimeout(300);
}
console.log('flow:', JSON.stringify({sawShow, sawResult}));
await shot('12-after-result');
const readProgress = () => page.evaluate(() => JSON.parse(localStorage.getItem('yizhuang-v6'))?.progress);
const completedProgress = await readProgress();
assert.equal(completedProgress?.ch1?.done, true);
assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('yizhuang-v6'))?.checkpoint), 'ch2');

await page.reload({waitUntil: 'load'});
const restore = page.getByRole('button', {name: '恢复存档', exact: true});
await restore.waitFor();
assert.equal(await page.getByRole('button', {name: '重新开始', exact: true}).isVisible(), true);
assert.deepEqual(await readProgress(), completedProgress);
await restore.click();
await page.waitForSelector('#hud:not([hidden]) #dialog:not([hidden])', {timeout: 20000});
assert.match(await page.locator('#chapter-task').textContent(), /第二章/);
assert.equal(await page.locator('#cinema').isHidden(), true);
assert.equal(await page.locator('#ledger').isHidden(), true);
assert.deepEqual(await readProgress(), {...completedProgress, ch2: {...completedProgress.ch2, started: true}});
console.log('refresh offers restore or restart, and restore resumes chapter 2 with completed progress');

// ── 通用流程 walker：第二章及结局后的可选无尽经营 ──
const dragSilk = async (pauseMid = false) => {
  const r = await page.locator('#silk-canvas').boundingBox();
  const pt = (k) => {
    const a = -2.42 + k * (2.34 + 2.42);
    const R = Math.min(r.width, r.height) * .40;
    return {x: r.x + .586 * r.width + Math.cos(a) * R, y: r.y + .614 * r.height + Math.sin(a) * R * .46};
  };
  const p0 = pt(0);
  await page.mouse.move(p0.x, p0.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    const p = pt(.40 * i / 10);
    await page.mouse.move(p.x, p.y);
    await page.waitForTimeout(70);
    if (pauseMid && i === 4) {
      await page.evaluate(() => document.querySelector('#btn-pause').click());
      await page.waitForTimeout(350);
      const t1 = await page.evaluate(() => document.querySelector('#silk-layer .tick')?.style.left);
      await page.waitForTimeout(700);
      const t2 = await page.evaluate(() => document.querySelector('#silk-layer .tick')?.style.left);
      console.log('silk pause freeze:', t1 === t2, t1, t2);
      await page.evaluate(() => document.querySelector('#sheet .btn.primary').click());
      await page.waitForTimeout(250);
    }
  }
  await page.waitForFunction(() => {
    const t = document.querySelector('#silk-layer .tick');
    if (!t) return false;
    const k = parseFloat(t.style.left);
    return k >= 60 && k <= 76;
  }, null, {timeout: 6000, polling: 30});
  await page.mouse.up();
  await page.waitForTimeout(400);
};

const vis = sel => page.locator(sel).first().isVisible().catch(() => false);

async function walk(leg, max = 160) {
  let firstRhythm = true, quitNext = false, silkDone = false, leftLedger = false, retried = false, silkPaused = false, beatShots = 0;
  const trace = [];
  const hit = (name) => { trace.push(name); if (trace.length > 60) trace.shift(); };
  for (let i = 0; i < max; i++) {
    if (await vis('#cinema:not([hidden])')) {
      hit('cinema');
      leftLedger = true;
      if (await vis('#cinema-skip')) await page.locator('#cinema-skip').click();
      await page.waitForTimeout(400);
      continue;
    }
    if (await vis('#sheet:not([hidden])')) {
      hit('sheet');
      await page.waitForTimeout(500);
      await shot(leg + '-sheet');
      if (await vis('.news-tools')) return 'newspaper';
      const prim = page.locator('#sheet .btn.primary').first();
      await prim.click();
      await page.waitForTimeout(600);
      continue;
    }
    if (await vis('#ledger:not([hidden])')) {
      hit('ledger');
      if (leftLedger) return 'ledger';
      if (await vis('.cine-cta')) {
        await page.locator('.cine-cta').first().click();
        await page.waitForTimeout(500);
      } else await page.waitForTimeout(300);
      continue;
    }
    leftLedger = true;
    if (await vis('#market-layer:not([hidden])')) {
      hit('market');
      await shot(leg + '-market');
      await page.locator('#market-layer .btn.primary').click();
      quitNext = true;
      await page.waitForTimeout(500);
      continue;
    }
    if (quitNext && await vis('.rb-quit')) {
      hit('quit');
      await page.locator('.rb-quit').click();
      await page.waitForTimeout(600);
      continue;
    }
    if (await vis('#silk-layer:not([hidden])')) {
      hit('silk');
      if (await vis('.silk-words:not([hidden])')) {
        await shot(leg + '-silk-verdict');
        if (!retried && leg === '13-ch2') {
          retried = true;
          await page.locator('.silk-words .btn.ghost').click();
          await page.waitForTimeout(450);
          continue;
        }
        await page.locator('.silk-words .btn.primary').click();
        silkDone = true;
        await page.waitForTimeout(500);
      } else if (!silkDone) {
        await dragSilk(!silkPaused);
        silkPaused = true;
      }
      continue;
    }
    if (await vis('#rhythm-layer:not([hidden])')) {
      hit('rhythm');
      if (firstRhythm) { firstRhythm = false; await page.waitForTimeout(450); await shot(leg + '-show-rig'); }
      if (leg === '13-ch2' && beatShots < 4) {
        beatShots++;
        await page.waitForTimeout(450);
        await shot(leg + '-beat' + beatShots);
        const d = await page.evaluate(() => {
          const a = window.__stage.get('dancer');
          return a ? {type: a.type, x: a.x, ground: a.ground, scale: a.scale,
            layers: a.rig?.layers.map(l => [l.name, l.file, !!l.image, !!l.tinted])} : null;
        });
        console.log('dancer diag beat' + beatShots + ':', JSON.stringify(d));
      }
      await hitBeat();
      continue;
    }
    if (await vis('#bench:not([hidden])')) {
      hit('bench');
      const isCh2 = await page.locator('.hot[data-slot="sleeve"]').count() > 0;
      const picks = isCh2
        ? [['sleeve', 1], ['silk', 1], ['tie', 0], ['weight', 1], ['turn', 0]]
        : [['fabric', 2], ['cut', 2], ['wings', 2], ['fasten', 2], ['stitch', 2], ['dye', 0]];
      for (const [slot, idx] of picks) await pickSlot(slot, idx);
      await page.locator('#bench-primary').click();
      await page.waitForTimeout(700);
      continue;
    }
    if (await vis('#choice-layer:not([hidden])')) {
      hit('choice');
      await page.locator('#choice-layer .choice-list button').first().click();
      await page.waitForTimeout(300);
      continue;
    }
    if (await vis('#inspect-layer:not([hidden])')) {
      hit('inspect');
      await page.locator('#inspect-layer .ib-go').first().click();
      await page.waitForTimeout(300);
      continue;
    }
    if (await vis('#dialog:not([hidden])')) {
      hit('dialog');
      const next = page.locator('#dialog-next');
      if (await next.isVisible().catch(() => false)) await next.click();
      else await page.locator('#dialog-text').click();
      await page.waitForTimeout(150);
      continue;
    }
    if (await vis('#prompt:not([hidden])')) {
      hit('prompt');
      await page.locator('#prompt').click();
      await page.waitForTimeout(500);
      continue;
    }
    await page.waitForTimeout(250);
  }
  await shot(leg + '-timeout');
  console.log('trace:', trace.join(','));
  console.log('overlays:', await page.evaluate(() => [...document.querySelectorAll('#sheet,#dialog,#bench,#cinema,#ledger,#silk-layer,#rhythm-layer,#market-layer,#choice-layer,#inspect-layer,#prompt')].map(e => e.id + (e.hidden ? ':hidden' : ':shown')).join(' ')));
  return 'timeout';
}

// 戏目只列正篇两章，第二章收场后可自行选择继续。
const ledgerRows = page.locator('#ledger-rows h3');
const leg2 = await walk('13-ch2');
assert.equal(leg2, 'newspaper');
console.log('ch2 leg:', leg2);

const endless = page.getByRole('button', {name: '开启无尽模式', exact: true});
assert.equal(await page.getByRole('button', {name: '返回戏目', exact: true}).isVisible(), true);
await page.getByRole('button', {name: '衣理档案', exact: true}).click();
await page.getByRole('button', {name: '合上', exact: true}).click();
assert.equal(await endless.isVisible(), true);
await endless.click();
await page.waitForTimeout(500);
const leg3 = await walk('14-ch3');
assert.equal(leg3, 'ledger');
assert.deepEqual(await ledgerRows.allTextContents(), ['一单急帖', '一袭生风']);
console.log('ch3 leg:', leg3);
await shot('15-after-ch3');

console.log('ERRORS(' + errors.length + '):');
for (const e of errors.slice(0, 20)) console.log(' -', e);
await browser.close();
