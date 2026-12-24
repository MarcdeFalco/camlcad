// Une plaque et ses deux lettres d'une autre couleur : la couleur se choisit au clic droit, reste
// dans le code, et l'export 3MF donne un filament par couleur, pour PrusaSlicer et OrcaSlicer.
import { test, expect } from './fixtures.js';
import { open, shot, code } from './lib.js';
import { readFile } from 'node:fs/promises';

const MODEL = `open Cad
open Cad_mech
let model =
  let box x y z w d h = Shape.translate (Geom.V3.v x y z) (Shape.cube (Geom.V3.v w d h)) in
  let ports = [ ("p", Geom.Frame.world) ] in
  let%feat fond = Shape.(box 0. 0. 0. 40. 20. 3. - box 5. 5. 0. 4. 10. 1. - box 25. 5. 0. 8. 4. 1.) in
  let%feat i = box 5. 5. 0. 4. 10. 1. in
  let%feat t = box 25. 5. 0. 8. 4. 1. in
  let plaque = Part.make ~color:(240, 240, 240) ~ports "plaque" fond in
  let lettre_i = Part.make ~color:(200, 30, 30) ~ports "lettre I" i in
  let trait = Part.make ~color:(10, 120, 60) ~ports "trait" t in
  Doc.return
    (Assembly.assemble
       [ plaque; lettre_i; trait ]
       Part.[ Joint.fixed ~name:"i" (plaque @: "p") (lettre_i @: "p"); Joint.fixed ~name:"t" (plaque @: "p") (trait @: "p") ])
`;

test('3MF en couleurs : couleur choisie, un filament par couleur, les deux trancheurs', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.evaluate((t) => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, MODEL);
  const comp = (name) => page.locator('.tree .row', { hasText: name }).first();
  await expect(comp('trait')).toBeVisible(); await expect(page.locator('#status')).not.toHaveClass(/err/);
  const got = []; page.on('download', (d) => got.push(d));
  const exporter = async () => { const n = got.length + 1; await page.getByRole('button', { name: 'Exporter' }).click(); await expect.poll(() => got.length).toBe(n); return (await readFile(await got[n - 1].path())).toString('latin1'); };
  const extruders = (s) => [...s.matchAll(/key="extruder" value="(\d+)"/g)].map((m) => +m[1]);

  await page.locator('#export-3mf').click();
  await expect(page.locator('#export-filaments span')).toHaveText(['1', '2', '3']);
  await page.getByRole('button', { name: 'Annuler' }).click();
  // Le trait prend la couleur de la lettre : plus que deux filaments.
  await comp('trait').click({ button: 'right' }); await page.getByText('Couleur…').click();
  await page.locator('#dialog input[type=color]').fill('#c81e1e'); await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('Part.make ~color:(200, 30, 30) ~ports "trait"');
  await expect(page.locator('#status')).not.toHaveClass(/err|busy/);
  await page.locator('#export-3mf').click();
  await expect(page.locator('#export-filaments span')).toHaveText(['1', '2']); await shot(page, '432-export-couleurs');
  const prusa = await exporter();
  expect(prusa).toContain('Slic3r_PE_model.config'); expect(prusa.match(/<item /g)).toHaveLength(1);
  expect(extruders(prusa)).toEqual([1, 1, 2, 2]); // l'objet, puis la plaque, la lettre et le trait

  // OrcaSlicer : par groupe encastré (un seul ici), puis pièce par pièce ; le trancheur est retenu.
  await page.locator('#export-3mf').click(); await page.locator('#export-slicer').selectOption('orca'); await page.locator('#export-layout').selectOption('groups');
  const orca = await exporter();
  expect(orca).toContain('model_settings.config'); expect(orca.match(/<item /g)).toHaveLength(1); expect(orca.match(/<component /g)).toHaveLength(3);
  expect(extruders(orca)).toEqual([1, 1, 2, 2]);
  await page.locator('#export-3mf').click(); await expect(page.locator('#export-slicer')).toHaveValue('orca');
  await page.locator('#export-layout').selectOption('flat'); await page.locator('#export-colors').selectOption('mono');
  await expect(page.locator('#export-filaments span')).toHaveCount(0);
  const mono = await exporter();
  expect(mono.match(/<item /g)).toHaveLength(3); expect(new Set(extruders(mono))).toEqual(new Set([1]));
});
