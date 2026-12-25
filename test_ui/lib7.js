// Aides des scénarios d'assemblage (ch. 7), en plus de lib.js : points d'une pièce à l'écran,
// lecture des positions du mécanisme (sans agir dessus).
import { readFile, writeFile } from 'node:fs/promises';
export * from './lib.js';
import { worldPoint, sketchPoint, humanSketch } from './lib.js';

export const step = async (name, f) => f();
// Champ d'un dialogue par son libellé.
export const sel = (page, label) => page.locator('#dialog .drow', { hasText: label }).locator('select, input').first();
// Point (repère de la pièce) → pixels, à la pose affichée.
export async function partPoint(page, name, p) {
  const w = await page.evaluate(([name, p]) => {
    const m = window.camlcadMech, o = m.state.meshes[m.index(name)]; m.group.updateMatrixWorld(true);
    return o.localToWorld(o.position.clone().set(...p)).toArray();
  }, [name, p]);
  return worldPoint(page, w);
}
// Point d'une pièce dans le monde (mm), arrondi au centième.
export const where = (page, name, p = [0, 0, 0]) => page.evaluate(([name, p]) => {
  const m = window.camlcadMech, o = m.state.meshes[m.index(name)]; m.group.updateMatrixWorld(true);
  return o.localToWorld(o.position.clone().set(...p)).toArray().map((v) => Math.round(v * 100) / 100 + 0);
}, [name, p]);
export const inter = (page) => page.evaluate(() => window.camlcadMech.state.inter);
// Boîte de la pièce modelée (ou du composant ouvert).
export const box = (page) => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [...b.min.toArray(), ...b.max.toArray()].map((v) => Math.round(v * 100) / 100 + 0); });
export const view = async (page, name) => { await page.locator('.cubeface', { hasText: name }).click(); await page.waitForTimeout(400); };
// Cadre une zone du plan d'esquisse comme à la main : molette, puis glisser au clic droit.
export async function frame(page, [x0, y0, x1, y1]) {
  const v = await page.locator('#view canvas').first().boundingBox();
  const cx = v.x + v.width / 2, cy = v.y + v.height / 2;
  for (let n = 0; n < 60; n++) {
    const [a, b] = [await sketchPoint(page, x0, y0), await sketchPoint(page, x1, y1)], k = Math.max(Math.abs(b[0] - a[0]) / v.width, Math.abs(b[1] - a[1]) / v.height);
    if (k > 0.7 && k < 0.88) break;
    await page.mouse.move(cx, cy); await page.mouse.wheel(0, k > 0.8 ? 100 : -100); await page.waitForTimeout(40);
  }
  for (let n = 0; n < 6; n++) {
    const [px, py] = await sketchPoint(page, (x0 + x1) / 2, (y0 + y1) / 2), dx = Math.max(-300, Math.min(300, cx - px)), dy = Math.max(-300, Math.min(300, cy - py));
    if (Math.hypot(dx, dy) < 5) break;
    await page.mouse.move(cx, cy); await page.mouse.down({ button: 'right' }); await page.mouse.move(cx + dx, cy + dy, { steps: 6 }); await page.mouse.up({ button: 'right' }); await page.waitForTimeout(60);
  }
}
// Suite de points d'un contour (clics humains), puis Échap.
export async function contour(page, pts) { await page.keyboard.press('l'); for (const [x, y] of pts) await humanSketch(page, x, y); await page.keyboard.press('Escape'); }
// Approche un point (fonction → pixels) comme à la main : curseur dessus et molette, jusqu'à voir au
// moins `scale` pixels par millimètre ; glisser au clic droit s'il sort de la vue ou passe sous le dialogue.
export async function approach(page, at, scale = 8) {
  const v = await page.locator('#view canvas').first().boundingBox(), dlg = await page.locator('#dialog').isVisible() ? 324 : 0;
  const cx = v.x + (v.width - dlg) / 2, cy = v.y + v.height / 2, mx = (v.width - dlg) / 2 - 60, my = v.height / 2 - 120;
  const zoom = () => page.evaluate((h) => { const { camera, controls } = window.camlcadView; return h / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(controls.target)); }, v.height);
  const inside = async () => {
    for (let k = 0; k < 12; k++) {
      const [x, y] = await at(); if (Math.abs(x - cx) < mx && Math.abs(y - cy) < my) return;
      const dx = Math.max(-250, Math.min(250, cx - x)), dy = Math.max(-250, Math.min(250, cy - y));
      await page.mouse.move(cx, cy); await page.mouse.down({ button: 'right' }); await page.mouse.move(cx + dx, cy + dy, { steps: 5 }); await page.mouse.up({ button: 'right' }); await settle(page);
    }
  };
  for (let n = 0; n < 40; n++) {
    await inside(); if (n && await zoom() >= scale) return;
    await page.mouse.move(...await at()); await page.mouse.wheel(0, -300); await settle(page);
  }
}

