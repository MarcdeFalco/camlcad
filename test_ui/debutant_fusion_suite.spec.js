// Suite du premier contact d'un habitué de Fusion (debutant_support_mural) : les trois gênes notées
// sans correction. Congé et chanfrein sur plusieurs arêtes d'un coup, commande retrouvée par son nom
// de Fusion (« Snap Fit » → Clip), aperçu d'un perçage traversant arrêté juste après la pièce.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, code, worldPoint, humanClick, triangles, sel, ok } from './lib7.js';

const bloc = async (page) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte'); await sel(page, 'Longueur').fill('40'); await sel(page, 'Largeur').fill('30'); await sel(page, 'Hauteur').fill('10'); await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Ajuster');
};
const hint = (page) => page.locator('#dialog .drow', { hasText: /Arête/ }).locator('.hint');

test('congé sur trois arêtes d’un coup : une étape, un rayon', async ({ page }) => {
  await bloc(page);
  await cmd(page, 'Congé'); await humanClick(page, await worldPoint(page, [20, 0, 10]));
  await expect(page.locator('#dialog')).toContainText('CONGÉ');
  await expect(hint(page)).toContainText('cliquez d’autres arêtes');
  // Les autres arêtes se cliquent dans la vue, dialogue ouvert, comme dans Fusion.
  await humanClick(page, await worldPoint(page, [0, 15, 10])); await expect(hint(page)).toContainText('2 arêtes vives');
  await humanClick(page, await worldPoint(page, [0, 0, 5])); await expect(hint(page)).toContainText('3 arêtes vives');
  // Recliquer une arête prise la retire, la reprendre la remet.
  await humanClick(page, await worldPoint(page, [0, 15, 10])); await expect(hint(page)).toContainText('2 arêtes');
  await humanClick(page, await worldPoint(page, [0, 15, 10])); await expect(hint(page)).toContainText('3 arêtes');
  await sel(page, 'Rayon').fill('3');
  await shot(page, 'debutant-conge-trois-aretes-apercu');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => code(page)).toContain('Shape.union [');
  const c = await code(page);
  expect(c.match(/let rayon = 3\. in/g)).toHaveLength(1);
  expect(c.match(/let repere = /g)).toHaveLength(3);
  await expect(page.locator('#timeline .feat')).toHaveCount(2);
  await expect.poll(() => triangles(page)).toBeGreaterThan(60);
  await shot(page, 'debutant-conge-trois-aretes');

});

test('chanfrein sur deux arêtes : une étape, une distance', async ({ page }) => {
  await bloc(page);
  await cmd(page, 'Chanfrein'); await humanClick(page, await worldPoint(page, [20, 0, 10]));
  await expect(page.locator('#dialog')).toContainText('CHANFREIN');
  await humanClick(page, await worldPoint(page, [0, 15, 10])); await expect(hint(page)).toContainText('2 arêtes vives');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect(page.locator('#timeline .feat')).toHaveCount(2);
  const c = await code(page);
  expect(c.match(/let distance = /g)).toHaveLength(1); expect(c.match(/let repere = /g)).toHaveLength(2);
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
});

test('recherche de commande : « snap » trouve Clip, « shell » la coque, Entrée la lance', async ({ page }) => {
  await bloc(page);
  await page.keyboard.press('/');
  const box = page.locator('#cmd-search');
  await expect(box).toBeVisible();
  await page.keyboard.type('snap');
  const first = box.locator('li').first();
  await expect(first).toContainText('Clip'); await expect(first).toContainText('Fusion : Snap Fit');
  await shot(page, 'debutant-recherche-snap');
  await page.keyboard.press('Enter');
  await expect(box).toBeHidden();
  await expect(page.locator('body')).toContainText('Cliquez la face plane où poser le clip');
  await page.keyboard.press('Escape');
  // Le bouton de la barre, puis un nom anglais et un mot de l'infobulle.
  await page.locator('#cmd-search-btn').click();
  await page.keyboard.type('shell'); await expect(box.locator('li').first()).toContainText('Coque');
  await page.keyboard.press('Escape'); await expect(box).toBeHidden();
  await page.keyboard.press('/'); await page.keyboard.type('perc');
  await expect(box.locator('li').first()).toContainText('Perçage');
  await page.keyboard.press('Enter');
  await expect(page.locator('body')).toContainText('Cliquez sur une face plane, à l’endroit du perçage');
});

test('aperçu d’un perçage traversant et de son réseau : arrêté à 1 mm de la pièce', async ({ page }) => {
  await bloc(page);
  await cmd(page, 'Perçage'); await humanClick(page, await worldPoint(page, [10, 10, 10]));
  await expect(page.locator('#dialog')).toContainText('PERÇAGE');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect(page.locator('#timeline .feat', { hasText: /percage\d/ })).toHaveCount(1);
  await cmd(page, 'Réseau'); await expect(page.locator('#dialog')).toContainText(/RÉSEAU · percage\d/);
  // L'outil suit la face, long de 1000 mm : son aperçu est coupé aux bords de la pièce, plus 1 mm.
  const clip = await page.evaluate(() => {
    const out = []; window.camlcadDialogs.preview.traverse((o) => { if (o.isMesh) out.push((o.material.clippingPlanes ?? []).map((p) => [...p.normal.toArray(), p.constant].map((v) => Math.round(v * 100) / 100 + 0))); });
    return out;
  });
  expect(clip.length).toBeGreaterThan(0);
  for (const planes of clip) expect(planes).toEqual([[1, 0, 0, 1], [-1, 0, 0, 41], [0, 1, 0, 1], [0, -1, 0, 31], [0, 0, 1, 1], [0, 0, -1, 11]]);
  await shot(page, 'debutant-reseau-percage-apercu');
});
