// Gestes communs aux scénarios qui alternent code et souris (code_souris_*.spec.js).
import { expect } from './fixtures.js';
import { code } from './lib7.js';

// Le code évalué, sans attendre une durée fixe.
export const evaluated = (page) => expect.poll(() => page.evaluate(() => window.camlcadView.upToDate()), { timeout: 60000 }).toBe(true);
// Remplace tout le code par un collage, comme une personne qui l'a écrit ailleurs.
export async function put(page, text) {
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.evaluate((t) => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('.cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text);
  await expect.poll(() => code(page)).toBe(text); await evaluated(page);
}
// Retouche d'un passage du code ; le passage doit s'y trouver.
export async function retouch(page, a, b) { const c = await code(page); expect(c).toContain(a); await put(page, c.replace(a, () => b)); }
// Esquisse rouverte d'un double-clic dans le navigateur.
export async function reopen(page, name) { await page.locator('#tree .row', { hasText: name }).first().dblclick(); await expect(page.locator('#palette')).toBeVisible(); }
export const dims = (page, t) => page.locator('#sketch-dims .dim', { hasText: t });
// Cote qui suit une expression du code (dite dans l'infobulle).
export const formula = (page, e) => page.locator(`#sketch-dims .dim.fx[title*=": ${e}"]`);
// Lignes ôtées et ajoutées d'un texte à l'autre.
export function changed(a, b) {
  const A = a.split('\n'), B = b.split('\n'), left = [...B], out = [];
  for (const l of A) { const i = left.indexOf(l); if (i < 0) out.push(l.trim()); else left.splice(i, 1); }
  return { out, in: left.map((l) => l.trim()) };
}
