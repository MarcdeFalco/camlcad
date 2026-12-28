# camlcad — consignes pour les agents

CAO paramétrique fonctionnelle en OCaml, orientée impression 3D et mécanismes.
Note de conception : https://claude.ai/artifact/AQf6M5uPjzioQJFNUBBSK5

## Commandes
- `dune build @check 2>&1 | head -50` : typage rapide (toujours filtrer la sortie).
- `dune test` : tests d'expectation (ppx_expect) et propriétés (QCheck).
- `npm ci --prefix test_js && dune build @test_js/runtest-js` : lois du noyau manifold-3d et worker web sous Node.
- `scripts/build-manifold.sh` puis `dune build @test_native/runtest-native` : noyau natif, mêmes `.expected` que `test_js/`, et propriétés aléatoires de `test_native/props` (graine fixe ; `PROPS_SEED=7 PROPS_FACTOR=10 _build/default/test_native/props/run_parts.exe` cherche plus loin). Un défaut trouvé se garde réduit dans `test/suites/regressions.ml` (deux noyaux).
- `dune exec cad -- PIÈCE [-D nom=valeur] [--stl F] [--3mf F [--a-plat]] [--json]` : CLI natif.
- `dune build --profile release @web/site` : site statique de l'éditeur dans `_build/default/web/site`.
- `cd test_ui && npx playwright test` : scénarios d'interface sur le vrai site (souris, clavier, captures dans `test_ui/shots/`) ; voir `test_ui/README.md`. Toute évolution de l'UI se vérifie par un scénario.
- `scripts/ui-cloud.sh [--pr N] [--attendre] [--test FICHIERS]` : scénarios d'interface sans compiler l'OCaml, avec le worker construit par la CI pour main ou une PR (`test_ui/README.md`).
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
- `src/export` (`Cad_export`) : Stl (export, relecture, `of_file` des STL importés), Threemf (un filament par couleur, écriture PrusaSlicer ou OrcaSlicer ; `web/export3mf.ml` répond à l'éditeur).
- `test/` : contrats exécutables ; `Fake_kernel` sert à tester `Eval` sans noyau réel.
- `src/kernel_manifold_native` : Manifold v3.5.5 (même version que le JS) par sa C API, stubs maison ; après une montée de version, `dune clean` (dune ne suit pas la bibliothèque externe) ; sans `_manifold/` la bibliothèque compile mais `available () = false`.
- `test/suites` (`Kernel_suites`) : lois, géométrie des exemples, mécanismes, en foncteurs sur le noyau.
- `src/kernel_manifold_js` : noyau manifold-3d (WASM) via js_of_ocaml ; `test_js/` : lois du noyau + géométrie des exemples.
- `src/core/sketch`, `nlsolve` : esquisses contraintes (monade, poignées typées), Gauss-Newton à pas de norme minimale.
- `src/core/face` : faces planes d'un solide calculées sur l'arbre ; `Face.on feature "haut"` (`Face.at` : origine choisie, `Face.upto` pour une hauteur) = plan d'esquisse sur une face désignée par son nom, qui suit les paramètres et résiste à la renumérotation (l'éditeur l'écrit pour une esquisse sur une face) ; `Face.frame feature k`, par numéro, reste lu. Sommets nommés d'un profil : `profile_corners`.
- `src/core/rim` : bords ronds d'un solide calculés sur l'arbre ; `Rim.frame feature k` = repère de liaison au centre d'un cercle, `Rim.ball feature k` au centre d'une sphère.
- `src/core/edge` : arête commune à deux faces désignées par leur nom ; `Edge.between feature "haut" "droite"`, `Edge.length` : le congé et le chanfrein de l'éditeur suivent ainsi les paramètres.
- `src/core/round` : faces cylindriques nommées (axe, rayon, longueur visible) calculées sur l'arbre ; `barrel` (cylindres bruts), `inside` (point dans la matière). `Cad_parts.Thread.cut` et `sleeve` s'en servent pour fileter une face.
- `src/core/rib` : nervure jusqu'à la pièce (`Shape.rib`), région recalculée sur le maillage du corps, comme `hollow` pour la coque.
- `src/core/sketch_desc` : esquisse décrite par l'éditeur (indices, contraintes nommées) → résolution et code `let%sketch`.
- `src/core/drawn` : ce qu'une esquisse a dessiné en s'évaluant (entités, contraintes, région, et la liaison `let*` qui a créé quoi, notée par le ppx) ; `sketch_eq` : résidus des contraintes de base.
- `web/live` `Sketch_source` (lit l'esquisse dans le code, positions comprises), `Sketch_patch` (`Sketch_region`, `Sketch_edit`) : une esquisse écrite ou retouchée à la main se modifie à la souris, seules les retouches sont écrites, sans toucher aux noms, expressions et commentaires ; refus motivé sinon. `test/sketch_code` : gestes et allers-retours tirés au sort, code réévalué à chaque fois (`PROPS_SEED=100 PROPS_FACTOR=8` cherche plus loin).
- `src/core/common_frame` : booléens entre solides posés sur un même plan incliné, calculés dans leur repère commun (parois confondues exactes) ; appliqué par `Eval`.
- `src/core/loft` : lissage et balayage (contours → maillage fermé), passé au noyau par `of_mesh` ; `loft_smooth` : flancs lisses par plusieurs profils ; `hollow` : vide intérieur d'une coque (faces planes ouvertes).
- `src/core/contour` : contours paramétrés par abscisse curviligne, correspondance entre sections de lissage.
- `web/live` (`Cad_live`), `web/live_compile.ml` : changer un nombre du code sans recompiler (littéraux lus dans une table) ; `Cad_steps`, `web/step_compile.ml` : modèle découpé en étapes, seules les nouvelles sont compilées ; toute erreur repasse par la compilation ordinaire.
- `src/core/journal_json` : arbre de features en JSON (format dans le `.mli`).
- `src/core/source_edit` : réécritures du source depuis la frise (cotes, → paramètre, `[@@suppress]`, renommer, supprimer), lexicales. Jetons : `ml_lex` ; ce que mesure un littéral (composante, argument, valeur nommée) et le calcul entier : `num_slot`.
- `src/parts` (`Cad_parts`) : pièces paramétriques réutilisables (`Gear` : développante, roues droites et coniques ; `Thread` : filetages ISO ; `Text` : police à traits ; `Font` : texte dans un fichier .ttf, contre fontTools dans `test/test_font.ml` ; `Gearing` : couronne, crémaillère, chevrons, mise en phase ; `Worm` : vis sans fin et roue ; `Pivot` : axe clipsé, pointes captives ; `Cam` : lois et profils de came ; `Slide` : queue d'aronde ; `Snap` : languettes à clip).
- `src/mech` (`Cad_mech`) : `Part` (solide + ports), `Joint` (encastrement, pivot, glissière, vis, cylindrique, rainure, plane, rotule : zéro à trois coordonnées chacune), `Assembly` (arbre + boucles + couplages + lois de transmission résolus par `Nlsolve`, balayage, interférences, jeux ; `assemble` : liaisons dans n'importe quel ordre), `Rigid` (groupes de pièces encastrées), `Clash` (recouvrements et jeux ; deux pièces encastrées ensemble se comparent dans leur propre repère), `Stages` et `Folding` (pliage par étapes : trajet contrôlé, ordre sans collision), `Closure` (écart d'une boucle).
- `ppx/` (`ppx_cad`) : `let%feat`, `let%param`, `let%sketch` ; positions au format `__POS__` (voir `Loc`).
- `examples/` (`Cad_examples`) : pièces de référence (support, engrenage, charnière, patte esquissée, bielle-manivelle), `all` ; `mechanisms` : bibliothèque de mécanismes imprimables, vérifiée par `test/suites/library_geom.ml` (solides fermés, course sans contact, variantes). Un exemple ajouté va aussi dans `web/site/documents.js` et `web/site/examples/dune`.
- `bin/cad` : CLI natif (résumé, export STL/3MF, mécanismes à la pose de repos).
- `bin/cad_tree` : `dune exec cad-tree -- PIÈCE -D nom=valeur` → JSON.
- `web/` : éditeur web (toplevel OCaml + ppx dans un worker, three.js, CodeMirror), voir `web/README.md`.
- `web/site/` (une ligne par module, pour que deux PR n'entrent pas en conflit) :
  - `main.js` : worker, code, commandes, résultats.
  - `sketch_open.js` : choix du plan ou de la face, ouvrir et rouvrir une esquisse.
  - `sketch_buttons.js` : boutons d'esquisse, terminer en…, abandonner.
  - `shortcuts.js` : lancer une commande : boutons, clic droit, clavier.
  - `code_errors.js` : message et soulignement d'une erreur du code.
  - `feature_line.js` : ligne de l'étape choisie, surlignée dans le code.
  - `viewport.js` : vue, pièce affichée, plans d'origine.
  - `view_camera.js` : cadrage, cube de vue.
  - `view_pivot.js` : centre de rotation (sélection, pièce, point visé), repère, centrer (C) ; `vp.focus` dans `main.js` dit ce qui est sélectionné.
  - `view_styles.js` : styles d'affichage, zébrures, dépouille.
  - `timeline.js` : navigateur, menu, petits outils communs (`el`, `fmt`, `notify`).
  - `history.js` : historique (pile verticale `#timeline`) : lignes, barre de retour arrière, glisser, étape en erreur, groupes par pièce.
  - `history_detail.js` : cotes montrées à côté de chaque étape, lues dans le code ; rien dans le doute.
  - `dialogs.js` : cadre des dialogues, modifier une étape.
  - `dialog_controls.js` : champs, opérations et bouts de code communs aux dialogues.
  - `dialogs_extrude.js` : extrusion.
  - `dialogs_revolve.js` : révolution.
  - `dialogs_primitives.js` : boîte, cylindre, sphère, tore.
  - `dialogs_features.js` : combiner, déplacer, échelle.
  - `dialogs_paths.js` : nervure, tuyau, lissage et balayage depuis l'esquisse.
  - `rib_plane.js` : nervure dans le plan, jusqu'à la pièce.
  - `dialogs_text.js` : texte ; `fonts.js` : polices du site (`web/site/fonts`) et ouvertes, aperçu par le worker (`web/text_worker.ml`).
  - `inlay.js` : incrustation d'une autre couleur (opération « inlay » d'un dialogue).
  - `sketch.js` : éditeur d'esquisse.
  - `sketch_constraints.js` : contraintes et cotes proposées pour la sélection.
  - `sketch_marks.js` : cotes, symboles, élastique.
  - `sketch_tools.js` : outils à deux clics.
  - `sketch_arcs.js` : arcs, oblong, congé.
  - `sketch_tangent.js` : arc tangent.
  - `sketch_splines.js` : courbes lisses, fermées ou ouvertes (bord d'un contour comme une ligne).
  - `sketch_box.js` : sélection par fenêtre.
  - `sketch_angle.js` : angle dessiné entre demi-droites.
  - `sketch_copy.js` : symétrie, réseau d'esquisse.
  - `sketch_trim.js` : ajuster, prolonger, couper, construction.
  - `sketch_curve_cons.js` : contraintes entre cercles et arcs (Horizontaux, Verticaux, Concentriques, Tangents), reportées à l'ajustage.
  - `sketch_intersect.js` : Intersecter (section de la pièce par le plan d'esquisse), Coupe de la pièce ; une ligne posée sur la section la coupe.
  - `sketch_history.js` : annuler / rétablir en esquisse.
  - `sketch_input.js` : cotes tapées au tracé.
  - `sketch_faces.js` : régions du dessin : courbes coupées aux intersections, faces.
  - `sketch_snap.js` : accroches : origine, milieux, intersections, sommets.
  - `sketch_overlay.js` : esquisses terminées visibles dans la vue.
  - `sketch_parse.js` : relire une esquisse pour la modifier.
  - `sketch_source.js` : esquisse écrite à la main, rouverte telle qu'elle s'est évaluée (rang d'origine de chaque élément, noms du code).
  - `planes.js` : plans d'origine, faces planes.
  - `dialogs_loft.js`, `loft_preview.js` : lissage à plusieurs profils, aperçus.
  - `dialogs_shell.js` : coque.
  - `dialogs_planes.js` : plans décalé, à un angle.
  - `sketch_read.js` : contours d'une esquisse du code.
  - `sketch_cycles.js` : contours fermés.
  - `sketch_curves.js` : cercles, ellipses et leurs arcs : intersections, tangentes.
  - `code_edit.js` : insertions dans le code.
  - `code_tail.js` : fin du modèle (`Doc.return x`, `… |> Doc.return`, autre action) et fin d'une liaison, lues sans se fier à la mise en page.
  - `open_names.js` : noms de la personne que `Shape.( … )` masquerait (étape nommée `cube`) : alias écrit par `code_edit.js`, liste vérifiée contre `shape.mli`.
  - `code_text.js` : nombres écrits en OCaml (`lit`, `litp`) ; ne pas les recopier.
  - `ocaml_value.js` : valeur d'une expression numérique OCaml ; valeurs nommées du modèle, utilisables dans une cote.
  - `polygon.js` : point dans un polygone (`inside`).
  - `bodies.js` : corps au retour arrière.
  - `inspect.js` : propriétés : masse par matière, centre de gravité.
  - `section.js` : coupe : plan tiré, faces tranchées, aires.
  - `exploded.js` : vue éclatée, images ZIP.
  - `print.js` : impression 3D : orientation, surplombs ; dialogue de mise en plan.
  - `print_beds.js` : pièces à plat : face posée d'un clic ou proposée, écrite dans le code (`Part.make ~bed`).
  - `print_plate.js` : le plateau de l'export 3MF (mêmes rotation et rangées que `Threemf`), meilleure face.
  - `print_layers.js` : aperçu des couches.
  - `print_fusion.js` : corps que la hauteur de couche souderait, corps en l'air.
  - `drawing.js` : mise en plan SVG.
  - `face_commands.js` : commandes sur une face cliquée.
  - `imports.js` : STL et 3MF insérés.
  - `appearance.js` : apparence.
  - `thickness.js` : analyse d'épaisseur.
  - `ray_bvh.js` : lancer de rayon dans un maillage.
  - `toolbar.js` : menus ▾.
  - `marking.js` : menu du clic droit.
  - `gizmo.js` : flèche de distance.
  - `files.js` : ouvrir, enregistrer, reprise.
  - `documents.js` : document vide au départ, Nouveau, Exemples, carte de départ.
  - `params.js` : dialogue des paramètres, noms validés.
  - `expr.js` : cotes en expression de paramètres.
  - `mech.js`, `mech_joint.js` : liaisons au dialogue.
  - `mech_study.js` : étude de mouvement.
  - `dialogs_edge.js` : congé et chanfrein, arête cliquée, aperçu.
  - `dialogs_edge_round.js` : congé et chanfrein d'un bord rond entier.
  - `dialogs_edge_loop.js` : congé et chanfrein de tout le tour d'une face, coins arrondis compris.
  - `dialog_drag.js` : dialogue déplacé par son titre.
  - `cote_labels.js` : noms des cotes du dialogue « Modifier », valeurs techniques repliées.
  - `edit_fields.js` : champs du dialogue « Modifier » (nombre, calcul entier, diamètre d'un perçage, ƒx).
  - `sketch_grid.js` : quadrillage du plan d'esquisse et son pas.
  - `code_panel.js` : panneau de code, replié sur un document vide, choix gardé.
  - `status.js` : ligne d'état (encombrement, triangles).
  - `api.js` : aide au code (complétion, survol, conseil ajouté aux erreurs), d'après `api.json`.
  - `measure.js` : mesurer entre deux éléments cliqués, mécanismes compris.
  - `mesh_entities.js` : sommet, arête, cercle, face, cylindre reconnus sur un maillage.
  - `measure_math.js` : distance minimale, angles, entraxe, jeu.
  - `mesh_read.js` : lecture STL, 3MF.
  - `mesh_repair.js` : soudure, orientation, trous.
  - `import_store.js` : fichiers gardés, IndexedDB.
  - `sketch_import.js` : SVG, DXF dans l'esquisse.
  - `sketch_place.js` : largeur, centre et rotation du dessin inséré.
  - `svg_read.js`, `dxf_read.js`, `drawing_curves.js` : lecture des dessins.
  - `dialogs_drawing.js` : gros dessin extrudé d'un bloc, `Profile.path`.
  - `extrude_more.js` : étendue de l'extrusion (départ, second côté, traversant, décalage du contour, paroi mince).
  - `frise_order.js` : réordonner la frise par glisser.
  - `dialogs_thread.js` : filetages.
  - `dialogs_gear.js` : engrenages droits et coniques.
  - `face_names.js` : références aux faces par leur nom, suivies quand l'esquisse change.
  - `round_names.js` : faces rondes et coins de coupe par leur nom (`Thread.cut`, `Thread.sleeve`, `Face.meet`), pour le filetage d'une face et la nervure.
  - `text_strokes.js` : aperçu fidèle du texte ; `glyphs.js` : sa police, engendrée par `web/gen_api/gen_glyphs.ml` (`dune promote`).
  - `face_watch.js` : face renumérotée signalée.
  - `drawing_ws.js` : atelier de mise en plan : outils, souris.
  - `drawing_sheet.js` : feuille : vues alignées, coupes, repères de centre, cartouche, plan automatique.
  - `drawing_geom.js` : vue d'un maillage : arêtes vives, contours apparents, cachés, cercles.
  - `drawing_dims.js` : cotes accrochées au modèle, qui suivent les paramètres.
  - `drawing_bom.js` : nomenclature et bulles d'un assemblage.
  - `drawing_pdf.js` : PDF vectoriel à l'échelle.
  - `assembly.js` : branchement de l'éditeur d'assemblage.
  - `components.js` : composant ouvert, nouveau corps, copie, dossiers.
  - `assembly_code.js` : réécritures de `Assembly.assemble` et `Part.make` ; listes nommées ou jointes par `@` lues par `readList`, un commentaire reste avec son élément.
  - `part_defs.js` : pièces lues dans le code sous toutes leurs écritures (tuyau, `and`, pièce rendue par une fonction), et où une pièce est écrite.
  - `part_scope.js` : étapes d'une pièce, d'après ce dont sa forme se sert ; journal tel qu'on peut le nommer à l'endroit où l'on écrit.
  - `joint_code.js` : liaisons lues, écrites, modifiées sur place (`editJoint` : seul l'argument changé, expressions gardées).
  - `code_args.js` : arguments, groupes et listes OCaml.
  - `joint_snap.js` : accroches cliquées.
  - `mech_drag.js` : pièce tirée.
  - `mech_check.js` : interférences sur la course, jeux.
  - `dialogs_hole.js` : perçage.
  - `hole_refs.js` : distances aux bords, centre d'un bord rond.
  - `cylinder_face.js` : axe et rayon d'une face cylindrique.
  - `dim_input.js` : champ de cote : nombre, calcul ou expression de paramètres ; `dims(P, aperçu)` : les cotes d'un dialogue, écrites avec leurs paramètres (à préférer à `num`).
  - `sketch_fillet.js` : outil Congé : sommet, ou deux courbes sans sommet commun.
  - `export.js` : export STL et 3MF, corps séparés et pièces d'un assemblage compris.
  - `dialogs_fasten.js` : bossages de vissage, clips.
  - `dialogs_grid.js` : motif de trous sur une région.
  - `dialogs_pattern.js` : réseau.
  - `dialogs_mirror.js` : symétrie par un plan ou une face.
  - `repeat.js` : aperçu des copies.
  - `dialogs_planes_on.js` : plans tangent à un cylindre, perpendiculaire à un chemin.
  - `dialogs_spring.js` : ressort.
  - `recents.js` : documents récents.
- `web/gen_api` : `api.json` tiré des `.mli` ; après avoir changé un `.mli` visible des modèles, `dune build @web/gen_api/runtest` puis `dune promote`.
- `skills/camlcad/` : skill Claude « écrire un fichier camlcad » (SKILL.md, `references/`, `examples/` ; les mécanismes y sont des liens vers `examples/`). `test/skill_doc` compile tous ses blocs ```` ```ocaml ```` et compare ses signatures au code : une API visible des modèles qui change ou s'ajoute fait échouer `dune test` tant que `references/` (ou `omissions.expected`, pour ce qui n'intéresse pas un modèle) ne suit pas. Géométrie des montages décrits : `test/suites/skill_geom.ml`. Archive à installer : `scripts/skill-zip.sh FICHIER.zip`.
- `src/check` (`Cad_check`), `scripts/verifier-modele.sh FICHIER.ml…` : vérifie un modèle comme l'éditeur l'ouvrirait (noyau natif) : solides fermés, plateau, course sans contact, chaque paramètre à ses deux bornes.
- `src/parts/boss` (`Cad_parts.Boss`) : bossages de vissage ; `web/site/dialogs_fasten.js` : leur dialogue ; `test/suites/parts_geom.ml` : géométrie des pièces de `Cad_parts` sur les deux noyaux (`test_js/parts.expected`).
- `src/parts/snap` (`Cad_parts.Snap`) : clip d’assemblage, crochet et logement (retenue et passage vérifiés dans `parts_geom.ml`).
- `src/parts/grid` (`Cad_parts.Grid`) : motif de trous réparti sur une région (hexagones, ronds, carrés) ; `web/site/dialogs_grid.js` : son dialogue.
- `src/parts/repeat` (`Cad_parts.Repeat`) : copies autour d’un axe quelconque ou le long d’un chemin ; `web/site/dialogs_pattern.js` : dialogue Réseau, `dialogs_mirror.js` : Symétrie (plan ou face), `repeat.js` : aperçu, `cylinder_face.js` : axe d’un cylindre cliqué.
- `src/parts/edges` (`Cad_parts.Edges`) : congé et chanfrein de tout un contour de face (`Face.outline`) ; `web/site/dialogs_edge_loop.js` : son dialogue.
- `src/parts/swept` (`Cad_parts.Swept`) : balayage vrillé, réduit ou partiel, ressort, pointe d’un lissage ; `web/site/dialogs_spring.js` : dialogue Ressort.
- `test_ui/` : scénarios Playwright sur la vraie UI (souris, clavier), captures dans `test_ui/shots/` ; `pieces_*.spec.js` : dix objets utiles aux cotes fixées d'avance, gestes communs dans `atelier.js` ; `cube_pliant_*.spec.js` : cube pliant refait au clic (`cube_pliant.js`).
- `docs/couverture-ch3-ch4.md` : outils des chapitres 3 et 4 du Black Book, présents, testés, à faire ou écartés ; à tenir à jour.
- Suivi du sprint : `SPRINT.md`.

## Environnement local (Mac de Marc)
OCaml 5.4 (opam `default`), Node 22. Manifold compilé dans `_manifold/` par `scripts/build-manifold.sh`
(cmake, ~5 min ; OManifold n'est pas utilisé : vieux Manifold vendu, incompatible cmake 4).
Le sandbox interdit d'écrire dans `.git` : les commandes git qui écrivent passent hors sandbox.

## Environnement cloud
Pas d'accès à opam.ocaml.org : OCaml 4.14 + dune depuis apt (`ocaml-nox ocaml-dune
libppx-expect-ocaml-dev libqcheck-ocaml-dev js-of-ocaml libjs-of-ocaml-dev`), Node 22 et npm disponibles. La CI GitHub utilise opam (4.14 et 5.2).
Paquets apt en plus pour `dune test` : `libppx-hash-ocaml-dev libppx-enumerate-ocaml-dev libjane-street-headers-ocaml-dev`.
Le js_of_ocaml d'apt (5.6) ne compile pas `web/toplevel.ml` (API 6.x) et les CDN sont bloqués : l'interface se teste
en vrai avec `scripts/ui-cloud.sh --test SCÉNARIO` (worker de main, `web/site` local) ou, si l'OCaml change, après
poussée, `scripts/ui-cloud.sh --pr N --attendre --test SCÉNARIO`.
CI : `bilan` est la vérification à regarder pour fusionner ; un échec isolé se relance seul (« Re-run failed jobs »).
