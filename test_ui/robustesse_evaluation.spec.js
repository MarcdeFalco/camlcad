// Chasse aux bugs (décembre 2026) : gestes hors des parcours des tutoriels, qui faisaient perdre
// du travail ou bloquaient. Chaque test a d'abord échoué sur l'interface d'avant la correction.
// Évaluation : exceptions, modifications rapprochées, pièce vide, retour arrière, mécanisme, export, clics rapides.
import { test, expect } from './fixtures.js';
import { open, clickSketch, worldPoint, clickAt, code, triangles, cmd } from './lib.js';

test('une exception dans le code du modèle s’affiche, et l’éditeur continue', async ({ page }) => {
  await open(page, 'nouveau');
  const typeModel = async (body) => {
    await page.locator('.cm-content').click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.insertText(`open Cad\nlet model : Shape.t Doc.t =\n  let%feat a = Shape.(cube (Geom.V3.v 10. 10. 10.)) in\n${body}`);
  };
  await typeModel('  let p = Face.frame a 42 in\n  Doc.return Shape.(a |> place p)\n');
  await expect(page.locator('#notice')).toContainText('Face.frame : pas de face 42');
  await expect(page.locator('#status')).toHaveClass(/err/);
  await typeModel('  Doc.return a\n'); // corrigé : la pièce revient
  await expect(page.locator('#status')).toContainText('12 triangles');
  await expect(page.locator('#status')).not.toHaveClass(/err/);
});

test('deux modifications enchaînées vite : la seconde attend la réévaluation au lieu d’échouer', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#timeline .feat').filter({ hasText: /^\W*trous_semelle$/ }).dblclick();
  const cote = page.locator('#dialog .lit input[type=number]').first();
  await cote.fill('18'); await cote.press('Tab'); // réécriture du code, puis réévaluation
  await page.locator('#dialog .drow', { hasText: 'Désactivée' }).locator('input[type=checkbox]').check(); // tout de suite
  await expect.poll(() => code(page)).toContain('trou_vertical 18.');
  await expect.poll(() => code(page)).toContain('[@@suppress]');
  await expect(page.locator('#notice')).not.toContainText('réessayez');
});

test('une étape qui vide la pièce est signalée', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click(); await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Perçage' }).click();
  await clickAt(page, await worldPoint(page, [5, 5, 10]));
  await page.locator('#dialog .drow', { hasText: 'Diamètre' }).locator('input').fill('80');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#notice')).toContainText('La pièce est devenue vide (dernière étape : « percage2 »)');
});

test('ajouter une étape pendant un retour arrière : on revient à la fin, elle se voit', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#timeline .feat').filter({ hasText: /^\W*trou_aile$/ }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Revenir avant cette étape' }).click();
  await expect(page.locator('#status')).toContainText('retour à l’étape 3 / 5');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#notice')).toContainText('Retour arrière quitté');
  await expect(page.locator('#status')).toContainText(/mm · \d+ triangles/);
  await expect(page.locator('#timeline .feat.future')).toHaveCount(0);
});

test('commande de pièce dans un mécanisme : refusée, le code reste juste', async ({ page }) => {
  await open(page, 'bielle');
  const before = await code(page);
  await page.getByRole('button', { name: 'SOLIDE' }).click();
  await page.getByRole('button', { name: 'Boîte' }).click();
  await expect(page.locator('#notice')).toContainText('Document de mécanisme'); // dès le clic, avant tout dialogue
  await expect(page.locator('#dialog')).toBeHidden();
  expect(await code(page)).toBe(before);
  await expect(page.locator('#status')).toContainText('pièces');
});

test('code en erreur : pas d’export de l’ancienne pièce', async ({ page }) => {
  await open(page, 'support');
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' let x = ');
  await expect(page.locator('#status')).toHaveClass(/err/);
  for (const b of ['#export-stl', '#export-3mf', '#print3d', '#drawing']) await expect(page.locator(b)).toBeDisabled();
  await page.keyboard.press('ControlOrMeta+z'); // dans l'éditeur : le code redevient juste
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  await expect(page.locator('#export-stl')).toBeEnabled();
});

test('clics rapides pendant la résolution de l’esquisse : la pièce reste juste', async ({ page }) => {
  // Machine lente simulée : le worker rend chaque résolution d'esquisse 400 ms plus tard (dans
  // l'ordre) ; chaque clic d'ajustement arrive donc avant la réponse au précédent.
  const src = await (await import('node:fs/promises')).readFile(`${process.env.CAMLCAD_SITE ?? new URL('../_build/default/web/site', import.meta.url).pathname}/worker.js`, 'utf8'); // même site que fixtures.js
  await page.route('http://camlcad.test/worker.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "const post = self.postMessage.bind(self); self.postMessage = (m, t) => (m && m.kind === 'sketch' ? setTimeout(() => post(m, t), 400) : post(m, t));\n" + src }));
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -30, -10); await clickSketch(page, -10, 5);
  await clickSketch(page, -20, -5); await clickSketch(page, 0, 10);
  await page.keyboard.press('t');
  for (const [x, y] of [[-10, 0], [-15, 5], [-20, 0], [-15, -5]]) await clickSketch(page, x, y);
  await page.getByRole('button', { name: 'Extruder' }).click();
  await page.locator('#gizmo-field').fill('5');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
  await cmd(page, 'Propriétés');
  const vol = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  expect(vol).toBeCloseTo(2.5, 2); // (300 + 300 − 100) mm² × 5 mm, comme sans hâte
});

