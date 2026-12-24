// Black Book, chapitre 1 (Insert Mesh), maillages imparfaits : 3MF exporté par l'éditeur puis réinséré
// (volumes), 3MF compressé en pouces avec objet composé et déplacé, STL abîmé réparé (triangle
// manquant, faces retournées), maillage ouvert montré et refusé, bouché sur demande, fichier tronqué.
import { test, expect } from './fixtures.js';
import { open, code, triangles, cmd, shot } from './lib.js';
import { writeFile } from 'node:fs/promises';
import { crc32, deflateRawSync } from 'node:zlib';

const FACES = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const corners = (a, b, c) => [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, c], [a, 0, c], [a, b, c], [0, b, c]];
function stl(v, tris) {
  const buf = Buffer.alloc(84 + 50 * tris.length);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((q, k) => q.forEach((i, j) => v[i].forEach((x, d) => buf.writeFloatLE(x, 84 + 50 * k + 12 + 12 * j + 4 * d))));
  return buf;
}
// Archive ZIP compressée (deflate), comme les 3MF des trancheurs ; l'éditeur, lui, écrit sans compresser.
function zip(files) {
  const parts = [], dir = []; let off = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.from(content), data = deflateRawSync(raw), n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc32(raw), 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); h.copy(c, 10, 8, 30); c.writeUInt32LE(off, 42);
    parts.push(h, n, data); dir.push(c, n); off += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22), k = Object.keys(files).length;
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(k, 8); e.writeUInt16LE(k, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, d, e]);
}

async function insert(page, info, name, data) {
  const file = info.outputPath(name);
  await writeFile(file, data);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), cmd(page, 'Insérer STL')]);
  await chooser.setFiles(file);
}
async function volume(page, text) {
  await expect.poll(() => triangles(page)).toBeGreaterThan(0); // pièce évaluée
  await cmd(page, 'Propriétés');
  await expect(page.locator('#props-volume')).toHaveText(text);
  await page.getByRole('button', { name: 'Fermer' }).click();
}

test('3MF : export de l’éditeur réinséré, puis 3MF compressé en pouces', async ({ page }, info) => {
  await open(page, 'support');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '3MF', exact: true }).click()]);
  const path = info.outputPath('support.3mf'); await dl.saveAs(path);
  await page.locator('#file-new').click();
  await expect.poll(() => triangles(page)).toBe(0);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), cmd(page, 'Insérer STL')]);
  await chooser.setFiles(path);
  await volume(page, '12.01 cm³');
  expect(await code(page)).toContain('Cad_export.Stl.of_file "support.stl"');
  // Deux pièces : un cube d'un pouce, et un objet composé de deux cubes (dont un symétrique).
  await page.locator('#file-new').click();
  await expect.poll(() => triangles(page)).toBe(0);
  const mesh = `<mesh><vertices>${corners(1, 1, 1).map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}"/>`).join('')}</vertices><triangles>${FACES.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('')}</triangles></mesh>`;
  await insert(page, info, 'pouces.3mf', zip({
    '_rels/.rels': '<Relationships xmlns="r"><Relationship Target="/3D/piece.model" Id="a" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    '3D/piece.model': `<model unit="inch" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" name="Cube é" type="model">${mesh}</object>
      <object id="2" name="Paire" type="model"><components><component objectid="1"/><component objectid="1" transform="-1 0 0 0 1 0 0 0 1 4 0 0"/></components></object></resources>
      <build><item objectid="1"/><item objectid="2" transform="1 0 0 0 1 0 0 0 1 0 3 0"/></build></model>`,
  }));
  await expect(page.locator('#notice')).toContainText('2 pièces insérées');
  await volume(page, '49.16 cm³'); // 3 × 25,4³
  expect(await code(page)).toContain('Cad_export.Stl.of_file "pouces-cube_e.stl"');
  await shot(page, '204-import-3mf');
});

test('STL abîmé réparé, maillage ouvert refusé puis bouché', async ({ page }, info) => {
  await open(page, 'nouveau');
  // Pavé 30 × 20 × 10 : un triangle manque, trois sont retournés.
  const v = corners(30, 20, 10), hurt = FACES.slice(1).map(([a, b, c], k) => (k < 3 ? [a, c, b] : [a, b, c]));
  await insert(page, info, 'abime.stl', stl(v, hurt));
  await expect(page.locator('#notice')).toContainText('Maillage réparé : 3 triangles retournés remis à l’endroit, un trou bouché.');
  await expect.poll(() => triangles(page)).toBe(12);
  await volume(page, '6 cm³');
  // Pavé sans dessus ni un côté : trou plié de 32 mm, refusé et montré.
  await page.locator('#file-new').click();
  await expect.poll(() => triangles(page)).toBe(0);
  await insert(page, info, 'ouvert.stl', stl(v, FACES.filter((_, k) => ![2, 3, 6, 7].includes(k))));
  await expect(page.locator('#dialog')).toContainText('MAILLAGE OUVERT');
  await expect(page.locator('#import-refus')).toContainText('Un trou dans la surface, de 37.42 mm');
  await shot(page, '205-maillage-ouvert');
  await page.keyboard.press('Escape');
  expect(await code(page)).not.toContain('Shape.of_mesh');
  await insert(page, info, 'ouvert.stl', stl(v, FACES.filter((_, k) => ![2, 3, 6, 7].includes(k))));
  await page.getByRole('button', { name: 'Boucher et insérer' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThanOrEqual(8);
  // Fichier coupé en route.
  await insert(page, info, 'coupe.stl', stl(v, FACES).subarray(0, 400));
  await expect(page.locator('#notice')).toContainText('STL tronqué : 12 triangles annoncés, 6 présents.');
});

test('document venu d’ailleurs : le fichier absent est redemandé', async ({ page }, info) => {
  await open(page, 'nouveau');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText('open Cad\nlet model : Shape.t Doc.t =\n  let%feat import1 = Shape.of_mesh (Cad_export.Stl.of_file "poignee.stl") in\n  Doc.return import1\n');
  await expect(page.locator('#import-manquant')).toContainText('« poignee.stl », absent de ce navigateur');
  await expect(page.locator('#notice')).toContainText('Fichier « poignee.stl » absent');
  const file = info.outputPath('renomme.stl'); await writeFile(file, stl(corners(10, 20, 30), FACES)); // autre nom : c'est ce fichier qui est choisi
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choisir le fichier…' }).click()]);
  await chooser.setFiles(file);
  await volume(page, '6 cm³');
  await page.reload(); // gardé : plus rien à redemander
  await volume(page, '6 cm³');
});
