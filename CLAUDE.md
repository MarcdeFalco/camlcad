# camlcad — consignes pour les agents

CAO paramétrique fonctionnelle en OCaml, orientée impression 3D et mécanismes.
Note de conception : https://claude.ai/artifact/AQf6M5uPjzioQJFNUBBSK5

## Commandes
- `dune build @check 2>&1 | head -50` : typage rapide (toujours filtrer la sortie).
- `dune test` : tests d'expectation (ppx_expect) et propriétés (QCheck).
- `npm ci --prefix test_js && dune build @test_js/runtest-js` : lois du noyau manifold-3d et worker web sous Node.
- `scripts/build-manifold.sh` puis `dune build @test_native/runtest-native` : noyau natif, mêmes `.expected` que `test_js/`.
- `dune exec cad -- PIÈCE [-D nom=valeur] [--stl F] [--3mf F [--a-plat]] [--json]` : CLI natif.
- `dune build --profile release @web/site` : site statique de l'éditeur dans `_build/default/web/site`.
- `cd test_ui && npx playwright test` : scénarios d'interface sur le vrai site (souris, clavier, captures dans `test_ui/shots/`) ; voir `test_ui/README.md`. Toute évolution de l'UI se vérifie par un scénario.
- `dune promote` : uniquement si la nouvelle sortie est *voulue* ; le dire dans la PR.

## Règles
- **Contrat d'abord.** Un `.mli` se pense avant l'implémentation et se justifie dans la PR.
- Code compatible OCaml 4.14 et 5.x (pas d'effets tant que la décision n'est pas prise).
- Géométrie pure (`Shape`, `Profile`) ; seul `Doc` porte des effets. Pas d'exception hors `Doc.fail`,
  sauf `Invalid_argument` documentée dans le `.mli`.
- Unités : mm et degrés partout.
- Modules < 400 lignes ; lire les `.mli` avant les `.ml`.
- Ne jamais désactiver, sauter ou affaiblir un test pour obtenir du vert. Un test faux se corrige
  dans une PR qui le dit.
- Prototype : l'agent fusionne lui-même ses PR quand la CI est verte (accord de Marc, 22/11/2026).