test('désactiver l’étape résultat : le message le dit, sans parler de dimensions', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#timeline .feat').filter({ hasText: /^\W*support$/ }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Désactiver' }).click();
  await expect(page.locator('#notice')).toContainText('« support » est désactivée');
  await expect(page.locator('#notice')).not.toContainText('dimensions');
});

test('esquisse extrudée rouverte et ouverte : Terminer refusé, la pièce reste', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('#tree .row', { hasText: 'Plan XY' }).click();
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 10, 10);
  await page.getByRole('button', { name: 'Terminer l\'esquisse' }).click();
  await page.keyboard.press('e');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  const before = await code(page);
  await page.locator('#tree .row', { hasText: 'esquisse1' }).dblclick();
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.lines.length)).toBe(4);
  await page.keyboard.press('Escape');
  await expect.poll(async () => { await clickSketch(page, -5, -10); return page.evaluate(() => window.camlcadSketch.sel.length); }).toBe(1); // côté du bas…
  await page.keyboard.press('Delete'); // …supprimé : contour ouvert
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.lines.length)).toBe(3);
  await page.locator('#sketch-finish').click();
  await expect(page.locator('#sketch-status')).toContainText('« extrusion2 » prend cette esquisse comme profil');
  expect(await page.evaluate(() => window.camlcadSketch.active)).toBe(true); // l'esquisse reste ouverte
  expect(await code(page)).toBe(before);
  // Côté retracé : Terminer passe.
  await page.locator('[data-tool=poly]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 10, -10);
  await page.keyboard.press('Escape');
  await page.locator('#sketch-finish').click();
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.active)).toBe(false);
  await expect.poll(() => triangles(page)).toBe(12);
});

test('code en erreur : les commandes qui ajoutent une étape sont refusées', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await page.locator('.cm-line', { hasText: 'Doc.return' }).first().click();
  await page.keyboard.press('End'); await page.keyboard.type(' +'); // erreur de syntaxe
  await expect(page.locator('#status')).toHaveClass(/err/);
  const broken = await code(page);
  await page.getByRole('button', { name: 'Boîte' }).click();
  await expect(page.locator('#notice')).toContainText('corrigez-la');
  await expect(page.locator('#dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Perçage' }).click(); // la face cliquée serait celle de l'ancienne pièce
  await expect(page.locator('#hint')).toBeHidden();
  expect(await code(page)).toBe(broken);
  await page.getByRole('button', { name: 'Ajuster' }).click(); // regarder reste possible
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  await page.getByRole('button', { name: 'Boîte' }).click();
  await expect(page.locator('#dialog')).toBeVisible();
});

test('retour arrière puis perçage : le retour est quitté, la face cliquée est percée', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#timeline .feat', { hasText: 'trous_semelle' }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Revenir avant cette étape' }).click();
  await expect(page.locator('#status')).toContainText('retour à l’étape 2 / 5');
  await page.getByRole('button', { name: 'Perçage' }).click();
  await expect(page.locator('#notice')).toContainText('Retour arrière quitté');
  await expect(page.locator('#status')).not.toContainText('retour');
  await clickAt(page, await worldPoint(page, [15, 12, 5])); // dessus de la semelle, sur la pièce entière
  await expect(page.locator('#dialog')).toContainText('PERÇAGE');
});

test('paramètre qui fait disparaître une étape : dit laquelle, au lieu d’une pièce qui perd un pion sans un mot', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(`open Cad
let model =
  let%param jeu = 0.2 in
  let%feat plaque = Shape.cube (Geom.V3.v 40. 30. 5.) in
  let%feat pion = Shape.(extrude ~h:3. (Profile.offset (-. jeu) (Profile.rect ~w:10. ~h:10. ())) |> translate (Geom.V3.v 10. 10. 5.)) in
  let%feat r = Shape.(plaque + pion) in
  Doc.return r
`);
  await expect(page.locator('#status')).toContainText('40 × 30 × 8 mm');
  await expect(page.locator('#notice')).not.toContainText('matière');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#dialog input').first().fill('6'); // réduit de 6 de chaque côté, le carré de 10 disparaît
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#status')).toContainText('40 × 30 × 5 mm');
  await expect(page.locator('#notice')).toContainText('« pion » ne donne plus aucune matière');
});

test('mécanisme : paramètre qui vide la pièce d’un composant, dit aussi', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(`open Cad
open Cad_mech
let model =
  let%param jeu = 0.2 in
  let%feat plaque = Shape.cube (Geom.V3.v 40. 30. 5.) in
  let%feat pion = Shape.(extrude ~h:3. (Profile.offset (-. jeu) (Profile.rect ~w:10. ~h:10. ())) |> translate (Geom.V3.v 10. 10. 5.)) in
  let a = Part.make "plaque" plaque and b = Part.make ~at:(Geom.Frame.at 60. 0. 0.) "pion" pion in
  Doc.return (Assembly.assemble [ a; b ] [])
`);
  await expect(page.locator('#status')).toContainText('2 pièces');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#dialog input').first().fill('6');
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#notice')).toContainText('« pion » ne donne plus aucune matière');
});
