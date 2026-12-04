// 存档：键名沿用 yizhuang-v6，旧档兼容；禁用/写满/损坏均降级并提示。
import type {Costume1, Costume2, FoundClues, ChapterProgress} from './data';

export const SAVE_KEY = 'yizhuang-v6';

type SaveCheckpoint = 'ch1' | 'ch2' | 'ending';

export interface SaveData {
  c1: Costume1;
  c2: Costume2;
  found: FoundClues;
  cards: string[];
  synergies: string[];
  progress: Record<string, ChapterProgress>;
  checkpoint: SaveCheckpoint;
}

export type StorageIssue = 'ok' | 'disabled' | 'full' | 'corrupt';

export function getSaveCheckpoint(data: Partial<SaveData>): SaveCheckpoint {
  const {ch1, ch2} = data.progress ?? {};
  if (data.checkpoint === 'ch1' || ch1?.done !== true) return 'ch1';
  if (data.checkpoint === 'ch2' || ch2?.done !== true) return 'ch2';
  return 'ending';
}

export function readSave(): {data: Partial<SaveData> | null; issue: StorageIssue} {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch {
    return {data: null, issue: 'disabled'};
  }
  if (!raw) return {data: null, issue: 'ok'};
  try {
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object' || Array.isArray(d)) return {data: null, issue: 'corrupt'};
    return {data: d as Partial<SaveData>, issue: 'ok'};
  } catch {
    return {data: null, issue: 'corrupt'};
  }
}

export function writeSave(data: SaveData): StorageIssue {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return 'ok';
  } catch (e) {
    const name = (e as DOMException | null)?.name ?? '';
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') return 'full';
    return 'disabled';
  }
}

export function clearSave(): void {
  try { localStorage.removeItem(SAVE_KEY); } catch {}
}
