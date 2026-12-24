// Tutoriel public « Designing a Parametric Print in Place Hinged Container » (gzumwalt,
// Instructables : https://www.instructables.com/Designing-a-Parametric-Print-in-Place-Hinged-Conta/)
// au clic humain : paramètres d'abord (largeur, profondeur, hauteur, épaisseur, jeu), fond et
// couvercle en coque, charnière à rotules imprimée en place, pivot et ouverture. Toutes les cotes
// et positions sont tapées en expressions des paramètres : changer la largeur refait la boîte entière.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, triangles, waitEval, code } from './lib.js';
import { approach, partPoint, humanClick, worldPoint, where, turn, settle } from './lib7.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();

test('boîte à charnière paramétrique imprimée en place', async ({ page }) => {
  test.setTimeout(400000);
  await open(page);
  const prim = async (kind, dims, xyz, { axis, op } = {}) => {
    const t = await triangles(page);
    await cmd(page, kind);
    for (const [l, v] of Object.entries(dims)) await field(page, l).fill(String(v));
    const pos = page.locator('#dialog .xyz input'); for (const [i, v] of xyz.entries()) await pos.nth(i).fill(String(v));
    if (axis) await field(page, 'Axe').selectOption(axis);
    if (op) await field(page, 'Opération').selectOption({ label: op });
    await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await waitEval(page, t); await settle(page);
  };
  const component = async (name) => { await cmd(page, 'Composant'); await page.locator('#comp-name').fill(name); await ok(page); await expect(page.locator('#compbar')).toContainText(name); };
  const finish = async () => { await page.getByRole('button', { name: 'Terminer le composant' }).click(); await expect(page.locator('#compbar')).toBeHidden(); await page.waitForTimeout(800); };
  const shell = async (at) => {
    await cmd(page, 'Coque'); await page.locator('#dialog .drow input:not([type=checkbox])').fill('epaisseur');
    await humanClick(page, await worldPoint(page, at)); await expect(page.locator('#shell-faces li button')).toHaveCount(1);
    const t = await triangles(page); await ok(page); await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t); await settle(page);
  };

  // 1. Paramètres (étape « Dimensioning »).
  await page.getByRole('button', { name: 'Paramètres' }).click();
  for (const [n, v] of [['largeur', 60], ['profondeur', 40], ['hauteur', 20], ['epaisseur', 2], ['jeu', 0.4]]) {
    await page.locator('#param-new-name').fill(n); await page.locator('#param-new-value').fill(String(v));
    await page.getByRole('button', { name: '+ Ajouter' }).click();
    await expect.poll(() => code(page)).toContain(`let%param ${n} = ${v}`);
  }
  // Dans l'ordre où on les a créés (ils s'empilaient à l'envers avant).
  await expect(page.locator('#dialog .prow .pname')).toHaveText(['largeur', 'profondeur', 'hauteur', 'epaisseur', 'jeu']);
  await ok(page);

  // 2. Fond : boîte, coque ouverte par le haut ; 3. nœuds extérieurs de la charnière, à mi-hauteur derrière.
  await component('fond');
  await prim('Boîte', { 'Longueur': 'largeur', 'Largeur': 'profondeur', 'Hauteur': 'hauteur/2' }, [0, 0, 0]);
  await page.getByRole('button', { name: 'Ajuster' }).click(); await settle(page);
  await shell([30, 20, 10]);
  await shot(page, 'web-boite-1-fond');
  await prim('Cylindre', { 'Rayon': 3, 'Hauteur': 'largeur/6' }, [0, 'profondeur+3', 'hauteur/2'], { axis: 'x', op: 'Joindre' });
  await prim('Cylindre', { 'Rayon': 3, 'Hauteur': 'largeur/6' }, ['largeur*5/6', 'profondeur+3', 'hauteur/2'], { axis: 'x', op: 'Joindre' });
  await prim('Boîte', { 'Longueur': 'largeur/6', 'Largeur': 3, 'Hauteur': 3 }, [0, 'profondeur', 'hauteur/2-3'], { op: 'Joindre' });
  await prim('Boîte', { 'Longueur': 'largeur/6', 'Largeur': 3, 'Hauteur': 3 }, ['largeur*5/6', 'profondeur', 'hauteur/2-3'], { op: 'Joindre' });
  // 4. Rotules au bout des nœuds, tournées vers le milieu.
  await prim('Sphère', { 'Rayon': 2 }, ['largeur/6', 'profondeur+3', 'hauteur/2'], { op: 'Joindre' });
  await prim('Sphère', { 'Rayon': 2 }, ['largeur*5/6', 'profondeur+3', 'hauteur/2'], { op: 'Joindre' });
  await shot(page, 'web-boite-2-charniere-fond');
  await finish();

  // 5. Couvercle posé au-dessus, du jeu entre les deux ; coque ouverte par le dessous.
  await component('couvercle');
  await prim('Boîte', { 'Longueur': 'largeur', 'Largeur': 'profondeur', 'Hauteur': 'hauteur/2' }, [0, 0, 'hauteur/2+jeu']);
  await turn(page, 'Dessous'); await page.keyboard.press('f'); await settle(page);
  await shell([30, 20, 10.4]);
  await turn(page, 'iso');
  // 6. Nœud du milieu, raccourci du jeu de chaque côté, logements de rotule ; 7. pont vers le couvercle.
  await prim('Cylindre', { 'Rayon': 3, 'Hauteur': 'largeur*2/3-2*jeu' }, ['largeur/6+jeu', 'profondeur+3', 'hauteur/2'], { axis: 'x', op: 'Joindre' });
  await prim('Boîte', { 'Longueur': 'largeur*2/3-2*jeu', 'Largeur': 3, 'Hauteur': '3-jeu' }, ['largeur/6+jeu', 'profondeur', 'hauteur/2+jeu'], { op: 'Joindre' });
  await prim('Sphère', { 'Rayon': '2+jeu' }, ['largeur/6', 'profondeur+3', 'hauteur/2'], { op: 'Couper' });
  await prim('Sphère', { 'Rayon': '2+jeu' }, ['largeur*5/6', 'profondeur+3', 'hauteur/2'], { op: 'Couper' });
  await shot(page, 'web-boite-3-couvercle');
  await finish();
  await expect.poll(() => page.evaluate(() => window.camlcadMech?.state?.inter?.length ?? -1)).toBe(0);

  // Le long de l'axe de la charnière : fond 0..12 (nœud et rotule jusqu'à 12), couvercle 10,4..49,6
  // creusé de ses logements, fond 48..60. Jeu de 0,4 autour de chaque rotule.
  const axe = async () => {
    const m = await exportStl(page);
    return rayHits(m.tris, [-5, 43.013, 10.007], [1, 0, 0]).map((t) => Math.round((t - 5) * 100) / 100);
  };
  expect(await axe()).toEqual([0, 12, 12.4, 47.6, 48, 60]);

  // 8. Pivot en place par le bout du nœud de droite ; le couvercle s'ouvre jusqu'à 110° sans toucher.
  await page.getByRole('button', { name: 'MÉCANISME' }).click();
  await page.getByRole('button', { name: 'Liaison' }).click(); await page.locator('#joint-here').check();
  await approach(page, () => partPoint(page, 'fond', [60, 43, 12.5]), 14); await humanClick(page, await partPoint(page, 'fond', [60, 43, 12.5]));
  await approach(page, () => partPoint(page, 'couvercle', [40, 20, 20.4]), 8); await humanClick(page, await partPoint(page, 'couvercle', [40, 20, 20.4]));
  await expect(page.locator('#joint-hint')).toContainText('restent là où elles sont dessinées');
  await page.locator('#joint-lo').fill('-110'); await page.locator('#joint-hi').fill('0');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.camlcadMech.state?.coords?.length ?? 0)).toBe(1);
  await page.getByRole('button', { name: 'Interférences' }).click();
  await page.locator('#inter-course').click();
  await expect(page.locator('#course-list li')).toHaveText(['Aucune interférence de -110 à 0 °.'], { timeout: 90000 });
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Mouvement' }).click();
  const slider = page.locator('#dialog input[type=range]').first();
  await slider.evaluate((i) => { i.value = -90; i.dispatchEvent(new Event('input')); });
  // Ouvert à 90° : le devant du couvercle (y = 0, z = 20,4) passe derrière, au-dessus de l'axe.
  await expect.poll(async () => (await where(page, 'couvercle', [30, 0, 20.4]))[2]).toBeGreaterThan(50);
  await page.locator('#home').click(); await settle(page); await page.keyboard.press('f'); await settle(page);
  await shot(page, 'web-boite-4-ouverte');
  await slider.evaluate((i) => { i.value = 0; i.dispatchEvent(new Event('input')); });
  await page.getByRole('button', { name: 'Fermer' }).click();

  // Paramétrique : largeur 80, la boîte et sa charnière suivent (nœuds de 80/6, logements au jeu).
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#dialog .prow', { hasText: 'largeur' }).locator('input[type=number]').first().fill('80');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.camlcadMech.state.meshes.map((o) => { o.geometry.computeBoundingBox(); return Math.round(o.geometry.boundingBox.max.x * 100) / 100; })), { timeout: 60000 }).toEqual([80, 80]);
  expect(await axe()).toEqual([0, 15.33, 15.73, 64.27, 64.67, 80]);
});