// ---------- Gestes de modelage répétés dans les assemblages ----------
import { expect } from '@playwright/test';
import { code, cmd, humanClick, shot } from './lib.js';
export const ok = async (page) => { await page.getByRole('button', { name: 'OK' }).click(); };
export const feats = (page, n) => expect(page.locator('#timeline .feat')).toHaveCount(n);
// Nombre d'étapes de la frise une fois le dernier geste évalué : compter plus tôt décale tout ce qui suit.
export async function featCount(page) { await expect.poll(() => page.evaluate(() => window.camlcadView.upToDate()), { timeout: 60000 }).toBe(true); return page.locator('#timeline .feat').count(); }
// Ouvre une esquisse sur un plan du navigateur (« Plan XZ », « plan5 »), grille d'accroche au millimètre.
export async function sketchOn(page, plane, zone) {
  await page.locator('#tree .row', { hasText: plane }).last().click(); await expect(page.locator('#sketch-extrude')).toBeVisible(); await page.waitForTimeout(400);
  await page.locator('#snap-grid').check(); if (zone) await frame(page, zone);
}
export async function circle(page, x, y, d) {
  await page.keyboard.press('c'); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x + d / 2, y + 1), { steps: 3 });
  await page.keyboard.type(String(d)); await page.keyboard.press('Enter');
}
export async function rect(page, [x0, y0], [x1, y1]) { await page.keyboard.press('r'); await humanSketch(page, x0, y0); await humanSketch(page, x1, y1); }
// Extrusion depuis l'esquisse ouverte ; o : { dir, op } (libellés du dialogue).
export async function extrude(page, h, { dir, op } = {}) {
  const frise = page.locator('#timeline .feat'), n = await frise.count();
  await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  if (op) await sel(page, 'Opération').selectOption({ label: op }); if (dir) await sel(page, 'Direction').selectOption({ label: dir });
  await sel(page, 'Distance').fill(String(h)); await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect(frise).not.toHaveCount(n); // la frise suit le calcul : la compter avant fausserait l'étape suivante
}
export async function offsetPlane(page, base, d) {
  const planes = page.locator('#tree .row', { hasText: /^▱plan\d+/ }), n = await planes.count();
  await cmd(page, 'Plan décalé'); if (base) await sel(page, 'Référence').selectOption({ label: base }); await sel(page, 'Distance').fill(String(d)); await ok(page); await expect(planes).toHaveCount(n + 1);
  return (await planes.last().innerText()).match(/plan\d+/)[0];
}
// Perçage au centre d'une face (clic humain près du centre, accroche), ou à la position tapée.
export async function drill(page, p, { d, depth, type, cb, cbd } = {}) {
  await cmd(page, 'Perçage'); await humanClick(page, await worldPoint(page, p));
  await expect(page.locator('#dialog')).toContainText('PERÇAGE');
  if (type) await sel(page, 'Type').selectOption({ label: type });
  await sel(page, 'Diamètre').fill(String(d)); if (depth) { await sel(page, 'Traversant').uncheck(); await sel(page, 'Profondeur').fill(String(depth)); }
  if (cb) await sel(page, 'Ø lamage').fill(String(cb)); if (cbd) await sel(page, 'Prof. lamage').fill(String(cbd));
  const xyz = page.locator('#dialog .drow', { hasText: 'Position' }).locator('input');
  for (let k = 0; k < 3; k++) if (await xyz.nth(k).isEnabled()) await xyz.nth(k).fill(String(p[k]));
  await ok(page);
}
export async function component(page, name, current) {
  await cmd(page, 'Composant'); if (current) await page.locator('#comp-current').fill(current); await page.locator('#comp-name').fill(name); await ok(page);
  await expect(page.locator('#compbar')).toContainText(name);
}
export async function finishComponent(page) {
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await expect(page.locator('#compbar')).toBeHidden(); await page.waitForTimeout(500);
  await expect.poll(async () => (await inter(page))?.length).toBe(0); // la pièce libre est posée à côté des autres
}
// Hexagone inscrit : centre, puis un sommet (à droite).
export async function hexagon(page, x, y, r) { await page.locator('#poly-sides').fill('6'); await humanSketch(page, x, y); await humanSketch(page, x + r, y); }
export async function cylinder(page, r, h, [x, y, z] = [0, 0, 0], op) {
  await cmd(page, 'Cylindre'); await sel(page, 'Rayon').fill(String(r)); await sel(page, 'Hauteur').fill(String(h));
  const at = page.locator('#dialog .xyz input'); await at.nth(0).fill(String(x)); await at.nth(1).fill(String(y)); await at.nth(2).fill(String(z));
  if (op) await sel(page, 'Opération').selectOption({ label: op }); await ok(page);
}

