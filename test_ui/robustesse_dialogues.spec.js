// Chasse aux bugs (décembre 2026) : gestes hors des parcours des tutoriels, qui faisaient perdre
// du travail ou bloquaient. Chaque test a d'abord échoué sur l'interface d'avant la correction.
// Dialogues et saisies : Échap, valeurs hors plage ou impossibles, noms libres, touches.
import { test, expect } from './fixtures.js';
import { open, dblclickDim, clickSketch, worldPoint, clickAt, code, triangles, cmd } from './lib.js';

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

test('renommer avec un nom libre : ramené à un identifiant', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#timeline .feat').filter({ hasText: /^\W*trous_semelle$/ }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Renommer…' }).click();
  const name = page.locator('#dialog .drow', { hasText: 'Nom' }).locator('input');
  await name.fill('Trous de fixation');
  await name.press('Enter');
  await expect.poll(() => code(page)).toContain('let%feat trous_de_fixation = Shape.(trou_vertical 10.');
  expect(await code(page)).toContain('- trous_de_fixation - trou_aile');
  await expect(page.locator('#timeline .feat', { hasText: 'trous_de_fixation' })).toBeVisible();
  await expect(page.locator('#status')).not.toHaveClass(/err/);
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

test('touche effacer d’un Mac (Backspace) : supprime l’étape sélectionnée', async ({ page }) => {
  await open(page, 'support');
  await page.locator('#timeline .feat').filter({ hasText: /^\W*trou_aile$/ }).click();
  await page.keyboard.press('Backspace');
  await expect.poll(() => code(page)).not.toContain('let%feat trou_aile');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => code(page)).toContain('let%feat trou_aile');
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

test('cote d’esquisse nulle ou négative : refusée, le dessin ne s’écrase pas', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -25, -10); await clickSketch(page, 5, 10);
  await page.locator('[data-tool=dim]').click();
  await clickSketch(page, -10, -10); // côté du bas, 30 mm
  const ask = page.locator('#sketch-ask input');
  await expect(ask).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('0'); await page.keyboard.press('Enter');
  await expect(ask).toHaveClass(/bad/); // champ gardé, marqué
  await expect(page.locator('#sketch-dims .dim')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('30'); await page.keyboard.press('Enter');
  await expect(page.locator('#sketch-dims .dim')).toHaveText(['30']);
  // Cote existante passée à -5 : rien ne change.
  await dblclickDim(page.locator('#sketch-dims .dim', { hasText: '30' }));
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('-5'); await page.keyboard.press('Enter');
  await expect(page.locator('#sketch-dims .dim')).toHaveText(['30']);
  const width = () => page.evaluate(() => { const xs = window.camlcadSketch.pts.map((p) => p.x); return Math.round(Math.max(...xs) - Math.min(...xs)); });
  expect(await width()).toBe(30);
});

test('champ vidé : OK refusé, au lieu d’écrire l’ancienne valeur', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  const x = page.locator('#dialog .xyz input').first();
  await x.fill('7'); await x.fill('');
  await page.locator('#dialog .primary').click();
  await expect(page.locator('#dialog')).toBeVisible();
  await expect(page.locator('body')).toContainText('Champ vide ou illisible');
  expect(await code(page)).not.toContain('boite');
  await x.fill('9');
  await page.locator('#dialog .primary').click();
  await expect.poll(() => code(page)).toContain('Geom.V3.v 9. 0. 0.');
});

test('valeur impossible refusée sans message propre au dialogue : dite quand même', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click(); await page.locator('#dialog .primary').click();
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Déplacer');
  await page.locator('#dialog .primary').click(); // déplacement nul
  await expect(page.locator('body')).toContainText('Rien à créer avec ces valeurs');
});

test('congé, chanfrein et décalage d’esquisse trop grands : refusés, le dessin ne se croise pas', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('#tree .row', { hasText: 'Plan XY' }).click();
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 10, 10); // 30 × 20
  const count = () => page.evaluate(() => { const s = window.camlcadSketch; return [s.pts.length, s.lines.length, s.arcs.length, s.loops.length]; });
  await expect.poll(count).toEqual([4, 4, 0, 1]);
  const ask = async (v) => { const i = page.locator('#sketch-ask input'); await expect(i).toBeFocused(); await i.fill(v); await i.press('Enter'); };
  await page.locator('[data-tool=fillet]').click();
  await clickSketch(page, -20, -10); await ask('50');
  await expect(page.locator('#sketch-status')).toContainText('rayon trop grand, au plus 20 mm');
  await page.locator('[data-tool=chamfer]').click();
  await clickSketch(page, 10, 10); await ask('25');
  await expect(page.locator('#sketch-status')).toContainText('longueur trop grande, au plus 20 mm');
  await page.locator('[data-tool=offset]').click();
  await clickSketch(page, -5, -10); await ask('15'); // vers l'intérieur : la demi-hauteur n'est que de 10
  await expect(page.locator('#sketch-status')).toContainText('Décalage trop grand');
  expect(await count()).toEqual([4, 4, 0, 1]);
  // Valeurs possibles : acceptées.
  await page.locator('[data-tool=fillet]').click();
  await clickSketch(page, -20, -10); await ask('5');
  await expect.poll(count).toEqual([7, 6, 1, 1]); // arc, son centre et deux rayons de construction
});

