// Revenir sur une étape (test « débutant », décembre 2026) : le dialogue nomme les cotes, celle
// qu'on veut est prête à être tapée ; le rayon d'un congé, écrit dans 24 nombres, était introuvable.
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt, code, cmd, clickSketch } from './lib.js';

const boite = async (page) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte');
  for (const v of ['30', '20', '10']) { await page.keyboard.type(v); await page.keyboard.press('Tab'); }
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#status')).toContainText('30 × 20 × 10 mm');
  await cmd(page, 'Ajuster');
};
const volume = async (page) => {
  await cmd(page, 'Propriétés');
  const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  await page.getByRole('button', { name: 'Fermer' }).click();
  return v;
};
const step = (page, name) => page.locator('#timeline .feat', { hasText: name });
const shown = (page) => page.locator('#dialog .lit:not(.tech) label');

test('boîte : cotes nommées ; taper puis Entrée suffit', async ({ page }) => {
  await boite(page);
  await step(page, 'boite1').dblclick();
  await expect(shown(page)).toHaveText(['Longueur (x)', 'Largeur (y)', 'Hauteur (z)']);
  await page.keyboard.type('45'); await page.keyboard.press('Enter');
  await expect(page.locator('#dialog')).toBeHidden();
  await expect(page.locator('#status')).toContainText('45 × 20 × 10 mm');
});

test('congé : une seule cote, son rayon', async ({ page }) => {
  await boite(page);
  await cmd(page, 'Congé');
  await clickAt(page, await worldPoint(page, [15, 0, 10]));
  await page.keyboard.type('3'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('let rayon = 3. in');
  await expect.poll(() => volume(page)).toBeCloseTo(5.94, 2); // 6000 − 30 × (9 − 9π/4)
  await step(page, 'conge2').dblclick();
  await expect(page.locator('#dialog')).toContainText('MODIFIER · CONGÉ');
  await expect(shown(page)).toHaveText(['Rayon']);
  await shot(page, 'modifier-conge');
  await page.keyboard.type('5'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('let rayon = 5. in');
  await expect.poll(() => volume(page)).toBeCloseTo(5.84, 2); // 6000 − 30 × (25 − 25π/4) = 5839
});

test('chanfrein sur une arête à 135° : la distance se modifie, la géométrie suit', async ({ page }) => {
  // Profil à pan coupé : (0,0) (30,0) (30,10) (10,30) (0,30), extrudé de 10 : 7000 mm³.
  await open(page, 'nouveau');
  await cmd(page, 'Esquisse');
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=poly]').click();
  for (const [x, y] of [[0, 0], [30, 0], [30, 10], [10, 30], [0, 30], [0, 0]]) await clickSketch(page, x, y);
  await page.locator('#sketch-extrude').click();
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('let%feat');
  await page.locator('#home').click(); await page.waitForTimeout(400);
  const v0 = await volume(page);
  await cmd(page, 'Chanfrein');
  await clickAt(page, await worldPoint(page, [30, 10, 5]));
  await expect(page.locator('#dialog')).toContainText('135°');
  await page.keyboard.type('2'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('let distance = 2. in');
  // Triangle de côtés 2, 2 à 135° : ½·4·sin 135° × 10 = 14,1 mm³ ; à 4 : 56,6 mm³.
  await expect.poll(async () => Math.round((v0 - await volume(page)) * 100)).toBeGreaterThanOrEqual(1);
  await step(page, 'chanfrein').dblclick();
  await expect(shown(page)).toHaveText(['Distance']);
  await page.keyboard.type('4'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('let distance = 4. in');
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  await expect.poll(async () => Math.round((v0 - await volume(page)) * 100)).toBeGreaterThanOrEqual(5);
});

test('perçage : rayon et position d’abord, le reste replié', async ({ page }) => {
  await boite(page);
  await cmd(page, 'Perçage');
  await clickAt(page, await worldPoint(page, [12, 8, 10]));
  await page.getByRole('button', { name: 'OK' }).click();
  await step(page, 'percage2').dblclick();
  await expect(shown(page)).toHaveText(['Rayon', 'Distance au bord (x)', 'Distance au bord (y)', 'Position z']); // placé depuis un coin de la face
  await expect(page.locator('#dialog details')).not.toHaveAttribute('open', '');
});

test('esquisse : quadrillage et pas affiché sur un plan vertical, qui suit le zoom', async ({ page }) => {
  await open(page, 'nouveau');
  await expect(page.locator('#scale')).toHaveText('Carreau : 10 mm');
  await cmd(page, 'Esquisse');
  await clickAt(page, await worldPoint(page, [20, 0, 20]));
  await expect(page.locator('#scale')).toHaveText('Carreau : 5 mm');
  await shot(page, 'esquisse-quadrillage');
  const v = await page.locator('#view').boundingBox();
  await page.mouse.move(v.x + v.width / 2, v.y + v.height / 2);
  await expect.poll(async () => { await page.mouse.wheel(0, -400); return page.locator('#scale').textContent(); }).toBe('Carreau : 1 mm');
  await page.locator('#sketch-cancel').click();
  await expect(page.locator('#scale')).toHaveText('Carreau : 10 mm');
});
