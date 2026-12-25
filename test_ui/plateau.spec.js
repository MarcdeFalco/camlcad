// Plateau prêt à imprimer : poser une pièce d'un assemblage sur la face cliquée, laisser proposer
// les autres, retrouver ces choix dans le code et dans le 3MF.
import { test, expect } from './fixtures.js';
import { open, shot, code, worldPoint } from './lib.js';
import { readFile } from 'node:fs/promises';

// Un couvercle (creux vers le bas), sa copie, un cadre debout, une plaque et sa lettre encastrée dessus.
const MODEL = `open Cad
open Cad_mech
let model =
  let box x y z w d h = Shape.translate (Geom.V3.v x y z) (Shape.cube (Geom.V3.v w d h)) in
  let%param haut = 20. in
  let%feat dehors = box 0. 0. 0. 40. 30. haut in
  let%feat couv = Shape.(dehors - box 2. 2. (-1.) 36. 26. (haut -. 1.)) in
  let%feat cadre0 = Shape.(box 0. 0. 0. 30. 2. 24. - box 4. (-1.) 4. 22. 4. 16.) in
  let%feat plaque0 = box 0. 0. 0. 25. 15. 3. in
  let%feat lettre0 = box 5. 5. 3. 10. 3. 1. in
  let ports = [ ("p", Geom.Frame.world) ] in
  let c = Part.make ~color:(29, 58, 122) "couvercle" couv in
  let c2 = Part.copy ~at:(Geom.Frame.at 60. 0. 0.) "couvercle 2" c in
  let k = Part.make ~at:(Geom.Frame.at 0. 50. 0.) ~color:(232, 192, 42) "cadre" cadre0 in
  let p = Part.make ~at:(Geom.Frame.at 60. 50. 0.) ~ports "plaque" plaque0 in
  let l = Part.make ~color:(200, 30, 30) ~ports "lettre" lettre0 in
  Doc.return (Assembly.assemble [ c; c2; k; p; l ] [ Joint.fixed ~name:"l" Part.(p @: "p") Part.(l @: "p") ])
`;

// Encombrement (x, y, z) de chaque objet du 3MF, et son z le plus bas.
function objects(xml) {
  const mesh = Object.fromEntries([...xml.matchAll(/<object id="(\d+)"[^>]*type="model"[\s\S]*?<\/object>/g)].map((m) => [m[1], [...m[0].matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map((v) => v.slice(1).map(Number))]));
  return [...xml.matchAll(/<item [^>]*>/g)].map(([item]) => {
    const t = /transform="([^"]+)"/.exec(item)?.[1].split(' ').map(Number) ?? [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of mesh[/objectid="(\d+)"/.exec(item)[1]]) for (let k = 0; k < 3; k++) { const v = p[0] * t[k] + p[1] * t[3 + k] + p[2] * t[6 + k] + t[9 + k]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
    return { size: hi.map((h, k) => Math.round((h - lo[k]) * 100) / 100), lo, hi };
  });
}
const num = async (page, id) => Number(/: ([\d\s ,]+) mm²/.exec(await page.locator(id).innerText())[1].replace(/\s/g, '').replace(',', '.'));
const size = async (page) => /: (.+) mm/.exec(await page.locator('#print-size').innerText())[1].split(' × ').map((x) => Number(x.replace(',', '.')));

