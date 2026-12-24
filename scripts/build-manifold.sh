#!/bin/sh
# Compile Manifold (même version que manifold-3d côté JS) en bibliothèques
# statiques, avec la liaison C, dans $PREFIX (défaut : _manifold/ à la racine).
# Prérequis : cmake, un compilateur C++17, git. Clipper2 est téléchargé par cmake.
set -eu
VERSION=${MANIFOLD_VERSION:-v3.5.5}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PREFIX=${PREFIX:-$ROOT/_manifold}
SRC=$PREFIX/src
if [ -f "$PREFIX/lib/libmanifoldc.a" ]; then
  # Une installation d'avant une montée de version est refaite.
  if [ "$(cat "$PREFIX/version" 2>/dev/null)" = "$VERSION" ]; then echo "Manifold $VERSION déjà installé dans $PREFIX"; exit 0; fi
  rm -rf "$PREFIX/lib" "$PREFIX/include" "$PREFIX/src"
fi
mkdir -p "$PREFIX"
[ -d "$SRC" ] || git clone -q --depth 1 --branch "$VERSION" https://github.com/elalish/manifold.git "$SRC"
# GCC 13 signale à tort un débordement (stringop-overflow) dans quickhull.cpp, que -Werror rend fatal.
# clang ne connaît pas cet avertissement et refuserait l'option.
if ! c++ --version | grep -q clang; then CXXFLAGS="${CXXFLAGS:-} -Wno-error=stringop-overflow"; export CXXFLAGS; fi
cmake -S "$SRC" -B "$SRC/build" \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$PREFIX" -DCMAKE_POSITION_INDEPENDENT_CODE=ON \
  -DBUILD_SHARED_LIBS=OFF -DMANIFOLD_CBIND=ON -DMANIFOLD_PAR=OFF -DMANIFOLD_TEST=OFF \
  -DMANIFOLD_PYBIND=OFF -DMANIFOLD_JSBIND=OFF -DMANIFOLD_EXPORT=OFF -DMANIFOLD_CROSS_SECTION=ON
cmake --build "$SRC/build" -j 4
cmake --install "$SRC/build"
cp "$SRC/build/_deps/clipper2-build/libClipper2.a" "$PREFIX/lib/"
echo "$VERSION" > "$PREFIX/version"
echo "Manifold $VERSION installé dans $PREFIX"
