// Cube pliant au clic, 3 : les taquets en dépouille qui le tiennent fermé.
import { test, expect } from './fixtures.js';
import { atelier } from './atelier.js';
import { etape, inter, reprendre } from './lib7.js';
import { gestes } from './cube_pliant.js';

test('taquets en dépouille', async ({ page }) => {
  test.setTimeout(150_000);
  const A = await atelier(page, 'cube3'), K = gestes(page, A), near = 'cote/2-e/2-taquet/2', far = 'cote-e-prise/2';
  await reprendre(page, 'cube_pliant_2');
  await K.open('droite', 0); await K.peg(25, 12.5, 10, 2, 'prise', 'taquet', far, near); await K.mirror('Plan XZ'); await A.home(); await A.shot('droite');
  await K.open('couvercle', 0); await K.peg(62.5, 0, 2, 10, 'taquet', 'prise', '2.5*cote-2.5*e-taquet/2', 'prise/2');
  await K.open('arriere', 1); await K.peg(-12.5, 25, 2, 10, 'taquet', 'prise', near, far);
  await K.open('avant', 3); await K.peg(-12.5, -25, 2, 10, 'taquet', 'prise', near, far);
  await K.done(); await A.home(); await A.shot('fini'); expect(await inter(page)).toEqual([]);
  await etape(page, 'cube_pliant_3');
});
