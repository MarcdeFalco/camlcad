// Chasse aux bugs (décembre 2026) : gestes hors des parcours des tutoriels, qui faisaient perdre
// du travail ou bloquaient. Chaque test a d'abord échoué sur l'interface d'avant la correction.
// Faces et plans référencés : perçage et bossage qui suivent, suppression refusée tant que ça sert.
import { test, expect } from './fixtures.js';
import { open, clickSketch, worldPoint, clickAt, code, triangles, cmd } from './lib.js';

test('un perçage posé sur une face la suit quand la pièce change', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click(); // 20 × 20 × 10
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Perçage' }).click();
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await expect(page.locator('#dialog')).toContainText('PERÇAGE');
  await page.getByRole('button', { name: 'OK' }).click(); // Ø 5, traversant
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
  expect(await code(page)).toMatch(/Face\.on boite1 "haut"/);
  const vol = async () => { await cmd(page, 'Propriétés'); const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]); await page.getByRole('button', { name: 'Fermer' }).click(); return v; };
  // La boîte monte à 25 mm : le trou reste débouchant, de haut en bas.
  await page.locator('#timeline .feat', { hasText: 'boite1' }).dblclick();
  const h = page.locator('#dialog .lit input[type=number]').nth(2);
  await h.fill('25'); await h.press('Tab');
  await expect.poll(() => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return Math.round(g.boundingBox.max.z); })).toBe(25);
  await page.getByRole('button', { name: 'Fermer' }).click();
  expect(await vol()).toBeCloseTo((400 - Math.PI * 6.25) * 25 / 1000, 1);
});

test('pousser / tirer une face : le bossage suit la face quand la pièce change', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click(); // 20 × 20 × 10
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Pousser/tirer');
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await expect(page.locator('#dialog')).toContainText('POUSSER');
  await page.getByRole('button', { name: 'OK' }).click(); // tirer de 5 mm
  await expect.poll(() => code(page)).toMatch(/let repere = Face\.on boite1 "haut" in/);
  const top = () => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return Math.round(g.boundingBox.max.z); });
  await expect.poll(top).toBe(15);
  await page.locator('#timeline .feat', { hasText: 'boite1' }).dblclick();
  const h = page.locator('#dialog .lit input[type=number]').nth(2);
  await h.fill('25'); await h.press('Tab');
  await expect.poll(top).toBe(30); // collé sur le dessus, pas resté à 10–15 mm
});

test('menu d’une esquisse du navigateur : supprimer, refusé tant qu’elle sert', async ({ page }) => {
  await open(page, 'nouveau');
  const draw = async (x0) => {
    await page.getByRole('button', { name: 'Esquisse' }).click();
    await clickAt(page, await worldPoint(page, [30, 30, 0]));
    await page.locator('[data-tool=rect]').click();
    await clickSketch(page, x0, -10); await clickSketch(page, x0 + 10, 0);
  };
  await draw(-30);
  await page.getByRole('button', { name: 'Extruder' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await draw(0);
  await page.getByRole('button', { name: 'Terminer l\'esquisse' }).click(); // gardée seule
  const row = (n) => page.locator('#tree .row', { hasText: n });
  await expect(row('esquisse2')).toBeVisible();
  // Utilisée par l'extrusion : refusée.
  await row('esquisse1').click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.locator('#notice')).toContainText('sert encore');
  // Gardée seule : supprimée, avec son plan.
  await row('esquisse2').click({ button: 'right' });
  await expect(page.locator('#ctxmenu')).toContainText('Modifier l’esquisse');
  await page.locator('#ctxmenu').getByRole('button', { name: 'Supprimer' }).click();
  await expect(row('esquisse2')).toHaveCount(0);
  const c = await code(page);
  expect(c).not.toContain('esquisse2');
  expect(c).not.toMatch(/let plan2 =/);
  await expect(page.locator('#status')).toContainText('12 triangles');
  // Menu → Extruder : l'esquisse 1 est reprise pour une nouvelle extrusion.
  await row('esquisse1').click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Extruder' }).click();
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
});

test('menu d’un plan de construction : supprimer, refusé tant qu’une esquisse y est posée', async ({ page }) => {
  await open(page, 'nouveau');
  for (const d of ['10', '20']) {
    await page.getByRole('button', { name: 'Plan décalé' }).click();
    await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').fill(d);
    await page.getByRole('button', { name: 'OK' }).click();
  }
  await expect.poll(() => code(page)).toContain('Geom.Plane.offset 20.');
  const row = (n) => page.locator('#tree .row', { hasText: n });
  // Une esquisse gardée sur plan1.
  await row('plan1').click();
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -10, -10); await clickSketch(page, 0, 0);
  await page.getByRole('button', { name: 'Terminer l\'esquisse' }).click();
  await expect(page.locator('#tree .row', { hasText: /^\W*esquisse\d/ })).toHaveCount(1);
  await row('plan1').click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.locator('#notice')).toContainText('sert encore');
  await row('plan2').click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Supprimer' }).click();
  await expect(row('plan2')).toHaveCount(0);
  expect(await code(page)).not.toContain('offset 20.');
  await expect(page.locator('#status')).not.toHaveClass(/err/);
});

