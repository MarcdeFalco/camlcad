// Chasse aux bugs (décembre 2026) : gestes hors des parcours des tutoriels, qui faisaient perdre
// du travail ou bloquaient. Chaque test a d'abord échoué sur l'interface d'avant la correction.
import { test, expect } from './fixtures.js';
import { open, shot, clickSketch, worldPoint, clickAt, code, triangles, cmd } from './lib.js';

test('Échap dans le champ de distance annule l’extrusion', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 0, 10);
  await page.getByRole('button', { name: 'Extruder' }).click();
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await expect(page.locator('#gizmo-field')).toBeFocused(); // la frappe va au champ flottant
  await page.keyboard.press('Escape');
  await expect(page.locator('#dialog')).toBeHidden();
  await expect(page.locator('#gizmo-field')).toHaveCount(0);
});

test('un paramètre hors de sa plage est refusé, le dialogue reste utilisable', async ({ page }) => {
  await open(page, 'support');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  const row = (n) => page.locator('#dialog .prow', { hasText: n }).locator('input[type=number]');
  await row('diametre').fill('0');
  await page.getByRole('button', { name: 'OK' }).click();
  // Refusé : le dialogue reste ouvert avec le motif, le code n'a pas changé.
  await expect(page.locator('#param-error')).toContainText('diametre : 0 hors de [2, 10]');
  await expect(page.locator('#dialog')).toContainText('PARAMÈTRES');
  expect(await code(page)).toContain('let%param diametre = 5.');
  await row('diametre').fill('8');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('let%param diametre = 8.');
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await expect(row('diametre')).toHaveValue('8');
});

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
  await expect(page.locator('#status')).toContainText('468 triangles');
  await page.getByRole('button', { name: '↶' }).click();
  await expect.poll(() => code(page)).toBe(blank);
  await page.getByRole('button', { name: '↶' }).click();
  await page.waitForTimeout(500);
  expect(await code(page)).toBe(blank);
});

test('fenêtre étroite : la vue prend toute la largeur', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await open(page, 'support');
  const r = await page.locator('#view').boundingBox();
  expect(r.width).toBeGreaterThan(850);
  await shot(page, '200-fenetre-etroite');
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

test('renommer avec un nom libre : ramené à un identifiant', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#timeline .feat').filter({ hasText: /^\W*trous_semelle$/ }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Renommer…' }).click();
  const name = page.locator('#dialog input:focus'); // « Renommer… » place le curseur dans le nom
  await name.fill('Trous de fixation');
  await name.press('Enter');
  await expect.poll(() => code(page)).toContain('let%feat trous_de_fixation = Shape.(trou_vertical 10.');
  expect(await code(page)).toContain('- trous_de_fixation - trou_aile');
  await expect(page.locator('#timeline .feat', { hasText: 'trous_de_fixation' })).toBeVisible();
  await expect(page.locator('#status')).not.toHaveClass(/err/);
});

test('un perçage posé sur une face la suit quand la pièce change', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click(); // 20 × 20 × 10
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Perçage' }).click();
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await expect(page.locator('#dialog')).toContainText('PERÇAGE');
  await page.getByRole('button', { name: 'OK' }).click(); // Ø 5, traversant
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
  expect(await code(page)).toMatch(/Face\.frame boite1 1/);
  const vol = async () => { await cmd(page, 'Propriétés'); const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]); await page.getByRole('button', { name: 'Fermer' }).click(); return v; };
  // La boîte monte à 25 mm : le trou reste débouchant, de haut en bas.
  await page.locator('#timeline .feat', { hasText: 'boite1' }).dblclick();
  const h = page.locator('#dialog .lit input[type=number]').nth(2);
  await h.fill('25'); await h.press('Tab');
  await expect.poll(() => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return Math.round(g.boundingBox.max.z); })).toBe(25);
  await page.getByRole('button', { name: 'Fermer' }).click();
  expect(await vol()).toBeCloseTo((400 - Math.PI * 6.25) * 25 / 1000, 1);
});

