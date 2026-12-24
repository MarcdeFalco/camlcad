// Aides des scénarios d'assemblage (ch. 7), en plus de lib.js : points d'une pièce à l'écran,
// lecture des positions du mécanisme (sans agir dessus).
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
