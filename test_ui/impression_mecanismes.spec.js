// Mécanismes du Black Book ch. 7, contrôle avant impression : « 3MF, pièces à plat » pose chaque
// pièce sur le plateau (z = 0), sans chevauchement. Les pièces viennent des étapes modelées au clic.
import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures.js';
import { open, shot, reprendre } from './lib7.js';

for (const [name, parts] of [['ch7_f1_4', 10], ['ch7_moteur_3', 12], ['ch7_vilebrequin_6', 20]]) {
  test(`${name} : pièces à plat, posées et séparées`, async ({ page }) => {
    test.setTimeout(180000);
    await open(page); await reprendre(page, name);
    await page.getByRole('button', { name: 'Impression 3D' }).click(); await expect(page.locator('#print-size')).toContainText('mm', { timeout: 30000 }); await shot(page, `impression-${name}`);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '3MF, pièces à plat' }).click()]);
    const xml = (await readFile(await dl.path())).toString('latin1'), boxes = [];
    const mesh = Object.fromEntries([...xml.matchAll(/<object id="(\d+)"[^>]*type="model"[\s\S]*?<\/object>/g)].map((m) => [m[1], [...m[0].matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)].map((v) => v.slice(1).map(Number))]));
    for (const [item] of xml.matchAll(/<item [^>]*>/g)) {
      const t = /transform="([^"]+)"/.exec(item)?.[1].split(' ').map(Number) ?? [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], b = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
      for (const p of mesh[/objectid="(\d+)"/.exec(item)[1]]) for (let k = 0; k < 3; k++) { const v = p[0] * t[k] + p[1] * t[3 + k] + p[2] * t[6 + k] + t[9 + k]; b[k] = [Math.min(b[k][0], v), Math.max(b[k][1], v)]; }
      boxes.push(b);
    }
    expect(boxes).toHaveLength(parts); for (const b of boxes) expect(b[2][0]).toBeCloseTo(0, 2);
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect([0, 1].some((k) => a[k][1] < b[k][0] || b[k][1] < a[k][0])).toBe(true)));
  });
}
