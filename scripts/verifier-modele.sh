#!/bin/sh
# Vérifie des fichiers de modèle camlcad (.ml, tels qu'on les ouvre dans l'éditeur) avec le
# noyau natif : compilation avec le ppx, solides fermés, pièces sur le plateau, mécanisme
# sans contact sur sa course, chaque paramètre à ses deux bornes.
# Usage : scripts/verifier-modele.sh FICHIER.ml…   (Manifold : scripts/build-manifold.sh)
set -u
[ $# -gt 0 ] || { sed -n '2,5s/^# //p' "$0"; exit 2; }
ROOT=$(cd "$(dirname "$0")/.." && pwd)
DIR=$ROOT/essais
rm -rf "$DIR"; mkdir -p "$DIR"
names=
for f in "$@"; do
  n=$(basename "$f" .ml | tr -c 'A-Za-z0-9_\n' '_'); n=modele_$n
  cp "$f" "$DIR/$n.ml"
  # L'éditeur lit le type de [model] ; ici, son annotation.
  if grep -q 'Assembly\.t *\(Cad\.\)\{0,1\}Doc\.t' "$f"; then genre=Mecanisme; else genre=Piece; fi
  m=$(printf %s "$n" | cut -c1 | tr a-z A-Z)$(printf %s "$n" | cut -c2-)
  echo "let () = exit (if Cad_check.report \"$(basename "$f" .ml)\" (Cad_check.$genre $m.model) then 0 else 1)" > "$DIR/lancer_$n.ml"
  # Avertissements de compilation ignorés, comme dans l'éditeur.
  echo "(executable (name lancer_$n) (modules lancer_$n $n) (flags (:standard -w -a)) (libraries geom cad cad_parts cad_mech cad_export cad_check) (preprocess (pps ppx_cad)))" >> "$DIR/dune"
  names="$names $n"
done
status=0
cd "$ROOT" || exit 2
for n in $names; do
  if dune build "./essais/lancer_$n.exe" 2> "$DIR/$n.log"; then
    # Les polices du site, que l'éditeur connaît par leur nom, sont lues dans le dossier courant.
    (cd web/site/fonts && "$ROOT/_build/default/essais/lancer_$n.exe") || status=1
  else echo "== ${n#modele_}"; head -40 "$DIR/$n.log"; echo "${n#modele_} : NE COMPILE PAS"; status=1; fi
done
exit $status
