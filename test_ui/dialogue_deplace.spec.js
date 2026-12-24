// Un dialogue qui couvre la face à cliquer se déplace par son titre (test « débutant », décembre 2026).
import { test, expect } from './fixtures.js';
import { open, shot, cmd } from './lib.js';

const box = (page) => page.locator('#dialog').boundingBox();
const drag = async (page, dx, dy) => {
  const b = await page.locator('#dialog .dhead').boundingBox(), x = b.x + 40, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
};

test('dialogue déplacé par son titre : la cote garde le curseur, la place est gardée', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte');
  const start = await box(page);
  await drag(page, -200, 60);
  const moved = await box(page);
  expect(moved.x).toBeCloseTo(start.x - 200, 0);
  expect(moved.y).toBeCloseTo(start.y + 60, 0);
  // La première cote est toujours prête à être tapée.
  await page.keyboard.type('42'); await page.keyboard.press('Enter');
  await expect(page.locator('#status')).toContainText('42 ×');
  // Le dialogue suivant s'ouvre au même endroit, et ne peut pas sortir de la vue.
  await cmd(page, 'Boîte');
  expect((await box(page)).x).toBeCloseTo(moved.x, 0);
  await drag(page, -3000, -3000);
  const view = await page.locator('#view').boundingBox(), corner = await box(page);
  expect(corner.x).toBeGreaterThanOrEqual(view.x);
  expect(corner.y).toBeGreaterThanOrEqual(view.y);
  await shot(page, 'dialogue-deplace');
  // Double-clic sur le titre : retour à sa place.
  await page.locator('#dialog .dhead').dblclick();
  expect((await box(page)).x).toBeCloseTo(start.x, 0);
});
