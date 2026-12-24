// Chasse aux bugs (décembre 2026) : gestes hors des parcours des tutoriels, qui faisaient perdre
// du travail ou bloquaient. Chaque test a d'abord échoué sur l'interface d'avant la correction.
// Travail jamais perdu : annuler, rechargement, esquisse en cours, changement de document.
import { test, expect } from './fixtures.js';
import { writeFile } from 'node:fs/promises';
import { open, clickSketch, worldPoint, clickAt, code, triangles, cmd } from './lib.js';

test('annuler s’arrête au premier document, sans vider l’éditeur', async ({ page }) => {
  await open(page, 'nouveau');
  const blank = await code(page);
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '↶' }).click();
  await expect.poll(() => code(page)).toBe(blank); // pas plus loin que le document vide
  await expect(page.locator('#status')).toContainText('0 triangles');
  // Exemple ouvert par-dessus : Ctrl+Z ramène le document précédent (rien n'est perdu), pas plus loin.
  await page.locator('#examples').selectOption('support');
  await expect(page.locator('#status')).toContainText('60 × 25 × 30 mm'); // l’encombrement : le découpage en triangles dépend du noyau
  await page.getByRole('button', { name: '↶' }).click();
  await expect.poll(() => code(page)).toBe(blank);
  await page.getByRole('button', { name: '↶' }).click();
  await page.waitForTimeout(500);
  expect(await code(page)).toBe(blank);
});

test('annuler en esquisse retire le dernier tracé, sans toucher au code', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  const before = await code(page);
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 0, 10);
  await page.locator('[data-tool=circle]').click();
  await clickSketch(page, 10, 0); await clickSketch(page, 14, 0);
  const count = () => page.evaluate(() => [window.camlcadSketch.lines.length, window.camlcadSketch.circles.length]);
  await expect.poll(count).toEqual([4, 1]);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(count).toEqual([4, 0]);
  await page.getByRole('button', { name: '↶' }).click(); // bouton de la barre : même effet en esquisse
  await expect.poll(count).toEqual([0, 0]);
  expect(await code(page)).toBe(before); // la boîte est toujours là
  await page.getByRole('button', { name: '↷' }).click();
  await expect.poll(count).toEqual([4, 0]);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(count).toEqual([4, 1]);
  await expect(page.locator('#sketch-status')).toContainText('degré');
});

test('une esquisse en cours survit à un rechargement de la page', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 0, 10);
  await page.locator('[data-tool=circle]').click();
  await clickSketch(page, 10, 0); await clickSketch(page, 14, 0);
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.locator('#status')).toContainText('triangles', { timeout: 90_000 });
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.active)).toBe(true);
  expect(await page.evaluate(() => [window.camlcadSketch.lines.length, window.camlcadSketch.circles.length])).toEqual([4, 1]);
  await expect(page.locator('#notice')).toContainText('Esquisse en cours reprise');
  // Terminée puis rechargée : elle ne revient pas en double.
  await page.getByRole('button', { name: 'Extruder' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.locator('#status')).toContainText('triangles', { timeout: 90_000 });
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.camlcadSketch.active)).toBe(false);
});

test('Abandonner une esquisse dessinée demande un second clic', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 0, 10);
  await page.locator('#sketch-cancel').click();
  await expect(page.locator('#notice')).toContainText('Cliquez encore pour abandonner');
  expect(await page.evaluate(() => window.camlcadSketch.active)).toBe(true); // rien de perdu
  await page.locator('#sketch-cancel').click();
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.active)).toBe(false);
});

test('changer de document pendant une esquisse dessinée : refusé, rien n’est perdu', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 0, 10);
  await page.locator('#examples').selectOption('support');
  await expect(page.locator('#notice')).toContainText('Esquisse en cours');
  expect(await page.evaluate(() => [window.camlcadSketch.active, window.camlcadSketch.lines.length])).toEqual([true, 4]);
  await expect(page.locator('#docname')).toHaveValue('sans titre');
  await page.getByRole('button', { name: 'Nouveau' }).click();
  await expect(page.locator('#notice')).toContainText('Esquisse en cours'); // pas « Nouveau document »
  expect(await page.evaluate(() => window.camlcadSketch.active)).toBe(true);
});

test('rechargement juste après une modification : elle est gardée', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await page.reload(); // aussitôt, sans attendre la sauvegarde différée
  await expect(page.locator('#status')).toContainText('triangles', { timeout: 90_000 });
  await expect.poll(() => code(page)).toContain('let%feat boite1');
});

test('Ouvrir… un STL ou un fichier binaire : refusé, le document reste', async ({ page }, info) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  const before = await code(page);
  const stl = info.outputPath('piece.stl'), bin = info.outputPath('photo.ml');
  await writeFile(stl, 'solid x\nendsolid x\n');
  await writeFile(bin, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 13, 255, 254]));
  for (const [f, msg] of [[stl, 'maillage'], [bin, 'pas un fichier texte']]) {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Ouvrir…' }).click()]);
    await chooser.setFiles(f);
    await expect(page.locator('#notice')).toContainText(msg);
    expect(await code(page)).toBe(before);
    await expect(page.locator('#docname')).toHaveValue('sans titre');
  }
});

