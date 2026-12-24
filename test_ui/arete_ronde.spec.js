// Congé et chanfrein d'un bord rond (test « débutant », décembre 2026) : arrondir le dessus d'un
// bouton est la première chose qu'on veut faire, et c'était refusé. Volumes comparés au calcul exact.
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt, cmd, code, triangles } from './lib.js';

const volume = async (page) => {
  await cmd(page, 'Propriétés');
  const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  await page.getByRole('button', { name: 'Fermer' }).click();
  return 1000 * v;
};
const cylindre = async (page, r, h, z = '0') => {
  await cmd(page, 'Cylindre');
  for (const v of [r, h]) { await page.keyboard.type(v); await page.keyboard.press('Tab'); }
  if (z !== '0') await page.locator('#dialog .xyz input').nth(2).fill(z);
  const n = await triangles(page);
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).not.toBe(n); // pièce affichée et cadrée avant de viser son bord
};
// Pièce à jour à l'écran : sinon le clic suivant tombe sur la vue d'avant (échecs vus en CI).
const calculee = (page) => page.waitForFunction(() => window.camlcadView.upToDate() && window.camlcadView.part);
const arete = async (page, outil, p, texte, cote) => {
  await calculee(page);
  await cmd(page, 'Ajuster'); await cmd(page, outil);
  await clickAt(page, await worldPoint(page, p));
  await expect(page.locator('#dialog')).toContainText(texte);
  await page.keyboard.type(cote);
};
const { PI } = Math;
// Matière entre le carré t × t et son quart de cercle, autour de l'axe : aire, puis Pappus.
// Distance de son centre de gravité au coin du carré : 0,2234 t.
const anneau = (r, t, sens) => 2 * PI * (r + sens * 0.2234 * t) * (1 - PI / 4) * t * t;

test('bouton : dessus arrondi, puis rayon repris dans « Modifier »', async ({ page }) => {
  await open(page, 'nouveau');
  await cylindre(page, '11', '14');
  await expect(page.locator('#status')).toContainText('22 × 22 × 14 mm');
  await arete(page, 'Congé', [0, -11, 14], 'bord rond Ø22 mm, vive', '3');
  await shot(page, 'arete-ronde-apercu');
  await page.keyboard.press('Enter');
  await expect(page.locator('#timeline .feat', { hasText: 'conge2' })).toBeVisible();
  const plein = PI * 121 * 14;
  expect(Math.abs(await volume(page) - (plein - anneau(11, 3, -1)))).toBeLessThan(0.003 * plein);
  await shot(page, 'arete-ronde');
  await page.locator('#timeline .feat', { hasText: 'conge2' }).dblclick();
  await expect(page.locator('#dialog .lit:not(.tech) label')).toHaveText(['Rayon']);
  await page.keyboard.type('5'); await page.keyboard.press('Enter');
  await expect.poll(() => code(page)).toContain('let rayon = 5.');
  await expect(page.locator('#dialog')).toBeHidden();
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  expect(Math.abs(await volume(page) - (plein - anneau(11, 5, -1)))).toBeLessThan(0.003 * plein);
});

test('entrée de trou chanfreinée, pied de bossage arrondi', async ({ page }) => {
  await open(page, 'nouveau');
  await cylindre(page, '20', '5');
  await cylindre(page, '8', '15', '5'); // bossage posé dessus
  await expect(page.locator('#status')).toContainText('40 × 40 × 20 mm');
  const plein = PI * (400 * 5 + 64 * 15);
  await arete(page, 'Congé', [0, -8, 5], 'bord rond Ø16 mm, rentrante', '3');
  await page.keyboard.press('Enter');
  await expect(page.locator('#timeline .feat', { hasText: 'conge' })).toBeVisible();
  const avecPied = plein + anneau(8, 3, 1);
  expect(Math.abs(await volume(page) - avecPied)).toBeLessThan(0.003 * plein);
  // Trou débouchant de 10 au centre du bossage, puis chanfrein de 1 à l'entrée.
  await cmd(page, 'Perçage');
  await clickAt(page, await worldPoint(page, [0, 0, 20]));
  await page.locator('#dialog .drow', { hasText: 'Diamètre' }).locator('input').fill('10');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#timeline .feat', { hasText: 'percage' })).toBeVisible();
  await expect(page.locator('#dialog')).toBeHidden();
  const avant = await volume(page);
  await arete(page, 'Chanfrein', [0, 5, 20], 'bord rond Ø10 mm, vive', '1');
  await page.keyboard.press('Enter');
  await expect(page.locator('#timeline .feat', { hasText: 'chanfrein' })).toBeVisible();
  const retire = avant - await volume(page);
  expect(retire).toBeGreaterThan(14); expect(retire).toBeLessThan(20); // 2π (5 + 1/3) / 2 ≈ 16,8 mm³
  await shot(page, 'arete-ronde-trou');
});

test('rayon trop grand pour le bord : refusé, avec la valeur possible', async ({ page }) => {
  await open(page, 'nouveau');
  await cylindre(page, '10', '4');
  await arete(page, 'Congé', [0, -10, 4], 'bord rond Ø20 mm', '6');
  await page.keyboard.press('Enter');
  await expect(page.locator('#notice')).toContainText('au plus 4 mm');
  await expect(page.locator('#dialog')).toBeVisible();
});
