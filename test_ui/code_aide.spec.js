// Écrire du code sans connaître l'API (test « débutant », décembre 2026) : la complétion propose
// les fonctions avec leur type, le survol les explique, une erreur dit quoi écrire à la place.
import { test, expect } from './fixtures.js';
import { open, shot, code } from './lib.js';

const write = async (page, text) => {
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(text);
};
const notice = (page) => page.locator('#notice');
const piece = (body) => `open Geom\nopen Cad\nlet model =\n  let%feat b = ${body} in\n  Doc.return b\n`;

test('complétion après « Shape. », avec type et explication', async ({ page }) => {
  await open(page, 'nouveau');
  await write(page, 'open Cad\nlet model = ');
  await page.keyboard.type('Shape.cyl');
  const list = page.locator('.cm-tooltip-autocomplete');
  await expect(list.locator('li').first()).toContainText('cylinder');
  await expect(list.locator('li').first()).toContainText('h:float');
  await expect(page.locator('.cm-completionInfo')).toContainText("Cylindre d'axe z");
  await shot(page, 'code-aide-completion');
  await page.waitForTimeout(100); // CodeMirror ignore Entrée juste après l'ouverture de la liste
  await page.keyboard.press('Enter');
  expect(await code(page)).toContain('Shape.cylinder');
});

test('survol d\'une fonction : type et explication', async ({ page }) => {
  await open(page, 'nouveau');
  await write(page, piece('Shape.(cube (V3.v 10. 20. 5.) |> translate (V3.v 1. 2. 3.))'));
  await expect(page.locator('#status')).toContainText('10 × 20 × 5 mm');
  const at = await page.locator('.cm-line', { hasText: 'translate' }).evaluate((line) => {
    const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    for (let t; (t = walk.nextNode());) {
      const i = t.data.indexOf('translate');
      if (i < 0) continue;
      const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 9);
      const b = r.getBoundingClientRect();
      return [b.x + b.width / 2, b.y + b.height / 2];
    }
  });
  await page.mouse.move(...at, { steps: 3 });
  await expect(page.locator('.api-tip')).toContainText('Shape.translate : Geom.V3.t -> t -> t');
  await expect(page.locator('.api-tip')).toContainText('Déplacement, en mm');
});

test('erreurs : le message dit quoi écrire', async ({ page }) => {
  await open(page, 'nouveau');
  await write(page, piece('Shape.box 10. 20. 5.'));
  await expect(notice(page)).toContainText('Vouliez-vous dire Shape.cube ?');
  await shot(page, 'code-aide-erreur');
  await write(page, piece('Shape.cube 10. 20. 5.'));
  await expect(notice(page)).toContainText('Shape.cube : ?center:bool -> Geom.V3.t -> t');
  await write(page, piece('Shape.sphere ~r:10'));
  await expect(notice(page)).toContainText('Les longueurs sont des nombres décimaux : 10. au lieu de 10');
  await write(page, piece('Shape.cube (V3.v 10. 20. 5.)').replace('open Geom\n', ''));
  await expect(notice(page)).toContainText('« V3 » est dans Geom : ajoutez « open Geom »');
  await write(page, 'open Cad\nlet piece = Shape.sphere ~r:10.\n');
  await expect(notice(page)).toContainText('doit définir « model »');
  await write(page, 'open Cad\nlet model = Shape.sphere ~r:10.\n');
  await expect(notice(page)).toContainText('let model = Doc.return');
  await page.waitForTimeout(8000); // une erreur du code reste affichée tant qu'elle est là (les autres messages : 7 s)
  await expect(notice(page)).toBeVisible();
  // Le conseil suffit : la pièce s'affiche.
  await write(page, 'open Cad\nlet model = Doc.return (Shape.sphere ~r:10.)\n');
  await expect(notice(page)).toBeHidden();
  await expect(page.locator('#status')).toContainText('triangles');
});
