// Vue éclatée et images d'un mécanisme (Black Book ch. 10, Auto Explode, Publish) : pièces écartées du
// centre, ou empilées le long d'un axe sans se chevaucher ; l'éclatement s'anime. Vidéo WebM, ou
// suite d'images PNG (notice de montage, GIF) rangées dans une archive ZIP.
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { choice, row } from './dialogs.js';

const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, GAP = 5, FRAMES = 24;

// Écart de chaque pièce à l'éclatement 1 ; boxes : boîtes des pièces à leur place (monde).
export function explodeOffsets(boxes, mode) {
  const centers = boxes.map((b) => b.getCenter(new THREE.Vector3()));
  if (!AXES[mode]) { const mid = centers.reduce((a, c) => a.add(c), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, boxes.length)); return boxes.map((b) => b.getCenter(new THREE.Vector3()).sub(mid)); }
  // Le long d'un axe : dans l'ordre des centres, chaque pièce commence GAP mm après la précédente ; l'ensemble reste centré.
  const at = (v) => v[mode], order = boxes.map((_, i) => i).sort((i, j) => at(centers[i]) - at(centers[j]) || i - j), shift = [];
  let end = null;
  for (const i of order) { shift[i] = end == null ? 0 : Math.max(0, end + GAP - at(boxes[i].min)); end = at(boxes[i].max) + shift[i]; }
  const mean = shift.reduce((a, b) => a + b, 0) / Math.max(1, shift.length);
  return shift.map((s) => new THREE.Vector3(...AXES[mode]).multiplyScalar(s - mean));
}

// Archive ZIP sans compression (les PNG le sont déjà) ; files : [[nom, Uint8Array]…].
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zipBlob(files) {
  const parts = [], dir = []; let off = 0, dirSize = 0;
  const words = (...w) => { const d = new DataView(new ArrayBuffer(w.reduce((s, [n]) => s + n, 0))); let o = 0; for (const [n, v] of w) { if (n === 4) d.setUint32(o, v, true); else d.setUint16(o, v, true); o += n; } return d.buffer; };
  for (const [name, data] of files) {
    const n = new TextEncoder().encode(name), common = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, crc32(data)], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
    parts.push(words([4, 0x04034b50], ...common), n, data);
    dir.push(words([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, off]), n);
    off += 30 + n.length + data.length; dirSize += 46 + n.length;
  }
  return new Blob([...parts, ...dir, words([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, dirSize], [4, off], [2, 0])], { type: 'application/zip' });
}

// Images : show(u) pose le mécanisme à l'instant u de 0 à 1 (promesse), une capture de la vue après chacune.
export async function imagesZip(vp, name, show) {
  const files = [];
  for (let k = 0; k < FRAMES; k++) {
    await show(k / (FRAMES - 1));
    files.push([`${name}-${String(k + 1).padStart(2, '0')}.png`, Uint8Array.from(atob(vp.capture().split(',')[1]), (c) => c.charCodeAt(0))]);
  }
  return zipBlob(files);
}
// Une course de la première articulation en images ; la pose de départ revient à la fin.
export async function cycleImages(mech, vp, name) {
  mech.stop();
  const c = mech.state.coords[0], back = mech.state.pose.get(c.name), pose = (v) => { mech.drivers = new Map([[c.name, v]]); return mech.settle(mech.drivers); };
  try { return await imagesZip(vp, name, (u) => pose(c.lo + u * (c.hi - c.lo))); } finally { if (back != null && mech.state) await pose(back); }
}

// ctx : viewport, dialogs, notify, name(), download(blob, ext, nom ?)
export function explodePanel(mech, ctx) {
  if (!mech.state) return;
  const d = ctx.dialogs, P = { mode: mech.explodeMode ?? 'c', f: 1 }; let raf = 0;
  const input = el('input', { type: 'range', min: 0, max: 2, step: 0.05, value: mech.explode ?? 0, id: 'explode' }), out = el('span', { className: 'unit' });
  const show = (f) => { input.value = f; out.textContent = `${fmt(f)} ×`; mech.setExplode(f); };
  const halt = () => { cancelAnimationFrame(raf); raf = 0; };
  input.oninput = () => { halt(); P.f = Number(input.value); show(P.f); };
  // Assemblé, éclaté, assemblé : avec un départ et une arrivée doux ; course au réglage du curseur (1 s'il est à zéro).
  const wave = (u) => (P.f || 1) * (0.5 - 0.5 * Math.cos(2 * Math.PI * u));
  const play = (end) => { halt(); const t0 = performance.now(), tick = (t) => { const u = Math.min(1, (t - t0) / 4000); show(wave(u)); if (u < 1) raf = requestAnimationFrame(tick); else { raf = 0; show(P.f); end?.(); } }; raf = requestAnimationFrame(tick); };
  const button = (id, text, title, onclick) => Object.assign(el('button', { id, textContent: text, title }), { onclick });
  d.open('VUE ÉCLATÉE', [
    row('Écartement', input, out),
    row('Direction', choice({ c: 'Depuis le centre', x: 'Le long de X', y: 'Le long de Y', z: 'Le long de Z' }, P.mode, (v) => { P.mode = mech.explodeMode = v; if (!P.f) P.f = 1; show(P.f); })),
    el('div', { className: 'drow' },
      button('explode-play', '▶ Animer', 'Assemblé, éclaté, assemblé (4 s)', () => play()),
      button('explode-video', '⏺ Vidéo', 'Enregistrer l’animation en vidéo (WebM)', () => { if (mech.record((b) => ctx.download(b, 'webm', `${ctx.name()}-eclate`), () => play())) ctx.notify('Enregistrement de la vue éclatée (4 s)…'); }),
      button('explode-images', '🖼 Images', `De l’assemblé à l’éclaté en ${FRAMES} images PNG (archive ZIP)`, async () => { halt(); const f = P.f || 1; ctx.download(await imagesZip(ctx.viewport, `${ctx.name()}-eclate`, (u) => show(f * u)), 'zip', `${ctx.name()}-eclate`); show(P.f); })),
    el('div', { className: 'hint', textContent: 'Fermer rassemble les pièces.' }),
  ], { key: 'explode', okLabel: 'Fermer', cancel: false });
  P.f = mech.explode ?? 0; show(P.f);
  d.ctx.onCloseExtra = () => { halt(); mech.setExplode(0); };
}
