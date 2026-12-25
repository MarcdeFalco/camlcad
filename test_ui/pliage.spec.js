// Boîte cubique imprimée à plat : six plaques, cinq charnières en place. Les charnières sont
// montées au clic sans déplacer les pièces, puis la boîte est repliée étape par étape, contrôlée,
// dépliée, et chaque plaque tirée à la souris.
import { test, expect } from './fixtures.js';
import { open, cmd, shot, code, where, inter, sel, step, ok, turn, settle, approach, partPoint, humanClick, worldPoint, reprendre } from './lib7.js';

const NAMES = ['fond', 'est', 'nord', 'ouest', 'sud', 'couvercle'];
const places = async (page) => Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await where(page, n)])));
const line = (page, name) => page.locator('#fold-table .fold', { hasText: name });
const slide = (loc, v) => loc.evaluate((i, v) => { i.value = v; i.dispatchEvent(new Event('input')); }, v);
const mechTab = async (page) => { await page.getByRole('button', { name: 'MÉCANISME' }).click(); };
// Glisse un point d'une pièce vers un point du monde, comme à la main.
const pull = async (page, part, p, to) => {
  const a = await partPoint(page, part, p), b = await worldPoint(page, to);
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 12 }); await page.waitForTimeout(150); await page.mouse.up(); await page.waitForTimeout(300);
};

