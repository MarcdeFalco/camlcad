#!/bin/sh
# Archive de la skill camlcad, à installer dans claude.ai (Paramètres > Capacités > Skills).
# Usage : scripts/skill-zip.sh FICHIER.zip
set -eu
[ $# -eq 1 ] || { sed -n '2,3s/^# //p' "$0"; exit 2; }
ROOT=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp -RL "$ROOT/skills/camlcad" "$TMP/camlcad"   # -L : les exemples liés deviennent des fichiers
rm "$TMP/camlcad/examples/dune"
(cd "$TMP" && zip -qrX camlcad.zip camlcad)
mv "$TMP/camlcad.zip" "$1"
