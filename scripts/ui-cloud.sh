#!/bin/sh
# Scénarios d'interface là où les CDN sont bloqués et js_of_ocaml trop vieux (cloud) : le worker
# OCaml compilé vient de la CI (release « sites-ci » : un site pour main et un par PR), le reste
# du site est celui de la copie de travail ; three, manifold-3d et CodeMirror viennent de npm
# (servis par test_ui/fixtures.js).
#
#   scripts/ui-cloud.sh [OPTIONS] [DOSSIER] [--test [SCÉNARIOS…]]
#
#   --pr N       worker de la PR N (par défaut : main) ; nécessaire si la PR modifie l'OCaml
#   --attendre   patiente jusqu'à ce que la CI ait construit le dernier commit (15 min au plus)
#   --tel-quel   tout le site construit, sans les fichiers web/site de la copie de travail
#   DOSSIER      où tout préparer (par défaut : _ui-cloud/)
#   --test       lance les scénarios nommés (tous sans nom) ; sinon la commande est affichée
#
#   scripts/ui-cloud.sh --test vue.spec.js                     # web/site local, worker de main
#   scripts/ui-cloud.sh --pr 72 --attendre --test vue.spec.js  # après une poussée sur la PR 72
# Le site est recopié à chaque appel : relancer après une édition de web/site.
set -eu
usage() { sed -n '2,/^set -eu/{/^#/s/^# \{0,1\}//p;}' "$0" >&2; exit 2; }
ROOT=$(cd "$(dirname "$0")/.." && pwd)
RELEASE=https://github.com/MarcdeFalco/camlcad/releases/download/sites-ci
OUT=$ROOT/_ui-cloud name=main ref=refs/heads/main wait=0 asis=0 run=0
while [ $# -gt 0 ]; do
  case $1 in
    --pr) case ${2:-} in ''|*[!0-9]*) usage ;; esac; name=pr-$2 ref=refs/pull/$2/head; shift ;;
    --attendre) wait=1 ;;
    --tel-quel) asis=1 ;;
    --test) run=1; shift; break ;;
    -*) usage ;;
    *) OUT=$1 ;;
  esac
  shift
done
mkdir -p "$OUT/cdn"; OUT=$(cd "$OUT" && pwd)

# Site construit par la CI, retéléchargé si le dernier commit a changé.
CI=$OUT/ci-$name
head=$(git -C "$ROOT" ls-remote origin "$ref" | cut -f1)
[ -n "$head" ] || { echo "$ref introuvable sur origin" >&2; exit 1; }
tries=0
while [ "$(cat "$CI/VERSION" 2>/dev/null)" != "$head" ]; do
  if curl -fsSL -o "$CI.tar.gz" "$RELEASE/site-$name.tar.gz" 2>/dev/null; then
    rm -rf "$CI" && mkdir "$CI" && tar -xzf "$CI.tar.gz" -C "$CI"; rm "$CI.tar.gz"
    [ "$(cat "$CI/VERSION")" != "$head" ] || break
  fi
  if [ $wait = 0 ]; then
    [ -f "$CI/VERSION" ] || { echo "Pas encore de site pour $name : relancer avec --attendre" >&2; exit 1; }
    echo "Attention : worker du commit $(cat "$CI/VERSION"), $name en est à $head (--attendre pour patienter)" >&2; break
  fi
  tries=$((tries + 1))
  [ $tries -le 45 ] || { echo "Pas de site pour $head après 15 min : voir le job « site » de la CI" >&2; exit 1; }
  sleep 20
done

rm -rf "$OUT/site" && cp -R "$CI" "$OUT/site"
if [ $asis = 0 ]; then
  cp "$ROOT"/web/site/*.js "$ROOT"/web/site/*.html "$ROOT"/web/site/*.css "$OUT/site/"
  cp "$ROOT"/examples/*.ml "$OUT/site/examples/"
fi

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

export CAMLCAD_SITE="$OUT/site" CAMLCAD_CDN="$OUT/cdn"
if [ -z "${CAMLCAD_CHROMIUM:-}" ] && [ -x /opt/pw-browsers/chromium ]; then export CAMLCAD_CHROMIUM=/opt/pw-browsers/chromium; fi
if [ $run = 0 ]; then
  echo "cd test_ui && ${CAMLCAD_CHROMIUM:+CAMLCAD_CHROMIUM=$CAMLCAD_CHROMIUM }CAMLCAD_SITE=$CAMLCAD_SITE CAMLCAD_CDN=$CAMLCAD_CDN npx playwright test --trace off"
  exit 0
fi
cd "$ROOT/test_ui"
[ -d node_modules ] || npm ci
exec npx playwright test --trace off "$@"
