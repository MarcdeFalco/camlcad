// Liaison (Black Book ch. 7, « Joint ») et lien de mouvement. On clique un point d'accroche sur
// chaque pièce (joint_snap.js) ou on choisit des ports déjà nommés ; la pièce libre vient en place
// tout de suite, OK écrit les ports et la liaison dans le code.
import * as THREE from 'three';
import { el } from './timeline.js';
import { choice, row } from './dialogs.js';
import { partsInCode, partDefs, original, assemblyCall, applyChanges, addJoints, portFor, parseJoint, jointCode, editJoint, num, relink, follow, isAssembly, whereMade } from './assembly_code.js';
import { flipCode, flipMatrix } from './joint_snap.js';
import { identFor } from './components.js';

const KINDS = { revolute: 'Pivot (rotation)', prismatic: 'Glissière (translation)', fixed: 'Encastrement', screw: 'Vis (rotation et avance)', cylindrical: 'Cylindrique (rotation, translation)', pin_slot: 'Rainure (axe dans une rainure)', planar: 'Plane (glisse sur une face)', ball: 'Rotule (sphères)' };
const STEM = { fixed: 'encastrement', revolute: 'pivot', prismatic: 'glissiere', screw: 'vis', cylindrical: 'cylindrique', pin_slot: 'rainure', planar: 'plane', ball: 'rotule' };
const SLIDES = ['cylindrical', 'pin_slot', 'planar']; // translations bornées par « Course »
const PICK = '\u0000pick';
const AXIAL = ['revolute', 'prismatic', 'screw', 'cylindrical']; // un axe : celui d'une arête cliquée convient

