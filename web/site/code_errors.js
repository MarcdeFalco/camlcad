// Erreur du code : message, conseil, et soulignement dans l'éditeur.
import { setDiagnostics } from '@codemirror/lint';
import { missingFile } from './imports.js';
import { clearKept, notify } from './timeline.js';
import { explain } from './api.js';

// m : réponse du worker (m.error : { message, line, col, end_line, end_col } ou rien).
export function initErrors({ view, dialogs, worker, evalCode }) {
  return (m) => {
    const diags = [];
    if (!m.error) clearKept();
    else {
      const help = explain(m.error, view.state.doc), text = m.error.message.trim().split('\n').slice(-3).join('\n');
      notify(missingFile(dialogs, worker, m.error.message, evalCode) ?? text + (help ? `\n→ ${help}` : ''), true, true);
      if (m.error.line > 0) {
        const l0 = view.state.doc.line(Math.min(m.error.line, view.state.doc.lines));
        const from = Math.min(l0.from + m.error.col, l0.to);
        let to = from + 1;
        if (m.error.end_line > 0) {
          const l1 = view.state.doc.line(Math.min(m.error.end_line, view.state.doc.lines));
          to = Math.max(from + 1, Math.min(l1.from + m.error.end_col, view.state.doc.length));
        }
        diags.push({ from, to, severity: 'error', message: m.error.message.trim() + (help ? `\n→ ${help}` : '') });
      }
    }
    view.dispatch(setDiagnostics(view.state, diags));
  };
}
