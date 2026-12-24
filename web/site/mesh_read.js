// Lecture des maillages importés : STL binaire ou texte, 3MF (archive ZIP, objets composés,
// transformations, unités). Rend [{ name, V (x, y, z… en mm), T (indices) }] ; lève une Error dont
// le message se montre tel quel.
const MAX = 512 * 2 ** 20; // octets décompressés d'un 3MF : au-delà, l'onglet tomberait
const text = (u8) => new TextDecoder().decode(u8);

export async function readMesh(name, data) {
  if (data[0] === 0x50 && data[1] === 0x4b) {
    // Archive coupée ou retouchée : ses tailles et décalages mènent hors du fichier (RangeError, erreur de décompression).
    let files; try { files = await unzip(data); } catch (e) { throw e.message.startsWith('3MF') ? e : new Error('3MF abîmé : l’archive est illisible.'); }
    return read3mf(files);
  }
  return [{ name: name.replace(/\.[^.]*$/, ''), ...readStl(data) }];
}

export function readStl(data) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength), n = data.length >= 84 ? dv.getUint32(80, true) : 0;
  let V;
  if (n && data.length === 84 + 50 * n) { // la taille tranche : certains STL binaires commencent aussi par « solid »
    V = new Float64Array(9 * n);
    for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) V[9 * t + k] = dv.getFloat32(84 + 50 * t + 12 + 4 * k, true);
  } else if (/^\s*solid/.test(text(data.subarray(0, 80)))) {
    V = Float64Array.from([...text(data).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)].flatMap((m) => [Number(m[1]), Number(m[2]), Number(m[3])]));
    if (!V.length || V.length % 9) throw new Error('STL texte incomplet : le fichier est coupé ou abîmé.');
  } else throw new Error(n > 0 && data.length < 84 + 50 * n ? `STL tronqué : ${n} triangles annoncés, ${Math.max(0, Math.floor((data.length - 84) / 50))} présents.` : 'Fichier illisible : ni STL, ni 3MF.');
  if (V.some((x) => !Number.isFinite(x))) throw new Error('Maillage illisible : des coordonnées ne sont pas des nombres.');
  return { V, T: Uint32Array.from({ length: V.length / 3 }, (_, i) => i) };
}

// ---------- 3MF ----------
async function inflate(raw) {
  const parts = []; let n = 0;
  for (const r = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); ;) {
    const { done, value } = await r.read(); if (done) break;
    if ((n += value.length) > MAX) { r.cancel(); throw new Error(`3MF trop gros : plus de ${MAX / 2 ** 20} Mo une fois décompressé.`); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out;
}
async function unzip(data) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength), files = new Map();
  let e = data.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('3MF abîmé : l’archive est incomplète.');
  let p = dv.getUint32(e + 16, true);
  for (let k = dv.getUint16(e + 10, true); k > 0; k--) {
    const [method, size, nl, xl, cl, off] = [dv.getUint16(p + 10, true), dv.getUint32(p + 20, true), dv.getUint16(p + 28, true), dv.getUint16(p + 30, true), dv.getUint16(p + 32, true), dv.getUint32(p + 42, true)];
    const name = text(data.subarray(p + 46, p + 46 + nl)), from = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = data.subarray(from, from + size);
    if (/\.(model|rels)$/i.test(name)) {
      if (method !== 0 && method !== 8) throw new Error('3MF compressé par une méthode inconnue.');
      files.set(`/${name.replace(/^\//, '')}`, method ? await inflate(raw) : raw);
    }
    p += 46 + nl + xl + cl;
  }
  return files;
}

const UNITS = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
// Matrices 3MF : 12 nombres, vecteurs ligne (p × M).
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const matrix = (s) => { const m = s?.trim().split(/\s+/).map(Number); return m?.length === 12 && m.every(Number.isFinite) ? m : ID; };
const mul = (a, b) => ID.map((_, i) => { const r = Math.floor(i / 3), c = i % 3; return a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c] + (r === 3 ? b[9 + c] : 0); });

function read3mf(files) {
  const root = /Target="([^"]+)"[^>]*Type="[^"]*3dmodel"|Type="[^"]*3dmodel"[^>]*Target="([^"]+)"/.exec(files.has('/_rels/.rels') ? text(files.get('/_rels/.rels')) : '');
  const main = root ? `/${(root[1] ?? root[2]).replace(/^\//, '')}` : [...files.keys()].find((k) => k.endsWith('.model')), models = new Map();
  const model = (path) => {
    if (!models.has(path)) {
      if (!files.has(path)) throw new Error(`3MF incomplet : « ${path} » manque.`);
      const doc = new DOMParser().parseFromString(text(files.get(path)), 'application/xml');
      if (doc.getElementsByTagName('parsererror').length) throw new Error('3MF abîmé : le modèle n’est pas lisible.');
      models.set(path, { doc, objects: new Map([...doc.getElementsByTagNameNS('*', 'object')].map((o) => [o.getAttribute('id'), o])) });
    }
    return models.get(path);
  };
  const { doc } = model(main), unit = UNITS[doc.documentElement.getAttribute('unit') ?? 'millimeter'] ?? 1, out = [];
  const attr = (e, n) => [...e.attributes].find((a) => a.localName === n)?.value; // p:path de l'extension « production »
  const collect = (path, id, M, into, depth) => {
    const o = model(path).objects.get(id);
    if (!o || depth > 20) throw new Error('3MF incomplet : un objet manque.');
    const mesh = o.getElementsByTagNameNS('*', 'mesh')[0];
    if (mesh) {
      const n0 = into.V.length / 3, flip = M[0] * (M[4] * M[8] - M[5] * M[7]) - M[1] * (M[3] * M[8] - M[5] * M[6]) + M[2] * (M[3] * M[7] - M[4] * M[6]) < 0;
      for (const v of mesh.getElementsByTagNameNS('*', 'vertex')) { const [x, y, z] = ['x', 'y', 'z'].map((k) => Number(v.getAttribute(k))); for (let c = 0; c < 3; c++) into.V.push((x * M[c] + y * M[3 + c] + z * M[6 + c] + M[9 + c]) * unit); }
      for (const t of mesh.getElementsByTagNameNS('*', 'triangle')) { const [a, b, c] = ['v1', 'v2', 'v3'].map((k) => n0 + Number(t.getAttribute(k))); into.T.push(...(flip ? [a, c, b] : [a, b, c])); }
      if (into.V.some((x) => !Number.isFinite(x)) || into.T.some((i) => !(i < into.V.length / 3))) throw new Error('3MF abîmé : un triangle n’a pas ses trois sommets.');
    }
    for (const c of o.getElementsByTagNameNS('*', 'component')) collect(attr(c, 'path') ?? path, c.getAttribute('objectid'), mul(matrix(c.getAttribute('transform')), M), into, depth + 1);
  };
  for (const item of doc.getElementsByTagNameNS('*', 'item')) {
    const path = attr(item, 'path') ?? main, id = item.getAttribute('objectid'), into = { V: [], T: [] };
    if (model(path).objects.get(id)?.getAttribute('type') === 'support') continue;
    collect(path, id, matrix(item.getAttribute('transform')), into, 0);
    if (into.T.length) out.push({ name: model(path).objects.get(id).getAttribute('name') || `objet ${out.length + 1}`, ...into });
  }
  if (!out.length) throw new Error('3MF sans pièce : aucun objet n’est posé sur le plateau.');
  return out;
}