// a : { dialogs, notify, code(), write(code), mech, snap } ; k : liaison à modifier (rang), ou rien.
// Pas d'un filetage du document, s'il n'y en a qu'un : celui d'une liaison vis (couvercle vissé).
const threadPitch = (code) => { const l = [...new Set([...code.matchAll(/Thread\.\w+[^\n]*?~pitch:\(?(\d+(?:\.\d*)?)/g)].map((m) => Number(m[1])))]; return l.length === 1 ? l[0] : null; };

export function jointDialog(a, k = null) {
  const { dialogs: d, mech, snap } = a, code = a.code(), call = assemblyCall(code), parts = partsInCode(code, mech.state?.parts);
  if (!call && isAssembly(code)) { a.notify('La liste des liaisons est calculée : ajoutez la liaison dans le code.', true); return; }
  if (!call || (parts.length < 2 && k == null)) { a.notify('Il faut au moins deux composants à relier.', true); return; }
  const old = k == null ? null : parseJoint(call.jointItems[k].text);
  // Pièce faite par une fonction (« let fixe = socle () in ») : le code ne dit pas son nom, le mécanisme évalué oui.
  const link = old?.name && mech.state?.links.find((l) => l.name === old.name);
  for (const [id, i] of link ? [[old.a, link.a], [old.b, link.b]] : []) { const p = mech.state.parts[i]; if (p && !parts.some((x) => x.id === id)) parts.push({ id, name: p.name, ports: p.ports.map((x) => x.name) }); }
  if (old && [old.a, old.b].some((id) => !parts.some((x) => x.id === id))) { a.notify(`Liaison « ${old.name ?? ''} » : une de ses pièces est fabriquée par le code, elle se modifie dans le code.`, true); return; }
  const legacy = call.kind === 'make' && !old, first = legacy ? parts.filter((p) => p.ports.length) : [];
  // Une extrémité : pièce (identifiant), port nommé ou accroche cliquée.
  const S = { a: { id: old?.a ?? first[0]?.id ?? null, port: old?.pa ?? first[0]?.ports[0] ?? null, pick: null }, b: { id: old?.b ?? first[1]?.id ?? null, port: old?.pb ?? first[1]?.ports[0] ?? null, pick: null } };
  const P = { kind: old?.kind ?? 'revolute', z: 0, deg: 0, flip: false, here: old?.here ?? false, along: true }; let side = old ? null : 'a', between = null;
  const part = (id) => parts.find((p) => p.id === id), index = (id) => (id ? mech.index(part(id).name) : -1);
  // Milieu d'arête : axe le long de l'arête (charnière) ou normale à la face, au choix.
  const pickOf = (e) => (P.along && e.pick?.edge && AXIAL.includes(P.kind) ? e.pick.edge : e.pick);
  const drawn = (i) => new THREE.Matrix4().fromArray(mech.state.parts[i].at); // place dessinée (~at)
  // En place : la pièce 2 est saisie là où passe l'accroche de la pièce 1, dans les positions dessinées.
  const matrix = (q) => { const e = S[q]; if (P.here && q === 'b') { const A = matrix('a'), i = index(S.a.id), j = index(e.id); return A && j >= 0 ? drawn(j).invert().multiply(drawn(i)).multiply(A) : null; } if (e.pick) return pickOf(e).matrix; const m = mech.state?.parts[index(e.id)]?.ports.find((p) => p.name === e.port)?.matrix; return m ? new THREE.Matrix4().fromArray(m) : null; };

  // ---------- Contrôles ----------
  const cell = () => el('span', { className: 'cell' }), cells = { a: { part: cell(), port: cell() }, b: { part: cell(), port: cell() } };
  const hint = el('div', { className: 'hint', id: 'joint-hint' });
  const fill = () => {
    for (const q of ['a', 'b']) {
      const e = S[q], c = cells[q], ports = e.id ? part(e.id).ports : [];
      c.part.replaceChildren(choice({ ...(e.id ? {} : { '': '—' }), ...Object.fromEntries(parts.map((p) => [p.id, p.name])) }, e.id ?? '', (v) => { Object.assign(e, { id: v, pick: null, port: part(v).ports[0] ?? null }); fill(); }),
        Object.assign(el('button', { className: 'pickside' + (side === q ? ' on' : ''), textContent: '◎', title: 'Cliquer l’accroche dans la vue' }), { onclick: () => aim(q) }));
      c.port.replaceChildren(choice({ ...(e.pick ? { [PICK]: e.pick.label } : e.port ? {} : { '': 'cliquez dans la vue' }), ...Object.fromEntries(ports.map((x) => [x, x])) }, e.pick ? PICK : e.port ?? '', (v) => { if (v !== PICK) Object.assign(e, { port: v || null, pick: null }); fill(); }));
    }
    hint.textContent = P.here && side === 'b' ? 'Cliquez la pièce 2, n’importe où : elle reste là où elle est dessinée.' : P.here && !side ? 'Les pièces restent là où elles sont dessinées ; la liaison passe par l’accroche de la pièce 1. 0 est cette position.' : aligned() ? (AXIAL.includes(P.kind) ? 'Les deux accroches ont déjà le même axe : la pièce 2 reste où elle est dessinée, son décalage le long de l’axe est repris (0 est cette position).' : 'Les deux accroches ont déjà le même axe : cochez « En place » pour garder les pièces où elles sont dessinées.') : between ? 'Entre deux faces : cliquez la seconde face de la même pièce.' : side ? `Cliquez dans la vue l’accroche de la pièce ${side === 'a' ? 1 : 2} : ${P.kind === 'ball' ? 'sphère (son centre), ' : ''}bord rond, face, sommet ou milieu d’arête.` : S.a.id && S.b.id && linked() && !old ? 'Ces pièces sont déjà reliées : leur position actuelle est reprise (sens, décalage, angle), la liaison ferme une boucle.' : touches() ? 'Les deux accroches se touchent déjà : la pièce 2 reste où elle est dessinée (« Retourner » pour la mettre face contre face).' : 'Vérifiez l’aperçu : « Retourner » si la pièce est à l’envers.';
    axis.hidden = !AXIAL.includes(P.kind) || !(S.a.pick?.edge || S.b.pick?.edge);
    preview();
  };
  // Pièce déjà choisie de l'autre côté : elle ne s'accroche plus.
  const taken = () => { const o = S[side === 'a' ? 'b' : 'a']; return o.pick || o.port ? index(o.id) : null; };
  const aim = (q) => { side = q; between = null; snap.start(onPick, taken()); fill(); };
  const onPick = (p) => {
    const nm = mech.state.parts[p.part].name, own = parts.find((x) => x.name === nm), other = S[side === 'a' ? 'b' : 'a'];
    if (!own) { a.notify(`« ${nm} » est ${whereMade(a.code(), nm)} : ajoutez la liaison dans le code.`, true); return; }
    if (other.id === own.id && (other.pick || other.port)) { a.notify('Une liaison relie deux pièces différentes : cliquez l’autre pièce.', true); return; }
    if (two.checked) {
      if (!between || between.part !== p.part) { between = p; fill(); return; }
      const A = between, z = new THREE.Vector3().setFromMatrixColumn(A.matrix, 2);
      if (Math.abs(z.dot(new THREE.Vector3().setFromMatrixColumn(p.matrix, 2))) < 0.9999) { a.notify('Entre deux faces : la seconde doit être parallèle à la première.', true); return; }
      const o = new THREE.Vector3().setFromMatrixPosition(A.matrix), h = new THREE.Vector3().setFromMatrixPosition(p.matrix).sub(o).dot(z) / 2;
      p = { ...A, r: null, code: `Geom.Frame.between (${A.code}) (${p.code})`, matrix: A.matrix.clone().setPosition(o.addScaledVector(z, h)), label: 'milieu de deux faces' }; between = null; two.checked = false;
    }
    Object.assign(S[side], { id: own.id, pick: p.matrix ? p : null, port: null });
    if (side === 'b' && !old && !P.here) P.flip = flip.checked = !p.ball; // face contre face ; deux sphères gardent leur sens
    side = side === 'a' && !(S.b.pick || S.b.port) ? 'b' : null; if (!side) { snap.pause(); asBuilt(); }
    if (side) snap.start(onPick, taken()); fill();
  };
  // Pièces libres dessinées sur le même axe (charnière imprimée en place, à un jeu près) : on le propose.
  const aligned = () => {
    if (old || P.here || side || !S.a.id || !S.b.id || linked()) return false; const A = matrix('a'), B = matrix('b'); if (!A || !B) return false;
    const wa = drawn(index(S.a.id)).multiply(A), wb = drawn(index(S.b.id)).multiply(B), z = new THREE.Vector3().setFromMatrixColumn(wa, 2), o = new THREE.Vector3().setFromMatrixPosition(wb).sub(new THREE.Vector3().setFromMatrixPosition(wa));
    return Math.abs(z.dot(new THREE.Vector3().setFromMatrixColumn(wb, 2))) > 0.9999 && o.lengthSq() > 1e-6 && o.cross(z).length() < 1e-3;
  };
  // Valeur écrite en expression dans le code (v est alors son texte) : le champ montre ce qu'elle vaut (shown), et la garde tant qu'on n'y touche pas.
  const field = (id, v = '', ph = '—', shown = null) => {
    const x = typeof v === 'string' && v !== '', i = el('input', { type: 'number', step: 'any', placeholder: x ? v : ph, id, className: x ? 'noenter fx' : 'noenter', value: x ? (shown == null ? '' : Math.round(shown * 1e4) / 1e4) : v ?? '', title: x ? `Dans le code : ${v}` : '' });
    if (x) Object.assign(i.dataset, { expr: v, shown: i.value }); return i;
  };
  const kept = (i) => i.dataset.expr != null && i.value === i.dataset.shown, filled = (i) => has(i) || kept(i), both = (p) => (typeof p === 'string' ? [p, p] : p ?? []);
  const read = (i) => (kept(i) ? i.dataset.expr : Number(i.value)), pair = (i, j, was) => (typeof was !== 'string' ? [read(i), read(j)] : kept(i) && kept(j) ? was : [Number(i.value), Number(j.value)]);
  const now = old?.name ? mech.state?.coords.find((c) => c.name === old.name) : null, [l0, l1] = both(old?.limits), [t0, t1] = both(old?.travel);
  const name = el('input', { value: old?.name ?? '', placeholder: 'automatique', className: 'noenter' });
  const lo = field('joint-lo', l0, '—', now?.lo), hi = field('joint-hi', l1, '—', now?.hi), init = field('joint-init', old?.init, '—', now?.init), pitch = field('joint-pitch', old?.pitch ?? threadPitch(code) ?? 1), from = field('joint-from', t0), upto = field('joint-upto', t1), tilt = field('joint-tilt', old?.tilt);
  const off = field('joint-offset', '', '0'), ang = field('joint-angle', '', '0'), flip = el('input', { type: 'checkbox', id: 'joint-flip' }), two = el('input', { type: 'checkbox', id: 'joint-between' }), here = el('input', { type: 'checkbox', id: 'joint-here', checked: P.here });
  off.oninput = () => { P.z = Number(off.value) || 0; preview(); }; ang.oninput = () => { P.deg = Number(ang.value) || 0; preview(); };
  flip.onchange = () => { P.flip = flip.checked; preview(); }; two.onchange = () => { between = null; if (!side) side = S.a.pick ? 'b' : 'a'; if (two.checked) snap.start(onPick, taken()); fill(); };
  for (const i of [init, from, upto]) i.oninput = () => preview();
  const unit = () => (P.kind === 'prismatic' ? 'mm' : '°'), moving = [row('Limites', lo, el('span', { className: 'unit', textContent: 'à' }), hi), row('Position initiale', init)], pas = row('Pas', pitch, el('span', { className: 'unit', textContent: 'mm/tour' }));
  const run = row('Course', from, el('span', { className: 'unit', textContent: 'à' }), upto, el('span', { className: 'unit', textContent: 'mm' })), lean = row('Débattement ±', tilt, el('span', { className: 'unit', textContent: '°' }));
  const seat = [row('Entre 2 faces', two), row('Retourner', flip), row('Décalage', off, el('span', { className: 'unit', textContent: 'mm' })), row('Angle', ang, el('span', { className: 'unit', textContent: '°' }))], portB = row('Port 2', cells.b.port);
  const axis = row('Axe', Object.assign(choice({ edge: 'le long de l’arête (charnière)', normal: 'normale à la face' }, 'edge', (v) => { P.along = v === 'edge'; P.flip = flip.checked = false; asBuilt(); fill(); }), { id: 'joint-axis' }));
  here.onchange = () => { P.here = here.checked; if (P.here) { off.value = ang.value = ''; P.z = P.deg = 0; P.flip = flip.checked = two.checked = false; between = null; } shape(); fill(); };
  const shape = () => { for (const r of [...seat, portB]) r.hidden = P.here; for (const r of moving) r.hidden = P.kind === 'fixed'; pas.hidden = P.kind !== 'screw'; run.hidden = !SLIDES.includes(P.kind); lean.hidden = P.kind !== 'ball'; };

  // ---------- Aperçu : le groupe qui n'est pas tenu par la pièce fixe vient en place ----------
  const linked = () => { const i = index(S.a.id), j = index(S.b.id); return i >= 0 && j >= 0 && mech.cluster(i).has(j); };
  // Pièces déjà reliées, donc en place (piston dans son alésage) : sens, décalage et angle repris de
  // leur position actuelle (Black Book ch. 7, As-Built Joint), pour que la boucle se ferme.
  // Pièces libres dessinées l'une contre l'autre, accroches confondues (couvercle posé sur sa boîte) :
  // de même, la pièce 2 reste où elle est dessinée, au lieu d'être retournée face contre face.
  function asBuilt() {
    const i = index(S.a.id), j = index(S.b.id), A = matrix('a'), B = matrix('b'); if (old || P.here || !A || !B) return;
    const rel = linked(), at = (k) => (rel ? mech.state.base[k].clone() : drawn(k)), wa = at(i).multiply(A), wb = at(j).multiply(B);
    if (!rel && !touching(wa, wb) && !(AXIAL.includes(P.kind) && coaxial(wa, wb))) return;
    const z = (M) => new THREE.Vector3().setFromMatrixColumn(M, 2), c = z(wa).dot(z(wb)); if (Math.abs(c) < 0.9999) return;
    P.flip = flip.checked = c < 0; const r = wa.invert().multiply(P.flip ? flipMatrix(wb) : wb).elements, round = (v, k) => Math.round(v * k) / k + 0;
    P.z = round(r[14], 1e4); P.deg = round((Math.atan2(r[1], r[0]) * 180) / Math.PI, 1e3); if (P.deg === -180) P.deg = 180;
    off.value = P.z || ''; ang.value = P.deg || '';
  }
  // Même axe (couvercle vissé sur son pot, axe dans son anneau) : une liaison qui tourne ou glisse sur
  // cet axe garde la pièce 2 où elle est dessinée ; son décalage le long de l'axe est repris.
  const coaxial = (wa, wb) => { const z = new THREE.Vector3().setFromMatrixColumn(wa, 2), o = new THREE.Vector3().setFromMatrixPosition(wb).sub(new THREE.Vector3().setFromMatrixPosition(wa)); return Math.abs(z.dot(new THREE.Vector3().setFromMatrixColumn(wb, 2))) > 0.9999 && o.cross(z).length() < 1e-3; };
  const touching = (wa, wb) => new THREE.Vector3().setFromMatrixPosition(wa).distanceTo(new THREE.Vector3().setFromMatrixPosition(wb)) < 1e-3;
  const touches = () => { if (old || P.here || side || !S.a.id || !S.b.id || linked()) return false; const A = matrix('a'), B = matrix('b'); return !!A && !!B && touching(drawn(index(S.a.id)).multiply(A), drawn(index(S.b.id)).multiply(B)); };
  const has = (i) => i.value.trim() !== '' && Number.isFinite(Number(i.value));
  function preview() {
    if (!mech.state) return;
    const i = index(S.a.id), j = index(S.b.id), A = i >= 0 && matrix('a'), B = j >= 0 && matrix('b'); let moved = null;
    if (A && B && i !== j && !linked()) {
      const B2 = P.flip ? flipMatrix(B) : B, q = has(init) && P.kind !== 'fixed' ? Number(init.value) : 0, turn = P.deg + (P.kind === 'prismatic' ? 0 : q), run = P.z + (P.kind === 'prismatic' ? q : P.kind === 'screw' ? (q / 360) * Number(pitch.value) : 0);
      // Translation de départ : la valeur de la course la plus proche de 0, comme dans Joint.
      const rest = SLIDES.includes(P.kind) && has(from) && has(upto) ? Math.max(Number(from.value), Math.min(Number(upto.value), 0)) : 0;
      const wa = mech.state.base[i].clone().multiply(A).multiply(new THREE.Matrix4().makeTranslation(P.kind === 'cylindrical' ? 0 : rest, P.kind === 'planar' ? rest : 0, run + (P.kind === 'cylindrical' ? rest : 0))).multiply(new THREE.Matrix4().makeRotationZ((turn * Math.PI) / 180)), wb = mech.state.base[j].clone().multiply(B2);
      const free = mech.grounded(j) ? i : j, D = free === j ? wa.multiply(wb.invert()) : wb.multiply(wa.invert());
      moved = new Map([...mech.cluster(free)].map((x) => [x, D]));
    }
    mech.shiftParts(moved); mech.group.updateMatrixWorld(true);
    const at = (q, x) => { const m = x >= 0 && matrix(q); return m ? { matrix: m, r: S[q].pick?.r, object: mech.state.meshes[x] } : null; };
    snap.mark([at('a', i), at('b', j)]);
    // Aperçu hors de la vue (on a zoomé sur la pièce qui vient de partir) : les deux pièces recadrées.
    if (moved && !vp.sees([new THREE.Vector3().setFromMatrixPosition(mech.state.meshes[i].matrixWorld.clone().multiply(A))])) vp.fit([mech.state.meshes[i], mech.state.meshes[j]]);
  }

  d.open(old ? 'MODIFIER LA LIAISON' : 'LIAISON', [
    row('Type', choice(KINDS, P.kind, (v) => { P.kind = v; asBuilt(); shape(); fill(); })),
    row('Pièce 1', cells.a.part), row('Port 1', cells.a.port), row('Pièce 2', cells.b.part), portB, axis, row('En place', here), ...seat,
    pas, ...moving, run, lean, row('Nom', name), hint,
  ], {
    key: 'joint',
    ok: () => {
      const bad = (t) => { a.notify(`Liaison : ${t}`, true); return false; };
      if (!S.a.id || !S.b.id || !(S.a.pick || S.a.port) || !(P.here || S.b.pick || S.b.port)) return bad('choisissez une accroche sur chaque pièce.');
      if (S.a.id === S.b.id) return bad('deux pièces différentes.');
      const mv = P.kind !== 'fixed';
      if (mv && filled(lo) !== filled(hi)) return bad('donnez les deux limites, ou aucune.');
      if (mv && has(lo) && has(hi) && !(Number(lo.value) < Number(hi.value))) return bad(`limite basse < limite haute (${unit()}).`);
      if (mv && has(lo) && (() => { const q = has(init) ? Number(init.value) : 0; return !old && has(init) && (q < Number(lo.value) || q > Number(hi.value)); })()) return bad('la position initiale sort des limites.');
      const slides = SLIDES.includes(P.kind);
      if (slides && (filled(from) !== filled(upto) || (has(from) && has(upto) && !(Number(from.value) < Number(upto.value))))) return bad('course : deux valeurs croissantes en mm, ou aucune.');
      if (P.kind === 'ball' && has(tilt) && !(Number(tilt.value) > 0)) return bad('débattement : un angle positif, ou rien.');
      if (P.kind === 'screw' && !(kept(pitch) || (has(pitch) && Number(pitch.value) !== 0))) return bad('donnez le pas de la vis.');
      let c = a.code(); const taken = assemblyCall(c).jointItems.map((it) => parseJoint(it.text)?.name).filter((x) => x && x !== old?.name);
      const own = mech.state && index(S.b.id) >= 0 && mech.grounded(index(S.b.id)) && index(S.a.id) >= 0 && !mech.grounded(index(S.a.id)) ? S.a : S.b;
      let nm = name.value.trim(); if (!nm) { const b = `${STEM[P.kind]}_${part(own.id).name}`; nm = b; for (let n = 2; taken.includes(nm); n++) nm = `${b}_${n}`; }
      if (taken.includes(nm)) return bad(`le nom « ${nm} » est déjà pris.`);
      // Ports : un port nommé inchangé est repris ; sinon l'accroche devient un port de la pièce.
      const port = (e, mod) => {
        const defs = partDefs(c), o = original(defs, defs.find((x) => x.id === e.id)), base = (e.pick && pickOf(e).code) ?? o?.ports.find((p) => p.name === e.port)?.expr, expr = base && mod(base);
        if (!e.pick && (base ? expr === base : mod('') === '')) return e.port;
        if (!base) return null; // port calculé par le code : pas de place où écrire son décalage
        const r = portFor(c, e.id, expr, identFor('', nm)); if (!r) return null;
        if (r.change) c = applyChanges(c, [r.change]); return r.name;
      };
      const sh = [['z', P.z], ['deg', P.deg]].filter(([, v]) => v).map(([x, v]) => ` ~${x}:${num(v)}`).join('');
      const pa = port(S.a, (x) => (sh ? `${x} |> Geom.Frame.shift${sh}` : x)), pb = P.here ? null : port(S.b, (x) => (P.flip ? flipCode(x) : x));
      if (!pa || !(pb || P.here)) { const e = pa ? S.b : S.a, nm = part(e.id).name; return bad(`« ${nm} » est ${whereMade(a.code(), nm)}, qui fixe ses ports : ajoutez-y le port, ou choisissez-en un dans la liste, sans décalage.`); };
      const made = { kind: P.kind, name: nm, pitch: P.kind === 'screw' ? read(pitch) : null, limits: mv && filled(lo) ? pair(lo, hi, old?.limits) : null, travel: slides && filled(from) ? pair(from, upto, old?.travel) : null, tilt: P.kind === 'ball' && filled(tilt) ? read(tilt) : null, init: mv && filled(init) ? read(init) : null, a: S.a.id, pa, b: S.b.id, pb, here: P.here }, call = assemblyCall(c), text = old ? editJoint(call.jointItems[k].text, made) : jointCode(made);
      a.write(applyChanges(c, old ? [{ from: call.jointItems[k].from, to: call.jointItems[k].to, insert: text }, ...(old.name ? relink(c, follow(old, made)) : [])] : addJoints(c, [text])));
    },
  });
  const vp = d.ctx.viewport; // la vue se recentre à côté du dialogue
  let refit = false;
  d.ctx.onCloseExtra = () => { snap.stop(); mech.shiftParts(null); vp.setInset(0); if (refit) mech.fit(); };
  vp.setInset(d.box.offsetWidth + 24); if (mech.state && !vp.sees(mech.state.meshes)) { mech.fit(); refit = true; }
  snap.whole = () => P.here && side === 'b';
  shape(); if (side && !legacy) snap.start(onPick); else side = null; fill();
}

// Lien de mouvement (Black Book ch. 7, Motion Link) : q(menée) = rapport × q(menante),
// écrit dans ~couplings de l'assemblage. coords : coordonnées du mécanisme (noms).
export function linkDialog(a, coords) {
  const d = a.dialogs;
  if (coords.length < 2) { a.notify('Il faut deux liaisons mobiles pour un lien de mouvement.', true); return; }
  const names = Object.fromEntries(coords.map((c) => [c.name, c.name]));
  const P = { driver: coords[0].name, driven: coords[1].name, ratio: -1 };
  const ratio = el('input', { type: 'number', step: 'any', value: '-1', className: 'noenter' });
  ratio.oninput = () => { P.ratio = Number(ratio.value); };
  d.open('LIEN DE MOUVEMENT', [
    row('Menante', choice(names, P.driver, (v) => { P.driver = v; })),
    row('Menée', choice(names, P.driven, (v) => { P.driven = v; })),
    row('Rapport', ratio),
    el('div', { className: 'hint', textContent: 'Engrenages : −z1/z2 ; même sens : positif.' }),
  ], {
    key: 'link',
    ok: () => {
      if (P.driver === P.driven || ratio.value === '' || !Number.isFinite(P.ratio)) { a.notify('Lien : deux liaisons différentes et un rapport numérique.', true); return false; }
      let r = String(P.ratio); if (!/[.e]/.test(r)) r += '.';
      const rec = `{ driver = ${JSON.stringify(P.driver)}; driven = ${JSON.stringify(P.driven)}; ratio = ${P.ratio < 0 ? `(${r})` : r} }`;
      const code = a.code(), c = assemblyCall(code); if (!c) { a.notify('Pas d’assemblage dans le code.', true); return false; }
      const g = c.couplings, inner = g && code.slice(g.from + 1, g.to - 1).trimEnd();
      a.write(applyChanges(code, [g ? { from: g.from, to: g.to, insert: `[${inner.trim() ? `${inner}; ` : ' '}${rec} ]` } : { from: c.head, to: c.head, insert: ` ~couplings:[ ${rec} ]` }]));
    },
  });
}
