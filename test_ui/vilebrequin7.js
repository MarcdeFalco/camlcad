// Aides communes aux étapes de la Practice 2 du ch. 7 (vilebrequin).
import { expect } from '@playwright/test';
import { cmd, ok, sel, feats, joint, partPoint, where } from './lib7.js';

// Primitive : champs du dialogue par libellé, position, opération.
export async function prim(page, kind, fields, [x, y, z] = [0, 0, 0], op) {
  const n = await page.locator('#timeline .feat').count(); await cmd(page, kind); for (const [k, v] of Object.entries(fields)) { const f = sel(page, k); if (k === 'Axe') await f.selectOption({ label: v }); else await f.fill(String(v)); }
  const at = page.locator('#dialog .xyz input').or(page.locator('#dialog .drow', { hasText: /^(Position|Centre)/ }).locator('input'));
  for (const [i, v] of [x, y, z].entries()) await at.nth(i).fill(String(v));
  if (op) await sel(page, 'Opération').selectOption({ label: op }); await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await feats(page, n + 1);
}
// Réseau rectangulaire de la dernière forme dessinée (juste avant sa combinaison, dans la frise).
export async function pattern(page, name, dirs, op) {
  const n = await page.locator('#timeline .feat').count();
  await page.locator('#timeline .feat', { hasText: name }).last().click(); await cmd(page, 'Réseau'); await expect(page.locator('#dialog')).toContainText('RÉSEAU');
  for (const [i, [axis, count, step]] of dirs.entries()) { const k = i + 1; await sel(page, `Direction ${k}`).selectOption({ label: axis }); await sel(page, `Nombre ${k}`).fill(String(count)); await sel(page, `Pas ${k}`).fill(String(step)); }
  if (op) await sel(page, 'Opération').selectOption({ label: op }); await ok(page); await feats(page, n + 1);
}
// Volume de la pièce affichée (mm³) : un encombrement juste ne dit pas que tout est à sa place.
export const volume = (page) => page.evaluate(() => {
  const g = window.camlcadView.part.geometry.toNonIndexed().attributes.position; let v = 0;
  for (let i = 0; i < g.count; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => [g.getX(i + k), g.getY(i + k), g.getZ(i + k)]); v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
  return v;
});
export const joints = (page, n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`);
export const at = (page, name, xyz, p) => expect.poll(() => where(page, name, p)).toEqual(xyz);
export { joint, partPoint };
