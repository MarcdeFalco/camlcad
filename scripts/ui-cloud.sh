#!/bin/sh
# Prépare les scénarios d'interface là où les CDN sont bloqués et js_of_ocaml trop vieux (cloud) :
# le worker OCaml compilé vient du site publié (branche main), le reste du site est celui de la
# copie de travail ; three, manifold-3d et CodeMirror viennent de npm (servis par test_ui/fixtures.js).
# Une modification de l'OCaml n'est donc visible qu'après fusion : la vérifier en natif et par la CI.
#   scripts/ui-cloud.sh [dossier]    puis suivre la commande affichée (site relu : relancer après une édition)
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=${1:-$ROOT/_ui-cloud}
mkdir -p "$OUT/site" "$OUT/cdn"
cp -R "$ROOT/web/site/." "$OUT/site/"
cp "$ROOT"/examples/*.ml "$OUT/site/examples/"
[ -f "$OUT/toplevel.js" ] && [ -z "${REFRESH:-}" ] || curl -fsS https://marcdefalco.github.io/camlcad/toplevel.js -o "$OUT/toplevel.js"
cp "$OUT/toplevel.js" "$OUT/site/"
if [ ! -f "$OUT/cdn/cm/codemirror.js" ]; then
  cd "$OUT/cdn"
  [ -f package.json ] || echo '{"private":true}' > package.json
  npm install --silent --no-audit --no-fund three@0.170.0 manifold-3d@3.2.1 codemirror@6.0.1 @codemirror/commands \
    @codemirror/language @codemirror/legacy-modes @codemirror/lint @codemirror/state @codemirror/view esbuild
  mkdir -p entries
  echo "export * from 'codemirror';" > entries/codemirror.js
  for m in commands language lint state view; do echo "export * from '@codemirror/$m';" > entries/$m.js; done
  echo "export * from '@codemirror/legacy-modes/mode/mllike';" > entries/mllike.js
  npx esbuild entries/*.js --bundle --format=esm --splitting --outdir=cm --log-level=warning
fi
echo "cd test_ui && CAMLCAD_SITE=$OUT/site CAMLCAD_CDN=$OUT/cdn npx playwright test"
