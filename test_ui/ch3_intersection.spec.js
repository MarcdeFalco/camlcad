// Black Book, chapitre 3 (Intersect, et opération Intersection de l'extrusion), au clic humain
// depuis un document vide : la coupe d'un tube par un plan d'esquisse sert de profil.
import { test, expect } from './fixtures.js';
import { open, shot, sketchPoint, triangles, waitEval, cmd, code } from './lib.js';
import { exportStl } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();
async function esquisse(page, plan) {
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await page.locator('#browser').getByText(plan, { exact: false }).first().click();
  await expect(page.locator('#palette')).toBeVisible();
  await page.waitForFunction(() => !window.camlcadView.anim);
}

test('coupe de la pièce dans une esquisse, extrusion en intersection', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Cylindre');
  await field(page, 'Rayon').fill('12'); await field(page, 'Hauteur').fill('20');
  await page.locator('#dialog .xyz input').nth(2).fill('-10');
  await ok(page);
  await expect.poll(() => triangles(page)).toBeGreaterThan(20);
  // Plan XY, au milieu de l'arbre : la coupe est un cercle, posé d'un clic.
  await esquisse(page, 'XY');
  await page.getByRole('button', { name: 'Projeter' }).click();
  await expect(page.locator('#sketch-project')).toBeDisabled();
  await expect(page.locator('#sketch-extrude')).toBeEnabled();
  await shot(page, 'ch3-intersection-cercle');
  let t = await triangles(page);
  await page.locator('#sketch-extrude').click();
  await field(page, 'Distance').fill('15');
  await ok(page); await waitEval(page);
  expect(await code(page)).toMatch(/radius c0 12\./);
  await expect.poll(async () => (await exportStl(page)).max[2]).toBeCloseTo(15, 3); // la coupe prolonge l'arbre de 10 à 15
  // Plan XZ : la coupe est le rectangle 24 × 25 ; extrudée de part et d'autre, en intersection.
  await esquisse(page, 'XZ');
  await page.getByRole('button', { name: 'Projeter' }).click();
  await expect(page.locator('#sketch-extrude')).toBeEnabled();
  await shot(page, 'ch3-intersection-rectangle');
  t = await triangles(page);
  await page.locator('#sketch-extrude').click();
  await field(page, 'Direction').selectOption('sym'); await field(page, 'Distance').fill('10');
  await field(page, 'Opération').selectOption('intersect');
  await ok(page); await waitEval(page, t);
  await shot(page, 'ch3-intersection');
  const s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect([s.min[1], s.max[1]].map((x) => Math.round(x * 100) / 100)).toEqual([-5, 5]);
  expect(s.max[0]).toBeCloseTo(12, 1); expect(s.max[2] - s.min[2]).toBeCloseTo(25, 1);
  // Tranche d'épaisseur 10 au milieu d'un disque de rayon 12, haute de 25.
  const r = 12, h = 5, aire = 2 * (h * Math.sqrt(r * r - h * h) + r * r * Math.asin(h / r));
  expect(Math.abs(s.volume / (aire * 25) - 1)).toBeLessThan(0.01);
});
