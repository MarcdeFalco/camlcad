// Épaisseur et surplombs tels qu'un trancheur les voit (murs droits et pyramides tranchés avec
// PrusaSlicer 2.7, buse de 0,4 mm) : une paroi en biseau est mesurée à son bord fin, une arête
// vive n'est pas une paroi, un filetage long ne fige pas la page, 45° juste n'est pas un surplomb.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, triangles } from './lib.js';

const setCode = async (page, body) => {
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.evaluate((t) => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); },
    `open Cad\nopen Geom\nlet model : Shape.t Doc.t =\n  let%feat piece = ${body} in\n  Doc.return piece\n`);
};
const wedge = (a, b) => `Shape.extrude ~h:20. (Profile.polygon [ V2.v 0. 0.; V2.v 30. 0.; V2.v 30. ${b}; V2.v 0. ${a} ])`;

test('paroi en biseau : l’épaisseur minimale est celle du bord fin', async ({ page }) => {
  await open(page, 'nouveau');
  await setCode(page, wedge('0.3', '4.'));
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Épaisseur');
  const info = page.locator('#thickness-info');
  await expect(info).toContainText(/minimale : [\d.,]+ mm/, { timeout: 30000 }); // l'analyse suit le clic, plus ou moins vite
  const min = async () => Number((await info.textContent()).match(/minimale : ([\d.,]+) mm/)[1].replace(',', '.'));
  expect(await min()).toBeGreaterThan(0.25); expect(await min()).toBeLessThan(0.4);
  await expect(info).toContainText('un trait de 0,38 mm');
  await shot(page, 'epaisseur-biseau');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(() => page.evaluate(() => window.camlcadView.part.visible)).toBe(true);
});

test('filetage de 60 mm : analysé en quelques secondes, sans fausse paroi fine', async ({ page }) => {
  await open(page, 'nouveau');
  // Filet par extrusion en torsion : plus de 100 000 triangles, bien plus que Thread.rod.
  await setCode(page, 'Shape.extrude ~twist:(360. *. 48.) ~h:60. (Cad_parts.Thread.section ~d:8. ~pitch:1.25 ())');
  await expect.poll(() => triangles(page), { timeout: 60000 }).toBeGreaterThan(20000);
  const t0 = Date.now();
  await cmd(page, 'Épaisseur');
  await expect(page.locator('#thickness-info')).toContainText('Analyse…'); // le dialogue s'ouvre et avance pendant le calcul
  await expect(page.locator('#thickness-info')).toContainText('sous 1.2 mm : 0 %', { timeout: 60000 });
  expect(Date.now() - t0).toBeLessThan(60000);
});

test('pente à 45° juste : pas de surplomb, à 50° oui', async ({ page }) => {
  await open(page, 'nouveau');
  for (const [h, over] of [[7.3, false], [6.1, true]]) { // débord de 7,3 mm sur h mm de haut
    await setCode(page, `Shape.(extrude ~h:20. (Profile.polygon [ V2.v 0. 0.; V2.v 10. 0.; V2.v 17.3 ${h}; V2.v 17.3 12.; V2.v 0. 12. ]) |> rotate ~axis:V3.ex ~deg:90. |> rotate ~axis:V3.ez ~deg:37.)`);
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Impression 3D' }).click();
    if (over) await expect(page.locator('#print-over')).not.toHaveText('Surplombs : 0 mm² (0 % de la surface)');
    else await expect(page.locator('#print-over')).toHaveText('Surplombs : 0 mm² (0 % de la surface)');
    await page.getByRole('button', { name: 'Fermer' }).click();
  }
});
