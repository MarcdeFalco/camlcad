// Cube pliant au clic, 2 : les trois petits côtés, avec les logements des taquets.
import { test, expect } from './fixtures.js';
import { atelier } from './atelier.js';
import { etape, inter, reprendre } from './lib7.js';
import { gestes, neg } from './cube_pliant.js';

test('petits côtés et logements', async ({ page }) => {
  test.setTimeout(150_000);
  const A = await atelier(page, 'cube2'), K = gestes(page, A), c = 'cote/2', large = 'cote/2-e-jeu', long = 'cote-e', creux = 'taquet-jeu+0.1', l = '(prise+aisance)';
  await reprendre(page, 'cube_pliant_1');
  const housing = (y) => K.box(`${long}-${l}/2`, y, l, `${creux}+1`, '(e-taquet)/2', 'taquet', 'Couper');
  const plate = async (y, w) => { await K.box(`${c}+jeu`, y, 'cote-2*e-2*jeu', w, '0', 'e'); await K.tongue(c, 10); };
  await K.part('gauche', 2); await plate(neg(large), `2*(${large})`);
  await housing(`${large}-(${creux})`); await housing(`-(${large})-1`);
  await K.box(`1.5*cote-2*e-jeu-(${creux})`, `-${l}/2`, `${creux}+1`, l, '(e-taquet)/2-aisance/2', 'taquet+aisance/2', 'Couper'); await A.shot('gauche');
  await K.part('arriere', 1); await plate(neg(large), `${large}+${c}`); await housing(`-(${large})-1`); await A.shot('arriere');
  await K.part('avant', 3); await plate(neg(c), `${large}+${c}`); await housing(`${large}-(${creux})`);
  await K.done(); await A.shot('fini'); expect(await inter(page)).toEqual([]);
  await etape(page, 'cube_pliant_2');
});
