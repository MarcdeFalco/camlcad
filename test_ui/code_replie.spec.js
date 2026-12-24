// Panneau de code : replié pour qui découvre l'éditeur, puis comme on l'a laissé (décembre 2026).
import { test, expect } from './fixtures.js';
import { open, shot, cmd, triangles } from './lib.js';

const boite = async (page) => { await cmd(page, 'Boîte'); await page.keyboard.press('Enter'); await expect.poll(() => triangles(page)).toBe(12); };

test('première visite : code replié et annoncé ; ouvert, il le reste à la visite suivante', async ({ page }) => {
  await page.goto('/'); await page.evaluate(() => localStorage.removeItem('camlcad-code'));
  // Le choix « ouvert » des scénarios est posé avant chaque chargement : ici, on l'enlève aussitôt.
  await page.addInitScript(() => { if (!sessionStorage.getItem('vu')) { sessionStorage.setItem('vu', '1'); localStorage.removeItem('camlcad-code'); } });
  await open(page, 'nouveau');
  const button = page.locator('#toggle-code'), editor = page.locator('.cm-content');
  await expect(editor).toBeHidden();
  await expect(page.locator('#empty-hint')).toContainText('programme OCaml');
  await boite(page);
  await expect(button).toContainText(/· \d+ lignes/);
  await shot(page, 'code-replie');
  await button.click();
  await expect(editor).toBeVisible();
  await expect(editor).toContainText('cube');
  await expect(button).not.toContainText('lignes');
  await open(page);
  await expect(editor).toBeVisible();
  // Replié exprès avec une pièce dans le document : replié au retour aussi.
  await page.keyboard.press('Control+e');
  await expect(editor).toBeHidden();
  await open(page);
  await expect(editor).toBeHidden();
});

test('impression 3D : la pièce est assez grande pour cliquer sa face, à côté du dialogue', async ({ page }) => {
  await open(page, 'nouveau');
  await boite(page);
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  await expect(page.locator('#print-size')).toContainText('tient dans le volume');
  const [w, right] = await page.evaluate(() => {
    const vp = window.camlcadView, r = vp.renderer.domElement.getBoundingClientRect(), g = vp.scene.children.find((o) => o.isMesh && o.geometry.attributes.color), xs = [];
    vp.camera.updateMatrixWorld();
    const p = vp.camera.position.clone(), a = g.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) xs.push(r.left + ((p.fromBufferAttribute(a, i).project(vp.camera).x + 1) / 2) * r.width);
    return [Math.max(...xs) - Math.min(...xs), Math.max(...xs)];
  });
  await shot(page, 'impression-cadrage');
  expect(w).toBeGreaterThan(100);
  expect(right).toBeLessThan((await page.locator('#dialog').boundingBox()).x);
});