test('une esquisse posée sur une face renumérotée est signalée', async ({ page }) => {
  await open(page, 'nouveau');
  const model = (pts) => `open Cad\nlet model : Shape.t Doc.t =\n  let%feat e = Shape.(extrude ~h:10. (Profile.polygon [ ${pts} ])) in\n  let p = Face.frame e 2 in\n  let%feat c = Shape.(cylinder ~r:2. ~h:5. () |> translate (Geom.V3.v 5. 5. 0.) |> place p) in\n  Doc.return Shape.(e + c)\n`;
  const type = async (t) => { await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.insertText(t); };
  await type(model('Geom.V2.v 0. 0.; Geom.V2.v 20. 0.; Geom.V2.v 20. 20.; Geom.V2.v 0. 20.'));
  await expect.poll(() => triangles(page)).toBeGreaterThan(12); // pavé et cylindre évalués
  // Un sommet ajouté au début du profil : le flanc 2 n'est plus celui de devant.
  await type(model('Geom.V2.v 0. 0.; Geom.V2.v 10. (-5.); Geom.V2.v 20. 0.; Geom.V2.v 20. 20.; Geom.V2.v 0. 20.'));
  await expect(page.locator('#notice')).toContainText('la face e 2 n\'est plus la même');
});

test('supprimer temporairement une étape qui porte un perçage : le modèle s’évalue encore', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click(); await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').first().fill('30');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(24);
  await page.getByRole('button', { name: 'Perçage' }).click();
  await clickAt(page, await worldPoint(page, [10, 10, 10])); // sur boite1
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('Face.on boite1 "haut"');
  await page.locator('#timeline .feat', { hasText: 'boite1' }).click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Désactiver' }).click();
  await expect.poll(() => code(page)).toContain('[@@suppress]');
  await expect(page.locator('#status')).toContainText('12 triangles'); // il reste boite2
  await expect(page.locator('#status')).not.toHaveClass(/err/);
});

test('pousser / tirer le flanc d’un cylindre : refusé (pas d’ailette tirée d’une facette)', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Cylindre');
  await page.getByRole('button', { name: 'OK' }).click(); // r 10, h 10, centré sur l'origine
  await expect.poll(() => triangles(page)).toBeGreaterThan(20);
  const before = await code(page);
  await cmd(page, 'Pousser/tirer');
  await clickAt(page, await worldPoint(page, [0, -10, 5])); // flanc avant
  await expect(page.locator('#notice')).toContainText('cette face est courbe');
  await expect(page.locator('#dialog')).toBeHidden();
  expect(await code(page)).toBe(before);
  await cmd(page, 'Pousser/tirer'); // le dessus, plan, reste possible
  await clickAt(page, await worldPoint(page, [0, 0, 10]));
  await expect(page.locator('#dialog')).toContainText('POUSSER');
});
