// Un modèle à beaucoup de let% imbriqués (150 paramètres, 40 features) se compile :
// le typeur du toplevel ne déborde plus la pile du worker (jsoo en CPS, voir web/dune).
import { test, expect } from './fixtures.js';
import { open, triangles } from './lib.js';
import { writeFile } from 'node:fs/promises';

test('grand modèle : 150 paramètres, 40 features', async ({ page }, info) => {
  const params = Array.from({ length: 150 }, (_, k) => `  let%param p${k} = 1. [@range 0.5, 2.] [@unit "mm"] in\n`).join('');
  const feats = Array.from({ length: 40 }, (_, k) => `  let%feat c${k} = Shape.(cube (V3.v p${k} p${k + 1} 1.) |> translate (V3.v ${2 * k}. 0. 0.)) in\n`).join('');
  const union = Array.from({ length: 40 }, (_, k) => `c${k}`).join('; ');
  const src = `open Cad\nopen Geom\n\nlet model : Shape.t Doc.t =\n${params}${feats}  Doc.return (Shape.union [ ${union} ])\n`;
  await open(page, 'nouveau');
  const file = info.outputPath('grand.ml');
  await writeFile(file, src);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Ouvrir…' }).click()]);
  await chooser.setFiles(file);
  await expect(page.locator('#docname')).toHaveValue('grand');
  await expect.poll(() => triangles(page), { timeout: 60_000 }).toBe(40 * 12);
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  console.log('grand modèle :', await page.locator('#status').textContent());
  // Temps de compilation d'un exemple ordinaire, pour suivre le coût du CPS.
  await page.locator('#examples').selectOption('support');
  await expect(page.locator('#status')).toContainText('triangles');
  console.log('support :', await page.locator('#status').textContent());
});
