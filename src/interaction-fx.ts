// 装饰层只反馈有效的按钮操作，鼠标、触屏与键盘沿用控件自身的点击行为。
const CATEYE_SEL = '.title-cta, #prompt, .order-cta, .choice-btn, .btn.primary, .btn.line, .dlog-close, .ib-go, .mkt-card';
const PRESS_SEL = [
  CATEYE_SEL, '.btn, .tool, .btool, .pick, .clue-hit, .inspect-pin',
  '.cine-cta, .cine-foot-btn, .cine-btn, .cine-sound-btn',
  '.yz-btn, .yz-toggle, .dialog-mini, #dialog-next',
].join(', ');
const SWEEP_SEL = '.btn.primary, .title-cta, .order-cta, .choice-btn, #prompt, .ib-go, .cine-cta, .pick';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let sheenHost: HTMLElement | null = null;
let press: {host: HTMLElement; input: number | string} | null = null;

function controlFrom(target: EventTarget | null, selector = PRESS_SEL): HTMLElement | null {
  const host = target instanceof Element ? target.closest(selector) : null;
  return host instanceof HTMLElement && !host.matches(':disabled, [aria-disabled="true"]') ? host : null;
}

function placeSheen(host: HTMLElement, x: number, y: number, bounds: DOMRectReadOnly) {
  if (!bounds.width || !bounds.height) return;
  host.style.setProperty('--mx', `${100 * (x - bounds.left) / bounds.width}%`);
  host.style.setProperty('--my', `${100 * (y - bounds.top) / bounds.height}%`);
}

function setSheenHost(host: HTMLElement | null) {
  if (sheenHost === host) return;
  sheenHost?.classList.remove('cateye-on');
  sheenHost = host;
  sheenHost?.classList.add('cateye-on');
}

document.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || reduceMotion.matches) return;
  const host = controlFrom(event.target, CATEYE_SEL);
  setSheenHost(host);
  if (host) placeSheen(host, event.clientX, event.clientY, host.getBoundingClientRect());
}, {passive: true});
document.addEventListener('pointerleave', () => setSheenHost(null));
reduceMotion.addEventListener('change', () => setSheenHost(null));

function addEffect(host: HTMLElement, className: string, lifetime: number) {
  host.querySelector(`:scope > .${className}`)?.remove();
  const effect = document.createElement('span');
  effect.className = className;
  effect.setAttribute('aria-hidden', 'true');
  host.append(effect);
  effect.addEventListener('animationend', () => effect.remove(), {once: true});
  setTimeout(() => effect.remove(), lifetime);
  return effect;
}

function finishPress(confirm = false) {
  if (!press) return;
  const {host} = press;
  press = null;
  host.classList.remove('is-pressed');
  if (!confirm) {
    host.querySelector(':scope > .ink-ripple')?.remove();
    return;
  }
  if (reduceMotion.matches) return;
  // Some controls replace their label during the click, so attach the effect after that update.
  requestAnimationFrame(() => {
    if (!host.isConnected || press?.host === host) return;
    addEffect(host, 'ink-after', 620);
    if (host.matches(SWEEP_SEL)) addEffect(host, 'btn-sweep', 720);
  });
}

function beginPress(host: HTMLElement, input: number | string, x: number, y: number, bounds: DOMRectReadOnly) {
  finishPress();
  press = {host, input};
  host.classList.add('is-pressed');
  if (reduceMotion.matches || !bounds.width || !bounds.height) return;
  placeSheen(host, x, y, bounds);
  const size = Math.max(bounds.width, bounds.height) * 1.9;
  const ripple = addEffect(host, 'ink-ripple', 740);
  Object.assign(ripple.style, {
    width: `${size}px`, height: `${size}px`,
    left: `${x - bounds.left - size / 2}px`, top: `${y - bounds.top - size / 2}px`,
  });
}

document.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  const host = controlFrom(event.target);
  if (host) beginPress(host, event.pointerId, event.clientX, event.clientY, host.getBoundingClientRect());
}, {passive: true});

document.addEventListener('pointerup', (event) => {
  if (press?.input !== event.pointerId) return;
  const target = document.elementFromPoint(event.clientX, event.clientY);
  finishPress(controlFrom(target) === press.host);
}, {passive: true});
document.addEventListener('pointercancel', (event) => {
  if (press?.input === event.pointerId) finishPress();
}, {passive: true});

document.addEventListener('keydown', (event) => {
  if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
  const host = controlFrom(event.target);
  if (host) {
    const bounds = host.getBoundingClientRect();
    beginPress(host, event.key, bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, bounds);
  }
});
document.addEventListener('keyup', (event) => {
  if (press?.input === event.key) finishPress(controlFrom(event.target) === press.host);
});
document.addEventListener('focusout', (event) => {
  if (typeof press?.input === 'string' && press.host === event.target) finishPress();
});
addEventListener('blur', () => finishPress());

export {};