test('cinq charnières en place au clic, boîte repliée et contrôlée', async ({ page }) => {
  await open(page); await reprendre(page, 'pliage_depart');
  const flat = await places(page);
  await step('charnières : bout de l’axe, puis la plaque qui tourne', async () => {
    await turn(page, 'iso');
    const h = 12.5, l = 6.875; // axe à 12,5 mm du centre, bout de la charnière à 6,9 mm
    for (const [a, at, b, on, limits] of [
      ['fond', [h, -l, 5], 'est', [27, 0, 5], ['0', '90']], ['fond', [l, h, 5], 'nord', [0, 27, 5], ['0', '90']],
      ['fond', [-h, -l, 5], 'ouest', [-27, 0, 5], ['-90', '0']], ['fond', [l, -h, 5], 'sud', [0, -27, 5], ['-90', '0']],
      ['nord', [l, h + 25, 5], 'couvercle', [0, 50, 5], ['0', '90']],
    ]) {
      await page.getByRole('button', { name: 'Liaison' }).click(); await page.locator('#joint-here').check();
      await approach(page, () => partPoint(page, a, at), 14); await humanClick(page, await partPoint(page, a, at));
      await approach(page, () => partPoint(page, b, on), 8); await humanClick(page, await partPoint(page, b, on));
      await expect(page.locator('#joint-hint')).toContainText('restent là où elles sont dessinées');
      await page.locator('#joint-lo').fill(limits[0]); await page.locator('#joint-hi').fill(limits[1]); await sel(page, 'Nom').fill(`pli_${b}`);
      if (b === 'est') await shot(page, 'pliage-charniere');
      await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await expect(page.locator('#tree .row', { hasText: `pli_${b}` })).toBeVisible();
      expect(await places(page)).toEqual(flat); // rien n'a bougé
    }
    const c = await code(page); expect(c.match(/Part\.in_place/g)).toHaveLength(5);
    expect(c).toMatch(/Joint\.revolute ~name:"pli_est" ~limits:\(0\., 90\.\) Part\.\(fond @: "pli_est"\) \(Part\.in_place est Part\.\(fond @: "pli_est"\)\)/);
  });
  await step('étapes : trois murs, puis le mur à taquet, puis le couvercle', async () => {
    await mechTab(page); await cmd(page, 'Replier'); await expect(page.locator('#dialog')).toContainText('REPLIER');
    await expect(page.locator('#fold-table .fold')).toHaveCount(5); await expect(page.locator('#fold-at')).toHaveText('à plat');
    for (const [n, k] of [['est', 1], ['nord', 1], ['ouest', 1], ['sud', 2], ['couvercle', 3]]) await line(page, `pli_${n}`).locator('select').selectOption({ label: `étape ${k}` });
    await shot(page, 'pliage-a-plat');
    await slide(page.locator('#fold-all'), 1.5); await expect(page.locator('#fold-at')).toHaveText('étape 2, 50 %');
    await expect.poll(async () => (await where(page, 'est', [27.5, 0, 2.5]))).toEqual([12.5, 0, 17.5]); await shot(page, 'pliage-en-route');
    await slide(page.locator('#fold-all'), 0); await page.locator('#fold-close').click(); await expect(page.locator('#fold-at')).toHaveText('replié', { timeout: 20000 });
    // Le milieu du couvercle est au-dessus du fond, à 2,5 mm sous le haut du cube de 30.
    await expect.poll(() => where(page, 'couvercle', [0, 50, 2.5])).toEqual([0, 0, 27.5]);
    await expect(page.locator('#fold-now')).toContainText('serré sud et couvercle (0.1 mm)', { timeout: 15000 }); await page.keyboard.press('f'); await settle(page); await shot(page, 'pliage-replie');
  });
  await step('contrôle du trajet : taquet serré, pas de collision ; tolérance réglable', async () => {
    await page.locator('#fold-check').click(); const list = page.locator('#fold-list');
    await expect(page.locator('#fold-verdict')).toHaveText('Se replie sans collision ni frottement. À la fermeture, ajustement serré entre sud et couvercle (0.19 mm de serrage).', { timeout: 60000 });
    await expect(list.locator('li')).toHaveCount(3); await expect(list).toContainText(/Serré : sud et couvercle, 0\.(1\d|2) mm d’épaisseur \([\d.]+ mm³\), étape 3, pli_couvercle de 8[678]\S* à 90 °/); await expect(list).toContainText('Ailleurs, au moins 0.2 mm de jeu.');
    await expect(page.locator('#fold-grip')).toHaveValue('0.2'); await page.locator('#fold-grip').fill('0.05'); await expect(page.locator('#fold-verdict')).toHaveText('Ne se replie pas librement : 1 collision en route, la pire entre sud et couvercle (0.19 mm).'); await expect(list).toContainText('Collision : sud et couvercle'); await shot(page, 'pliage-controle');
    await page.locator('#fold-grip').fill('0.2'); await expect(page.locator('#fold-verdict')).toHaveText('Se replie sans collision ni frottement. À la fermeture, ajustement serré entre sud et couvercle (0.19 mm de serrage).');
  });
  await step('OK garde les étapes dans le code ; elles reviennent', async () => {
    await ok(page); await expect(page.locator('#dialog')).toBeHidden();
    await expect.poll(() => code(page)).toContain('~stages:[ [ ("pli_est", 90.); ("pli_nord", 90.); ("pli_ouest", (-90.)) ]; [ ("pli_sud", (-90.)) ]; [ ("pli_couvercle", 90.) ] ]');
    await page.waitForTimeout(800); await cmd(page, 'Replier'); await expect(line(page, 'pli_couvercle').locator('select')).toHaveValue('3');
    await page.locator('#fold-open').click(); await expect(page.locator('#fold-at')).toHaveText('à plat', { timeout: 20000 }); await expect.poll(() => places(page)).toEqual(flat);
  });
  await step('une charnière au curseur, une autre à la souris', async () => {
    await slide(line(page, 'pli_nord').locator('input[type=range]'), 45); await expect.poll(async () => (await where(page, 'nord', [0, 37.5, 2.5]))[2]).toBeCloseTo(2.5 + 25 * Math.SQRT1_2, 1);
    await slide(line(page, 'pli_nord').locator('input[type=range]'), 0); await expect.poll(() => places(page)).toEqual(flat);
    await page.getByRole('button', { name: 'Annuler', exact: true }).click(); await turn(page, 'Avant'); await page.keyboard.press('f'); await settle(page);
    await pull(page, 'est', [32, -9.7, 2.5], [12.5 + 19.5 * Math.cos(1), -9.7, 2.5 + 19.5 * Math.sin(1)]);
    const e = await where(page, 'est', [32, -9.7, 2.5]); expect(e[0]).toBeCloseTo(12.5 + 19.5 * Math.cos(1), 0); expect(e[2]).toBeCloseTo(2.5 + 19.5 * Math.sin(1), 0);
    const now = await places(page); for (const n of NAMES.filter((n) => n !== 'est')) expect(now[n]).toEqual(flat[n]); // elle seule a plié
    await shot(page, 'pliage-souris');
  });
});

