// Cube pliant au clic, 4 : un chiffre d'une autre couleur incrusté sous chaque plaque (la face
// visible une fois le cube fermé), puis l'export 3MF, un filament par couleur.
import { test, expect } from './fixtures.js';
import { readFile } from 'node:fs/promises';
import { cmd, humanClick, worldPoint } from './lib.js';
import { atelier } from './atelier.js';
import { etape, inter, reprendre, settle, turn } from './lib7.js';
import { gestes } from './cube_pliant.js';

test('chiffres incrustés et 3MF en couleurs', async ({ page }) => {
  test.setTimeout(150_000);
  const A = await atelier(page, 'cube4'), K = gestes(page, A);
  await reprendre(page, 'cube_pliant_3');
  // Milieu de chaque plaque, entre la languette et le bord : [x, y] du monde, et la cote tapée. Vue de dessous, y est renversé.
  const long = 'cote-e/2', digits = { fond: ['1', 0, 0, '0', '0'], droite: ['2', 24, 0, 'cote-1.2*e', '0'], couvercle: ['3', 53, 0, '2*cote-1.4*e', '0'], gauche: ['4', -25, 0, `-(${long})+e/2`, '0'], arriere: ['5', 0, 25, '-jeu', `-(${long})+e/2`], avant: ['6', 0, -25, '-jeu', `${long}-e/2`] };
  for (const [name, [s, x, y, X, Y]] of Object.entries(digits)) {
    await K.open(name, 0); await turn(page, 'Dessous'); await page.keyboard.press('f'); await settle(page);
    await cmd(page, 'Texte'); await humanClick(page, await worldPoint(page, [x, y, 0])); await expect(page.locator('#dialog')).toContainText('TEXTE');
    await page.locator('#text-value').fill(s); await A.choose('Police', 'Fira Code gras'); await A.set('Hauteur', 'cote/2'); await A.set('Épaisseur', '3*jeu');
    await page.locator('#dialog .xyz input').nth(0).fill(X); await page.locator('#dialog .xyz input').nth(1).fill(Y);
    await A.row('Opération').locator('select').selectOption('inlay'); if (name === 'droite') await A.shot('dialogue');
    await A.ok(); await expect(page.locator('.tree .row', { hasText: `texte ${s}` }).first()).toBeVisible();
  }
  await K.done(); await turn(page, 'Dessous'); await page.keyboard.press('f'); await settle(page); await A.shot('dessous');
  expect(await inter(page)).toEqual([]); await etape(page, 'cube_pliant_4');
  await page.locator('#export-3mf').click(); await A.shot('export');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter' }).click()]);
  const x = (await readFile(await dl.path())).toString('latin1');
  // Une plaque, un chiffre, une plaque… : chaque plaque a son filament, les six chiffres partagent le leur.
  const filaments = [...x.matchAll(/key="extruder" value="(\d+)"/g)].map((m) => m[1]).slice(1);
  expect(filaments).toHaveLength(12);
  expect(new Set(filaments.filter((_, i) => i % 2)).size).toBe(1); expect(new Set(filaments).size).toBe(7);
});
