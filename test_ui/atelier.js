// Gestes communs des pièces utiles (pieces_*.spec.js) : objets à imprimer refaits au clic humain
// depuis un document vide, d'après des cotes fixées d'avance, toutes en fonction de paramètres.
import { expect } from './fixtures.js';
import { cmd, humanClick, humanSketch, open, shot, sketchPoint, worldPoint } from './lib.js';

export async function atelier(page, prefix) {
  await open(page);
  const row = (l) => page.locator('#dialog .drow', { hasText: l });
  const A = {
    row,
    shot: (n) => shot(page, `${prefix}-${n}`),
    feats: async (n) => { await expect(page.locator('#timeline .feat')).toHaveCount(n); await page.waitForTimeout(500); },
    home: async () => { await page.locator('#home').click(); await page.waitForTimeout(600); await page.keyboard.press('f'); await page.waitForTimeout(400); },
    ok: () => page.getByRole('button', { name: 'OK' }).click(),
    // Paramètres { nom: valeur }, ajoutés un à un ; un nom de `ints` est un nombre entier.
    async params(values, ints = []) {
      await page.getByRole('button', { name: 'Paramètres' }).click();
      for (const [k, v] of Object.entries(values)) {
        await page.locator('#param-new-name').fill(k); await page.locator('#param-new-value').fill(String(v));
        if (ints.includes(k)) await page.locator('#dialog .padd select').selectOption({ label: 'entier' });
        await page.getByRole('button', { name: '+ Ajouter' }).click();
        await expect(page.locator('#dialog .prow', { hasText: k }).first()).toBeVisible();
      }
      await A.ok();
    },
    async change(values) {
      await page.getByRole('button', { name: 'Paramètres' }).click();
      for (const [k, v] of Object.entries(values)) await page.locator('#dialog .prow').filter({ has: page.getByText(k, { exact: true }) }).locator('input[type=number]').fill(String(v));
      await A.ok();
    },
    async on(plane) { await page.locator('#tree .row', { hasText: plane }).first().click(); await A.sketching(); },
    async onFace(p) { await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, p)); await A.sketching(); },
    async sketching() { await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(500); },
    tool: (t) => page.locator(`[data-tool=${t}]`).click(),
    at: (x, y) => humanSketch(page, x, y),
    // Souris posée en (x, y), puis cotes tapées, Tab entre les deux, Entrée.
    async typed([x, y], a, b) {
      await page.mouse.move(...await sketchPoint(page, x, y), { steps: 3 }); await page.keyboard.type(a);
      if (b != null) { await page.keyboard.press('Tab'); await page.keyboard.type(b); }
      await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    },
    // Cote entre un ou deux éléments, là où on les voit : numéro de ligne (son milieu), 'p3' (un
    // point) ou [x, y]. La boîte de valeur doit s'ouvrir.
    async dim(refs, expr) {
      await page.keyboard.press('d');
      for (const r of refs) await A.at(...(Array.isArray(r) ? r : await page.evaluate((r) => { const s = window.camlcadSketch, P = s.pts, xy = (p) => [p.x, p.y]; if (typeof r === 'string') return xy(P[Number(r.slice(1))]); const [a, b] = s.lines[r].map((i) => P[i]); return [(a.x + b.x) / 2, (a.y + b.y) / 2]; }, r)));
      await expect.poll(() => page.evaluate(() => window.camlcadSketch.asking != null), { message: `cote ${refs} = ${expr}` }).toBe(true);
      await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(expr); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    },
    async constrained() { await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte'); },
    async extrude(v, { op, dir, regions } = {}) {
      await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
      await expect(page.locator('#dialog')).toContainText('EXTRUSION');
      if (regions) { const b = page.locator('#dialog .profiles input'); for (let i = 0; i < await b.count(); i++) await b.nth(i).setChecked(regions === 'all' || regions.includes(i)); }
      if (op) await row('Opération').locator('select').selectOption({ label: op });
      if (dir) await row('Direction').locator('select').selectOption({ label: dir });
      await row('Distance').locator('input').fill(v);
      await A.shot(`extrusion${await page.locator('#timeline .feat').count() + 1}`); await A.ok();
    },
    // Commande lancée sur un point de la pièce (perçage, bossage, congé…).
    async pick(name, p) { await cmd(page, name); await humanClick(page, await worldPoint(page, p)); await expect(page.locator('#dialog')).toBeVisible(); },
    async set(label, v) { await row(label).first().locator('input').fill(String(v)); },
    async choose(label, option) { await row(label).first().locator('select').selectOption({ label: option }); },
    measure: () => measure(page),
    // Encombrement [x, y, z] et volume attendus, à `tol` près (facettes des ronds).
    async expects(size, volume, tol = 0.004) {
      await expect.poll(async () => { const m = await measure(page); return m && size.every((s, i) => Math.abs(s - m.size[i]) < 0.06) ? 'conforme' : `encombrement ${m?.size.map((x) => x.toFixed(2))}, attendu ${size}`; }, { timeout: 40_000 }).toBe('conforme');
      await expect.poll(async () => { const v = (await measure(page)).v; return Math.abs(v / volume - 1) < tol ? 'conforme' : `volume ${v.toFixed(1)}, attendu ${volume.toFixed(1)}`; }).toBe('conforme');
      await expect(page.locator('#status')).not.toContainText('rreur');
    },
  };
  return A;
}

// Encombrement et volume (mm³) du maillage affiché.
export const measure = (page) => page.evaluate(() => {
  const g = window.camlcadView.part?.geometry; if (!g) return null;
  const p = g.attributes.position, ix = g.index?.array, n = ix ? ix.length : p.count; g.computeBoundingBox();
  let v = 0; const c = (i) => { const k = ix ? ix[i] : i; return [p.getX(k), p.getY(k), p.getZ(k)]; };
  for (let i = 0; i < n; i += 3) { const [a, b, d] = [c(i), c(i + 1), c(i + 2)]; v += (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6; }
  const { min, max } = g.boundingBox; return { size: [max.x - min.x, max.y - min.y, max.z - min.z], min: min.toArray(), v };
});