test('faces posées au clic, proposées, gardées dans le code et le 3MF', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.evaluate((t) => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, MODEL);
  await expect(page.locator('.tree .row', { hasText: 'lettre' }).first()).toBeVisible();
  const print = page.getByRole('button', { name: 'Impression 3D' }), ok = page.locator('#dialog').getByRole('button', { name: 'OK' });
  await print.click();
  await expect(page.locator('#print-beds')).toBeHidden(); // pièces en place : le choix ne se pose pas
  await page.locator('#print-layout').selectOption('groups');
  await expect(page.locator('#print-beds-info')).toContainText('comme dessinées');
  const under = await num(page, '#print-over'); expect(under).toBeGreaterThan(1800); // les deux plafonds
  await shot(page, 'plateau-avant');

  // Clic sur le dessus du premier couvercle : il se retourne, sa copie avec lui.
  const [w, d] = await size(page);
  await page.mouse.click(...(await worldPoint(page, [-w / 2 + 20, -d / 2 + 15, 20])));
  await expect(page.locator('#print-beds-info')).toContainText('Posées sur une face choisie : couvercle, couvercle 2');
  expect(await num(page, '#print-over')).toBeLessThan(under - 1800);
  // Les autres : le cadre se couche, la plaque reste sous sa lettre.
  await page.getByRole('button', { name: 'Proposer les faces' }).click();
  await expect(page.locator('#print-beds-info')).toContainText('couvercle, couvercle 2, cadre.');
  await shot(page, 'plateau-apres');
  const seen = await size(page);

  const got = []; page.on('download', (x) => got.push(x));
  await page.getByRole('button', { name: '3MF, pièces à plat' }).click(); await expect.poll(() => got.length).toBe(1);
  const xml = (await readFile(await got[0].path())).toString('latin1'), o = objects(xml);
  expect(o.map((x) => x.size)).toEqual([[40, 30, 20], [40, 30, 20], [30, 24, 2], [25, 15, 4]]);
  for (const x of o) expect(x.lo[2]).toBeCloseTo(0, 5);
  // Le plateau montré est celui du fichier.
  expect([0, 1, 2].map((k) => Math.max(...o.map((x) => x.hi[k])) - Math.min(...o.map((x) => x.lo[k])))).toEqual(seen.map((v) => expect.closeTo(v, 1)));

  // Le choix est dans le code, par le nom de la face ; la copie suit sans rien écrire.
  const text = await code(page);
  expect(text).toMatch(/let c = Part\.make ~bed:\(Face\.on dehors "[^"]+"\) ~color/); expect(text).toMatch(/let k = Part\.make ~bed:\(Face\.on /); expect(text.match(/~bed/g)).toHaveLength(2);
  await ok.click(); await expect(page.locator('#status')).not.toHaveClass(/err|busy/);

  // Rouvert : le plateau d'emblée, dans l'état laissé ; « Comme dessinées » puis Annuler ne change rien.
  await print.click(); await expect(page.locator('#print-layout')).toHaveValue('groups');
  await expect(page.locator('#print-beds-info')).toContainText('couvercle, couvercle 2, cadre.');
  await page.getByRole('button', { name: 'Comme dessinées' }).click(); await expect(page.locator('#print-beds-info')).toContainText('Toutes les pièces');
  await page.locator('#dialog').getByRole('button', { name: 'Annuler' }).click(); expect(await code(page)).toBe(text);
  await print.click(); await page.getByRole('button', { name: 'Comme dessinées' }).click(); await ok.click();
  await expect.poll(() => code(page)).toBe(MODEL); await expect(page.locator('#status')).not.toHaveClass(/err|busy/);

  // L'export en couleurs (barre du haut) suit les mêmes faces.
  await print.click(); await page.locator('#print-layout').selectOption('groups'); await page.getByRole('button', { name: 'Proposer les faces' }).click(); await ok.click();
  await expect.poll(() => code(page)).toContain('~bed'); await expect(page.locator('#status')).not.toHaveClass(/err|busy/);
  await page.locator('#export-3mf').click(); await page.locator('#export-layout').selectOption('groups');
  await page.getByRole('button', { name: 'Exporter', exact: true }).click(); await expect.poll(() => got.length).toBe(2);
  expect(objects((await readFile(await got[1].path())).toString('latin1')).map((x) => x.size[2])).toEqual([20, 20, 2, 4]);
});

test('pièce seule : le 3MF part dans l’orientation choisie', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText('open Cad\nlet model =\n  let%feat bloc = Shape.cube (Geom.V3.v 10. 20. 30.) in\n  Doc.return bloc\n');
  await expect(page.locator('#status')).toContainText('10 × 20 × 30');
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  await page.mouse.click(...(await worldPoint(page, [0, -10, 15]))); await expect(page.locator('#print-size')).toContainText('10 × 30 × 20');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter le 3MF orienté' }).click()]);
  expect(objects((await readFile(await dl.path())).toString('latin1'))[0].size).toEqual([10, 30, 20]);
});

test('pièce seule : le 3MF contient les exemplaires de l’aperçu, posés sur le plateau même retournés', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText('open Cad\nlet model =\n  let%feat bloc = Shape.cube (Geom.V3.v 30. 20. 10.) in\n  Doc.return bloc\n');
  await expect(page.locator('#status')).toContainText('30 × 20 × 10');
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  const get = async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter le 3MF orienté' }).click()]);
    return objects((await readFile(await dl.path())).toString('latin1'));
  };
  await page.locator('#print-copies').fill('3'); await page.locator('#print-gap').fill('4');
  await expect(page.locator('#print-size')).toContainText('64 × 44 × 10');
  const place = (l) => l.map((o) => o.lo.map((x) => Math.round(x * 1000) / 1000 + 0));
  let l = await get();
  expect(l.map((o) => o.size)).toEqual([[30, 20, 10], [30, 20, 10], [30, 20, 10]]);
  expect(place(l)).toEqual([[0, 0, 0], [34, 0, 0], [0, 24, 0]]);
  // Le dessus sur le plateau : la pièce passait sous z = 0.
  await page.locator('#print-copies').fill('1');
  await page.mouse.click(...(await worldPoint(page, [0, 0, 10])));
  await expect(page.locator('#print-size')).toContainText('30 × 20 × 10');
  l = await get();
  expect(place(l)).toEqual([[0, 0, 0]]);
});
