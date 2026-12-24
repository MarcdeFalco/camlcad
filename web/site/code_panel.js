// Panneau de code : replié tant qu'on n'a rien écrit (la pièce a toute la place), puis comme on l'a
// laissé. Replié, son bouton dit que la pièce est aussi un programme, et qu'il s'écrit à chaque geste.
const KEY = 'camlcad-code';
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } }; // stockage refusé : défaut

export function codePanel({ code }) {
  const ws = document.getElementById('workspace'), button = document.getElementById('toggle-code');
  const count = Object.assign(document.createElement('span'), { id: 'code-lines' }); button.append(count);
  const shown = () => !ws.classList.contains('nocode');
  // Lignes écrites, dites seulement s'il y a une pièce et que le panneau est replié.
  const update = () => {
    const text = code(), n = !shown() && /let%(feat|sketch|param)/.test(text) ? text.split('\n').filter((l) => l.trim()).length : 0;
    count.textContent = n ? ` · ${n} lignes` : '';
    button.title = shown() ? 'Masquer le code (Ctrl+E)' : 'Votre pièce est aussi un programme OCaml : le voir et le modifier (Ctrl+E)';
  };
  const show = (on) => { ws.classList.toggle('nocode', !on); button.classList.toggle('on', on); update(); };
  const toggle = () => { show(!shown()); try { localStorage.setItem(KEY, shown() ? 'ouvert' : 'replié'); } catch { /* choix non gardé */ } };
  button.onclick = toggle;
  return {
    show, toggle, update,
    // empty : l'éditeur s'ouvre sur un document vide. Fenêtre étroite : replié, sans changer le choix gardé.
    start(empty) { show(innerWidth >= 1100 && (saved() ? saved() === 'ouvert' : !empty)); },
  };
}
