// Chasse aux bugs (décembre 2026) : gestes hors des parcours des tutoriels, qui faisaient perdre
// du travail ou bloquaient. Chaque test a d'abord échoué sur l'interface d'avant la correction.
// Affichage : fenêtre étroite, mode sombre.
import { test, expect } from './fixtures.js';
import { open, shot } from './lib.js';

test('fenêtre étroite : la vue prend toute la largeur', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await open(page, 'support');
  const r = await page.locator('#view').boundingBox();
  expect(r.width).toBeGreaterThan(850);
  await shot(page, '200-fenetre-etroite');
});

test('fenêtre étroite : les boutons de droite de la barre restent accessibles', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await open(page, 'support');
  const bar = page.locator('#appbar');
  await page.locator('#export-stl').scrollIntoViewIfNeeded();
  const b = await page.locator('#export-stl').boundingBox(), r = await bar.boundingBox();
  expect(b.x + b.width).toBeLessThanOrEqual(r.x + r.width + 1); // visible dans la barre (défilée)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#export-stl').click()]);
  expect(dl.suggestedFilename()).toBe('support.stl');
});

test('mode sombre : nom du document et boutons des dialogues lisibles', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, 'support');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  // Luminance du texte contre celle du fond effectif (en remontant aux parents si transparent).
  const contrast = (sel) => page.evaluate((sel) => {
    const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    let e = document.querySelector(sel); const fg = lum(getComputedStyle(e).color);
    while (e && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(e).backgroundColor)) e = e.parentElement;
    return Math.abs(fg - lum(getComputedStyle(e ?? document.body).backgroundColor));
  }, sel);
  expect(await contrast('#docname')).toBeGreaterThan(100);
  expect(await contrast('#dialog .padd button')).toBeGreaterThan(100); // « + Ajouter »
  expect(await contrast('#param-new-name')).toBeGreaterThan(100);
});

test('mise en plan de la charnière : Ø8 coté 8, pas 7,99 (cote jusqu’au vrai cercle)', async ({ page }) => {
  await open(page, 'charniere');
  await page.locator('#drawing').click();
  await page.getByRole('button', { name: 'Plan automatique' }).click();
  await expect.poll(() => page.locator('.dws-main .dim text').allTextContents()).toEqual(['40', '8', '30']);
});

test('clic droit sur une pièce écrite à la main : dit où changer sa couleur, pas le menu du navigateur', async ({ page }) => {
  await open(page, 'planetaire'); // satellites faits par une répétition ; celles du cardan, faites par une fonction, ont leur menu (code_souris_assemblage)
  const leaf = page.locator('#tree .row').filter({ hasText: '⬢' }).last();
  await expect(leaf).toBeVisible();
  await leaf.click({ button: 'right' });
  await expect(page.locator('#notice')).toContainText('écrite à la main');
  await expect(page.locator('#notice')).toContainText('~color');
});

test('impression 3D d’un cylindre Ø20 : encombrement 20 × 20 × 30, comme la ligne d’état, pas 19.99 (facettes)', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText('open Cad\nlet model =\n  let%feat b = Shape.cylinder ~r:10. ~h:30.5 () in\n  Doc.return b\n');
  await expect(page.locator('#status')).toContainText('20 × 20 × 30,5 mm');
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  await expect(page.locator('#print-size')).toHaveText('Encombrement : 20 × 20 × 30.5 mm ✓ tient dans le volume');
});
