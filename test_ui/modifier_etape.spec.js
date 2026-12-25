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

test('perçage : diamètre et position d’abord, le reste replié', async ({ page }) => {
  await boite(page);
  await cmd(page, 'Perçage');
  await clickAt(page, await worldPoint(page, [12, 8, 10]));
  await page.getByRole('button', { name: 'OK' }).click();
  await step(page, 'percage2').dblclick();
  await expect(shown(page)).toHaveText(['Diamètre', 'Distance au bord (x)', 'Distance au bord (y)', 'Position z']); // placé depuis un coin de la face
  await expect(page.locator('#dialog details')).not.toHaveAttribute('open', '');
  // Le diamètre, comme à la création : 5 par défaut ; 8 tapé écrit le rayon 4.
  const dia = page.locator('#dialog .lit:not(.tech) input').first();
  await expect(dia).toHaveValue('5');
  await shot(page, 'modifier-percage');
  await page.keyboard.type('8'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('cylinder ~r:4. ');
  await expect.poll(() => volume(page)).toBeCloseTo(6 - 0.16 * Math.PI, 2);
  // Lié à un paramètre : c'est encore le diamètre.
  await step(page, 'percage2').dblclick();
  await page.locator('#dialog .lit:not(.tech)').first().getByRole('button', { name: 'ƒx' }).click();
  await page.locator('.promote input').fill('dia'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('let%param dia = 8.');
  await expect.poll(() => code(page)).toContain('cylinder ~r:(dia /. 2.) ');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(() => volume(page)).toBeCloseTo(6 - 0.16 * Math.PI, 2);
  await step(page, 'percage2').dblclick();
  await expect(shown(page).first()).toHaveText('Diamètre');
  await expect(dia).toHaveValue('dia');
  await page.keyboard.type('6'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('cylinder ~r:3. ');
});

test('cotes en calcul ou en paramètre : elles gardent leur nom et se changent en entier', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(`open Cad
let model : Shape.t Doc.t =
  let%param largeur = 30. [@range 1., 60.] [@unit "mm"] in
  let%feat boite1 = Shape.(cube (Geom.V3.v largeur (3. *. 2.) (largeur /. 3.))) in
  Doc.return boite1
`);
  await expect(page.locator('#status')).toContainText('30 × 6 × 10 mm');
  await step(page, 'boite1').dblclick();
  await expect(shown(page)).toHaveText(['Largeur (y)', 'Hauteur (z)']);
  const fields = page.locator('#dialog .lit input');
  await expect(fields.nth(0)).toHaveValue('3. *. 2.');
  await expect(page.locator('#dialog .lit').nth(1)).toContainText('= 10');
  await shot(page, 'modifier-calcul');
  // 9 remplace tout le calcul, et la cote suivante reste la bonne.
  await page.keyboard.type('9'); await page.keyboard.press('Tab');
  await expect.poll(() => code(page)).toContain('largeur 9. (largeur /. 3.)');
  await fields.nth(1).fill('largeur/2 + 1'); await fields.nth(1).press('Enter');
  await expect.poll(() => code(page)).toContain('largeur 9. (largeur /. 2. +. 1.)');
  await expect(page.locator('#status')).toContainText('30 × 9 × 16 mm');
});

test('cote liée à un paramètre : la suivante, changée dans le même dialogue, reste la bonne', async ({ page }) => {
  await boite(page);
  await step(page, 'boite1').dblclick();
  const lits = page.locator('#dialog .lit');
  await lits.nth(0).getByRole('button', { name: 'ƒx' }).click();
  await page.locator('.promote input').fill('longueur'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('let%param longueur');
  await lits.nth(1).locator('input').fill('25'); await lits.nth(1).locator('input').press('Enter');
  await expect(page.locator('#status')).toContainText('30 × 25 × 10 mm');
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
