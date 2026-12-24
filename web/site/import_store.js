// Fichiers importés, gardés dans le navigateur (IndexedDB : le stockage local s'arrête à 5 Mo) pour
// être redonnés au worker à chaque ouverture. Les imports d'avant, en stockage local, sont repris.
const OLD = 'camlcad-stl:';
const done = (r) => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
let base = null;
const db = () => (base ??= (() => { const r = indexedDB.open('camlcad', 1); r.onupgradeneeded = () => r.result.createObjectStore('fichiers'); return done(r); })());
const store = async (mode) => (await db()).transaction('fichiers', mode).objectStore('fichiers');

export async function keep(name, data) { await done((await store('readwrite')).put(data, name)); }
export async function kept() {
  const out = new Map();
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(OLD)) out.set(k.slice(OLD.length), Uint8Array.from(atob(localStorage.getItem(k)), (c) => c.charCodeAt(0))); }
  try { const s = await store('readonly'), [names, data] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]); names.forEach((n, i) => out.set(n, data[i])); } catch { /* navigation privée : rien de gardé */ }
  return out;
}
