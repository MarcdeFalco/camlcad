// Plan de face paramétrique : une esquisse posée sur la face du dessus d'une boîte s'écrit sur
// « Face.on boite1 "haut" », pas sur un repère en coordonnées fixes. Quand le paramètre de hauteur
// de la boîte change, la face monte et le bossage esquissé dessus monte avec elle ; l'esquisse
// se rouvre toujours à la souris.
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt, clickSketch, sketchPoint, triangles, code } from './lib.js';

const top = (page) => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return Math.round(g.boundingBox.max.z); });
async function addParam(page, name, value) {
  await page.locator('#param-new-name').fill(name);
  await page.locator('#param-new-value').fill(String(value));
  await page.getByRole('button', { name: '+ Ajouter' }).click();
}

test('esquisse sur une face qui suit les paramètres', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await addParam(page, 'hauteur', 10);
  await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click(); // 20 × 20 × 10
  await expect.poll(() => triangles(page)).toBe(12);
  // La hauteur de la boîte liée au paramètre (ƒx).
  await page.locator('#timeline .feat', { hasText: 'boite' }).dblclick();
  const lit = page.locator('#dialog .lit').nth(2); // x, y, z : la hauteur
  await lit.getByRole('button', { name: 'ƒx' }).click();
  await lit.locator('.promote input').fill('hauteur');
  await lit.getByRole('button', { name: 'créer' }).click();
  await expect.poll(() => code(page)).toMatch(/20\. 20\. hauteur/);
  await page.getByRole('button', { name: 'Fermer' }).click();
  // Esquisse sur la face du dessus : un cercle Ø8 au milieu, extrudé de 5.
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await expect(page.locator('#palette')).toBeVisible();
  await page.keyboard.press('c'); await clickSketch(page, 10, 10); await page.mouse.move(...await sketchPoint(page, 13, 10), { steps: 2 });
  await page.keyboard.type('8'); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click();
  await page.keyboard.press('e');
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.keyboard.type('5'); await page.keyboard.press('Enter');
  await expect(page.locator('#timeline .feat')).toHaveCount(2);
  await expect.poll(() => top(page)).toBe(15);
  expect(await code(page)).toMatch(/let plan\d+ = Face\.on boite\d+ "haut" in/); // pas de Geom.Frame.make en dur
  await shot(page, '400-face-parametrique');
  // La hauteur passe à 30 : le bossage suit la face.
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#dialog .prow', { hasText: 'hauteur' }).locator('input[type=number]').fill('30');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => top(page)).toBe(35);
  await shot(page, '401-face-parametrique-30');
  // L'esquisse se rouvre sur la face, à sa nouvelle hauteur.
  await page.locator('#tree .row', { hasText: /esquisse\d/ }).dblclick();
  await expect(page.locator('#palette')).toBeVisible();
  expect(await page.evaluate(() => Math.round(window.camlcadSketch.plane.origin.z))).toBe(30);
});
