// Filetage d'une face et nervure « jusqu'à la pièce » : au clic humain, avec des paramètres, puis
// les paramètres changent et les deux suivent (diamètre, longueur visible, pas ; coins de la coupe).
import { test, expect } from './fixtures.js';
import { atelier } from './atelier.js';
import { code, worldPoint, humanClick, cmd } from './lib.js';

const PAS = { 10: 1.5, 12: 1.75, 16: 2, 20: 2.5 };
// Tige filetée : rayon moyen carré d'un filet triangulaire, sur 36 facettes par tour.
const tige = (d, h) => { const R = d / 2, r = R - 0.6134 * PAS[d]; return 18 * Math.sin(Math.PI / 18) * (R * R + R * r + r * r) / 3 * h; };
const flanc = (page, [x, y], r, z, inner) => page.evaluate(([x, y, r, z, s]) => { const c = window.camlcadView.camera.position, a = Math.atan2(c.y - y, c.x - x); return [x + s * r * Math.cos(a), y + s * r * Math.sin(a), z]; }, [x, y, r, z, inner ? -1 : 1]);

test('goujon fileté sur sa plaque : le filet suit le diamètre, la plaque et la hauteur', async ({ page }) => {
  test.setTimeout(150_000);
  const A = await atelier(page, 'lien-goujon');
  await A.params({ d: 12, haut: 30, ep: 8 });
  await A.on('Plan XY'); await A.tool('circle'); await A.at(0, 0); await A.typed([24, 0], '50'); await page.keyboard.press('Escape');
  await A.extrude('ep'); await A.feats(1); await A.home();
  // Tige dessinée sur le dessous : enfoncée dans la plaque, le filet ne doit pas la creuser.
  await A.on('Plan XY'); await A.tool('circle'); await A.at(0, 0); await A.typed([5, 0], 'd'); await page.keyboard.press('Escape');
  await A.extrude('ep+haut', { op: 'Joindre' }); await A.feats(2); await A.home();
  await cmd(page, 'Filetage'); await humanClick(page, await worldPoint(page, await flanc(page, [0, 0], 6, 24)));
  await expect(page.locator('#dialog')).toContainText('arbre Ø12, long de 30 mm');
  await A.shot('dialogue'); await A.ok(); await A.feats(3);
  expect(await code(page)).toMatch(/Thread\.cut resultat\d+ "d\/cercle0" in/);
  const v = (d, h, e) => Math.PI * 625 * e + tige(d, h);
  await A.expects([50, 50, 38], v(12, 30, 8)); await A.shot('file');
  await A.change({ d: 20, haut: 22, ep: 12 });
  await A.expects([50, 50, 34], v(20, 22, 12)); await A.home(); await A.shot('change');
});

