// 素材装载：一次读入 manifest，按需解码为 ImageBitmap。
import {wait} from './util';

const base = new URL('assets/', document.baseURI);
export const assetUrl = (path: string): string => new URL(path, base).href;
export let manifest: any = null;
const images = new Map<string, HTMLImageElement>();
let failed = new Set<string>();

export async function loadManifest() {
  if (manifest) return manifest;
  const res = await fetch(new URL('manifest.json', base));
  if (!res.ok) throw new Error('素材清单未找到');
  manifest = await res.json();
  return manifest;
}

export function img(path) { return images.get(path) ?? null; }
export function remember(path, image) { images.set(path, image); return image; }

export function load(path: string, priority = false): Promise<HTMLImageElement | null> {
  if (images.has(path)) return Promise.resolve(images.get(path)!);
  const attempt = (tries: number): Promise<HTMLImageElement | null> => new Promise(resolve => {
    const image = new Image();
    image.decoding = 'async';
    if (priority) image.fetchPriority = 'high';
    image.onload = () => { images.set(path, image); failed.delete(path); resolve(image); };
    image.onerror = () => {
      if (tries > 0) { setTimeout(() => attempt(tries - 1).then(resolve), 600); return; }
      failed.add(path); resolve(null);
    };
    image.src = assetUrl(path);
  });
  return attempt(1);
}

// 归集场景所需图片，若失败则返回缺失列表（供降级提示）。
export async function preload(paths: string[]) {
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
