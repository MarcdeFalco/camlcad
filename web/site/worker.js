// Worker module : charge manifold-3d, puis le toplevel OCaml (script classique).
import Module from 'https://cdn.jsdelivr.net/npm/manifold-3d@3.5.5/manifold.js';

const wasm = await Module();
wasm.setup();
globalThis.__manifold = wasm;
const src = await (await fetch(new URL('toplevel.js', import.meta.url))).text();
(0, eval)(src); // définit onmessage puis envoie {kind:"ready"}
// Un modèle n'a pas à lire les fichiers insérés dans d'autres documents.
for (const k of ['indexedDB', 'caches']) Object.defineProperty(globalThis, k, { value: undefined, configurable: false });