test('filet partiel d’un trou à travers deux parois : la paroi cliquée, longueur en paramètre', async ({ page }) => {
  test.setTimeout(150_000);
  const A = await atelier(page, 'lien-trou');
  await A.params({ prof: 6 });
  // U couché : deux parois de 10 et 14, séparées de 16.
  await A.on('Plan XZ'); await page.keyboard.press('l'); await A.at(0, 0);
  await A.typed([20, 1], '40', '0'); await A.typed([41, 5], '10', '90'); await A.typed([20, 11], '30', '90'); await A.typed([9, 20], '16', '270');
  await A.typed([20, 27], '30', '270'); await A.typed([41, 33], '14', '90'); await A.typed([10, 41], '40', '90'); await A.at(0, 0); await page.keyboard.press('Escape');
  await A.shot('profil');
  await A.extrude('40', { dir: 'Symétrique' }); await A.feats(1); await A.home();
  await A.pick('Perçage', [25, 0, 40]); await A.set('Diamètre', 10.106); await A.shot('percage'); await A.ok(); await A.feats(2);
  const nu = (await A.measure()).v;
  await cmd(page, 'Filetage'); await humanClick(page, await worldPoint(page, await flanc(page, [25, 0], 5.053, 38, true)));
  await expect(page.locator('#dialog')).toContainText('long de 14 mm');
  await A.row('Le trou est').locator('select').selectOption('drill');
  await A.row('Toute la longueur').locator('input').uncheck(); await A.row('Longueur').last().locator('input').fill('prof');
  await A.shot('dialogue'); await A.ok(); await A.feats(3);
  expect(await code(page)).toMatch(/Thread\.cut ~span:[01] ~h:\(prof\)( ~far:true)? \S+ "/);
  const retire = async () => nu - (await A.measure()).v;
  await expect.poll(retire).toBeGreaterThan(50);
  const v6 = await retire(); await A.shot('file');
  await A.change({ prof: 12 }); await expect.poll(async () => Math.abs(await retire() / v6 - 2)).toBeLessThan(0.05);
});

// Matière ajoutée dans un trou Ø d au nominal : du creux des filets (tige + jeu de 0,15) à la paroi.
const serrage = (d, h) => { const r = d / 2, N = 1000; let m = 0; for (let i = 0; i < N; i++) { const q = Math.min(r, r + 0.15 - 0.6134 * PAS[d] * (i + 0.5) / N); m += (r * r - q * q) / N; } return 18 * Math.sin(Math.PI / 18) * m * h; };

test('trou taraudé au nominal : la taille suit le diamètre en paramètre, une taille hors norme est dite', async ({ page }) => {
  test.setTimeout(150_000);
  const A = await atelier(page, 'lien-nominal');
  await A.params({ d: 10, ep: 12 });
  await A.on('Plan XY'); await A.tool('circle'); await A.at(0, 0); await A.typed([20, 0], '40'); await page.keyboard.press('Escape');
  await A.extrude('ep'); await A.feats(1); await A.home();
  await A.pick('Perçage', [0, 0, 12]); await A.set('Diamètre', 'd'); await A.ok(); await A.feats(2);
  await cmd(page, 'Filetage'); await humanClick(page, await worldPoint(page, await flanc(page, [0, 0], 5, 11, true)));
  await expect(page.locator('#dialog')).toContainText('trou Ø10, long de 12 mm');
  await expect(A.row('Le trou est')).toContainText('M10 : resserré');
  await A.shot('dialogue'); await A.ok(); await A.feats(3);
  expect(await code(page)).toMatch(/Thread\.sleeve resultat\d+ "[\w/-]+" in/);
  const v = (d, e) => Math.PI * (400 - d * d / 4) * e + serrage(d, e);
  await A.expects([40, 40, 12], v(10, 12)); await A.shot('m10');
  await A.change({ d: 16, ep: 20 }); await A.expects([40, 40, 20], v(16, 20)); await A.home(); await A.shot('m16');
  // Ø11 : pas de M11, l'éditeur le dit ; Ø12 remet la pièce d'aplomb.
  await A.change({ d: 11 }); await expect(page.locator('#notice')).toContainText('aucun filetage normalisé pour un trou Ø11', { timeout: 20_000 }); await A.shot('hors-norme');
  await A.change({ d: 12 }); await A.expects([40, 40, 20], v(12, 20));
});

test('équerre raidie d’une seule ligne : la nervure suit l’aile et l’épaisseur', async ({ page }) => {
  test.setTimeout(180_000);
  const A = await atelier(page, 'lien-nervure');
  await A.params({ aile: 60, ep: 5 });
  await A.on('Plan XZ'); await page.keyboard.press('l'); await A.at(0, 0);
  await A.typed([20, 1], 'aile', '0'); await A.typed([61, 3], 'ep', '90'); await A.typed([40, 6], 'aile-ep', '90');
  await A.typed([6, 30], 'aile-ep', '90'); await A.typed([2, 61], 'ep', '90'); await A.at(0, 0); await page.keyboard.press('Escape');
  await A.constrained(); await A.extrude('40', { dir: 'Symétrique' }); await A.feats(1); await A.home();
  // Une ligne, d'un bout d'aile à l'autre : deux coins de la coupe.
  await A.on('Plan XZ'); await page.keyboard.press('l'); await A.at(5, 60); await A.at(60, 5); await page.keyboard.press('Escape');
  await A.shot('ligne'); await cmd(page, 'Nervure'); await A.set('Épaisseur', 'ep'); await A.shot('dialogue'); await A.ok(); await A.feats(2);
  expect(await code(page)).toMatch(/rib ~t:\(ep\) ~on:.* ~from:\(Face\.meet .*\) ~upto:\(Face\.meet /);
  const L = (a, e) => (2 * a * e - e * e) * 40, v = (a, e) => L(a, e) + (a - e) ** 2 / 2 * e;
  await A.expects([60, 40, 60], v(60, 5)); await A.home(); await A.shot('raidie');
  await A.change({ aile: 80, ep: 8 }); await A.expects([80, 40, 80], v(80, 8)); await A.home(); await A.shot('changee');
});

test('nervure cotée depuis un coin de la pièce : la cote et le coin suivent', async ({ page }) => {
  test.setTimeout(180_000);
  const A = await atelier(page, 'lien-cote');
  await A.params({ aile: 60, ep: 5, bras: 30 });
  await A.on('Plan XZ'); await page.keyboard.press('l'); await A.at(0, 0);
  await A.typed([20, 1], 'aile', '0'); await A.typed([61, 3], 'ep', '90'); await A.typed([40, 6], 'aile-ep', '90');
  await A.typed([6, 30], 'aile-ep', '90'); await A.typed([2, 61], 'ep', '90'); await A.at(0, 0); await page.keyboard.press('Escape');
  await A.extrude('40', { dir: 'Symétrique' }); await A.feats(1); await A.home();
  // Du bout de l'aile couchée, « bras » de long, vers le haut à 45° : la nervure descend sur l'aile.
  await A.on('Plan XZ'); await page.keyboard.press('l'); await A.at(60, 5); await A.typed([45, 20], 'bras', '135'); await page.keyboard.press('Escape');
  await A.shot('ligne'); await cmd(page, 'Nervure'); await A.set('Épaisseur', 4); await A.shot('dialogue'); await A.ok(); await A.feats(2);
  expect(await code(page)).toContain('Sketch.points');
  const v = (a, e, b) => (2 * a * e - e * e) * 40 + b * b / 2 * 4;
  await A.expects([60, 40, 60], v(60, 5, 30)); await A.shot('posee');
  await A.change({ aile: 75, ep: 7, bras: 40 }); await A.expects([75, 40, 75], v(75, 7, 40), 0.002); await A.home(); await A.shot('changee');
});
