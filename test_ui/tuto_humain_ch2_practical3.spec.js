// Black Book ch. 2, Practical 3 comme un utilisateur (captures « c2p3-* ») : axe en construction,
// lignes de 15, 35 à 93° et 7 à 140° tapées au tracé (angles dessinés, comptés depuis la ligne
// précédente), symétrie par une fenêtre, fermeture, verticale de 25, trois arcs tangents de
// rayons tapés (R10, R22, R7), ligne rendue tangente puis verticale, écart de 22 entre les deux
// verticales (fig. 134). Reste un degré de liberté : la répartition des deux grands arcs.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, humanClick, humanSketch } from './lib.js';
const st = (page) => page.evaluate(() => { const s = window.camlcadSketch; return [s.pts.length, s.lines.length, s.arcs.length, s.loops.length, document.getElementById('sketch-status').textContent, JSON.stringify(s.pts.map((p) => [+p.x.toFixed(2), +p.y.toFixed(2)])), JSON.stringify(s.cons.map((c) => [c.kind, c.value, c.refs.join()]))].join(' | '); }).then((t) => 'pts ' + t);
const step = async (name, f) => f();
test('ch. 2 Practical 3 : angles tapés, arcs tangents, écart', async ({ page }) => {
  test.setTimeout(300000);
  await open(page);
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await page.mouse.move(...await sketchPoint(page, 5, 10)); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await page.mouse.move(...await sketchPoint(page, 5, 40), { steps: 3 }); for (let i = 0; i < 1; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await step('fig124 axe', async () => {
    await page.keyboard.press('l'); await humanSketch(page, 0, 0); await humanSketch(page, 0, 70); await page.keyboard.press('Escape');
    await page.keyboard.press('s'); await humanSketch(page, 0, 40); await page.keyboard.press('x'); await humanSketch(page, -30, -10);
  });
  await step('fig125 15, 35 à 93°, 7 à 140°', async () => {
    await page.keyboard.press('l'); await humanSketch(page, 0, 0);
    await page.mouse.move(...await sketchPoint(page, 9, 0.4), { steps: 3 }); await page.keyboard.type('15'); await page.keyboard.press('Enter');
    await page.mouse.move(...await sketchPoint(page, 16.5, 20), { steps: 3 }); await page.keyboard.type('35'); await page.keyboard.press('Tab'); await page.keyboard.type('93'); await page.keyboard.press('Enter');
    await page.mouse.move(...await sketchPoint(page, 13, 39), { steps: 3 }); await page.keyboard.type('7'); await page.keyboard.press('Tab'); await page.keyboard.type('140'); await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    const P = await page.evaluate(() => window.camlcadSketch.pts.slice(3, 5));
    expect(P[0].x).toBeCloseTo(16.83, 1); expect(P[0].y).toBeCloseTo(34.95, 1); expect(P[1].x).toBeCloseTo(12.62, 1); expect(P[1].y).toBeCloseTo(40.54, 1);
    await expect(page.locator('#sketch-dims .dim', { hasText: '140°' })).toBeVisible();
    await shot(page, 'c2p3-125');
  });
  await step('fig126 symétrie', async () => {
    await page.keyboard.press('s'); await humanSketch(page, -30, -10);
    const a = await sketchPoint(page, 22, 46), b = await sketchPoint(page, 2, -3);
    await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 8 }); await page.mouse.up();
    await page.keyboard.down('Shift'); await humanSketch(page, 0, 40); await page.keyboard.up('Shift');
    expect((await page.evaluate(() => window.camlcadSketch.sel)).at(-1)).toEqual({ kind: 'l', i: 0 });
    await page.getByRole('button', { name: /Symétrie/ }).first().click();
    await shot(page, 'c2p3-126');
  });
  await step('fig127-128 fermeture et verticale de 25', async () => {
    const P = await page.evaluate(() => window.camlcadSketch.pts.map((p) => [p.x, p.y]));
    const C = P.reduce((m, p) => (p[1] > m[1] && p[0] > 0 ? p : m), [0, -1]), Cm = [-C[0], C[1]];
    await page.keyboard.press('l'); await humanSketch(page, ...Cm); await humanSketch(page, ...C); await page.keyboard.press('Escape');
    await page.keyboard.press('l'); await humanSketch(page, ...C); await page.mouse.move(...await sketchPoint(page, C[0] + 0.3, C[1] + 15), { steps: 3 });
    await page.keyboard.type('25'); await page.keyboard.press('Enter');
    await shot(page, 'c2p3-128');
    globalThis.__C = C;
  });
  await step('fig129-130 trois arcs tangents R10 R22 R7', async () => {
    const C = globalThis.__C, T = [C[0], C[1] + 25];
    await page.keyboard.press('Escape'); await cmd(page, 'Arc tangent');
    await humanSketch(page, ...T); await page.mouse.move(...await sketchPoint(page, T[0] - 5, T[1] + 8), { steps: 3 }); await page.keyboard.type('10'); await page.keyboard.press('Enter');
    let P = await page.evaluate(() => { const p = window.camlcadSketch.pts; return [p.at(-2).x, p.at(-2).y]; });
    await cmd(page, 'Arc tangent');
    await humanSketch(page, ...P); await page.mouse.move(...await sketchPoint(page, P[0] - 12, P[1] + 1), { steps: 3 }); await page.keyboard.type('22'); await page.keyboard.press('Enter');
    P = await page.evaluate(() => { const p = window.camlcadSketch.pts; return [p.at(-2).x, p.at(-2).y]; });
    await cmd(page, 'Arc tangent');
    await humanSketch(page, ...P); await page.mouse.move(...await sketchPoint(page, P[0] - 5, P[1] - 6), { steps: 3 }); await page.keyboard.type('7'); await page.keyboard.press('Enter');
    await shot(page, 'c2p3-130');
  });
  await step('fig131-132 ligne vers le bas, tangente', async () => {
    const P = await page.evaluate(() => { const s = window.camlcadSketch, a = s.arcs.at(-1); const k = s.arcs.filter((x) => x.a === a.a || x.b === a.a).length > 1 ? a.b : a.a; return [s.pts[k].x, s.pts[k].y]; });
    const C = globalThis.__C;
    await page.keyboard.press('l'); await humanSketch(page, ...P); await humanSketch(page, P[0] + 3, C[1]); await page.keyboard.press('Escape');
    await page.keyboard.press('s'); await humanSketch(page, -30, -10); await humanSketch(page, P[0] + 1.5, (P[1] + C[1]) / 2); const M = await page.evaluate(() => { const s = window.camlcadSketch, a = s.arcs.at(-1), C = s.pts[a.c], A = s.pts[a.a], B = s.pts[a.b], r = Math.hypot(A.x - C.x, A.y - C.y); let t0 = Math.atan2(A.y - C.y, A.x - C.x), t1 = Math.atan2(B.y - C.y, B.x - C.x); if (t1 < t0) t1 += 2 * Math.PI; const t = (t0 + t1) / 2; return [C.x + r * Math.cos(t), C.y + r * Math.sin(t)]; });
    await page.keyboard.down('Shift'); await humanSketch(page, ...M); await page.keyboard.up('Shift');
    await page.getByRole('button', { name: 'Tangente' }).first().click();
    await page.waitForTimeout(500);
    const L = await page.evaluate(() => { const s = window.camlcadSketch, [a, b] = s.lines.at(-1); return [(s.pts[a].x + s.pts[b].x) / 2, (s.pts[a].y + s.pts[b].y) / 2]; });
    await humanSketch(page, -30, -10); await humanSketch(page, ...L);
    await page.getByRole('button', { name: 'Verticale' }).first().click();
    await shot(page, 'c2p3-132');
  });
  await step('fig133 cote 22', async () => {
    const C = globalThis.__C;
    await page.keyboard.press('d'); await humanSketch(page, C[0], C[1] + 10); await humanSketch(page, ...(await page.evaluate(() => { const s = window.camlcadSketch, [a, b] = s.lines.at(-1); return [(s.pts[a].x + s.pts[b].x) / 2, (s.pts[a].y + s.pts[b].y) / 2 - 4]; })));
    await expect(page.locator('#sketch-ask')).toContainText('Écart');
    await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('22'); await page.keyboard.press('Enter');
    await expect(page.locator('#sketch-status')).not.toContainText('⚠');
    await expect.poll(() => page.evaluate(() => { const s = window.camlcadSketch, [a] = s.lines.at(-1); return Math.round(s.pts[a].x * 100) / 100; })).toBeCloseTo(C[0] - 22, 1);
    await page.keyboard.press('f'); await page.waitForTimeout(300);
    await shot(page, 'c2p3-134');
  });
});