## Structure
- `src/geom` (`Geom`) : V2, V3, Frame, Plane, Axis, Bbox.
- `src/core` (`Cad`) : Loc, Mesh, Kernel (signature), Profile, Shape, Eval, Doc.
- `src/export` (`Cad_export`) : Stl (export, relecture, `of_file` des STL importés), Threemf.
- `test/` : contrats exécutables ; `Fake_kernel` sert à tester `Eval` sans noyau réel.
- `src/kernel_manifold_native` : Manifold v3.2.1 (même version que le JS) par sa C API, stubs maison ; sans `_manifold/` la bibliothèque compile mais `available () = false`.
- `test/suites` (`Kernel_suites`) : lois, géométrie des exemples, mécanismes, en foncteurs sur le noyau.
- `src/kernel_manifold_js` : noyau manifold-3d (WASM) via js_of_ocaml ; `test_js/` : lois du noyau + géométrie des exemples.
- `src/core/sketch`, `nlsolve` : esquisses contraintes (monade, poignées typées), Gauss-Newton à pas de norme minimale.
- `src/core/face` : faces planes d'un solide calculées sur l'arbre ; `Face.frame feature k` = plan d'esquisse sur une face, qui suit les paramètres (l'éditeur l'écrit pour une esquisse sur une face).
- `src/core/sketch_desc` : esquisse décrite par l'éditeur (indices, contraintes nommées) → résolution et code `let%sketch`.
- `src/core/loft` : lissage et balayage (contours → maillage fermé), passé au noyau par `of_mesh` ; `loft_smooth` : flancs lisses par plusieurs profils ; `hollow` : vide intérieur d'une coque (faces planes ouvertes).
- `src/core/journal_json` : arbre de features en JSON (format dans le `.mli`).
- `src/core/source_edit` : réécritures du source depuis la frise (cotes, → paramètre, `[@@suppress]`, renommer, supprimer), lexicales.
- `src/parts` (`Cad_parts`) : pièces paramétriques réutilisables (`Gear` : développante ; `Thread` : filetages ISO ; `Text` : police à traits ; `Gearing` : couronne, crémaillère, chevrons, mise en phase ; `Worm` : vis sans fin et roue ; `Pivot` : axe clipsé, pointes captives).
- `src/mech` (`Cad_mech`) : `Part` (solide + ports), `Joint` (encastrement, pivot, glissière), `Assembly` (arbre + boucles + couplages résolus par `Nlsolve`, balayage, interférences).
- `ppx/` (`ppx_cad`) : `let%feat`, `let%param`, `let%sketch` ; positions au format `__POS__` (voir `Loc`).
- `examples/` (`Cad_examples`) : pièces de référence (support, engrenage, charnière, patte esquissée, bielle-manivelle), `all` ; `mechanisms` : bibliothèque de mécanismes imprimables, vérifiée par `test/suites/library_geom.ml` (solides fermés, course sans contact, variantes). Un exemple ajouté va aussi dans `web/site/documents.js` et `web/site/examples/dune`.
- `bin/cad` : CLI natif (résumé, export STL/3MF, mécanismes à la pose de repos).
- `bin/cad_tree` : `dune exec cad-tree -- PIÈCE -D nom=valeur` → JSON.
- `web/` : éditeur web (toplevel OCaml + ppx dans un worker, three.js, CodeMirror), voir `web/README.md`.
<<<<<<< Updated upstream
- `web/site/` : `main.js` (worker, code, commandes), `viewport.js` (vue, cube de vue), `timeline.js` (frise, navigateur, menu), `dialogs.js` (dialogues de commande), `dialogs_features.js` (perçage, réseau, symétrie, combiner, déplacer, échelle), `dialogs_paths.js` (nervure, tuyau, lissage et balayage depuis l'esquisse), `rib_plane.js` (nervure dans le plan, jusqu'à la pièce), `dialogs_text.js` (texte), `dialogs_paths.js` (nervure, tuyau), `sketch.js` (éditeur d'esquisse), `sketch_marks.js` (cotes, symboles, élastique), `sketch_tools.js` (outils à deux clics), `sketch_arcs.js` (arcs, oblong, congé), `sketch_tangent.js` (arc tangent), `sketch_box.js` (sélection par fenêtre), `sketch_angle.js` (angle dessiné entre demi-droites), `sketch_copy.js` (symétrie, réseau d'esquisse), `sketch_trim.js` (ajuster, prolonger, couper, construction), `sketch_history.js` (annuler / rétablir en esquisse), `sketch_input.js` (cotes tapées au tracé), `sketch_faces.js` (régions du dessin : courbes coupées aux intersections, faces), `sketch_snap.js` (accroches : origine, milieux, intersections, sommets), `sketch_overlay.js` (esquisses terminées visibles dans la vue), `sketch_parse.js` (relire une esquisse pour la modifier), `planes.js` (plans d'origine, faces planes), `dialogs_loft.js`, `loft_preview.js` (lissage à plusieurs profils, aperçus), `dialogs_shell.js` (coque), `dialogs_planes.js` (plans décalé, à un angle), `sketch_read.js` (contours d'une esquisse du code), `sketch_cycles.js` (contours fermés), `sketch_curves.js` (cercles, ellipses et leurs arcs : intersections, tangentes), `code_edit.js` (insertions dans le code), `bodies.js` (corps au retour arrière), `inspect.js` (mesurer, coupe, propriétés), `print.js` (impression 3D : orientation, surplombs ; dialogue de mise en plan), `print_layers.js` (aperçu des couches), `print_fusion.js` (corps que la hauteur de couche souderait), `drawing.js` (mise en plan SVG), `face_commands.js` (commandes sur une face cliquée), `imports.js` (STL insérés), `appearance.js` (apparence), `thickness.js` (analyse d'épaisseur), `toolbar.js` (menus ▾), `marking.js` (menu du clic droit), `gizmo.js` (flèche de distance), `files.js` (ouvrir, enregistrer, reprise), `documents.js` (document vide au départ, Nouveau, Exemples, carte de départ), `params.js` (dialogue des paramètres, noms validés), `expr.js` (cotes en expression de paramètres), `mech.js`, `mech_joint.js` (liaisons au dialogue), `mech_study.js` (étude de mouvement).
=======
- `web/site/` : `main.js` (worker, code, commandes), `viewport.js` (vue, cube de vue), `timeline.js` (frise, navigateur, menu), `dialogs.js` (dialogues de commande), `dialogs_features.js` (perçage, réseau, symétrie, combiner, déplacer, échelle), `dialogs_paths.js` (nervure, tuyau, lissage et balayage depuis l'esquisse), `rib_plane.js` (nervure dans le plan, jusqu'à la pièce), `dialogs_text.js` (texte), `dialogs_paths.js` (nervure, tuyau), `sketch.js` (éditeur d'esquisse), `sketch_marks.js` (cotes, symboles, élastique), `sketch_tools.js` (outils à deux clics), `sketch_arcs.js` (arcs, oblong, congé), `sketch_tangent.js` (arc tangent), `sketch_box.js` (sélection par fenêtre), `sketch_angle.js` (angle dessiné entre demi-droites), `sketch_copy.js` (symétrie, réseau d'esquisse), `sketch_trim.js` (ajuster, prolonger, couper, construction), `sketch_history.js` (annuler / rétablir en esquisse), `sketch_input.js` (cotes tapées au tracé), `sketch_faces.js` (régions du dessin : courbes coupées aux intersections, faces), `sketch_snap.js` (accroches : origine, milieux, intersections, sommets), `sketch_overlay.js` (esquisses terminées visibles dans la vue), `sketch_parse.js` (relire une esquisse pour la modifier), `planes.js` (plans d'origine, faces planes), `dialogs_loft.js`, `loft_preview.js` (lissage à plusieurs profils, aperçus), `dialogs_shell.js` (coque), `dialogs_planes.js` (plans décalé, à un angle), `sketch_read.js` (contours d'une esquisse du code), `sketch_cycles.js` (contours fermés), `sketch_curves.js` (cercles, ellipses et leurs arcs : intersections, tangentes), `code_edit.js` (insertions dans le code), `bodies.js` (corps au retour arrière), `inspect.js` (coupe, propriétés), `measure.js` (mesurer entre deux éléments cliqués, mécanismes compris), `mesh_entities.js` (sommet, arête, cercle, face, cylindre reconnus sur un maillage), `measure_math.js` (distance minimale, angles, entraxe, jeu), `print.js` (impression 3D : orientation, surplombs ; dialogue de mise en plan), `print_layers.js` (aperçu des couches), `drawing.js` (mise en plan SVG), `face_commands.js` (commandes sur une face cliquée), `imports.js` (STL et 3MF insérés), `mesh_read.js` (lecture STL, 3MF), `mesh_repair.js` (soudure, orientation, trous), `import_store.js` (fichiers gardés, IndexedDB), `appearance.js` (apparence), `thickness.js` (analyse d'épaisseur), `toolbar.js` (menus ▾), `marking.js` (menu du clic droit), `gizmo.js` (flèche de distance), `files.js` (ouvrir, enregistrer, reprise), `documents.js` (document vide au départ, Nouveau, Exemples, carte de départ), `params.js` (dialogue des paramètres, noms validés), `expr.js` (cotes en expression de paramètres), `mech.js`, `mech_joint.js` (liaisons au dialogue), `mech_study.js` (étude de mouvement).
>>>>>>> Stashed changes
- `skills/camlcad/` : skill Claude « écrire un fichier camlcad » (SKILL.md, `references/`, `examples/` compilés en bibliothèque, testés par `test/test_skill.ml`, `test_js/skill*.ml|mjs`). Toute évolution d'API visible des modèles se reporte dans `references/api.md`.
- `test_ui/` : scénarios Playwright sur la vraie UI (souris, clavier), captures dans `test_ui/shots/`.
- Suivi du sprint : `SPRINT.md`.

## Environnement local (Mac de Marc)
OCaml 5.4 (opam `default`), Node 22. Manifold compilé dans `_manifold/` par `scripts/build-manifold.sh`
(cmake, ~5 min ; OManifold n'est pas utilisé : vieux Manifold vendu, incompatible cmake 4).
Le sandbox interdit d'écrire dans `.git` : les commandes git qui écrivent passent hors sandbox.

## Environnement cloud
Pas d'accès à opam.ocaml.org : OCaml 4.14 + dune depuis apt (`ocaml-nox ocaml-dune
libppx-expect-ocaml-dev libqcheck-ocaml-dev js-of-ocaml libjs-of-ocaml-dev`), Node 22 et npm disponibles. La CI GitHub utilise opam (4.14 et 5.2).
Paquets apt en plus pour `dune test` : `libppx-hash-ocaml-dev libppx-enumerate-ocaml-dev libjane-street-headers-ocaml-dev`.
Le js_of_ocaml d'apt (5.6) ne compile pas `web/toplevel.ml` (API 6.x) et les CDN sont bloqués : le worker
se vérifie par la CI. L'interface se teste en vrai dans le cloud : `scripts/ui-cloud.sh /tmp/ui` prend le worker compilé
sur le site publié (main) et les modules des CDN sur npm, puis `cd test_ui && npm ci && CAMLCAD_CHROMIUM=/opt/pw-browsers/chromium
CAMLCAD_SITE=/tmp/ui/site CAMLCAD_CDN=/tmp/ui/cdn npx playwright test --trace off SCÉNARIO` (relancer le script après une édition de `web/site`).