// Liaison au clic : type, accroche de chaque pièce. e : { part, at: [x, y, z] (repère de la pièce),
// between: [x, y, z] (seconde face), from: face du cube de vue à montrer d'abord, zoom }.
export async function joint(page, type, a, b, { flip, offset, angle, limits, init, pitch, travel, tilt, name, look } = {}) {
  await page.getByRole('button', { name: 'Liaison' }).click(); await sel(page, 'Type').selectOption({ label: type });
  for (const e of [a, b]) {
    if (e.between) await page.locator('#joint-between').check();
    for (const p of e.between ? [e.at, e.between] : [e.at]) {
      const v = p.view ?? e.view; if (v) await turn(page, v);
      await approach(page, () => partPoint(page, e.part, p), e.zoom); await humanClick(page, await partPoint(page, e.part, p));
    }
  }
  if (flip) await page.locator('#joint-flip').click();
  for (const [id, v] of [['offset', offset], ['angle', angle], ['lo', limits?.[0]], ['hi', limits?.[1]], ['init', init], ['pitch', pitch], ['from', travel?.[0]], ['upto', travel?.[1]], ['tilt', tilt]]) if (v != null) await page.locator(`#joint-${id}`).fill(String(v));
  if (name) await sel(page, 'Nom').fill(name); if (look) await shot(page, look);
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
}
// Oriente la vue : 'iso' (maison), ou une face du cube.
export async function turn(page, v) {
  // Faces cachées du cube : depuis « Avant », par les flèches.
  const from = { 'Arrière': ['right', 'right'], Gauche: ['left'], Dessous: ['down'] }[v] ?? [];
  await page.locator('#home').click(); await settle(page); if (v === 'iso') return;
  await page.locator('.cubeface', { hasText: from.length ? 'Avant' : v }).click(); await settle(page);
  for (const k of from) { await page.locator(`.cubearrow.${k}`).click(); await settle(page); }
}
// Étapes : un long exercice est coupé en plusieurs fichiers. Le scénario qui finit une étape vérifie
// que le code obtenu au clic est celui de etapes/NOM.ml ; le suivant ouvre ce fichier et continue.
// La chaîne reste donc prouvée depuis le document vide. ETAPES=1 récrit les fichiers (à relire).
const stepFile = (name) => new URL(`./etapes/${name}.ml`, import.meta.url).pathname;
// Nombres au centième : la dernière décimale d'une résolution n'est pas une différence.
const rounded = (c) => c.replace(/-?\d+\.\d*/g, (x) => String(Math.round(Number(x) * 100) / 100 + 0)).trim();
export async function etape(page, name) {
  await page.waitForTimeout(500);
  if (process.env.ETAPES) { await writeFile(stepFile(name), await code(page)); return; }
  expect(rounded(await code(page))).toBe(rounded(await readFile(stepFile(name), 'utf8')));
}
export async function reprendre(page, name) {
  const pick = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'Ouvrir' }).click(); await (await pick).setFiles(stepFile(name));
  await expect(page.locator('#status')).toContainText('pièces', { timeout: 60000 }); await page.waitForTimeout(1000);
}

// Attend que la vue soit immobile (rotation du cube, amorti) : comme on attend pour viser.
// Le code évalué d'abord : le premier corps recadre la vue en arrivant, un clic visé avant tomberait à côté.
export async function settle(page) {
  await expect.poll(() => page.evaluate(() => window.camlcadView.upToDate()), { timeout: 60000 }).toBe(true);
  await page.evaluate(async () => {
    const v = window.camlcadView, frame = () => new Promise((r) => requestAnimationFrame(r)); let last = '', same = 0;
    for (let n = 0; n < 400 && same < 3; n++) { await frame(); const c = v.camera, k = [...c.position.toArray(), ...c.quaternion.toArray()].map((x) => x.toFixed(4)).join(); same = !v.anim && k === last ? same + 1 : 0; last = k; }
  });
}
