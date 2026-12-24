// Black Book, chapitre 8 (Section Analysis) : coupe tirée à la souris, aire de la matière tranchée,
// plan pris sur une face cliquée, épaisseur mesurée dans la coupe ; mécanisme coupé en mouvement.
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt, cmd } from './lib.js';

const area = async (page, name = 'Section') => Number((await page.locator('#section-area').textContent()).match(new RegExp(`${name} : ([\\d.]+) mm²`))?.[1]);
const offset = (page) => page.locator('#dialog .drow', { hasText: 'Décalage' }).locator('input');

test('coupe : flèche tirée, aire, face cliquée, mesure dedans', async ({ page }) => {
  await open(page, 'support'); // équerre 60 × 25 × 30, parois de 4 mm
  await cmd(page, 'Coupe');
  // Plan XZ au milieu (y = 12,5) : la semelle 60 × 4, coupée par deux trous Ø5 au plus.
  await expect(offset(page)).toHaveValue('12.5');
  await page.locator('#dialog select').selectOption('YZ'); // x = 30 : un L de 25 et 30 mm, épais de 4
  await offset(page).fill('20');
  await expect.poll(() => area(page)).toBe(25 * 4 + 26 * 4);
  // La flèche : tirée de 10 mm le long de x.
  const tip = (dx) => page.evaluate((dx) => { const v = window.camlcadView, p = window.camlcadDialogs.gizmo.tip(); p.x += dx; p.project(v.camera); const r = v.renderer.domElement.getBoundingClientRect(); return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height]; }, dx);
  const a = await tip(-1), b = await tip(9);
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 8 }); await page.mouse.up();
  await expect.poll(async () => Math.abs(Number(await offset(page).inputValue()) - 30)).toBeLessThanOrEqual(0.5);
  await shot(page, '210-coupe-fleche');
  // Épaisseur de la semelle lue dans la coupe : ses deux arêtes horizontales.
  await offset(page).fill('20');
  await page.locator('#section-measure').click();
  await clickAt(page, await worldPoint(page, [20, 15, 4])); await clickAt(page, await worldPoint(page, [20, 15, 0]));
  await expect(page.locator('#measure-out')).toContainText('Coupe : arête droite');
  await expect(page.locator('#measure-out')).toContainText('Distance minimale : 4 mm');
  await shot(page, '211-coupe-mesure');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.locator('#dialog')).toContainText('COUPE'); // la coupe est restée
  // Face cliquée : le devant de l'aile (y = 0) ; coupe parallèle dans la semelle, 60 × 4, sous l'aile.
  await page.locator('#dialog input[type=checkbox]').first().click();
  await clickAt(page, await worldPoint(page, [30, 0, 8]));
  await expect(page.locator('#dialog select')).toHaveValue('face');
  await offset(page).fill('8');
  await expect.poll(() => area(page)).toBe(240);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(() => page.evaluate(() => window.camlcadView.clip ?? null)).toBe(null);
});

const SRC = `open Cad
open Geom
open Cad_mech

let model : Assembly.t Doc.t =
  let bati = Part.make ~ports:[ ("pivot", Frame.at 0. 0. 0.) ] "bati" Shape.(translate (V3.v (-20.) (-20.) 0.) (cube (V3.v 40. 40. 10.)) - translate (V3.v (-6.) (-6.) (-1.)) (cube (V3.v 12. 12. 12.))) in
  let axe = Part.make ~color:(220, 120, 40) ~ports:[ ("bas", Frame.at 0. 0. 0.) ] "axe" Shape.(translate (V3.v (-5.) (-5.) 0.) (cube (V3.v 10. 10. 20.))) in
  Doc.return (Assembly.make ~ground:bati [ Joint.prismatic ~name:"levee" ~limits:(0., 30.) ~init:10. Part.(bati @: "pivot") Part.(axe @: "bas") ])
`;
const readCenter = async (page) => (await page.locator('#props-center').textContent()).match(/-?[\d.]+/g).map(Number);

test('mécanisme : coupe qui suit le mouvement, masse et centre de gravité par matière', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(SRC);
  await expect(page.locator('#status')).toContainText('2 pièces');
  await page.locator('#view canvas').first().hover();
  await page.locator('#home').click();
  await cmd(page, 'Coupe'); // plan XZ, y = 0 : bâti 2 × 14 × 10, axe 10 × 20
  await expect.poll(() => area(page, 'bati')).toBe(280);
  await expect.poll(() => area(page, 'axe')).toBe(200);
  await shot(page, '212-coupe-mecanisme');
  // Plan XY à z = 5 : le bâti seul (l'axe est levé de 10 à 30 mm) ; animé, l'axe redescend dans le plan.
  await page.locator('#dialog select').selectOption('XY');
  await offset(page).fill('5');
  await expect.poll(() => area(page, 'bati')).toBe(1456);
  expect(await area(page, 'axe')).toBeNaN();
  await page.locator('#animate').click();
  await expect.poll(() => area(page, 'axe'), { intervals: [50] }).toBe(100);
  await page.locator('#animate').click();
  await page.getByRole('button', { name: 'Fermer' }).click();
  // Masses : bâti 14 560 mm³, axe 2 000 mm³ (cote z de son centre : levée + 10).
  await cmd(page, 'Propriétés');
  await expect(page.locator('#props-volume')).toHaveText('16.56 cm³');
  await expect(page.locator('#props-mass')).toContainText('20.53 g');
  const z0 = (await readCenter(page))[2], lift = (z0 * 16.56 - 5 * 14.56) / 2 - 10; // tout PLA : pondéré par les volumes
  expect(lift).toBeGreaterThanOrEqual(-0.1); expect(lift).toBeLessThanOrEqual(30.1);
  await page.locator('#dialog .drow', { hasText: 'axe' }).locator('select').selectOption('Acier');
  const steel = 2 * 7.85, pla = 14.56 * 1.24;
  await expect(page.locator('#props-mass')).toContainText('33.75 g');
  const c = await readCenter(page);
  expect(Math.abs(c[0]) + Math.abs(c[1])).toBeLessThan(0.02);
  expect(Math.abs(c[2] - (5 * pla + (lift + 10) * steel) / (pla + steel))).toBeLessThan(0.1);
  await shot(page, '214-masse');
  // Le centre suit l'animation.
  await page.locator('#animate').click();
  await expect.poll(async () => (await readCenter(page))[2]).not.toBe(c[2]);
});
