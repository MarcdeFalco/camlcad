// Tutoriel public « Parametric Print in Place Hinge » (gzumwalt, Instructables :
// https://www.instructables.com/Parametric-Print-in-Place-Hinge/) au clic humain : charnière
// imprimée assemblée, sept nœuds de Ø6 sur 42, rotules de Ø4 dans des logements de Ø4,8 (jeu 0,4
// partout), deux ailes de 2 d'épaisseur. Le tutoriel donne un modèle paramétrique tout fait ; on le
// refait ici aux primitives : boîte, cylindre d'axe X, sphère, réseaux, deux composants. Les deux
// ailes ne doivent se toucher nulle part (pas d'interférence) pour s'imprimer sans support.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, triangles, waitEval } from './lib.js';
import { approach, partPoint, humanClick, where } from './lib7.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();

test('charnière à rotules imprimée en place : deux ailes, sept nœuds, jeu de 0,4', async ({ page }) => {
  test.setTimeout(300000);
  await open(page);
  const feats = (n) => expect(page.locator('#timeline .feat')).toHaveCount(n);
  const settle = () => page.waitForTimeout(500);
  const prim = async (kind, dims, [x, y, z], { axis, op } = {}) => {
    const t = await triangles(page);
    await cmd(page, kind);
    for (const [l, v] of Object.entries(dims)) await field(page, l).fill(String(v));
    const pos = page.locator('#dialog .xyz input'); for (const [i, v] of [x, y, z].entries()) await pos.nth(i).fill(String(v));
    if (axis) await field(page, 'Axe').selectOption(axis);
    if (op) await field(page, 'Opération').selectOption({ label: op });
    await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await waitEval(page, t); await settle();
    return (await page.locator('#timeline .feat').last().textContent()).trim();
  };
  const reseau = async (feat, n, pas) => {
    const t = await triangles(page);
    await page.locator('#timeline .feat', { hasText: feat }).click();
    await page.getByRole('button', { name: 'Réseau' }).click();
    await field(page, 'Direction 1').selectOption('X'); await field(page, 'Nombre 1').fill(String(n)); await field(page, 'Pas 1').fill(String(pas));
    await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await waitEval(page, t); await settle();
  };
  const component = async (name) => { await cmd(page, 'Composant'); await page.locator('#comp-name').fill(name); await ok(page); await expect(page.locator('#compbar')).toContainText(name); };
  const finish = async () => { await page.getByRole('button', { name: 'Terminer le composant' }).click(); await expect(page.locator('#compbar')).toBeHidden(); await page.waitForTimeout(800); };

  // Aile 1 : plaque, nœuds 1, 3, 5, 7 (cylindre + pont vers la plaque), rotules de Ø4 aux bouts.
  await component('aile 1');
  await prim('Boîte', { 'Longueur': 42, 'Largeur': 16.6, 'Hauteur': 2 }, [0, -20, 0]);
  await reseau(await prim('Cylindre', { 'Rayon': 3, 'Hauteur': 6 }, [0, 0, 3], { axis: 'x', op: 'Joindre' }), 4, 12);
  await reseau(await prim('Boîte', { 'Longueur': 6, 'Largeur': 3.4, 'Hauteur': 2 }, [0, -3.4, 0], { op: 'Joindre' }), 4, 12);
  await reseau(await prim('Sphère', { 'Rayon': 2 }, [6, 0, 3], { op: 'Joindre' }), 3, 12);
  await reseau(await prim('Sphère', { 'Rayon': 2 }, [12, 0, 3], { op: 'Joindre' }), 3, 12);
  await shot(page, 'web-rotules-1-aile1');
  await finish();
  // Aile 2 : plaque de l'autre côté, nœuds 2, 4, 6 raccourcis du jeu, logements de Ø4,8 coupés.
  await component('aile 2');
  await prim('Boîte', { 'Longueur': 42, 'Largeur': 16.6, 'Hauteur': 2 }, [0, 3.4, 0]);
  await reseau(await prim('Cylindre', { 'Rayon': 3, 'Hauteur': 5.2 }, [6.4, 0, 3], { axis: 'x', op: 'Joindre' }), 3, 12);
  await reseau(await prim('Boîte', { 'Longueur': 5.2, 'Largeur': 3.4, 'Hauteur': 2 }, [6.4, 0, 0], { op: 'Joindre' }), 3, 12);
  await reseau(await prim('Sphère', { 'Rayon': 2.4 }, [6, 0, 3], { op: 'Couper' }), 3, 12);
  await reseau(await prim('Sphère', { 'Rayon': 2.4 }, [12, 0, 3], { op: 'Couper' }), 3, 12);
  await shot(page, 'web-rotules-2-aile2');
  await finish();
  // Aucune interférence : les ailes restent où elles ont été dessinées, imbriquées.
  await expect.poll(() => page.evaluate(() => window.camlcadMech?.state?.inter?.length ?? -1)).toBe(0);
  await page.locator('#home').click(); await settle(); await page.keyboard.press('f'); await settle();
  await shot(page, 'web-rotules-3-charniere');
  const m = await exportStl(page);
  // Le long de l'axe : aile 1 de 0 à 8 (nœud et rotule), aile 2 de 8,4 à 9,6 (entre ses deux
  // logements), aile 1 de 10 à 20, etc. : 0,4 de jeu entre chaque rotule et son logement.
  const xs = rayHits(m.tris, [-5, 0.013, 3.007], [1, 0, 0]).map((t) => Math.round((t - 5) * 100) / 100);
  expect(xs).toEqual([0, 8, 8.4, 9.6, 10, 20, 20.4, 21.6, 22, 32, 32.4, 33.6, 34, 42]);

  // Pivot en place par le bout du dernier nœud (centre du cercle), aile 2 cliquée n'importe où ; de 0
  // à 180° (aile 2 rabattue sur l'aile 1) : aucune interférence sur toute la course.
  await page.getByRole('button', { name: 'MÉCANISME' }).click();
  await page.getByRole('button', { name: 'Liaison' }).click(); await page.locator('#joint-here').check();
  await approach(page, () => partPoint(page, 'aile 1', [42, 0, 5.5]), 14); await humanClick(page, await partPoint(page, 'aile 1', [42, 0, 5.5]));
  await humanClick(page, await partPoint(page, 'aile 2', [20, 12, 2]));
  await expect(page.locator('#joint-hint')).toContainText('restent là où elles sont dessinées');
  await page.locator('#joint-lo').fill('0'); await page.locator('#joint-hi').fill('180');
  await shot(page, 'web-rotules-4-pivot');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  expect(await page.locator('.cm-content').innerText()).toMatch(/Joint\.revolute ~name:"pivot_aile 2" ~limits:\(0\., 180\.\)/);
  await expect.poll(() => page.evaluate(() => window.camlcadMech.state?.coords?.length ?? 0)).toBe(1);
  const fixe = await where(page, 'aile 2');
  await page.getByRole('button', { name: 'Interférences' }).click();
  await page.locator('#dialog .drow', { hasText: 'Articulation' }).locator('select').selectOption({ index: 0 });
  await page.locator('#inter-course').click();
  await expect(page.locator('#course-list li')).toHaveText(['Aucune interférence de 0 à 180 °.'], { timeout: 90000 });
  expect(await where(page, 'aile 2')).toEqual(fixe);
});
