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
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(OLD)) out.set(k.slice(OLD.length), Uint8Array.from(atob(localStorage.getItem(k)), (c) => c.charCodeAt(0))); } catch { /* stockage interdit, ou un ancien import abîmé : les autres suffisent */ }
  try { const s = await store('readonly'), [names, data] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]); names.forEach((n, i) => out.set(n, data[i])); } catch { /* navigation privée : rien de gardé */ }
  return out;
}
// Nom sous lequel garder `data` : celui demandé, ou « nom_2.stl »… (l'extension reste) si un autre fichier le porte déjà.
// Les documents citent leurs maillages par ce nom : l'écraser changerait leurs pièces. taken : noms jamais donnés.
export async function freeName(name, data, taken = {}) {
  const all = await kept(), same = (d) => d.length === data.length && d.every((x, i) => x === data[i]), ext = /\.[a-z0-9]+$/i.exec(name)?.[0] ?? '', stem = name.slice(0, name.length - ext.length);
  let out = name;
  for (let k = 2; out in taken || (all.has(out) && !same(all.get(out))); k++) out = `${stem}_${k}${ext}`;
  return out;
}