test('pousser / tirer une face : le bossage suit la face quand la pièce change', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click(); // 20 × 20 × 10
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Pousser/tirer');
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await expect(page.locator('#dialog')).toContainText('POUSSER');
  await page.getByRole('button', { name: 'OK' }).click(); // tirer de 5 mm
  await expect.poll(() => code(page)).toMatch(/let repere = Face\.frame boite1 1 in/);
  const top = () => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return Math.round(g.boundingBox.max.z); });
  await expect.poll(top).toBe(15);
  await page.locator('#timeline .feat', { hasText: 'boite1' }).dblclick();
  const h = page.locator('#dialog .lit input[type=number]').nth(2);
  await h.fill('25'); await h.press('Tab');
  await expect.poll(top).toBe(30); // collé sur le dessus, pas resté à 10–15 mm
});

test('menu d’une esquisse du navigateur : supprimer, refusé tant qu’elle sert', async ({ page }) => {
  await open(page, 'nouveau');
  const draw = async (x0) => {
    await page.getByRole('button', { name: 'Esquisse' }).click();
    await clickAt(page, await worldPoint(page, [30, 30, 0]));
    await page.locator('[data-tool=rect]').click();
    await clickSketch(page, x0, -10); await clickSketch(page, x0 + 10, 0);
  };
  await draw(-30);
  await page.getByRole('button', { name: 'Extruder' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await draw(0);
  await page.getByRole('button', { name: 'Terminer l\'esquisse' }).click(); // gardée seule
  const row = (n) => page.locator('#tree .row', { hasText: n });
  await expect(row('esquisse2')).toBeVisible();
  // Utilisée par l'extrusion : refusée.
  await row('esquisse1').click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.locator('#notice')).toContainText('sert encore');
  // Gardée seule : supprimée, avec son plan.
  await row('esquisse2').click({ button: 'right' });
  await expect(page.locator('#ctxmenu')).toContainText('Modifier l’esquisse');
  await page.locator('#ctxmenu').getByRole('button', { name: 'Supprimer' }).click();
  await expect(row('esquisse2')).toHaveCount(0);
  const c = await code(page);
  expect(c).not.toContain('esquisse2');
  expect(c).not.toMatch(/let plan2 =/);
  await expect(page.locator('#status')).toContainText('12 triangles');
  // Menu → Extruder : l'esquisse 1 est reprise pour une nouvelle extrusion.
  await row('esquisse1').click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Extruder' }).click();
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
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

test('valeurs impossibles refusées : boîte plate, congé plus large que la face', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.locator('#dialog .drow', { hasText: 'Longueur' }).locator('input').fill('0');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#notice')).toContainText('strictement positives');
  await expect(page.locator('#dialog')).toContainText('BOÎTE'); // le dialogue reste ouvert
  await page.locator('#dialog .drow', { hasText: 'Longueur' }).locator('input').fill('20');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  // Congé de 50 mm sur une arête de boîte 20 × 20 × 10 : refusé (la pièce disparaissait).
  await cmd(page, 'Congé');
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await clickAt(page, await worldPoint(page, [10, 0, 5]));
  await page.locator('#dialog .drow', { hasText: 'Rayon' }).locator('input').fill('50');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#notice')).toContainText('Rayon trop grand : au plus 10 mm');
  await page.locator('#dialog .drow', { hasText: 'Rayon' }).locator('input').fill('4');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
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
  await expect(page.locator('#status')).toContainText(/\d+ triangles/);
  await expect(page.locator('#timeline .feat.future')).toHaveCount(0);
});

test('touche effacer d’un Mac (Backspace) : supprime l’étape sélectionnée', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#timeline .feat').filter({ hasText: /^\W*trou_aile$/ }).click();
  await page.keyboard.press('Backspace');
  await expect.poll(() => code(page)).not.toContain('let%feat trou_aile');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => code(page)).toContain('let%feat trou_aile');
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

test('supprimer un paramètre qui ne sert à rien, depuis le dialogue', async ({ page }) => {
  await open(page, 'support');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#param-new-name').fill('essai');
  await page.locator('#param-new-value').fill('3');
  await page.getByRole('button', { name: '+ Ajouter' }).click();
  await expect.poll(() => code(page)).toContain('let%param essai');
  const row = page.locator('#dialog .prow', { hasText: 'essai' });
  await expect(row).toHaveClass(/unused/);
  await expect(page.locator('#dialog .prow', { hasText: 'longueur' }).locator('.pdrop')).toHaveCount(0); // utilisé : pas de ✕
  await row.locator('.pdrop').click();
  await expect.poll(() => code(page)).not.toContain('let%param essai');
  await expect(page.locator('#dialog .prow', { hasText: 'essai' })).toHaveCount(0); // dialogue rouvert sans lui
  await expect(page.locator('#status')).not.toHaveClass(/err/);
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

test('menu d’un plan de construction : supprimer, refusé tant qu’une esquisse y est posée', async ({ page }) => {
  await open(page, 'nouveau');
  for (const d of ['10', '20']) {
    await page.getByRole('button', { name: 'Plan décalé' }).click();
    await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').fill(d);
    await page.getByRole('button', { name: 'OK' }).click();
  }
  await expect.poll(() => code(page)).toContain('Geom.Plane.offset 20.');
  const row = (n) => page.locator('#tree .row', { hasText: n });
  // Une esquisse gardée sur plan1.
  await row('plan1').click();
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -10, -10); await clickSketch(page, 0, 0);
  await page.getByRole('button', { name: 'Terminer l\'esquisse' }).click();
  await expect(page.locator('#tree .row', { hasText: /^\W*esquisse\d/ })).toHaveCount(1);
  await row('plan1').click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.locator('#notice')).toContainText('sert encore');
  await row('plan2').click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Supprimer' }).click();
  await expect(row('plan2')).toHaveCount(0);
  expect(await code(page)).not.toContain('offset 20.');
  await expect(page.locator('#status')).not.toHaveClass(/err/);
});

test('une esquisse posée sur une face renumérotée est signalée', async ({ page }) => {
  await open(page, 'nouveau');
  const model = (pts) => `open Cad\nlet model : Shape.t Doc.t =\n  let%feat e = Shape.(extrude ~h:10. (Profile.polygon [ ${pts} ])) in\n  let p = Face.frame e 2 in\n  let%feat c = Shape.(cylinder ~r:2. ~h:5. () |> translate (Geom.V3.v 5. 5. 0.) |> place p) in\n  Doc.return Shape.(e + c)\n`;
  const type = async (t) => { await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.insertText(t); };
  await type(model('Geom.V2.v 0. 0.; Geom.V2.v 20. 0.; Geom.V2.v 20. 20.; Geom.V2.v 0. 20.'));
  await expect.poll(() => triangles(page)).toBeGreaterThan(12); // pavé et cylindre évalués
  // Un sommet ajouté au début du profil : le flanc 2 n'est plus celui de devant.
  await type(model('Geom.V2.v 0. 0.; Geom.V2.v 10. (-5.); Geom.V2.v 20. 0.; Geom.V2.v 20. 20.; Geom.V2.v 0. 20.'));
  await expect(page.locator('#notice')).toContainText('la face e 2 n\'est plus la même');
});

test('rechargement juste après une modification : elle est gardée', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await page.reload(); // aussitôt, sans attendre la sauvegarde différée
  await expect(page.locator('#status')).toContainText('triangles', { timeout: 90_000 });
  await expect.poll(() => code(page)).toContain('let%feat boite1');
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

test('supprimer temporairement une étape qui porte un perçage : le modèle s’évalue encore', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click(); await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').first().fill('30');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(24);
  await page.getByRole('button', { name: 'Perçage' }).click();
  await clickAt(page, await worldPoint(page, [10, 10, 10])); // sur boite1
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('Face.frame boite1 1');
  await page.locator('#timeline .feat', { hasText: 'boite1' }).click({ button: 'right' });
  await page.locator('#ctxmenu').getByRole('button', { name: 'Supprimer temporairement' }).click();
  await expect.poll(() => code(page)).toContain('[@@suppress]');
  await expect(page.locator('#status')).toContainText('12 triangles'); // il reste boite2
  await expect(page.locator('#status')).not.toHaveClass(/err/);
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