test('document vide : rien à exporter ni à imprimer', async ({ page }) => {
  await open(page, 'nouveau');
  for (const b of ['#export-stl', '#export-3mf', '#print3d']) await expect(page.locator(b)).toBeDisabled();
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  for (const b of ['#export-stl', '#export-3mf', '#print3d']) await expect(page.locator(b)).toBeEnabled();
});

test('document remplacé par un exemple puis page rechargée : retrouvé dans les récents', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await page.locator('#docname').fill('cale'); await page.locator('#docname').press('Enter');
  const mine = await code(page);
  await page.locator('#examples').selectOption('support'); // regarder un exemple…
  await expect(page.locator('#status')).toContainText('60 × 25 × 30 mm'); // l’encombrement : le découpage en triangles dépend du noyau
  await page.locator('#examples').selectOption('engrenage'); // …puis un autre : l'exemple intact n'est pas gardé
  await expect(page.locator('#docname')).toHaveValue('engrenage');
  await page.waitForTimeout(600);
  await page.reload(); // Ctrl+Z ne remonte plus jusqu'à la cale
  await expect(page.locator('#notice')).toContainText('repris');
  const opts = page.locator('#examples optgroup[label="Récents"] option');
  await expect(opts).toHaveCount(1);
  await expect(opts.first()).toContainText('cale');
  await page.locator('#examples').selectOption({ label: await opts.first().textContent() });
  await expect(page.locator('#docname')).toHaveValue('cale');
  await expect.poll(() => code(page)).toBe(mine);
  await expect.poll(() => triangles(page)).toBe(12);
});

test('Ctrl+S enregistre le document (.ml), même depuis le code ; Ctrl+O reste dans l’éditeur', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('ControlOrMeta+s')]);
  expect(dl.suggestedFilename()).toBe('sans titre.ml');
  await page.locator('.cm-content').click();
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('ControlOrMeta+s')]);
  expect(dl2.suggestedFilename()).toBe('sans titre.ml');
  // Ctrl+O clique « Ouvrir… » ; le sélecteur de fichier ne s'ouvre que si le navigateur compte la
  // touche comme un geste de l'utilisateur, ce qui varie : seule l'absence de navigation se vérifie ici.
  await page.locator('#status').click(); // hors du code
  await page.keyboard.press('ControlOrMeta+o');
  await page.keyboard.press('Escape');
  await expect(page.locator('#docname')).toHaveValue('sans titre'); // toujours dans l'éditeur
});

test('deux onglets : chacun retrouve son document, celui qu’on ferme reste dans les récents', async ({ page, context }) => {
  const box = async (p, n) => {
    await p.locator('#docname').fill(n); await p.locator('#docname').press('Tab');
    await p.getByRole('button', { name: 'Boîte' }).click(); await p.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => triangles(p)).toBe(12);
    await p.waitForTimeout(600); // sauvegarde différée
  };
  await open(page, 'nouveau'); await box(page, 'premier');
  const other = await context.newPage(); await open(other); await other.locator('#file-new').click(); // l'onglet neuf reprend le dernier document
  await expect.poll(() => triangles(other)).toBe(0); await box(other, 'second');
  await page.reload();
  await expect(page.locator('#docname')).toHaveValue('premier');
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => other.evaluate(() => JSON.parse(localStorage.getItem('camlcad.recents') ?? '[]').map((r) => r.name))).toContain('premier');
});

test('texte incrusté en couleur puis 3MF : l’assemblage en couleurs, pas la plaque seule', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Texte'); await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await page.locator('#dialog .drow', { hasText: 'Texte' }).locator('input, textarea').first().fill('AB');
  await page.locator('#dialog .drow', { hasText: 'Opération' }).locator('select').selectOption({ label: 'Incrustation (couleur)' });
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#status')).toContainText('2 pièces');
  const got = []; page.on('download', (d) => got.push(d));
  await page.locator('#export-3mf').click(); // le composant « corps 1 » est resté ouvert
  await expect(page.locator('#dialog')).toContainText('EXPORT 3MF');
  await expect(page.locator('#export-filaments span')).toHaveText(['1', '2']);
  expect(got).toHaveLength(0);
});

test('texte incrusté plus épais que la plaque : les lettres s’arrêtent à la plaque, rien ne dépasse dessous', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click(); // 20 × 20 × 10
  await page.getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Texte'); await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await page.locator('#dialog .drow', { hasText: 'Texte' }).locator('input, textarea').first().fill('AB');
  await page.locator('#dialog .drow', { hasText: 'Épaisseur' }).locator('input').first().fill('15');
  await page.locator('#dialog .drow', { hasText: 'Opération' }).locator('select').selectOption({ label: 'Incrustation (couleur)' });
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#status')).toContainText('2 pièces');
  await page.getByRole('button', { name: 'Terminer le composant' }).click();
  await expect.poll(() => page.evaluate(() => window.camlcadMech.state?.meshes.length)).toBe(2);
  const z = await page.evaluate(() => { const o = window.camlcadMech.state.meshes[1]; o.geometry.computeBoundingBox(); return [o.geometry.boundingBox.min.z, o.geometry.boundingBox.max.z]; });
  expect(z[0]).toBeCloseTo(0, 4); expect(z[1]).toBeCloseTo(10, 4); // à travers la plaque, à fleur des deux côtés
});
