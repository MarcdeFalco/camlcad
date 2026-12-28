// L'historique : une pile verticale toujours visible, où l'on reconnaît chaque étape (icône, nom,
// cotes), esquisses et plans compris ; voir, revenir en arrière, désactiver, retrouver l'étape en erreur.
import { test, expect } from './fixtures.js';
import { open, shot, code } from './lib.js';
import { put } from './code_souris.js';
import { writeFile } from 'node:fs/promises';

const step = (page, name) => page.locator('#timeline .step').filter({ has: page.locator('.name', { hasText: new RegExp(`^${name}$`) }) });
const names = (page) => page.locator('#timeline .step .name').allTextContents();
async function openFile(page, file, name) {
  const [c] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Ouvrir…' }).click()]);
  await c.setFiles(file);
  await expect(page.locator('#docname')).toHaveValue(name);
  await expect(page.locator('#status')).toContainText(/triangles|pièces/);
}
// Retouche du code ; une erreur attendue n'empêche pas de continuer.
const retouch = async (page, a, b) => { const c = await code(page); expect(c).toContain(a); await put(page, c.replace(a, () => b)); };
// Entièrement à l'écran, sans défiler.
const seen = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) || e === document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); });

const ESQUISSE = `open Cad

let model : Shape.t Doc.t =
  let%param epaisseur = 8. [@range 2., 20.] [@unit "mm"] in
  let plan1 = Geom.Plane.offset 5. Geom.Plane.xy in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* a = Sketch.point ~fixed:true 0. 0.
    and* b = Sketch.point 40. 0.
    and* c = Sketch.point 40. 20.
    and* d = Sketch.point 0. 20.
    in
    let* _ = Sketch.line a b
    and* _ = Sketch.line b c
    and* _ = Sketch.line c d
    and* _ = Sketch.line d a
    in
    let+ () = Sketch.constrain Sketch.[ distance a b 40. ] in
    Sketch.loop [ a; b; c; d ]
  in
  let%feat plaque = Shape.(extrude ~h:epaisseur esquisse1 |> place plan1) in
  let%feat percage2 = Shape.(cylinder ~r:(5. /. 2.) ~h:60. () |> translate (Geom.V3.v 10. 10. (-20.))) in
  let%feat resultat2 = Shape.(plaque - percage2) in
  let%feat bouton = Shape.(sphere ~r:4. |> translate (Geom.V3.v 30. 10. 13.)) in
  let%feat resultat3 = Shape.(resultat2 + bouton) in
  Doc.return resultat3
`;
async function openText(page, info, text) {
  const f = info.outputPath('piece.ml');
  await writeFile(f, text); await openFile(page, f, 'piece');
}

test('historique : étapes, esquisses et cotes lisibles, actions et retour en arrière', async ({ page }, info) => {
  await open(page, 'nouveau');
  await expect(page.locator('#history')).toBeVisible(); // là dès le document vide
  await expect(page.locator('#timeline')).toContainText('Chaque étape s’ajoute ici');
  await openText(page, info, ESQUISSE);
  await expect.poll(() => names(page)).toEqual(['plan1', 'esquisse1', 'plaque', 'percage2', 'bouton']);
  await expect(step(page, 'esquisse1').locator('.detail')).toHaveText('4 lignes');
  await expect(step(page, 'plaque').locator('.detail')).toHaveText('8 mm'); // le paramètre, évalué
  await expect(step(page, 'percage2').locator('.detail')).toHaveText('Ø5');
  await expect(step(page, 'percage2').locator('.op')).toHaveText('−');
  await expect(step(page, 'bouton').locator('.detail')).toHaveText('Ø8');

  // Esquisse cliquée : dessinée sur la pièce, bien qu'une étape l'utilise.
  const drawn = () => page.evaluate(() => window.camlcadView.scene.children.filter((o) => o.userData.sketch).length);
  expect(await drawn()).toBe(0);
  await step(page, 'esquisse1').click();
  await expect(step(page, 'esquisse1')).toHaveClass(/sel/); await expect.poll(drawn).toBe(1);
  await shot(page, 'historique-esquisse');
  // Étape cliquée : mise en avant sur la pièce ; flèches du clavier.
  await step(page, 'percage2').click();
  await expect.poll(drawn).toBe(0); await expect.poll(() => page.evaluate(() => !!window.camlcadView.highlight)).toBe(true);
  await page.keyboard.press('ArrowDown'); await expect(step(page, 'bouton')).toHaveClass(/sel/);
  await page.keyboard.press('Enter'); await expect(page.locator('#dialog')).toContainText('MODIFIER');
  await page.getByRole('button', { name: 'Fermer' }).click();

  // Menu « ⋯ » : désactiver, réactiver.
  await step(page, 'percage2').hover(); await step(page, 'percage2').locator('.more').click();
  await page.locator('#ctxmenu').getByText('Désactiver').click();
  await expect(step(page, 'percage2').locator('.detail')).toHaveText('désactivée'); expect(await code(page)).toContain('[@@suppress]');
  await step(page, 'percage2').hover(); await step(page, 'percage2').locator('.more').click();
  await page.locator('#ctxmenu').getByText('Réactiver').click();
  await expect(step(page, 'percage2').locator('.detail')).toHaveText('Ø5');

  // Retour en arrière : la barre dit où l'on est, et ramène à la pièce entière.
  await step(page, 'percage2').click({ button: 'right' }); await page.locator('#ctxmenu').getByText('Revenir avant cette étape').click();
  await expect(page.locator('#timeline .marker')).toContainText('La pièce s’arrête ici');
  await expect(step(page, 'bouton')).toHaveClass(/future/); await expect(step(page, 'esquisse1')).not.toHaveClass(/future/);
  await shot(page, 'historique-retour');
  await page.getByRole('button', { name: 'Tout afficher' }).click();
  await expect(step(page, 'bouton')).not.toHaveClass(/future/);

  // L'esquisse se rouvre d'un double-clic.
  await step(page, 'esquisse1').dblclick();
  await expect(page.locator('#palette')).toBeVisible(); await expect(page.locator('#history')).toBeVisible();
  await shot(page, 'historique-en-esquisse');
});

