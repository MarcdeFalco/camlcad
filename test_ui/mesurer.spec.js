// Black Book, chapitre 8 (Measure) : l'élément cliqué est reconnu (sommet, arête, cercle, face,
// alésage). Équerre : longueur d'arête, diamètre et entraxe des trous, axe à la face. Puis entre
// deux pièces d'un mécanisme : jeu d'un axe dans son alésage, distance qui suit le mouvement.
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, humanClick, code } from './lib.js';

const at = async (page, p) => humanClick(page, await worldPoint(page, p));
const out = (page) => page.locator('#measure-out');

test('mesurer entre deux éléments cliqués', async ({ page }) => {
  await open(page, 'support');
  await page.locator('.cubeface', { hasText: 'Dessus' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Mesurer' }).click();
  // Bord du trou de droite puis de gauche (Ø5, percés à x = 50 et x = 10).
  await at(page, [52.5, 12.5, 4]);
  await expect(out(page)).toContainText('1. cercle Ø 5 mm (rayon 2.5), centre (50, 12.5, 4)');
  await at(page, [7.5, 12.5, 4]);
  await expect(out(page)).toContainText('Entraxe : 40 mm');
  await expect(out(page)).toContainText('Distance minimale : 35 mm');
  await shot(page, '200-mesurer-entraxe');
  // Vue de l'autre côté (demi-tour à la souris) : paroi du trou de droite, face de bout x = 0.
  await page.locator('#home').click();
  await page.waitForTimeout(400);
  const c = await page.locator('#view canvas').first().boundingBox(), [X, Y] = [c.x + c.width / 2 - c.height / 4, c.y + c.height - 80];
  await page.mouse.move(X, Y); await page.mouse.down(); await page.mouse.move(X + c.height / 2, Y, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(600);
  await page.mouse.move(...(await worldPoint(page, [50, 12.5, 4])));
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -240); // zoom sur le trou
  await page.waitForTimeout(400);
  await at(page, [50, 10, 2.2]);
  await expect(out(page)).toContainText('1. alésage Ø 5 mm (rayon 2.5), longueur 4 mm');
  await page.locator('.cubeface', { hasText: 'Gauche' }).click();
  await page.waitForTimeout(400);
  await at(page, [0, 2, 20]);
  await expect(out(page)).toContainText('2. face plane 204 mm²'); // 25 × 4 + 4 × 30 − 4 × 4
  await expect(out(page)).toContainText('De l’axe à la face : 50 mm');
  await page.keyboard.press('Escape');
  await page.locator('#home').click();
  await page.waitForTimeout(400);
  await page.keyboard.press('m');
  // Arête avant de l'aile, puis son coin haut : 30 mm.
  await at(page, [30, 0, 0]);
  await expect(out(page)).toContainText('arête droite, longueur 60 mm');
  await at(page, [60, 0, 30]);
  await expect(out(page)).toContainText('sommet (60, 0, 30)');
  await expect(out(page)).toContainText('Distance minimale : 30 mm');
  await shot(page, '201-mesurer-sommet');
  // Échap ferme et retire les repères.
  await page.keyboard.press('Escape');
  await expect(out(page)).toHaveCount(0);
});

const SRC = `open Cad
open Geom
open Cad_mech

let model : Assembly.t Doc.t =
  let bati = Part.make ~ports:[ ("pivot", Frame.at 0. 0. 0.) ] "bati" Shape.(cube ~center:true (V3.v 40. 40. 10.) - cylinder ~center:true ~r:5.2 ~h:20. ()) in
  let axe = Part.make ~color:(220, 120, 40) ~ports:[ ("bas", Frame.at 0. 0. 0.) ] "axe" Shape.(cylinder ~r:5. ~h:20. ()) in
  Doc.return (Assembly.make ~ground:bati [ Joint.prismatic ~name:"levee" ~limits:(0., 30.) ~init:10. Part.(bati @: "pivot") Part.(axe @: "bas") ])
`;

test('mesurer entre deux pièces d’un mécanisme', async ({ page }) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(SRC);
  await expect(page.locator('#status')).toContainText('2 pièces');
  await page.locator('#view canvas').first().hover();
  await page.locator('#home').click(); // le code n'a plus la main
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Mesurer' }).click();
  // Flanc de l'axe, puis bord de l'alésage : coaxiaux, 0,4 mm d'écart au diamètre.
  await at(page, [3, -4, 20]);
  await expect(out(page)).toContainText('1. axe : cylindre Ø 10 mm (rayon 5), longueur 20 mm');
  await at(page, [0, -5.2, 5]);
  await expect(out(page)).toContainText('2. bati : cercle Ø 10.4 mm');
  await expect(out(page)).toContainText('Entraxe : 0 mm');
  await expect(out(page)).toContainText('Écart des diamètres : 0.4 mm');
  await shot(page, '202-mesurer-jeu');
  // Dessus de l'axe (z = 30) et dessus du bâti (z = 5) : 25 mm, puis la mesure suit l'animation.
  await at(page, [1, 1, 30]);
  await at(page, [15, -15, 5]);
  await expect(out(page)).toContainText('Faces parallèles, écart 25 mm');
  await page.getByRole('button', { name: 'Animer' }).click();
  await expect(out(page)).not.toContainText('écart 25 mm');
  await page.getByRole('button', { name: 'Animer' }).click();
  expect(await code(page)).toContain('Joint.prismatic');
});
