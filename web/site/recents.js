// Documents récents : un document remplacé (Nouveau, exemple, fichier ouvert) reste dans le
// navigateur s'il a changé depuis son ouverture, pour ne rien perdre après un rechargement ;
// le menu « Exemples… » les propose en tête. Les plus récents d'abord, huit au plus.
const KEY = 'camlcad.recents', MAX = 8;

export function recents() {
  try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}
export function remember(name, code) {
  const l = recents().filter((r) => r.code !== code);
  l.unshift({ name, code, t: Date.now() });
  try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX))); } catch { /* stockage plein ou interdit */ }
}
// Libellé : nom et heure (ou date) du remplacement.
export function label(r) {
  const d = new Date(r.t), today = new Date().toDateString() === d.toDateString();
  return `${r.name} · ${today ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('fr-FR')}`;
}
