// Incrustation : une poche dans une plaque, puis la pièce qui s'y loge, reprise de la même
// esquisse avec du jeu (« Décalage du contour ») ; dans cette pièce, les esquisses de la plaque
// servent encore, et sa face haute se tire d'une cote en paramètre. Cotes tapées en paramètres.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, clickSketch, sketchPoint, worldPoint, clickAt, code, triangles, waitEval } from './lib.js';

const field = (page, label) => page.locator('#dialog .drow', { hasText: label }).locator('input').first();
const ok = (page) => page.getByRole('button', { name: 'OK', exact: true }).click();
const status = (page) => page.locator('#status').innerText();
// Rectangle par le centre à l'origine, cotes tapées.
const box = async (page, w, h) => {
  await page.locator('[data-tool=crect]').click();
  await clickSketch(page, 0, 0); await page.mouse.move(...(await sketchPoint(page, 9, 7)));
  await page.keyboard.type(w); await page.keyboard.press('Tab'); await page.keyboard.type(h); await page.keyboard.press('Enter');
};

test('poche, puis pièce incrustée avec du jeu', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Paramètres');
  for (const [n, v] of [['largeur', '40'], ['jeu', '0.2']]) {
    await page.locator('#param-new-name').fill(n); await page.locator('#param-new-value').fill(v);
    await page.getByRole('button', { name: '+ Ajouter' }).click();
    await expect.poll(() => code(page)).toContain(`let%param ${n} `);
  }
  await ok(page);
  await cmd(page, 'Esquisse'); await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await box(page, 'largeur+20', '40'); // « l », « e », « r » : le nom du paramètre, pas les outils
  await expect(page.locator('#sketch-list')).toContainText('60 mm');
  await page.locator('#sketch-extrude').click(); await field(page, 'Distance').fill('5'); await ok(page);
  await expect.poll(() => status(page)).toMatch(/^60 × 40 × 5 mm/);
  // Poche : un rectangle de la largeur du paramètre, sur le dessus.
  await cmd(page, 'Esquisse'); await clickAt(page, await worldPoint(page, [-20, -15, 5]));
  await expect(page.locator('#palette')).toBeVisible();
  await box(page, 'largeur', '20');
  await page.locator('#sketch-extrude').click();
  await page.locator('#dialog .drow', { hasText: 'Opération' }).locator('select').selectOption({ label: 'Couper' });
  await field(page, 'Distance').fill('2'); let t = await triangles(page); await ok(page); await waitEval(page, t);
  // La pièce : même esquisse, réduite du jeu, posée au fond.
  const sketch = (await code(page)).match(/let%sketch (\w+)/g).at(-1).split(' ')[1];
  const again = async () => { await cmd(page, 'Extrusion'); await page.locator('#tree').getByText(sketch, { exact: true }).click(); };
  await again();
  await page.locator('#dialog .drow', { hasText: 'Opération' }).locator('select').selectOption({ label: 'Nouveau corps' });
  await field(page, 'Distance').fill('2');
  await page.locator('#extrude-more summary').click();
  await page.locator('#extrude-start').fill('-2'); await page.locator('#extrude-offset').fill('-jeu');
  await shot(page, 'incrustation-dialogue');
  t = await triangles(page); await ok(page); await waitEval(page, t);
  expect(await code(page)).toMatch(new RegExp(`decalage = \\(.*jeu\\) in\\n.*Profile\\.offset decalage ${sketch}`));
  // Dans la pièce ouverte, l'esquisse de la plaque est toujours là : un second étage, plus petit.
  await expect(page.locator('#tree')).toContainText('ouvert');
  await again();
  await field(page, 'Distance').fill('3'); await page.locator('#extrude-more summary').click(); await page.locator('#extrude-offset').fill('-4');
  t = await triangles(page); await ok(page); await waitEval(page, t);
  // Sa face haute (contour décalé) se tire, d'une cote en paramètre, et suit la pièce.
  await cmd(page, 'Pousser/tirer'); await clickAt(page, await worldPoint(page, [5, 3, 8]));
  await expect(page.locator('#dialog')).toContainText('POUSSER');
  await field(page, 'Distance').fill('largeur/20');
  t = await triangles(page); await ok(page); await waitEval(page, t);
  expect(await code(page)).toMatch(/let repere = Face\.on \w+ "[^"]*haut" in\n\s*let h = largeur \/\. 20\. in/);
  await shot(page, 'incrustation');
  // Un flanc du contour décalé se tire aussi, et porte un nom.
  await cmd(page, 'Pousser/tirer'); await clickAt(page, await worldPoint(page, [3, -6, 9]));
  await field(page, 'Distance').fill('1'); await ok(page);
  await expect.poll(() => code(page)).toMatch(/Face\.on \w+ "[^"]*decale:p\d+-p\d+"/);
  await expect(page.locator('#status')).toContainText('2 pièces');
});

// Une pièce posée au fond d'une poche : le plan de l'esquisse d'origine, sur le dessus de la plaque,
// passe devant elle à l'écran (bloc plus haut que les plans d'origine, qui se choisissent toujours) ; un clic d'esquisse prend quand même sa face, celle que l'on voit.
test('esquisse sur une pièce au fond d’une poche', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Esquisse'); await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await box(page, '60', '40');
  await page.locator('#sketch-extrude').click(); await field(page, 'Distance').fill('45'); await ok(page);
  await expect.poll(() => status(page)).toMatch(/^60 × 40 × 45 mm/);
  await cmd(page, 'Esquisse'); await clickAt(page, await worldPoint(page, [-20, -15, 45]));
  await expect(page.locator('#palette')).toBeVisible();
  await box(page, '40', '20');
  await page.locator('#sketch-extrude').click();
  await page.locator('#dialog .drow', { hasText: 'Opération' }).locator('select').selectOption({ label: 'Nouveau corps' });
  await field(page, 'Distance').fill('1');
  await page.locator('#extrude-more summary').click(); await page.locator('#extrude-start').fill('-3');
  const t = await triangles(page); await ok(page); await waitEval(page, t);
  const piece = (await code(page)).match(/let%feat (\w+)/g).at(-1).split(' ')[1];
  await cmd(page, 'Esquisse'); await clickAt(page, await worldPoint(page, [8, 6, 43]));
  await expect(page.locator('#palette')).toBeVisible();
  expect(await page.evaluate(() => window.camlcadSketch.planeCode)).toBe(`Face.on ${piece} "haut"`);
});
