// Bibliothèque de mécanismes : chaque exemple du menu s'ouvre dans le vrai éditeur, se
// pilote au curseur « Mouvement », et ne montre aucune interférence.
import { test, expect } from './fixtures.js';
import { open, shot } from './lib.js';

const PIECES = { cremaillere: 3, reducteur: 4, planetaire: 6, vis_sans_fin: 3, quatre_barres: 4, cardan: 6, coffret: 2, came: 3, croix_de_malte: 3, cliquet: 3, boite_vissee: 2, clip: 2, cube_pliant: 12 };

test('mécanismes : tous les exemples s\'ouvrent sans interférence', async ({ page }) => {
  test.setTimeout(360_000);
  await open(page, 'nouveau');
  for (const [nom, n] of Object.entries(PIECES)) {
    await page.locator('#examples').selectOption(nom);
    await expect(page.locator('#docname')).toHaveValue(nom);
    await expect(page.locator('#status')).toContainText(`${n} pièces`, { timeout: 60_000 });
    await page.getByRole('button', { name: 'MÉCANISME' }).click();
    await shot(page, `bibliotheque-${nom}`);
    await page.getByRole('button', { name: 'Mouvement' }).click();
    const slider = page.locator('#dialog input[type=range]').first(), before = await slider.inputValue();
    const b = await slider.boundingBox();
    await slider.click({ position: { x: b.width * 0.2, y: b.height / 2 } });
    await expect.poll(() => slider.inputValue()).not.toBe(before);
    // le passage des crochets du clip est un contact voulu
    if (nom !== 'clip') await expect(page.locator('#inter')).toContainText('Aucune interférence');
    await shot(page, `bibliotheque-${nom}-mouvement`);
    await page.keyboard.press('Escape');
  }
});
