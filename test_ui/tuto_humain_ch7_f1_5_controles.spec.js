// Black Book ch. 7, Practical 2 (répartiteur de freinage), suite de tuto_humain_ch7_f1_4_copie : pièce tirée, collisions, jeux, export.
import { test, expect } from './fixtures.js';
import { open, shot, partPoint, worldPoint, where, inter, sel, step, ok, joint, turn, reprendre } from './lib7.js';

test('ch. 7 Practical 2 : répartiteur de freinage (5) butées, collisions, jeux, export', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_f1_4');
  await step('la barre devient une vis de pas 2 ; liens qui gardent les vérins droits', async () => {
    await page.locator('#tree .row', { hasText: 'pivot_barre' }).dblclick(); await sel(page, 'Type').selectOption({ label: 'Vis (rotation et avance)' });
    await page.locator('#joint-pitch').fill('2'); await page.locator('#joint-lo').fill('-540'); await page.locator('#joint-hi').fill('540'); await shot(page, 'ch7-p2-vis'); await ok(page); await expect(page.locator('#dialog')).toBeHidden();
    for (const [n, ratio] of [['pivot_vérin', -1], ['pivot_rotule 2', 1]]) { await page.getByRole('button', { name: 'Lien' }).click(); await sel(page, 'Menante').selectOption('pivot_barre'); await sel(page, 'Menée').selectOption(n); await sel(page, 'Rapport').fill(String(ratio)); await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await page.waitForTimeout(1500); }
    await page.getByRole('button', { name: 'Mouvement' }).click(); const s = page.locator('#dialog input[data-name=pivot_barre]'); await s.focus(); for (let k = 0; k < 120; k++) await page.keyboard.press('ArrowRight');
    // Un tour : la barre avance de 2 mm et emporte les deux vérins, qui restent droits.
    await expect.poll(() => where(page, 'barre')).toEqual([0, -2, 25]); await expect.poll(() => where(page, 'vérin')).toEqual([0, -48, 25]); await expect.poll(() => where(page, 'vérin 2')).toEqual([0, 44, 25]);
    for (let k = 0; k < 30; k++) await page.keyboard.press('ArrowRight'); // un quart de tour de plus
    await expect.poll(() => where(page, 'barre')).toEqual([0, -2.5, 25]);
    for (const n of ['vérin', 'vérin 2']) { const a = await where(page, n), b = await where(page, n, [0, 0, 32]); expect(b).toEqual([a[0], a[1], 57]); } // raccords toujours vers le haut
    await expect.poll(() => inter(page)).toEqual([]); await shot(page, 'ch7-p2-mouvement');
    await page.getByRole('button', { name: 'Fermer' }).click();
  });
  await step('tige tirée à la souris, entre ses butées', async () => {
    await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(500);
    const pull = async (dx) => { const a = await partPoint(page, 'tige', [0, 5, 85]), b = await worldPoint(page, (await where(page, 'tige', [0, 5, 85])).map((v, k) => v + (k ? 0 : dx))); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 15 }); await page.mouse.up(); await page.waitForTimeout(800); };
    await pull(20); const x = (await where(page, 'tige'))[0]; expect(x).toBeGreaterThan(68); expect(x).toBeLessThan(78);
    await pull(60); expect((await where(page, 'tige'))[0]).toBeCloseTo(98, 1); // butée : 15 mm de tige restent guidés
    expect((await where(page, 'tige 2'))[0]).toBeCloseTo(53, 1); await shot(page, 'ch7-p2-tige-tiree');
  });
  await step('collisions sur toute la course, jeux, export', async () => {
    await page.getByRole('button', { name: 'Interférences' }).click(); await sel(page, 'Articulation').selectOption('pivot_barre'); await page.locator('#inter-course').click();
    await expect(page.locator('#course-list')).toContainText('Aucune', { timeout: 120000 }); await expect(page.locator('#course-list li')).toHaveText(['Aucune interférence de -540 à 540 °.']); await shot(page, 'ch7-p2-course'); await page.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Jeux' }).click(); await expect(page.locator('#gap-list')).toContainText('support et barre', { timeout: 30000 }); await expect(page.locator('#gap-list')).toContainText('support et barre : 0.24 mm'); // filet au jeu 0,4 au rayon, soit 0,25 entre flancs : il tourne une fois imprimé
    await expect(page.locator('#gap-list li.bad')).toHaveText([/^barre et rotule 2 : contact/]); // la rotule 2 s'appuie sur l'épaulement qui la porte
    await shot(page, 'ch7-p2-jeux'); await page.getByRole('button', { name: 'Fermer' }).click();
    const file = page.waitForEvent('download'); await page.getByRole('button', { name: '3MF' }).click(); await page.getByRole('button', { name: 'Exporter' }).click(); expect((await file).suggestedFilename()).toMatch(/\.3mf$/);
  });
});
