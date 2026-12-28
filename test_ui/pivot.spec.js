// Centre de rotation : la vue tourne autour de la sélection, sinon du centre de la pièce, sinon (zoom
// fort) du point sous la souris. Le pivot reste au même pixel et l'image ne saute pas au départ.
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt } from './lib.js';

const gap = ([a, b], [c, d]) => Math.hypot(a - c, b - d);
// Centre (monde) de ce que rend [which] : 'part', 'highlight', ou une pièce d'assemblage par son nom.
const centre = (page, which) => page.evaluate((w) => {
  const o = window.camlcadView[w] ?? window.camlcadMech.state.meshes[window.camlcadMech.index(w)];
  o.updateMatrixWorld(true); o.geometry.computeBoundingBox();
  const b = o.geometry.boundingBox; return b.min.clone().add(b.max).multiplyScalar(0.5).applyMatrix4(o.matrixWorld).toArray();
}, which);
// Point de la pièce affichée sous un pixel.
const under = (page, [x, y]) => page.evaluate(([clientX, clientY]) => { const v = window.camlcadView; return v.ray({ clientX, clientY }).intersectObject(v.part)[0]?.point.toArray(); }, [x, y]);
const quat = (page) => page.evaluate(() => window.camlcadView.camera.quaternion.toArray());
const canvas = async (page) => { const v = await page.locator('#view canvas').first().boundingBox(); return (x, y) => [v.x + v.width * x, v.y + v.height * y]; };

// Tourne la vue depuis [at] ; [p] (monde) doit rester au même pixel, dès le premier pixel et à la fin.
async function turnsAround(page, at, p, name) {
  const p0 = await worldPoint(page, p), q0 = await quat(page);
  await page.mouse.move(...at); await page.mouse.down();
  await expect(page.locator('#pivot')).toBeHidden(); // appuyer ne montre rien
  await page.mouse.move(at[0] + 2, at[1]);
  expect(gap(await worldPoint(page, p), p0)).toBeLessThan(1);
  await page.mouse.move(at[0] + 170, at[1] - 70, { steps: 8 });
  expect(gap(await worldPoint(page, p), p0)).toBeLessThan(1);
  const m = await page.locator('#pivot').boundingBox(); // le repère est posé dessus
  expect(gap([m.x + m.width / 2, m.y + m.height / 2], p0)).toBeLessThan(2);
  if (name) await shot(page, name);
  await page.mouse.up();
  await expect(page.locator('#pivot')).toBeHidden();
  const q1 = await quat(page);
  expect(Math.abs(q0.reduce((s, c, i) => s + c * q1[i], 0))).toBeLessThan(0.98); // elle a bien tourné
}
const pan = async (page, [x, y], dx, dy) => { await page.mouse.move(x, y); await page.mouse.down({ button: 'right' }); await page.mouse.move(x + dx, y + dy, { steps: 5 }); await page.mouse.up({ button: 'right' }); };

test('pivot : pièce décentrée, face, étape, zoom', async ({ page }) => {
  await open(page, 'support');
  const at = await canvas(page), empty = at(0.12, 0.8);
  // Sans sélection, pièce décalée à l'écran : autour de son centre.
  await pan(page, empty, 150, -60);
  await turnsAround(page, empty, await centre(page, 'part'), 'pivot-piece');
  await page.locator('#home').click();
  // Étape choisie dans la frise.
  await page.locator('#timeline .feat').first().click();
  await expect.poll(() => page.evaluate(() => !!window.camlcadView.highlight)).toBe(true);
  await turnsAround(page, empty, await centre(page, 'highlight'), 'pivot-etape');
  // C : la sélection vient au milieu de la vue.
  await page.keyboard.press('c');
  await expect.poll(async () => gap(await worldPoint(page, await centre(page, 'highlight')), at(0.5, 0.5))).toBeLessThan(3);
  // Rien de choisi et zoom fort : autour du point sous la souris.
  await clickAt(page, at(0.03, 0.95));
  await page.locator('#home').click();
  const spot = await worldPoint(page, await centre(page, 'part'));
  await page.mouse.move(...spot); for (let k = 0; k < 14; k++) await page.mouse.wheel(0, -240);
  await page.waitForTimeout(200);
  const aim = at(0.4, 0.55), hit = await under(page, aim);
  expect(hit).toBeTruthy();
  await turnsAround(page, aim, hit, 'pivot-zoom');
});

test('pivot : face cliquée, cube de vue pendant un zoom', async ({ page }) => {
  await open(page, 'support');
  const at = await canvas(page), empty = at(0.12, 0.8);
  const click = await worldPoint(page, await centre(page, 'part'));
  await clickAt(page, click);
  await expect.poll(() => page.evaluate(() => !!window.camlcadView.highlight)).toBe(true);
  // La face l'emporte sur l'étape qui la porte.
  const face = await page.evaluate(() => { const b = window.camlcadView.focus().sel[0].geometry; b.computeBoundingBox(); return b.boundingBox.min.clone().add(b.boundingBox.max).multiplyScalar(0.5).toArray(); });
  await turnsAround(page, empty, face, 'pivot-face');
  await page.mouse.move(...await worldPoint(page, face)); for (let k = 0; k < 6; k++) await page.mouse.wheel(0, -240);
  await page.waitForTimeout(200);
  const dist = () => page.evaluate((p) => { const c = window.camlcadView.camera.position; return c.distanceTo(c.clone().set(...p)); }, face), d0 = await dist();
  await page.locator('.cubeface', { hasText: 'Gauche' }).click(); // face visible après la rotation
  await expect.poll(async () => gap(await worldPoint(page, face), at(0.5, 0.5))).toBeLessThan(3);
  expect(Math.abs(await dist() / d0 - 1)).toBeLessThan(0.05);
});

test('pivot : assemblage et sortie d’esquisse', async ({ page }) => {
  await open(page, 'bielle');
  const at = await canvas(page), empty = at(0.1, 0.85);
  const name = await page.evaluate(() => window.camlcadMech.state.parts.find((p) => p.name !== 'bielle').name);
  await page.locator('#browser').getByText(name, { exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => window.camlcadMech.selected.size)).toBe(1);
  await turnsAround(page, empty, await centre(page, name), 'pivot-assemblage');
  // Esquisse : la vue reste à plat ; ensuite on tourne de nouveau.
  await open(page, 'support');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, await centre(page, 'part'))); // une face
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.active)).toBe(true);
  const q = await quat(page);
  await page.mouse.move(...empty); await page.mouse.down(); await page.mouse.move(empty[0] + 80, empty[1] - 40, { steps: 4 }); await page.mouse.up();
  expect(await quat(page)).toEqual(q);
  await page.getByRole('button', { name: 'Abandonner' }).click();
  await page.locator('#home').click();
  await turnsAround(page, empty, await centre(page, 'part'));
});