test('congé du plus grand rayon annoncé : accepté, même si le côté tracé à la main fait 19,999997 mm', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('#tree .row', { hasText: 'Plan XY' }).click();
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 10, 10); // 30 × 20
  await page.locator('[data-tool=fillet]').click();
  await clickSketch(page, -20, -10);
  const i = page.locator('#sketch-ask input'); await expect(i).toBeFocused(); await i.fill('20'); await i.press('Enter');
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.arcs.length)).toBe(1);
  await expect(page.locator('#sketch-status')).not.toContainText('trop grand');
});

test('cote qui contredit les autres : refusée, l’esquisse reste résolue et se termine', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('#tree .row', { hasText: 'Plan XY' }).click();
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -10); await clickSketch(page, 10, 10);
  await page.locator('[data-tool=dim]').click();
  const dim = async (x, y, v) => { await clickSketch(page, x, y); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(v); await page.keyboard.press('Enter'); };
  await dim(-5, -10, '30'); // côté bas
  await expect(page.locator('#sketch-dims .dim')).toHaveCount(1);
  await dim(-5, 10, '40'); // côté haut, déjà égal au bas par le rectangle
  await expect(page.locator('#sketch-status')).toContainText('Cote refusée');
  await expect(page.locator('#sketch-dims .dim')).toHaveCount(1);
  await expect(page.locator('#sketch-status')).not.toContainText('incompatibles');
  await page.locator('#sketch-extrude').click(); // l'esquisse se termine
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
});

test('texte vide : le message dit de taper le texte', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click(); await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Texte');
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await page.locator('#dialog .drow', { hasText: 'Texte' }).locator('input, textarea').first().fill('  ');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#notice')).toContainText('Texte vide');
  await expect(page.locator('#dialog')).toBeVisible();
});

test('décalage du contour qui fait disparaître le dessin : refusé, avec la valeur possible', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Esquisse'); await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, 0, 0); await clickSketch(page, 10, 20); // 10 × 20 : réduit de 5, il n'en reste rien
  await page.locator('#sketch-extrude').click();
  await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').first().fill('5');
  await page.locator('#extrude-more summary').click(); await page.locator('#extrude-offset').fill('-6');
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#notice')).toContainText('le contour disparaît');
  await expect(page.locator('#notice')).toContainText('moins de 5 mm');
  await expect(page.locator('#dialog')).toBeVisible(); // rien n'est écrit, la valeur se corrige
  await page.locator('#extrude-offset').fill('-4');
  const t = await triangles(page); await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => page.locator('#status').innerText()).toMatch(/^2 × 12 × 5 mm/);
  expect(t).toBe(0);
});

test('impression 3D, 500 exemplaires ou écart négatif : dit, au lieu d’un plateau qui ne suit pas le champ', async ({ page }) => {
  await open(page, 'support');
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  await page.locator('#print-copies').fill('4');
  await expect(page.locator('#print-size')).toHaveText('Encombrement : 125 × 55 × 30 mm ✓ tient dans le volume');
  await page.locator('#print-copies').fill('500');
  await expect(page.locator('#notice')).toContainText('Exemplaires : de 1 à 64');
  await expect(page.locator('#print-size')).toHaveText('Encombrement : 125 × 55 × 30 mm ✓ tient dans le volume'); // toujours 4
  await page.locator('#print-gap').fill('-20');
  await expect(page.locator('#notice')).toContainText('Écart : positif ou nul');
});

test('cote négative : dite négative, pas illisible ; cylindre de rayon nul : pas « une boîte plate »', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte');
  const longueur = page.locator('#dialog .drow', { hasText: 'Longueur' }).locator('input').first();
  await longueur.fill('-10'); await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#notice')).toContainText('Valeur négative');
  await expect(page.locator('#notice')).not.toContainText('illisible');
  await longueur.fill('abc'); await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#notice')).toContainText('Cote illisible'); // une vraie faute de frappe le reste
  await page.getByRole('button', { name: 'Annuler' }).click();
  await cmd(page, 'Cylindre');
  await page.locator('#dialog .drow', { hasText: 'Rayon' }).locator('input').first().fill('0');
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#notice')).toContainText('une cote nulle ne donne pas de solide');
});

test('diviser par un plan qui ne coupe pas la pièce : refusé, au lieu d’une feuille plate sans volume', async ({ page }) => {
  await open(page, 'support'); // de z = 0 à z = 30 : le plan XY touche le dessous sans le couper
  await cmd(page, 'Diviser');
  const garder = page.locator('#dialog .drow', { hasText: 'Garder' }).locator('select');
  await garder.selectOption('below'); await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#notice')).toContainText('ne coupe pas la pièce');
  await expect(page.locator('#dialog')).toBeVisible();
  await garder.selectOption('both'); await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.locator('#notice')).toContainText('ne coupe pas la pièce');
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('#status')).toContainText('60 × 25 × 30 mm');
});
