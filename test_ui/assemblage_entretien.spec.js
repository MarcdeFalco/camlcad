// Entretien d'un assemblage depuis le navigateur : renommer, changer et supprimer une liaison prise
// dans un lien de mouvement, renommer et supprimer un composant. Le document reste évaluable.
import { test, expect } from './fixtures.js';
import { open, shot, code, where, sel, ok } from './lib7.js';

const bras = (n, k) => `  let ${n} = Part.make ~color:(${60 * k}, 130, 210) ~ports:[ ("axe", Frame.world) ] "${n}" Shape.(cube (V3.v 15. 4. 3.) |> translate (V3.v 0. (-2.) 0.)) in\n`;
const SRC = `open Cad
open Geom
open Cad_mech

let model : Assembly.t Doc.t =
  let bati = Part.make ~ports:[ ("p1", Frame.at (-20.) 0. 5.); ("p2", Frame.at 20. 0. 5.); ("p3", Frame.at 60. 0. 5.) ] "bati" Shape.(cube ~center:true (V3.v 150. 30. 10.)) in
${bras('b1', 1)}${bras('b2', 2)}${bras('b3', 3)}  Doc.return
    (Assembly.assemble ~couplings:[ { driver = "j1"; driven = "j2"; ratio = (-1.) }; { driver = "j1"; driven = "j3.z"; ratio = 0.1 } ]
       [ bati; b1; b2; b3 ]
       [ Joint.revolute ~name:"j1" Part.(bati @: "p1") Part.(b1 @: "axe");
         Joint.revolute ~name:"j2" Part.(bati @: "p2") Part.(b2 @: "axe");
         Joint.cylindrical ~name:"j3" Part.(bati @: "p3") Part.(b3 @: "axe") ])
`;

test('renommer, changer, supprimer : les liens de mouvement suivent', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.insertText(SRC);
  const status = page.locator('#status'), row = (t) => page.locator('#tree .row', { hasText: t });
  const sound = async (n) => { await expect(status).toContainText(`${n} pièces`); await expect(status).not.toContainText('rreur'); };
  const menu = async (t, item) => { await row(t).click({ button: 'right' }); await page.getByText(item, { exact: true }).click(); };
  await sound(4); await page.getByRole('button', { name: 'MÉCANISME' }).click();

  // Liaison renommée : ses deux liens portent le nouveau nom, et le mouvement passe toujours.
  await row('j1').dblclick(); await sel(page, 'Nom').fill('moteur'); await ok(page);
  await expect.poll(() => code(page)).toContain('~couplings:[ { driver = "moteur"; driven = "j2"; ratio = (-1.) }; { driver = "moteur"; driven = "j3.z"; ratio = 0.1 } ]');
  await expect(row('moteur')).toBeVisible(); await sound(4);
  await page.getByRole('button', { name: 'Mouvement' }).click();
  await page.locator('#dialog input[data-name=moteur]').evaluate((i) => { i.value = 90; i.dispatchEvent(new Event('input')); });
  await expect.poll(() => where(page, 'b1', [10, 0, 0])).toEqual([-20, 10, 5]); await expect.poll(() => where(page, 'b2', [10, 0, 0])).toEqual([20, -10, 5]); await expect.poll(() => where(page, 'b3')).toEqual([60, 0, 14]);
  await page.getByRole('button', { name: 'Fermer' }).click();

  // Cylindrique → pivot : la translation j3.z n'existe plus, son lien non plus.
  await row('j3').dblclick(); await sel(page, 'Type').selectOption({ label: 'Pivot (rotation)' }); await ok(page);
  await expect.poll(() => code(page)).toContain('~couplings:[ { driver = "moteur"; driven = "j2"; ratio = (-1.) } ]'); await sound(4);

  // Composant renommé : ses liaisons tiennent. Composant supprimé : ses liaisons et leur lien partent.
  await menu('b1', 'Renommer…'); await sel(page, 'Nom').fill('levier'); await ok(page); await expect(row('levier')).toBeVisible(); await sound(4); expect(await code(page)).toContain('Part.(b1 @: "axe")');
  await menu('b2', 'Supprimer'); await sound(3); expect(await code(page)).not.toContain('couplings'); expect(await code(page)).not.toContain('"j2"');
  await page.locator('#undo').click(); await sound(4); expect(await code(page)).toContain('driven = "j2"');

  // Liaison supprimée : la pièce devient libre, le lien part avec elle.
  await menu('moteur', 'Supprimer'); await expect.poll(() => code(page)).not.toContain('couplings'); await sound(4);
  await expect(row('levier')).toContainText('libre'); await expect(page.locator('#tree')).toContainText('Liaisons (2)'); await shot(page, 'assemblage-entretien');
});
