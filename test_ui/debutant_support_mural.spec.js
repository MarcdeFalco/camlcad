// Premier contact d'un habitué de Fusion : un support mural en L, deux vis fraisées, un crochet-clip.
// Chaque test reprend une hésitation de ce parcours au clic humain : cotes du perçage cachées par la
// pièce, frise qui disait « union » pour un perçage, Réseau qui prenait tout le corps, « 15 15 » lu
// 1515, cote tapée perdue après une case cochée dans la palette, groupe « FEATURES ».
import { test, expect } from './fixtures.js';
import { open, shot, cmd, code, worldPoint, humanClick, humanSketch, sketchPoint, sel, ok, turn, sketchOn, extrude } from './lib7.js';

// Segment de contour tapé : la souris donne la direction, le clavier la longueur (comme dans Fusion).
async function typed(page, [x, y], len) {
  await page.mouse.move(...await sketchPoint(page, x, y), { steps: 4 });
  await page.keyboard.type(String(len)); await page.keyboard.press('Enter');
}
const pts = (page) => page.evaluate(() => window.camlcadSketch.pts.map((p) => [Math.round(p.x * 100) / 100 + 0, Math.round(p.y * 100) / 100 + 0]));

// Profil en L dans le plan YZ (dos de 60 × 4, tablette de 40 × 4), extrudé de 30.
async function support(page) {
  await open(page, 'nouveau');
  await sketchOn(page, 'Plan YZ', [-10, -10, 50, 70]);
  await page.keyboard.press('l'); await humanSketch(page, 0, 0);
  await typed(page, [0, 30], 60); await typed(page, [10, 60], 4); await typed(page, [4, 30], 56); await typed(page, [20, 4], 36); await typed(page, [40, -5], 4);
  await humanSketch(page, 0, 0);
  expect(await pts(page)).toEqual([[0, 0], [0, 60], [4, 60], [4, 4], [40, 4], [40, 0]]);
  await extrude(page, 30);
}

test('perçage fraisé : bords repérés dans la vue, saisie illisible refusée, frise « perçage »', async ({ page }) => {
  await support(page);
  await expect(page.locator('#toolbar')).toContainText('OPÉRATIONS'); await expect(page.locator('#toolbar')).not.toContainText('FEATURES');
  await turn(page, 'Arrière');
  await cmd(page, 'Perçage'); await humanClick(page, await worldPoint(page, [14, 4, 41]));
  await expect(page.locator('#dialog')).toContainText('PERÇAGE');
  // Les deux bords de référence et leurs distances se dessinent après la pièce (elle les cachait), avec le numéro du champ.
  const refs = () => page.evaluate(() => {
    const out = { lines: [], tags: [] };
    window.camlcadView.scene.traverse((o) => { if (o.isLine && o.material.color?.getHex() === 0xe08a00) out.lines.push(o.renderOrder); if (o.name === 'hole-ref') out.tags.push(o.material.map.image.getContext('2d') && o.renderOrder); });
    return out;
  });
  const r = await refs(); expect(r.lines.length).toBe(4); expect(r.lines.every((k) => k >= 10)).toBe(true); expect(r.tags.length).toBe(2);
  await shot(page, 'debutant-support-percage-bords');
  // « 15 15 » (une espace en trop) n'est pas 1515 : le champ est marqué, la position ne bouge pas.
  const bord1 = sel(page, 'Distance au bord 1'), x = page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').first();
  const x0 = await x.inputValue();
  await bord1.fill('15 15'); await expect(bord1).toHaveClass(/bad/); await expect(x).toHaveValue(x0);
  await bord1.fill('15'); await sel(page, 'Distance au bord 2').fill('15');
  await expect(x).toHaveValue('15');
  await sel(page, 'Type').selectOption({ label: 'Fraisure' }); await sel(page, 'Diamètre').fill('4.5'); await sel(page, 'Ø fraisure').fill('9');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  const chip = page.locator('#timeline .feat', { hasText: /percage\d/ });
  await expect(chip).toHaveCount(1);
  await expect(chip.locator('.icon')).toHaveText('⊙'); await expect(chip).toHaveAttribute('title', /percage\d · perçage/);

  // Réseau sans rien choisir : le perçage (dernière étape de la frise), en coupe, pas tout le corps.
  await page.keyboard.press('Escape');
  await cmd(page, 'Réseau');
  await expect(page.locator('#dialog')).toContainText(/RÉSEAU · percage\d/);
  await expect(sel(page, 'Opération')).toHaveValue('cut');
  await sel(page, 'Direction 1').selectOption('Z'); await sel(page, 'Nombre 1').fill('2'); await sel(page, 'Pas 1').fill('-25');
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => code(page)).toMatch(/percage\d \|> translate/);
  await expect(page.locator('#timeline .feat', { hasText: /reseau\d/ }).locator('.icon')).toHaveText('⁙');
  await shot(page, 'debutant-support-vis');
});

test('crochet-clip : la cote tapée passe même après « Coupe de la pièce » cochée', async ({ page }) => {
  await support(page);
  await sketchOn(page, 'Plan YZ', [20, -5, 50, 25]);
  await page.keyboard.press('l'); await humanSketch(page, 36, 4);
  // Dans Fusion on coche « Coupe » pour voir son tracé derrière la pièce : la case garde le clavier,
  // et la longueur tapée doit quand même aller au segment (Entrée finissait l'esquisse, vide).
  await page.locator('#sketch-slice').check();
  await typed(page, [45, 4], 4);
  expect(await pts(page)).toEqual([[36, 4], [40, 4]]);
  await expect(page.locator('#sketch-extrude')).toBeVisible();
  await typed(page, [40, 15], 14); await typed(page, [30, 18], 7); await typed(page, [33, 10], 2);
  await humanSketch(page, 36, 14); await humanSketch(page, 36, 4);
  expect(await pts(page)).toEqual([[36, 4], [40, 4], [40, 18], [33, 18], [33, 16], [36, 14]]);
  await shot(page, 'debutant-support-crochet-esquisse');
  await extrude(page, 30);
  await expect(page.locator('#timeline .feat', { hasText: /extrusion\d/ }).last()).toHaveAttribute('title', /Joindre/);
  await shot(page, 'debutant-support-crochet');
});