test('exemple contrôlé, vraie collision nommée par sa charnière, ordre sans collision trouvé', async ({ page }) => {
  await open(page, 'boite_a_plat'); await expect(page.locator('#status')).toContainText('pièces');
  await mechTab(page); await cmd(page, 'Replier'); await page.locator('#fold-check').click();
  await expect(page.locator('#fold-verdict')).toHaveText('Se replie sans collision ni frottement. À la fermeture, ajustement serré entre sud et couvercle (0.19 mm de serrage).', { timeout: 60000 }); await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  // Couvercle fermé avant le mur à taquet : vraie collision, dite avec son étape et son angle.
  await cmd(page, 'Replier'); await line(page, 'pli_sud').locator('select').selectOption({ label: 'étape 3' }); await line(page, 'pli_couvercle').locator('select').selectOption({ label: 'étape 2' });
  await line(page, 'pli_est').locator('select').selectOption({ label: 'étape 3' }); // plie en même temps, sans rapport avec la collision
  await page.locator('#fold-check').click(); await expect(page.locator('#fold-verdict')).toHaveText(/^Ne se replie pas librement : 1 collision en route, la pire entre sud et couvercle \(1\.\d+ mm\)\.$/, { timeout: 60000 });
  await expect(page.locator('#fold-list')).toContainText(/Collision : sud et couvercle, [\d.]+ mm d’épaisseur \([\d.]+ mm³\), étape 3, pli_sud de \d+ à \d+ °/); await page.locator('#fold-list button').first().click(); await settle(page); await shot(page, 'pliage-collision');
  // Réglages visibles sans faire défiler, liste de résultats comprise.
  const box = await page.locator('#dialog').boundingBox(); for (const id of ['#fold-check', '#fold-grip', '#fold-gap', '#fold-order']) { const b = await page.locator(id).boundingBox(); expect(b.y).toBeGreaterThan(box.y); expect(b.y + b.height).toBeLessThan(box.y + box.height); }
  expect(await page.locator('#fold-grip').evaluate((i) => i.clientWidth)).toBeGreaterThan(45); // « 0.2 » se lit en entier
  await page.locator('#fold-order').click(); await expect(page.locator('#fold-verdict')).toHaveText('Se replie sans collision ni frottement. À la fermeture, ajustement serré entre sud et couvercle (0.19 mm de serrage).', { timeout: 90000 });
  await expect(line(page, 'pli_sud').locator('select')).toHaveValue('1'); await expect(line(page, 'pli_couvercle').locator('select')).toHaveValue('2'); await shot(page, 'pliage-ordre');
  await ok(page); await expect.poll(() => code(page)).toMatch(/~stages:\[ \[[^\]]*pli_sud[^\]]*\]; \[ \("pli_couvercle", 90\.\) \] \]/);
});

