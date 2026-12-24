// Black Book ch. 7, types de liaison (Cylindrical, Pin-Slot, Planar, Ball) : à la souris, depuis un
// document vide. Une rotule imprimable (boule R10 dans un logement R10,3), puis une bague sur un axe,
// reliée tour à tour en cylindrique, rainure et plane. Cotes inventées.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, code, where, inter, sel, step, ok, feats, component, finishComponent, joint, turn, partPoint, worldPoint } from './lib7.js';
import { prim } from './vilebrequin7.js';

const slide = async (page, name, v) => page.locator(`#dialog input[data-name="${name}"]`).evaluate((i, v) => { i.value = v; i.dispatchEvent(new Event('input')); }, v);
const close = (page) => page.getByRole('button', { name: 'Fermer' }).click();

test('rotule : deux sphères cliquées, bras incliné à la souris jusqu’à sa butée', async ({ page }) => {
  await open(page);
  await step('socle à logement, bras à boule', async () => {
    await prim(page, 'Boîte', { Largeur: 40, Longueur: 40, Hauteur: 20 }, [-20, -20, 0]);
    await prim(page, 'Sphère', { Rayon: 10.3 }, [0, 0, 14], 'Couper'); await shot(page, 'liaisons-logement');
    await component(page, 'bras', 'socle');
    await prim(page, 'Sphère', { Rayon: 10 }); await prim(page, 'Cylindre', { Rayon: 4, Hauteur: 50 }, [0, 0, 0], 'Joindre');
    await finishComponent(page);
  });
  await step('liaison : fond du logement, puis boule', async () => {
    await joint(page, 'Rotule (sphères)', { part: 'socle', at: [0, 0, 3.7], view: 'Dessus' }, { part: 'bras', at: [0, -10, 0], view: 'Avant' }, { tilt: 25, look: 'liaisons-rotule' });
    expect(await code(page)).toMatch(/Joint\.ball ~name:"rotule_bras" ~tilt:25\. Part\.\(socle @: "rotule_bras"\) Part\.\(bras @: "rotule_bras"\)/);
    expect((await code(page)).match(/Rim\.ball \w+ 0/g)).toHaveLength(2);
    await expect.poll(() => where(page, 'bras')).toEqual([0, 0, 14]); expect(await where(page, 'bras', [0, 0, 50])).toEqual([0, 0, 64]);
  });
  await step('jeu de 0,3 mm, aucune collision sur le débattement', async () => {
    await page.getByRole('button', { name: 'Jeux' }).click(); await expect(page.locator('#gap-list')).toContainText(/socle et bras : 0\.(2[5-9]|3) mm/, { timeout: 30000 }); await close(page);
    for (const q of ['rotule_bras.x', 'rotule_bras.y']) {
      await page.getByRole('button', { name: 'Interférences' }).click(); await sel(page, 'Articulation').selectOption(q); await page.locator('#inter-course').click();
      await expect(page.locator('#course-list li')).toHaveText(['Aucune interférence de -25 à 25 °.'], { timeout: 60000 }); await close(page);
    }
    // Les deux inclinaisons ensemble : le bras reste dans un cône de 25°, sans toucher.
    await page.getByRole('button', { name: 'Mouvement' }).click(); await slide(page, 'rotule_bras.x', 25); await expect.poll(() => where(page, 'bras', [0, 0, 50])).toEqual([0, -21.13, 59.32]);
    await slide(page, 'rotule_bras.x', 15); await expect.poll(async () => (await where(page, 'bras', [0, 0, 50]))[1]).toBeGreaterThan(-13.1);
    await slide(page, 'rotule_bras.y', 20); await expect.poll(async () => (await where(page, 'bras', [0, 0, 50]))[0]).toBeGreaterThan(16.9); expect((await where(page, 'bras', [0, 0, 50]))[2]).toBeGreaterThan(59.3); await expect.poll(() => inter(page)).toEqual([]);
    await slide(page, 'rotule_bras.x', 0); await expect.poll(async () => Math.abs((await where(page, 'bras', [0, 0, 50]))[1])).toBeLessThan(0.02);
    await slide(page, 'rotule_bras.y', 0); await expect.poll(() => where(page, 'bras', [0, 0, 50])).toEqual([0, 0, 64]); await close(page);
  });
  await step('bras tiré par son bout', async () => {
    await turn(page, 'Avant'); await page.keyboard.press('f'); await page.waitForTimeout(500);
    const pull = async (dx) => { const p = [0, -4, 45], a = await partPoint(page, 'bras', p), b = await worldPoint(page, (await where(page, 'bras', p)).map((v, k) => v + (k ? 0 : dx))); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 5 }); await page.mouse.move(...b, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(500); };
    await pull(10); const [x, y] = await where(page, 'bras', [0, 0, 45]); expect(x).toBeGreaterThan(8); expect(x).toBeLessThan(12); expect(Math.abs(y)).toBeLessThan(8); // le bout suit la sphère, sous le curseur
    await pull(40); const q = await where(page, 'bras', [0, 0, 45]); expect(q[0]).toBeGreaterThan(x); expect(Math.hypot(q[0], q[1])).toBeCloseTo(45 * Math.sin((25 * Math.PI) / 180), 1); // butée : penché de 25° exactement
    await shot(page, 'liaisons-rotule-tiree');
  });
});

