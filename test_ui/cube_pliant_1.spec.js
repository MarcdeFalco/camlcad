// Cube pliant au clic, 1 : depuis un document vide, le fond et ses quatre charnières, le grand côté
// et le couvercle, dessinés en place (imprimés à plat, articulés).
import { test, expect } from './fixtures.js';
import { atelier } from './atelier.js';
import { etape, inter } from './lib7.js';
import { PARAMS, gestes, neg } from './cube_pliant.js';

test('fond, grand côté et couvercle', async ({ page }) => {
  test.setTimeout(150_000);
  const A = await atelier(page, 'cube1'), K = gestes(page, A), c = 'cote/2', b2 = '1.5*cote-e';
  await A.params(PARAMS);
  await K.box(neg(c), neg(c), 'cote', 'cote', '0', 'e'); await A.home();
  for (K.k = 0; K.k < 4; K.k++) await K.fillet(15, 6, 5); K.k = 0;
  await K.pocket(c); await K.ring('Couper'); await K.pin(c); await K.ring('Joindre'); await A.shot('fond');
  await K.part('droite', 0, 'fond');
  await K.box(`${c}+jeu`, neg(c), 'cote-e-jeu', 'cote', '0', 'e'); await A.home(); await K.fillet(40, 7, 5);
  await K.tongue(c, 10); await K.pocket(b2); await K.pin(b2); await A.shot('droite');
  await K.part('couvercle', 0);
  await K.box(`${b2}+jeu`, neg(c), 'cote-e-jeu', 'cote', '0', 'e'); await K.tongue(b2, 35);
  await K.done(); await A.shot('fini'); expect(await inter(page)).toEqual([]);
  await etape(page, 'cube_pliant_1');
});