test('groupe articulé en place : renommé, déplacé et copié d’un bloc', async ({ page }) => {
  await open(page); await reprendre(page, 'pliage_groupe');
  const flat = [await where(page, 'mur'), await where(page, 'volet')]; expect(flat).toEqual([[50, 0, 0], [50, 0, 0]]);
  await step('renommer la liaison : l’étape suit', async () => {
    await page.locator('#tree .row', { hasText: 'pli_volet' }).dblclick(); await expect(page.locator('#joint-here')).toBeChecked(); await sel(page, 'Nom').fill('volet_pli'); await ok(page);
    await expect.poll(() => code(page)).toContain('~stages:[ [ ("volet_pli", 90.) ] ]'); expect(await code(page)).toContain('(Part.in_place volet Part.(mur @: "axe"))');
  });
  await step('groupe libre glissé : la charnière reste entre les deux pièces', async () => {
    await turn(page, 'Dessus'); await page.keyboard.press('f'); await settle(page); await pull(page, 'mur', [5, 5, 4], [55, 35, 4]);
    await expect.poll(async () => (await where(page, 'mur'))[1]).toBeCloseTo(30, 0); await page.waitForTimeout(500);
    expect(await where(page, 'volet')).toEqual(await where(page, 'mur')); expect((await code(page)).match(/~at:/g)).toHaveLength(2);
  });
  await step('groupe copié : même écart entre les copies', async () => {
    await page.locator('#tree .row', { hasText: /^⬢mur/ }).click(); await page.locator('#tree .row', { hasText: /^⬢volet/ }).click({ modifiers: ['ControlOrMeta'] });
    await cmd(page, 'Copier'); await ok(page); await expect(page.locator('#tree .row', { hasText: 'volet 2' })).toBeVisible(); await page.waitForTimeout(800);
    expect(await where(page, 'volet 2')).toEqual(await where(page, 'mur 2')); expect((await where(page, 'mur 2'))[0]).toBeGreaterThan(60); expect(await inter(page)).toEqual([]);
  });
  await step('liaison supprimée : son étape s’en va', async () => {
    await page.locator('#tree .row', { hasText: 'volet_pli' }).first().click({ button: 'right' }); await page.getByText('Supprimer', { exact: true }).click();
    await expect.poll(() => code(page)).not.toContain('~stages');
  });
});

test('cube à chiffres incrustés : « Replier » en un clic trouve l’ordre, plie, conclut ; OK le garde dans le code', async ({ page }) => {
  await open(page, 'cube_pliant'); await expect(page.locator('#status')).toContainText('12 pièces', { timeout: 60000 });
  const ordre = async () => { for (const [n, k] of [['gauche', 1], ['arriere', 2], ['avant', 2], ['droite', 3], ['couvercle', 4]]) await expect(line(page, n).locator('select')).toHaveValue(String(k)); };
  const free = /^Se replie sans collision ni frottement\. À la fermeture, ajustement serré à 5 endroits, surtout entre \S+ et \S+ \(0\.02 mm de jeu\)\.$/, verdict = page.locator('#fold-verdict');
  const steps = page.locator('#fold-table .fold select');
  await step('étapes enregistrées dans l’exemple, retirées à la main', async () => {
    await mechTab(page); await cmd(page, 'Replier'); await ordre(); for (let i = 0; i < 5; i++) await steps.nth(i).selectOption({ label: 'ne bouge pas' });
    await ok(page); await expect.poll(() => code(page)).not.toContain('~stages');
  });
  await step('un clic, sans attendre que le code modifié soit évalué', async () => {
    await cmd(page, 'Replier'); await expect(steps).toHaveCount(5);
    await page.locator('#fold-close').click(); await expect(verdict).toHaveText(free, { timeout: 90000 }); await expect(page.locator('#fold-at')).toHaveText('replié'); await ordre();
    await page.keyboard.press('f'); await settle(page); await shot(page, 'pliage-chiffres');
  });
  await step('tout ensemble, à la main : bloqué ; l’ordre retrouvé au bouton', async () => {
    for (let i = 0; i < 5; i++) await steps.nth(i).selectOption({ label: 'étape 1' });
    await page.locator('#fold-check').click(); await expect(verdict).toHaveText(/^Ne se replie pas librement : 5 collisions en route, la pire entre \S+ et \S+ \(0\.\d+ mm\)\.$/, { timeout: 60000 });
    await page.locator('#fold-order').click(); await expect(verdict).toHaveText(free, { timeout: 90000 }); await ordre();
  });
  await step('OK : l’ordre est dans le code et revient', async () => {
    await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await expect.poll(() => code(page)).toMatch(/~stages:\[ \[ \("gauche", 90\.\) \]; \[ \("a\w+", 90\.\); \("a\w+", 90\.\) \]; \[ \("droite", 90\.\) \]; \[ \("couvercle", 90\.\) \] \]/);
    await page.waitForTimeout(800); await cmd(page, 'Replier'); await ordre(); await page.locator('#fold-close').click(); await expect(verdict).toHaveText(free, { timeout: 60000 }); await expect(page.locator('#fold-at')).toHaveText('replié');
  });
});