test('bague sur un axe : cylindrique, puis rainure, puis plane', async ({ page }) => {
  await open(page);
  await step('axe sur sa base, bague', async () => {
    await prim(page, 'Boîte', { Longueur: 60, Largeur: 40, Hauteur: 5 }, [-30, -20, 0]); await prim(page, 'Cylindre', { Rayon: 5, Hauteur: 60 }, [0, 0, 0], 'Joindre');
    await component(page, 'bague', 'base');
    await prim(page, 'Cylindre', { Rayon: 10, Hauteur: 12 }); await prim(page, 'Cylindre', { Rayon: 5.3, Hauteur: 14 }, [0, 0, -1], 'Couper');
    await finishComponent(page); await feats(page, 4);
  });
  await step('cylindrique : tourne et coulisse, course bornée', async () => {
    await joint(page, 'Cylindrique (rotation, translation)', { part: 'base', at: [5, 0, 60], view: 'Dessus' }, { part: 'bague', at: [10, 0, 12], view: 'Dessus' }, { travel: [-43, 0], flip: true, name: 'coulisse' }); // deux dessus cliqués : « Retourner », coché d'office, est retiré
    expect(await code(page)).toContain('Joint.cylindrical ~name:"coulisse" ~travel:((-43.), 0.)');
    await expect.poll(() => where(page, 'bague')).toEqual([0, 0, 48]); // enfilée en haut de l'axe
    await page.locator('#tree .row', { hasText: 'coulisse' }).dblclick(); await expect(page.locator('#joint-from')).toHaveValue('-43'); await expect(page.locator('#joint-upto')).toHaveValue('0'); await page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
    await page.getByRole('button', { name: 'Mouvement' }).click(); await expect(page.locator('#dialog input[type=range]')).toHaveCount(2); await shot(page, 'liaisons-cylindrique');
    await slide(page, 'coulisse.z', -20); await expect.poll(async () => (await where(page, 'bague'))[2]).toBeCloseTo(28, 0);
    await slide(page, 'coulisse', 90); await expect.poll(async () => (await where(page, 'bague', [10, 0, 0]))[1]).not.toBeCloseTo((await where(page, 'bague'))[1], 0);
    expect((await where(page, 'bague'))[2]).toBeCloseTo(28, 0); await expect.poll(() => inter(page)).toEqual([]); await close(page);
  });
  await step('modifiée en rainure, puis en plane', async () => {
    for (const [type, name, n] of [['Rainure (axe dans une rainure)', 'pin_slot', 2], ['Plane (glisse sur une face)', 'planar', 3]]) {
      await page.locator('#tree .row', { hasText: 'coulisse' }).dblclick(); await sel(page, 'Type').selectOption({ label: type }); await page.locator('#joint-from').fill('-15'); await page.locator('#joint-upto').fill('15'); await ok(page); await expect(page.locator('#dialog')).toBeHidden();
      expect(await code(page)).toContain(`Joint.${name} ~name:"coulisse" ~travel:((-15.), 15.)`);
      await page.getByRole('button', { name: 'Mouvement' }).click(); await expect(page.locator('#dialog input[type=range]')).toHaveCount(n);
      await expect.poll(async () => (await where(page, 'bague'))[2]).toBe(48); await slide(page, 'coulisse.x', 0); await expect.poll(async () => Math.abs((await where(page, 'bague'))[0])).toBeLessThan(0.05);
      await slide(page, 'coulisse.x', 12); await expect.poll(async () => (await where(page, 'bague'))[0]).toBeCloseTo(12, 1); expect((await where(page, 'bague'))[2]).toBe(48);
      if (n === 3) { await slide(page, 'coulisse.y', 9); await expect.poll(async () => Math.abs((await where(page, 'bague'))[1])).toBeCloseTo(9, 1); expect((await where(page, 'bague'))[0]).toBeCloseTo(12, 1); await shot(page, 'liaisons-plane'); }
      await close(page);
    }
  });
});
