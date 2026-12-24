#!/bin/sh
# Prépare dans DOSSIER les modules que l'éditeur charge des CDN (three, manifold-3d, CodeMirror),
# pris sur npm ; test_ui/fixtures.js les sert quand CAMLCAD_CDN=DOSSIER. Utilisé par la CI et par
# scripts/ui-cloud.sh : les scénarios ne dépendent plus du réseau. Versions figées ici ; three,
# manifold-3d et codemirror suivent web/site/index.html et worker.js.
#   scripts/cdn-local.sh DOSSIER
set -eu
[ $# = 1 ] || { sed -n '2,6s/^# \{0,1\}//p' "$0" >&2; exit 2; }
# Dossier préparé par une autre version de ce script : refait.
me=$(cksum < "$0")
[ "$(cat "$1/VERSION" 2>/dev/null)" != "$me" ] || exit 0
mkdir -p "$1" && cd "$1"
rm -rf node_modules entries cm package.json package-lock.json
echo '{"private":true}' > package.json
npm install --silent --no-audit --no-fund three@0.170.0 manifold-3d@3.2.1 codemirror@6.0.1 \
  @codemirror/commands@6.11.2 @codemirror/language@6.13.1 @codemirror/legacy-modes@6.5.5 \
  @codemirror/lint@6.9.8 @codemirror/state@6.7.6 @codemirror/view@6.44.5 esbuild@0.28.2
mkdir -p entries
echo "export * from 'codemirror';" > entries/codemirror.js
for m in commands language lint state view; do echo "export * from '@codemirror/$m';" > entries/$m.js; done
echo "export * from '@codemirror/legacy-modes/mode/mllike';" > entries/mllike.js
npx esbuild entries/*.js --bundle --format=esm --splitting --outdir=cm --log-level=warning
echo "$me" > VERSION
