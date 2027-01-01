// The tech pack is kept in this browser only, so a reload or a closed tab loses nothing.
import type { TechPack } from '../types';

const KEY = 'techpack:v1';
export interface Saved { pack: TechPack; photo: string | null }

export function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    const p = saved?.pack;
    // A light check: enough to throw away something from an older version or a damaged save.
    if (!p || p.v !== 1 || !p.style || !Array.isArray(p.measures) || !Array.isArray(p.sizes) || !p.features || !p.cost) return null;
    return { pack: p, photo: typeof saved.photo === 'string' && saved.photo.startsWith('data:image/jpeg') ? saved.photo : null };
  } catch {
    return null;
  }
}

export function save(saved: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Most likely the storage is full. The words matter more than the picture.
    try { localStorage.setItem(KEY, JSON.stringify({ pack: saved.pack, photo: null })); } catch { /* private mode: nothing to do */ }
  }
}

export function clear() {
  try { localStorage.removeItem(KEY); } catch { /* nothing to do */ }
}
