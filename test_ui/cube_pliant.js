// Gestes communs du cube pliant refait au clic (cube_pliant_1 à 3.spec.js) : plaques articulées,
// dessinées en place, toutes leurs cotes en fonction des paramètres du document.
import { expect } from './fixtures.js';
import { cmd, humanClick, worldPoint } from './lib.js';
import { component, frame, settle, turn } from './lib7.js';

export const PARAMS = { cote: 30, e: 5, axe: 2, jeu: 0.3, lang: 5, taquet: 2, prise: 10, aisance: 0.6 };
const plus = (a, b) => `${a}+${b}`; export const neg = (a) => `-(${a})`;
// Une plaque se décrit comme si elle partait vers les x croissants ; k quarts de tour la mettent à sa place.
const quart = (k, x, y, l, w) => [[x, y, l, w], [neg(plus(y, w)), x, w, l], [neg(plus(x, l)), neg(plus(y, w)), l, w], [y, neg(plus(x, l)), w, l]][k];
const point = (k, x, y) => [[x, y], [-y, x], [-x, -y], [y, -x]][k];

export function gestes(page, A) {
  let n = 0;
  const next = async () => { await expect(page.locator('#dialog')).toBeHidden(); await A.feats(++n); };
  const pos = async (p) => { for (const i of [0, 1, 2]) await A.row('Position').locator('input').nth(i).fill(p[i]); };
  const K = {
    k: 0,
    async box(x, y, l, w, z, h, op) {
      const [X, Y, L, W] = quart(K.k, x, y, l, w); await page.getByRole('button', { name: 'Boîte' }).click();
      await A.set('Longueur', L); await A.set('Largeur', W); await A.set('Hauteur', h); await pos([X, Y, z]); if (op) await A.choose('Opération', op); await A.ok(); await next();
    },
    async axle(r, x, y, l, op) {
      const [X, Y] = quart(K.k, x, y, '0', l); await cmd(page, 'Cylindre'); await A.set('Rayon', r); await A.set('Hauteur', l); await A.choose('Axe', K.k % 2 ? 'X' : 'Y'); await pos([X, Y, 'e/2']); if (op) await A.choose('Opération', op); await A.ok(); await next();
    },
    async ring(op) { await page.locator('#timeline .feat').last().click(); await cmd(page, 'Réseau'); await A.choose('Type', 'Circulaire'); await A.set('Nombre', '4'); await A.choose('Opération', op); await A.ok(); await next(); },
    async fillet(x, y, z) { await cmd(page, 'Congé'); await humanClick(page, await worldPoint(page, [...point(K.k, x, y), z])); await expect(page.locator('#dialog')).toContainText('90°, vive'); await A.set('Rayon', 'e/2'); await A.ok(); await next(); },
    // Charnière au bord x = b : poche et axe d'un côté, languette percée de l'autre.
    pocket: (b) => K.box(`${b}-e-jeu`, '-lang/2-jeu', 'e+jeu+1', 'lang+2*jeu', '-1', 'e+2', 'Couper'),
    pin: (b) => K.axle('axe/2', `${b}-e/2`, '-lang/2-jeu-0.5', 'lang+2*jeu+1'),
    async tongue(b, x) {
      await K.box(`${b}-e`, '-lang/2', 'e+jeu+1', 'lang', '0', 'e'); await A.home(); await K.fillet(x, -1, 5);
      await K.axle('axe/2+jeu', `${b}-e/2`, '-lang/2-1', 'lang+2', 'Couper');
    },
    // Taquet en dépouille sur le dessus, centré en (x, y) ; dx, dy : distances de l'origine à ses côtés proches.
    async peg(x, y, l, w, L, W, dx, dy) {
      await turn(page, 'Dessus'); await page.keyboard.press('f'); await settle(page);
      await A.onFace([x - (l > w ? 0 : 3 * Math.sign(x)), y + (l > w ? -3 * Math.sign(y) : 0), 5]); await page.locator('#snap-grid').check(); await frame(page, [Math.min(0, x - l) - 1, Math.min(0, y - w) - 1, Math.max(0, x + l) + 1, Math.max(0, y + w) + 1]);
      await A.tool('crect'); await A.at(x, Math.round(y)); await A.typed([x + l / 2 - 1, y + w / 2 + 1], L, W); await page.keyboard.press('Escape');
      const side = () => page.evaluate(() => { const s = window.camlcadSketch; const M = s.lines.slice(0, 4).map(([a, b]) => { const p = s.pts[a], q = s.pts[b]; return [(p.x + q.x) / 2, (p.y + q.y) / 2, Math.abs(p.x - q.x) < 1e-6]; }); const near = (v, k) => M.filter((m) => m[2] === v).sort((a, b) => Math.abs(a[k]) - Math.abs(b[k]))[0].slice(0, 2); return [near(true, 0), near(false, 1)]; });
      await A.dim([[0, 0], (await side())[0]], dx); await A.dim([[0, 0], (await side())[1]], dy); await A.constrained();
      await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
      await A.set('Distance', 'taquet'); await A.set('Dépouille', '3'); await A.ok(); await next();
    },
    async mirror(plane) { await page.locator('#timeline .feat').last().click(); await cmd(page, 'Symétrie'); await A.choose('Plan', plane); await A.ok(); await next(); },
    async part(name, k, current) { await component(page, name, current); n = 0; K.k = k; },
    async open(name, k) { await page.locator('#tree .row', { hasText: name }).last().dblclick(); await expect(page.locator('#compbar')).toContainText(name); await settle(page); n = await page.locator('#timeline .feat').count(); K.k = k; },
    async done() { await page.getByRole('button', { name: 'Terminer le composant' }).click(); await expect(page.locator('#compbar')).toBeHidden(); await settle(page); },
  };
  return K;
}