test('« Replier » en un clic ailleurs : coffret aux angles négatifs, bielle où une seule articulation est libre', async ({ page }) => {
  for (const [ex, moves, says] of [['coffret', { ouverture: [1, -90] }, /^Se replie sans collision ni frottement\.$/], ['bielle', { manivelle: [1, 90], bielle: [0], coulisseau: [0] }, /^Se replie sans collision\. En route, ça risque de frotter entre bati et manivelle/]]) {
    await open(page, ex); await expect(page.locator('#status')).toContainText('triangles', { timeout: 60000 }); await mechTab(page); await cmd(page, 'Replier');
    await page.locator('#fold-close').click(); await expect(page.locator('#fold-verdict')).toHaveText(says, { timeout: 60000 }); await expect(page.locator('#fold-at')).toHaveText('replié');
    for (const [n, [k, to]] of Object.entries(moves)) { await expect(line(page, n).locator('select')).toHaveValue(String(k)); if (k) await expect(line(page, n).locator('input[type=number]')).toHaveValue(String(to)); }
  }
});

test('« Replier » rouvert par une évaluation : une seconde évaluation ne l’arrête pas, un clic juste avant n’est pas perdu', async ({ page }) => {
  await open(page, 'coffret'); await expect(page.locator('#status')).toContainText('triangles', { timeout: 60000 }); await mechTab(page); await cmd(page, 'Replier');
  // Résultat d'évaluation aux étapes changées, puis clic avant la réouverture, puis un second résultat pendant la recherche.
  await page.evaluate(() => {
    const m = window.camlcadMech, s = m.state, again = (stages) => { m.state = { ...m.state, stages }; m.onStale(true); };
    again(s.stages.length ? [] : [[[s.coords[0].name, s.coords[0].lo || s.coords[0].hi]]]);
    document.getElementById('fold-close').click();
    setTimeout(() => again(s.stages), 60);
  });
  await expect(page.locator('#fold-verdict')).toHaveText(/^Se replie sans collision/, { timeout: 60000 }); await expect(page.locator('#fold-at')).toHaveText('replié');
});

test('contrôle du pliage : une réponse périmée suivie aussitôt de la bonne ne le bloque pas', async ({ page }) => {
  await open(page, 'coffret'); await expect(page.locator('#status')).toContainText('triangles', { timeout: 60000 }); await page.waitForTimeout(800);
  // Les deux messages du worker traités d'affilée, comme sur une machine chargée.
  const got = await page.evaluate(async () => {
    const m = window.camlcadMech, pose = (id) => ({ kind: 'pose', id, ok: false, error: 'essai' });
    const p = m.ask2(-7, () => {}); m.onPose(pose(-6)); m.onPose(pose(-7));
    return (await Promise.race([p, new Promise((r) => setTimeout(() => r({ id: 'perdue' }), 2000))])).id;
  });
  expect(got).toBe(-7);
});
