// Black Book, chapitre 9, Practical 2 (cruche) au clic humain, d'un document vide à la pièce
// imprimable. Le livre assemble des surfaces d'épaisseur nulle ; ici un lissage plein par six
// profils (bec : deux cercles ajustés l'un contre l'autre), une anse balayée le long d'un arc,
// puis Coque de 1 mm, dessus ouvert, sur le lissage seul (l'anse reste pleine, et s'arrête à la paroi).
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

test('Chapitre 9, Practical 2 (cruche) au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  await open(page);
  const type = async (t) => { await page.keyboard.type(String(t)); await page.keyboard.press('Enter'); };
  const circle = async (x, d) => { await page.keyboard.press('c'); await humanSketch(page, x, 0); await page.mouse.move(...await sketchPoint(page, x + 4, 2), { steps: 3 }); await type(d); };
  const sketches = (n) => expect.poll(async () => ((await code(page)).match(/let%sketch/g) ?? []).length).toBe(n);
  const ok = async () => { const t = await triangles(page); await page.getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t); };
  // Plan décalé d'un plan pris dans le navigateur, distance tapée : l'esquisse suivante s'y pose.
  let planes = 0;
  const plane = async (dz, from) => {
    await cmd(page, 'Plan décalé');
    const rows = page.locator('#tree .row');
    if (from) await rows.filter({ hasText: from }).click(); else if (planes) await rows.filter({ hasText: /plan\d/ }).last().click();
    await type(dz); await expect(page.locator('#tree')).toContainText(`Construction (${++planes})`);
    expect(await code(page)).toContain(`Geom.Plane.offset ${dz < 0 ? `(${dz}.)` : `${dz}.`} `); // tapé aussitôt, sans attendre
    await page.keyboard.press('s');
  };

  // Six profils : Ø20 au sol, puis des plans décalés chaînés.
  await page.keyboard.press('s'); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await circle(0, 20); await page.keyboard.press('Enter'); await sketches(1);
  let k = 1;
  for (const [dz, d] of [[2, 30], [22, 27], [7, 23], [8, 30]]) { await plane(dz); await circle(0, d); await page.keyboard.press('Enter'); await sketches(++k); }
  // Haut : Ø31 et le bec Ø13, chacun ajusté contre l'autre ; un seul contour de deux arcs.
  await plane(6); await circle(0, 31); await circle(12, 13);
  await page.keyboard.press('t'); await humanSketch(page, 15.5, 0); await humanSketch(page, 5.5, 0);
  await expect.poll(() => page.evaluate(() => { const s = window.camlcadSketch; return [s.circles.length, s.arcs.length, s.loops.length].join(); })).toBe('0,2,1');
  await shot(page, 'cmp9-cruche-1-bec');
  await page.keyboard.press('Enter'); await sketches(6);

  // Lissage : les six esquisses libres sont proposées, empilées ; flancs lisses.
  await cmd(page, 'Lissage');
  await expect(page.locator('#loft-profiles li')).toHaveCount(6);
  await shot(page, 'cmp9-cruche-2-lissage');
  await ok(); expect(await code(page)).toContain('Shape.loft ~smooth:true');
  const solid = await exportStl(page);
  expect(solid.closed).toBe(true);
  expect(solid.volume).toBeGreaterThan(31000); expect(solid.volume).toBeLessThan(32800);
  await shot(page, 'cmp9-cruche-3-corps');

  // Anse : rectangle 4 × 2 dans un plan parallèle à YZ, arc par le centre sur XZ, Balayage.
  await plane(-10, 'Plan YZ');
  await page.locator('[data-tool=crect]').click(); await humanSketch(page, 0, 9.75); await page.mouse.move(...await sketchPoint(page, 5, 12), { steps: 3 });
  await page.keyboard.type('4'); await page.keyboard.press('Tab'); await type(2);
  await page.keyboard.press('Enter'); await sketches(7);
  await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'Plan XZ' }).click();
  await page.keyboard.press('a'); await humanSketch(page, -17, 19.5); await humanSketch(page, -10, 29.25); await humanSketch(page, -10, 9.75);
  await shot(page, 'cmp9-cruche-4-arc');
  await page.getByRole('button', { name: 'Balayage' }).click();
  await expect(page.locator('#dialog')).toContainText('BALAYAGE'); await shot(page, 'cmp9-cruche-5-anse');
  await ok();

  // Coque : le dessus cliqué, 1 mm, le lissage seul.
  await cmd(page, 'Coque');
  await page.locator('#dialog input[type=number]').fill('1');
  await humanClick(page, await worldPoint(page, [0, 0, 45]));
  await expect(page.locator('#shell-faces li button')).toHaveCount(1);
  await page.locator('#dialog select').selectOption({ label: 'lissage12 seul' });
  await shot(page, 'cmp9-cruche-6-coque');
  await ok(); expect(await code(page)).toContain('Shape.cavity ~t:1. ~openings:[ Face.on lissage12 "fin" ] lissage12');
  await shot(page, 'cmp9-cruche-7-cruche');

  // Pièce imprimable : fermée, à plat sur z = 0, haute de 45, paroi et fond de 1 mm.
  const jug = await exportStl(page);
  expect(jug.closed).toBe(true);
  expect(jug.min[2]).toBeCloseTo(0, 3); expect(jug.max[2]).toBeCloseTo(45, 3);
  expect(jug.min[0]).toBeLessThan(-28); expect(jug.min[0]).toBeGreaterThan(-32); // l'anse
  expect(jug.max[0]).toBeGreaterThan(17); // le bec
  expect(jug.volume).toBeGreaterThan(4700); expect(jug.volume).toBeLessThan(5600);
  const floor = rayHits(jug.tris, [0.13, 0.07, -5], [0, 0, 1]);
  expect(floor.length).toBe(2); expect(floor[1] - floor[0]).toBeCloseTo(1, 1);
  for (const z of [8, 13, 30, 40]) { // vers +y : ni anse ni bec, la paroi seule (de biais : un peu plus que 1)
    const h = rayHits(jug.tris, [0.13, 0, z], [0, 1, 0]);
    expect(h.length).toBe(2); expect(h[1] - h[0]).toBeGreaterThan(0.97); expect(h[1] - h[0]).toBeLessThan(1.3);
  }
  // L'intérieur est dégagé : aucun bout d'anse ne dépasse dans la cruche.
  for (const z of [9, 10.5, 28, 29.5]) expect(rayHits(jug.tris, [0, 0.11, z], [-1, 0, 0])[0]).toBeGreaterThan(9);
});
