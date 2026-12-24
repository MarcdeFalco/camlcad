// Black Book ch. 7, Practice 1 (moteur), suite de tuto_humain_ch7_moteur_3c_renvoi : second côté, engrènement, collisions, jeux, export.
import { test, expect } from './fixtures.js';
import { open, shot, where, inter, sel, step, ok, joint, turn, reprendre } from './lib7.js';

test('ch. 7 Practice 1 : moteur et renvoi d’angle (4) mouvement et contrôles', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_moteur_3');
  const R = Math.SQRT1_2, rim = (part, r, z, view, k = 1) => ({ part, at: [k * r * R, -r * R, z], view }), at = (n, z, p) => expect.poll(() => where(page, n, p)).toEqual(z);
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`), fix = 'Encastrement';
  await step('l’autre côté : copie des quatre pièces', async () => {
    const row = (n) => page.locator('#tree .row', { hasText: new RegExp(`${n}`) }).first();
    await row('palier').click(); for (const n of ['axe', 'roue', 'galet']) await row(n).click({ modifiers: ['ControlOrMeta'] });
    await page.getByRole('button', { name: 'Copier' }).click(); await ok(page); await expect(page.locator('#tree')).toContainText('Composants (16)'); await joints(14); await page.waitForTimeout(1500); await shot(page, 'ch7-e1-copie');
    await joint(page, fix, { part: 'étrier', at: [8 * R, 29, 41 + 8 * R], view: 'Arrière' }, { part: 'palier 2', at: [6, 8, 7], view: 'Dessus' }, { look: 'ch7-e1-palier2' }); await joints(15); await at('palier 2', [0, 31, 120], [0, 0, 9]); await at('roue 2', [0, 0, 120], [0, 0, 13]); await at('galet 2', [0, 13, 120]); await expect.poll(() => inter(page)).toEqual([]); // les trois sommets des cônes au même point, dents dans les creux
    await turn(page, 'iso'); await shot(page, 'ch7-e1-assemble'); await turn(page, 'Droite'); await shot(page, 'ch7-e1-droite');
  });
  await step('engrènement : le manchon mène les deux roues', async () => {
    for (const [n, ratio] of [['pivot_axe', 1], ['pivot_axe_2', 1]]) { await page.getByRole('button', { name: 'Lien' }).click(); await sel(page, 'Menante').selectOption('pivot_manchon'); await sel(page, 'Menée').selectOption(n); await sel(page, 'Rapport').fill(String(ratio)); await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await page.waitForTimeout(1500); }
    await page.getByRole('button', { name: 'Mouvement' }).click(); const s = page.locator('#dialog input[data-name=pivot_manchon]'); await s.focus();
    for (let k = 0; k < 90; k++) await page.keyboard.press('ArrowRight'); // un quart de tour
    const quarter = async () => { const [p, a, b] = [await where(page, 'pignon', [8, 0, 0]), await where(page, 'roue', [8, 0, 0]), await where(page, 'roue 2', [8, 0, 0])].map((v) => v.map((x) => Math.round(x * 10) / 10 + 0)); return [p, a, b]; };
    const c = 7.8, t = 1.6; // 8 mm à 11,25° (un demi-pas de denture)
    await expect.poll(quarter).toEqual([[0, 8, 100], [expect.closeTo(-t, 0), -13, expect.closeTo(120 + c, 0)], [expect.closeTo(t, 0), 13, expect.closeTo(120 + c, 0)]]);
    await expect.poll(() => inter(page)).toEqual([]); await shot(page, 'ch7-e1-mouvement'); await page.getByRole('button', { name: 'Fermer' }).click();
  });
  await step('aucune collision sur un tour, jeux, export', async () => {
    await page.getByRole('button', { name: 'Interférences' }).click(); await sel(page, 'Articulation').selectOption('pivot_manchon'); await page.locator('#inter-course').click();
    await expect(page.locator('#course-list li')).toHaveText([/^Aucune interférence de /], { timeout: 120000 }); await page.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Jeux' }).click(); await expect(page.locator('#gap-list')).toContainText('pignon et roue 2', { timeout: 30000 }); await shot(page, 'ch7-e1-jeux');
    await expect(page.locator('#gap-list li.bad')).toHaveCount(0); await page.getByRole('button', { name: 'Fermer' }).click();
    const file = page.waitForEvent('download'); await page.getByRole('button', { name: '3MF' }).click(); await page.getByRole('button', { name: 'Exporter' }).click(); expect((await file).suggestedFilename()).toMatch(/\.3mf$/);
  });
});
