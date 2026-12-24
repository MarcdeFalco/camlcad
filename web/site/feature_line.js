// Ligne de l'étape choisie, surlignée dans le code.
import { EditorView } from 'codemirror';
import { StateEffect, StateField } from '@codemirror/state';
import { Decoration } from '@codemirror/view';

export const setFeatLine = StateEffect.define(); // valeur : n° de ligne, ou null
export const featLine = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) if (e.is(setFeatLine)) {
      deco = e.value == null ? Decoration.none
        : Decoration.set([Decoration.line({ class: 'cm-feat-line' }).range(tr.state.doc.line(e.value).from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});