test('historique : l’étape en erreur est montrée, celles qu’elle bloque restent là', async ({ page }, info) => {
  await open(page, 'nouveau'); await openText(page, info, ESQUISSE);
  await expect.poll(() => names(page)).toHaveLength(5);
  await retouch(page, '(5. /. 2.)', 'inconnu');
  await expect(step(page, 'percage2')).toHaveClass(/bad/);
  await expect(step(page, 'percage2').locator('.detail')).toHaveText('erreur');
  expect(await names(page)).toEqual(['plan1', 'esquisse1', 'plaque', 'percage2', 'bouton']);
  await shot(page, 'historique-erreur');
  await retouch(page, 'inconnu', '3.');
  await expect(step(page, 'percage2').locator('.detail')).toHaveText('Ø6');
  // Erreur à l'exécution : le journal s'arrête à elle, l'historique non.
  await retouch(page, 'sphere ~r:4.', 'sphere ~r:(failwith "non")');
  await expect(step(page, 'plaque')).toBeVisible(); await expect(page.locator('#status')).toHaveClass(/err/);
  await expect(step(page, 'bouton')).toBeVisible();
  // Document ouvert avec une erreur : ses étapes sont là quand même, la fautive en rouge.
  const f = info.outputPath('cassee.ml'); await writeFile(f, ESQUISSE.replace('sphere ~r:4.', 'sphere ~r:rien'));
  const [c] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Ouvrir…' }).click()]); await c.setFiles(f);
  await expect(step(page, 'bouton')).toHaveClass(/bad/);
  expect(await names(page)).toEqual(['plan1', 'esquisse1', 'plaque', 'percage2', 'bouton']);
});

test('historique : assemblage, soixante étapes, petit écran', async ({ page }, info) => {
  await open(page, 'nouveau');
  await openFile(page, new URL('./etapes/ch7_vilebrequin_6.ml', import.meta.url).pathname, 'ch7_vilebrequin_6');
  const heads = page.locator('#timeline .group-head');
  await expect(heads.first()).toContainText('bâti'); const all = await page.locator('#timeline .step').count();
  await heads.first().click(); await expect.poll(() => page.locator('#timeline .step').count()).toBeLessThan(all);
  await heads.first().click(); await expect(page.locator('#timeline .step')).toHaveCount(all);
  await heads.first().dblclick(); await expect(page.locator('#compbar')).toContainText('bâti');
  await expect(heads).toHaveCount(0); await expect(step(page, 'boite1')).toBeVisible(); await expect(step(page, 'boite7')).toHaveCount(0);

  const feats = Array.from({ length: 60 }, (_, k) => `  let%feat bloc${k} = Shape.(cube (Geom.V3.v 2. 2. ${k + 1}.) |> translate (Geom.V3.v ${3 * k}. 0. 0.)) in\n`).join('');
  await openText(page, info, `open Cad\n\nlet model : Shape.t Doc.t =\n${feats}  Doc.return (Shape.union [ ${Array.from({ length: 60 }, (_, k) => `bloc${k}`).join('; ')} ])\n`);
  await expect(page.locator('#timeline .step')).toHaveCount(60);
  for (const [w, h] of [[1440, 900], [1280, 620]]) {
    await page.setViewportSize({ width: w, height: h });
    for (let k = 0; k < 2; k++) { // code ouvert, puis replié
      await expect(page.locator('#history')).toBeVisible();
      const rows = await page.locator('#timeline').evaluate((e) => Math.floor(e.clientHeight / 28)); expect(rows).toBeGreaterThanOrEqual(8);
      await page.keyboard.press('Control+e');
    }
  }
  await page.locator('#timeline').hover(); await page.mouse.wheel(0, 5000);
  await step(page, 'bloc59').click(); expect(await seen(step(page, 'bloc59'))).toBe(true); // la sélection ne fait pas défiler ailleurs
  await page.keyboard.press('ArrowUp'); await expect(step(page, 'bloc58')).toHaveClass(/sel/); expect(await seen(step(page, 'bloc58'))).toBe(true);
  // Navigateur replié : toute la hauteur pour l'historique, choix gardé au rechargement.
  await page.locator('#browser-head').click(); await expect(page.locator('#tree')).toBeHidden();
  await shot(page, 'historique-petit-ecran');
  await page.setViewportSize({ width: 850, height: 800 }); expect(await seen(page.locator('#history .paneltitle'))).toBe(true); // une seule colonne : juste sous la vue
  await page.reload(); await expect(page.locator('#tree')).toBeHidden(); await expect(page.locator('#history')).toBeVisible();
});
