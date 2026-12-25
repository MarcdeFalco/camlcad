// Habitué de Fusion, quatrième parcours : une toupie porte-clés imprimée en place, en deux couleurs.
// Un anneau percé et lamé dessus et dessous ; un axe à collerettes dessiné dedans, 0,3 mm de jeu ;
// jeux contrôlés (« Clearance »), couleur de l'axe par l'Apparence, pivot, impression et 3MF.
// Gênes corrigées : le lamage cliqué sur la face à côté du trou ne se centrait pas sur lui (le centre
// d'un trou est dans le vide) ; la face du dessous de l'anneau n'était reconnue qu'en tranche
// (triangles effilés entre deux cercles facettés) ; « clearance » ne trouvait pas les Jeux ;
// l'Apparence, un composant choisi, ne changeait que la vue, pas la couleur du composant.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, code, humanClick, sel, ok, component, partPoint, where, inter, worldPoint, settle, sketchOn, circle, extrude, cylinder, turn } from './lib7.js';

// Lamage d'un clic sur la face, juste à côté du bord du trou.
const lamage = async (page, p) => {
  await cmd(page, 'Perçage'); await humanClick(page, await worldPoint(page, p));
  await expect(page.locator('#dialog')).toContainText('PERÇAGE');
  await expect(page.locator('#dialog')).toContainText('centre du bord rond Ø12');
  await sel(page, 'Type').selectOption({ label: 'Lamage' }); await sel(page, 'Diamètre').fill('12');
  await sel(page, 'Ø lamage').fill('18'); await sel(page, 'Prof. lamage').fill('2');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
};

test('toupie imprimée en place : lamages centrés au bord du trou, jeux, couleur du composant, 3MF en deux couleurs', async ({ page }) => {
  test.setTimeout(240000);
  await open(page, 'nouveau');
  await component(page, 'anneau');
  await sketchOn(page, 'Plan XY', [-25, -25, 25, 25]);
  await circle(page, 0, 0, 40); await circle(page, 0, 0, 12);
  await extrude(page, 8); await settle(page);
  await lamage(page, [7.5, 0, 8]);
  await expect.poll(() => code(page)).toContain('"haut"');
  await turn(page, 'Dessous');
  await lamage(page, [7.5, 0, 0]);
  await expect.poll(() => code(page)).toContain('"bas"');
  // Les deux lamages sont sur l'axe du trou, pas là où l'on a cliqué.
  expect((await code(page)).match(/cylinder ~r:9\. ~h:2\.01 [^\n]*translate \(Geom\.V3\.v 0\. 0\. 0\.\) \|> place repere/g)).toHaveLength(2);
  await turn(page, 'iso'); await shot(page, 'debutant-toupie-anneau');
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await expect(page.locator('#compbar')).toBeHidden();

  // L'axe, dessiné dans l'anneau : Ø11,4 dans le trou de 12, collerettes Ø17,4 dans les lamages de 18.
  await component(page, 'axe');
  await cylinder(page, 5.7, 8, [0, 0, 0]); await expect(page.locator('#timeline .feat', { hasText: 'cylindre' })).toHaveCount(1);
  await cylinder(page, 8.7, 1.7, [0, 0, 6.3], 'Joindre'); await expect(page.locator('#timeline .feat', { hasText: 'cylindre' })).toHaveCount(2);
  await cylinder(page, 8.7, 1.7, [0, 0, 0], 'Joindre'); await expect(page.locator('#timeline .feat', { hasText: 'cylindre' })).toHaveCount(3);
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await expect(page.locator('#compbar')).toBeHidden();
  await expect.poll(() => where(page, 'axe', [0, 0, 4])).toEqual([0, 0, 4]); // imprimé en place : il reste dans l'anneau
  expect(await inter(page)).toHaveLength(0);

  // Jeux, cherchés sous le nom de Fusion.
  await page.keyboard.press('/'); await page.keyboard.type('clearance'); await page.keyboard.press('Enter');
  await expect(page.locator('#gap-list')).toContainText(/anneau et axe : 0\.[23]\d mm/);
  await expect(page.locator('#gap-list')).not.toContainText('trop serré');
  await page.getByRole('button', { name: 'Fermer' }).click(); await expect(page.locator('#dialog')).toBeHidden();

  // Axe choisi, Apparence : c'est la couleur du composant qui change, dans le code.
  await page.locator('#tree .row', { hasText: 'axe' }).click();
  await page.keyboard.press('/'); await page.keyboard.type('appearance'); await page.keyboard.press('Enter');
  await expect(page.locator('#look-target')).toHaveText('axe');
  await page.locator('#looks [data-look="rouge"]').click();
  await expect.poll(() => code(page)).toContain('Part.make ~color:(201, 48, 44) "axe"');
  await page.getByRole('button', { name: 'Fermer' }).click();
  expect(await code(page)).toContain('Part.make ~color:(140, 154, 168) "anneau"');

  // Pivot : le cercle de l'axe, puis celui de l'anneau ; l'axe reste en place.
  await page.getByRole('button', { name: 'Liaison' }).click(); await sel(page, 'Type').selectOption({ label: 'Pivot (rotation)' });
  await humanClick(page, await partPoint(page, 'axe', [0, 0, 8]));
  await humanClick(page, await partPoint(page, 'anneau', [0, 15, 8]));
  await expect(sel(page, 'Port 1')).toContainText('cercle'); await expect(sel(page, 'Port 2')).toContainText('cercle');
  await shot(page, 'debutant-toupie-pivot');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => code(page)).toContain('Joint.revolute');
  expect(await where(page, 'axe', [0, 0, 4])).toEqual([0, 0, 4]);

  // Impression en place : deux corps séparés ; 3MF, un filament par couleur.
  await page.getByRole('button', { name: /Impression 3D/ }).click();
  await expect(page.locator('#dialog')).toContainText('2 corps, séparés');
  await shot(page, 'debutant-toupie-impression');
  await page.getByRole('button', { name: 'Annuler' }).click(); await expect(page.locator('#dialog')).toBeHidden();
  await page.locator('#export-3mf').click();
  await expect(page.locator('#dialog')).toContainText('Un par couleur (2)');
  await shot(page, 'debutant-toupie-3mf');
});
