// Incrustation d'une autre couleur : une étape (texte, contour SVG extrudé…) est creusée dans la pièce et
// devient une pièce à part, encastrée au même endroit : elle suit la pièce, et l'export 3MF lui donne son filament.
// Une commande s'en sert par l'opération « inlay » : d.ctx.insert(étapes, étape, 'inlay', n, { name, color: colorCode('#c81e1e') }),
// où l'étape est le solide à incruster, à fleur de la face. inlayRow : le champ « Couleur » du dialogue.
import { el } from './timeline.js';
import { row } from './dialogs.js';
import { identFor } from './components.js';
import { partDefs, addParts, addJoints, applyChanges, portFor, jointCode } from './assembly_code.js';

export const INLAY = { inlay: 'Incrustation (couleur)' }; // à ajouter aux opérations d'un dialogue
export const colorCode = (hex) => { const c = parseInt(hex.slice(1), 16); return `(${c >> 16}, ${(c >> 8) & 255}, ${c & 255})`; };
export const inlayRow = (value, onchange) => row('Couleur', el('input', { type: 'color', className: 'inlay-color', value, oninput: (e) => onchange(e.target.value) }));

// Réécriture d'un assemblage [code] : [steps] (les étapes qui font [feat]) et le creux [rest] vont devant la
// pièce [host] (identifiant), dont [prev] était le solide. La pièce incrustée est [feat] coupée à [prev] : plus
// profonde que la pièce, elle la traverse à fleur des deux côtés, sans dépasser dessous. → { code, name, host }
export function inlayCode(code, { steps, feat, prev, rest, host: id, name: wanted, color }) {
  const defs = partDefs(code), host = defs.find((d) => d.id === id), names = new Set(defs.map((d) => d.name));
  let name = wanted; for (let k = 2; names.has(name); k++) name = `${wanted} ${k}`;
  const mine = identFor(code + steps, name);
  let c = applyChanges(code, [{ from: host.start, to: host.start, insert: `${steps}${host.indent}let%feat ${rest} = Shape.(${prev} - ${feat}) in\n` }, { from: host.value.from, to: host.value.to, insert: rest }]);
  c = applyChanges(c, addParts(c, [{ id: mine, def: `Part.make ~color:${color} ~ports:[ ("repere", Geom.Frame.world) ] ${JSON.stringify(name)} Shape.(${feat} * ${prev})` }]));
  const p = portFor(c, id, 'Geom.Frame.world', 'repere'); if (p.change) c = applyChanges(c, [p.change]);
  c = applyChanges(c, addJoints(c, [jointCode({ kind: 'fixed', name: `incrustation_${mine}`, a: id, pa: p.name, b: mine, pb: 'repere' })]));
  return { code: c, name, host };
}
