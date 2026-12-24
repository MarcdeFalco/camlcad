// Pièces utiles 7, 8 et 9. Cotes fixées d'avance :
// - passe-câble de bureau : passage Ø60, collerette de 5 épaisse de 2, haut de 18, paroi 2, fente
//   de 8 ; puis Ø80, haut de 25, paroi 3 ;
// - pince (collier ouvert) : tube Ø20, épaisseur 3, large de 12, ouverture de 0,6 Ø, patte de Ø + 24
//   percée de deux trous Ø4 à 5 des bouts, hors du collier ; puis Ø30, 4, 16 ;
// - pied réglable : disque Ø40 haut de 8, tige M8 longue de 40 ; puis Ø50, 10, 60.
import { test, expect } from './fixtures.js';
import { cmd } from './lib.js';
import { atelier } from './atelier.js';

// Demi-disque de rayon r coupé par une bande de largeur w centrée : aire de la bande.
const strip = (r, w) => { const a = w / 2; return a * Math.sqrt(r * r - a * a) + r * r * Math.asin(a / r); };
const solids = (A, page) => {
  const place = async (at) => { for (const [i, v] of (at ?? []).entries()) if (v) await A.row('Position').locator('input').nth(i).fill(v); };
  let n = 0; const done = async (op) => { if (op) await A.choose('Opération', op); await A.ok(); await A.feats(++n); };
  return {
    cylinder: async (r, h, op, at) => { await cmd(page, 'Cylindre'); await A.set('Rayon', r); await A.set('Hauteur', h); await place(at); await done(op); },
    box: async (l, w, h, op, at) => { await page.getByRole('button', { name: 'Boîte' }).click(); await A.set('Longueur', l); await A.set('Largeur', w); await A.set('Hauteur', h); await place(at); await done(op); },
    place, done,
  };
};

test('passe-câble', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'passe-cable'), S = solids(A, page);
  await A.params({ passage: 60, haut: 18, paroi: 2 });
  await S.cylinder('passage/2+5', '2'); await S.cylinder('passage/2', 'haut', 'Joindre'); await S.cylinder('passage/2-paroi', 'haut', 'Couper');
  await S.box('passage', '8', 'haut', 'Couper', [null, '-4']); await A.home(); await A.shot('fini');
  const R = (d) => d / 2 + 5, size = (d, h) => [R(d) + Math.sqrt(R(d) ** 2 - 16), 2 * R(d), h];
  const volume = (d, h, p) => { const a = (r) => Math.PI * r * r - strip(r, 8); return 2 * a(R(d)) + (h - 2) * a(d / 2) - h * a(d / 2 - p); };
  await A.expects(size(60, 18), volume(60, 18, 2), 0.01);
  await A.change({ passage: 80, haut: 25, paroi: 3 });
  await A.expects(size(80, 25), volume(80, 25, 3), 0.01); await A.home(); await A.shot('change');
});

test('pince à visser', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'pince'), S = solids(A, page);
  await A.params({ tube: 20, ep: 3, larg: 12 });
  await S.cylinder('tube/2+ep', 'larg'); await S.box('tube+24', 'ep', 'larg', 'Joindre', ['-tube/2-12', '-tube/2-ep']);
  await S.cylinder('tube/2', 'larg', 'Couper'); await S.box('0.6*tube', 'tube', 'larg', 'Couper', ['-0.3*tube']); await A.home(); await A.shot('collier');
  // Trous de vis, au milieu de la largeur : face avant de la patte.
  for (const x of [-17, 17]) { await A.pick('Perçage', [x, -13, 6]); await A.set('Diamètre', '4'); await A.shot(`trou${x > 0 ? 2 : 1}`); await A.ok(); await A.feats(x > 0 ? 6 : 5); }
  await A.shot('finie');
  const size = (d, e, l) => [d + 24, d / 2 + e + Math.sqrt((d / 2 + e) ** 2 - (0.3 * d) ** 2), l];
  const volume = (d, e, l) => { const r = d / 2, R = r + e; return l * (Math.PI * (R * R - r * r) - (strip(R, 0.6 * d) - strip(r, 0.6 * d)) + (d + 24) * e - (R * R * Math.acos(r / R) - r * Math.sqrt(R * R - r * r))) - 2 * Math.PI * 4 * e; };
  await A.expects(size(20, 3, 12), volume(20, 3, 12), 0.006);
  await A.change({ tube: 30, ep: 4, larg: 16 });
  await A.expects(size(30, 4, 16), volume(30, 4, 16), 0.006); await A.home(); await A.shot('changee');
});

test('pied réglable', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'pied'), S = solids(A, page);
  await A.params({ diam: 40, socle: 8, tige: 40 });
  await S.cylinder('diam/2', 'socle');
  await cmd(page, 'Tige filetée'); await A.choose('Taille', 'M8'); await A.set('Longueur', 'tige'); await S.place([null, null, 'socle']); await A.shot('tige'); await S.done('Joindre');
  await A.home(); await A.shot('fini');
  const base = (d, h) => Math.PI * (d / 2) ** 2 * h;
  await A.expects([40, 40, 48], base(40, 8) + 40 * Math.PI * 12.5, 0.03); // le filet : entre le fond (Ø6,5) et la crête (Ø8)
  const rod = (await A.measure()).v - base(40, 8);
  expect(rod / 40).toBeGreaterThan(Math.PI * 3.23 ** 2); expect(rod / 40).toBeLessThan(Math.PI * 16);
  await A.change({ diam: 50, socle: 10, tige: 60 });
  await A.expects([50, 50, 70], base(50, 10) + 1.5 * rod, 0.004); await A.home(); await A.shot('change');
});
