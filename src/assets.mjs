// 素材装载：一次读入 manifest，按需解码为 ImageBitmap。
import {wait} from './util.mjs';

const base = new URL('../assets/', import.meta.url);
export let manifest = null;
const images = new Map();
let failed = new Set();

export async function loadManifest() {
  if (manifest) return manifest;
  const res = await fetch(new URL('manifest.json', base));
  if (!res.ok) throw new Error('素材清单未找到');
  manifest = await res.json();
  return manifest;
}

export function img(path) { return images.get(path) ?? null; }
export function remember(path, image) { images.set(path, image); return image; }

export function load(path, priority = false) {
  if (images.has(path)) return Promise.resolve(images.get(path));
  return new Promise(resolve => {
    const image = new Image();
    image.decoding = 'async';
    if (priority) image.fetchPriority = 'high';
    image.onload = () => { images.set(path, image); resolve(image); };
    image.onerror = () => { failed.add(path); resolve(null); };
    image.src = new URL(path, base).href;
  });
}

// 归集场景所需图片，若失败则返回缺失列表（供降级提示）。
export async function preload(paths) {
  const list = [...new Set(paths)].filter(Boolean);
  const out = await Promise.all(list.map(p => load(p, true)));
  return list.filter((p, i) => !out[i]);
}

export function bgPaths(key) {
  return (manifest.backgrounds[key]?.layers ?? []).map(l => l.file);
}
export function charPaths(name) {
  return (manifest.characters[name]?.layers ?? []).map(l => l.file);
}
export function propPath(name) { return manifest.props[name]?.file; }

export function failures() { return [...failed]; }

// 等所有图片解码完成，避免首帧闪白。
export async function decodeAll() {
  await Promise.all([...images.values()].map(i => (i.decode ? i.decode().catch(() => {}) : null)));
  await wait(0);
}
