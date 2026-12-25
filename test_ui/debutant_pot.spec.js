// Habitué de Fusion, cinquième parcours : un pot à couvercle vissé, imprimé en deux pièces.
// Pot (cylindre évidé, « Shell »), filet de pas 3 sur le haut (« Thread ») ; couvercle dessiné en
// place, évidé par-dessous, taraudé au même pas ; liaison vis ; impression à plat, faces proposées.
// Gênes corrigées : la vis, accrochée au bord du pot et au haut du couvercle déjà sur le même axe,
// retournait le couvercle sous le pot (il fallait penser à « En place ») ; son pas restait à 1 mm
// au lieu de celui du filetage.
import { test, expect } from './fixtures.js';
import { open, shot, code, humanClick, sel, ok, component, partPoint, where, inter, worldPoint, settle, cylinder, turn } from './lib7.js';

const longueur = (page) => page.locator('#dialog .drow').filter({ has: page.locator('label', { hasText: /^Longueur$/ }) }).locator('input');
const coque = async (page, face) => {
  await page.keyboard.press('/'); await page.keyboard.type('shell'); await page.keyboard.press('Enter');
  await expect(page.locator('#dialog')).toContainText('COQUE');
  await humanClick(page, await worldPoint(page, face)); await expect(page.locator('#shell-faces li button')).toHaveCount(1);
  await sel(page, 'Épaisseur').fill('2'); await ok(page); await expect(page.locator('#dialog')).toBeHidden();
};
const filetage = async (page, p) => {
  await page.keyboard.press('/'); await page.keyboard.type('thread'); await page.keyboard.press('Enter');
  await humanClick(page, await worldPoint(page, p)); await expect(page.locator('#dialog')).toContainText('FILETAGE');
};

test('pot à couvercle vissé : la vis garde le couvercle en place et prend le pas du filetage', async ({ page }) => {
  test.setTimeout(240000);
  await open(page, 'nouveau');
  await component(page, 'pot');
  await cylinder(page, 20, 30, [0, 0, 0]); await expect(page.locator('#timeline .feat')).toHaveCount(1); await settle(page);
  await coque(page, [0, 0, 30]); await expect(page.locator('#timeline .feat')).toHaveCount(2); await settle(page);
  // Filet de pas 3 sur les 10 mm du haut.
  await filetage(page, [0, -20, 25]);
  await expect(page.locator('#dialog')).toContainText('arbre Ø40');
  await sel(page, 'Pas').fill('3'); await sel(page, 'Toute la longueur').uncheck(); await longueur(page).fill('10');
  await sel(page, 'Depuis').selectOption({ label: 'le haut' });
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => code(page)).toContain('Cad_parts.Thread.cut ~pitch:3. ~h:10. ~far:true');
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await expect(page.locator('#compbar')).toBeHidden();

  // Couvercle dessiné en place sur le pot, évidé par-dessous, taraudé au même pas (Ø41 : 0,5 mm de jeu au rayon).
  await component(page, 'couvercle');
  await cylinder(page, 22.5, 12, [0, 0, 20]); await expect.poll(() => code(page)).toContain('cylinder ~r:22.5');
  await turn(page, 'Dessous'); await coque(page, [0, 0, 20]);
  await filetage(page, [0, -20.5, 25]);
  await expect(page.locator('#dialog')).toContainText('trou Ø41');
  await sel(page, 'Pas').fill('3'); await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => code(page)).toContain('Cad_parts.Thread.sleeve ~pitch:3.');
  await page.getByRole('button', { name: 'Terminer le composant' }).click(); await expect(page.locator('#compbar')).toBeHidden();
  await expect.poll(() => where(page, 'couvercle', [0, 0, 31])).toEqual([0, 0, 31]);
  expect(await inter(page)).toHaveLength(0);

  // Vis : bord du bas du pot, puis le haut du couvercle. Même axe : le couvercle reste vissé où il est.
  await turn(page, 'iso');
  await page.getByRole('button', { name: 'Liaison' }).click(); await sel(page, 'Type').selectOption({ label: 'Vis (rotation et avance)' });
  await humanClick(page, await partPoint(page, 'pot', [0, -10, 0.5]));
  await humanClick(page, await partPoint(page, 'couvercle', [0, 0, 32]));
  await expect(sel(page, 'Port 1')).toContainText('cercle ⌀40'); await expect(sel(page, 'Port 2')).toContainText('cercle ⌀45');
  await expect(page.locator('#dialog')).toContainText('la pièce 2 reste où elle est dessinée');
  await expect(page.locator('#joint-pitch')).toHaveValue('3');
  expect(await where(page, 'couvercle', [0, 0, 31])).toEqual([0, 0, 31]);
  // Un tour : le couvercle avance d'un pas.
  await page.locator('#joint-init').fill('360');
  await expect.poll(async () => Math.abs((await where(page, 'couvercle', [0, 0, 31]))[2] - 31)).toBeCloseTo(3, 2);
  await page.locator('#joint-init').fill('');
  await shot(page, 'debutant-pot-vis');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => code(page)).toContain('Joint.screw ~name:"vis_couvercle" ~pitch:3.');
  await expect.poll(() => where(page, 'couvercle', [0, 0, 31])).toEqual([0, 0, 31]);
  await shot(page, 'debutant-pot');

  // Impression à plat : le couvercle est retourné sur son dessus.
  await page.getByRole('button', { name: /Impression 3D/ }).click();
  await page.locator('#dialog .drow', { hasText: 'Disposition' }).locator('select').selectOption({ label: 'À plat, un objet par pièce' });
  await page.getByRole('button', { name: 'Proposer les faces' }).click();
  await expect(page.locator('#dialog')).toContainText('Posées sur une face choisie : couvercle');
  await shot(page, 'debutant-pot-impression');
});
