# Éditeur web (phase 3, spike)

Le code OCaml est la seule source de vérité. Le navigateur charge un toplevel
OCaml complet (compilateur + ppx `camlcad` + bibliothèques camlcad) dans un Web
Worker, avec le noyau manifold-3d (WASM).

```
dune build --profile release @web/site     # toplevel ≈ 10 Mo (5 Mo gzip)
cd _build/default/web/site && python3 -m http.server 8000
# puis http://localhost:8000
```

Le code de l'éditeur doit définir `model : Cad.Shape.t Cad.Doc.t` (ou
`Cad_mech.Assembly.t Cad.Doc.t` pour un mécanisme) ; `let%feat`
et `let%param` sont disponibles.

Disposition d'un modeleur paramétrique (commandes secondaires dans le menu ▾ de leur groupe) (inspirée de Fusion 360, visuels propres) :
barre d'outils à onglets en haut, navigateur et historique à gauche, vue 3D au centre (cube de
vue cliquable, flèches vers la face voisine, ⌂ vue de départ, barre de navigation : orbite, panoramique,
ajuster, regarder une face, style : ombré avec arêtes, ombré, filaire, rendu ; grille), dialogues de commande à droite,
menu circulaire au clic droit dans la vue, annuler / rétablir (↶ ↷, Ctrl+Z : historique du code), code repliable à droite (`</> Code`, Ctrl+E).

- **SOLIDE** : Esquisse (S), Extrusion (E), Révolution (axe de l'esquisse ou une de ses lignes), Plan décalé, Plan milieu, Plan à un angle, Plan par 3 points (construction, listés dans le navigateur), Perçage (clic sur une face : simple, lamage, fraisure, taraudé M2–M12, traversant), Filetage (tige filetée ISO), Réseau (rectangulaire, circulaire) et Symétrie de la feature sélectionnée, Pousser/tirer (une face plane cliquée), Congé et Chanfrein d'arête (ses deux faces cliquées), Coque (d'une extrusion : parois et fond, dessus ouvert), Diviser (par un plan, moitiés séparées pour l'impression), Combiner (le résultat et un autre corps), Déplacer (le résultat), Boîte, Cylindre, Sphère ; Feature
  (modifier la sélection), Paramètres (tableau, OK écrit les valeurs dans le
  code), Désactiver, Supprimer (Suppr) ; Regarder, Ajuster (F), Mesurer (points, faces), Coupe (plan de découpe, matière coupée en rouge), Zébrures, Dépouille, Propriétés (volume, centre de gravité, masse imprimée). Boîte,
  cylindre et sphère ouvrent un dialogue avec aperçu (opération Joindre,
  Couper ou Intersection) ; OK insère la feature avant le `Doc.return` et la
  combine au résultat.
- **Navigateur** : dossiers Paramètres, Origine (œil : grille et axes ; un plan
  cliqué ouvre une esquisse dessus), Esquisses (`let%sketch` du code), Features
  (œil : suppression temporaire) ; en assemblage, Composants (double-clic : ouvrir pour modéliser
  dedans ; Ctrl-clic : plusieurs ; clic droit : copier, renommer, couleur, fixer) et Liaisons
  (double-clic : modifier).
- **Mécanisme** : Composant, Copier, Liaison (accroches cliquées sur les bords ronds, faces et
  sommets), pièces tirées à la souris, Interférences (pose ou toute la course), Jeux.
- **Historique** : pile verticale toujours visible sous le navigateur (qui se replie d'un clic sur son titre) : esquisses, plans et étapes dans l'ordre, avec leurs cotes ; dans un assemblage, sous le nom de chaque pièce (clic : replier). L'étape en erreur est en rouge, sans matière en orange. Flèches et Entrée : parcourir, modifier ; « ⋯ » : actions. Une ligne par opération (un outil et sa combinaison au résultat, écrite par l'éditeur, font une seule étape marquée + / − / ∩) ; clic : sélection (ligne du code, pièce
  en surbrillance) ; double-clic : dialogue « Modifier » (nom, cotes littérales,
  ƒx pour en faire un `let%param`) ; clic droit : modifier, renommer, supprimer
  temporairement, revenir avant cette étape, aller au code, supprimer. Le
  marqueur (à glisser, ou ⏮ ◀ ▶ ▶| ⏭) montre la pièce à une étape : les corps
  présents, c'est-à-dire les features d'avant le marqueur qu'aucune autre
  d'avant n'utilise. Chaque action est une réécriture du
  code par `Cad.Source_edit` (dans le worker), puis une recompilation : Ctrl+Z
  dans le code annule. La suppression temporaire écrit `[@@suppress]` (la
  feature rend `Shape.empty`) ; la suppression retire la liaison et ses usages
  dans les unions et différences, et refuse les autres cas en disant pourquoi.
- **Paramètres** : « + Ajouter » crée un paramètre utilisateur ; un `let%param` avec `[@range lo, hi]` a un curseur dans le
  dialogue Paramètres ; l'essai réévalue sans recompiler (overrides du Reader),
  OK écrit les valeurs à la place des littéraux, Annuler revient.
- **Erreurs** de syntaxe/typage soulignées dans le code ; erreurs de `Doc`
  (paramètre hors bornes…) localisées aussi.
- **Esquisse** : Esquisse, puis un plan d'origine (plans affichés dans la vue)
  ou une face plane de la pièce (une face déjà sélectionnée est prise
  directement ; origine de l'esquisse : origine du monde projetée sur la face).
  Plans comme dans un modeleur : XY vu de dessus, XZ vu de face (`Geom.Plane.xz`),
  YZ vu de droite. L'onglet ESQUISSE apparaît : rectangle (R, deux coins, lignes
  horizontales et verticales contraintes), contour (L, cliquer le premier point
  pour fermer ; lignes presque horizontales ou verticales contraintes ; un point posé sur une ligne, son milieu ou un cercle y est contraint), cercle
  (C, centre puis rayon), arc par le centre (A), courbe lisse (spline, fermée en cliquant le premier point), ellipse (centre, grand axe, petit axe), oblong, congé et chanfrein d'esquisse (sommet entre deux lignes), échelle de l'esquisse, rectangle par le centre, polygone régulier (P, nombre
  de côtés dans la barre), point, Cote (D : ligne, cercle, deux points, deux lignes),
  lignes de construction (hors boucle) en pointillés orange, symétrie (dernière ligne choisie = axe), réseau en x et réseau circulaire (dernier point choisi = centre) de la sélection, décalage d'un contour (une boucle dans une boucle est un trou), suppression (Suppr), projection du contour de la face d'appui, sélection (S, Maj pour plusieurs), avec élastique et
  mesure pendant le tracé ; cotes et symboles de contraintes posés sur le dessin,
  double-clic sur une cote pour la modifier (nombre, ou expression de paramètres : `largeur/2`, cote ƒ) ; les contraintes proposées dépendent de la sélection et sont
  résolues par le solveur OCaml à chaque ajout ; la palette d'esquisse (repliable, option d'accroche à la grille de 1 mm) montre
  les degrés de liberté, la cote demandée et la liste des contraintes.
  « Nervure » épaissit et extrude les lignes ouvertes, « Tuyau » en fait un tube, « Perçages » perce aux points isolés ; « Terminer l'esquisse » ouvre le dialogue Extrusion (direction : un côté,
  côté opposé, symétrique ; distance, aussi en tirant la flèche dans la vue ; opération), avec aperçu ; OK insère le
  plan, le `let%sketch` et la feature ; Annuler revient à l'esquisse.
  Limites : le plan d'une face est écrit en littéral. Une esquisse insérée se rouvre à la
  souris (double-clic dans le navigateur, « Modifier l'esquisse » dans l'historique) tant que son
  code est celui que l'éditeur écrit ; modifiée à la main, elle se modifie dans le code.
- **MÉCANISME** (onglet) : une pièce par couleur ; Interférences (pièces rougies) ; Lien de mouvement (rapport entre deux liaisons, `~couplings`) ; Éclater (vue éclatée) ; Liaison (encastrement, pivot, glissière, vis, cylindrique, rainure,
  plane, rotule : accroches cliquées dans la vue ou ports nommés) ; Mouvement : un curseur par coordonnée (celui
  qu'on bouge devient le pilote, les autres sont résolus, boucles fermées
  comprises) ; ▶ anime la première ; Vidéo enregistre un cycle en WebM ; interférences listées à chaque pose.
- **Impression 3D** (barre du haut) : cliquer la face à poser sur le plateau, volume de
  l'imprimante, appui, surplombs > 45° en rouge, STL exporté dans cette orientation ; corps que la hauteur de couche souderait (charnière imprimée en place), corps qui commencent en l'air ; mécanisme : 3MF en place ou pièces à plat.
  À plat, le plateau affiché est celui de l'export : un clic pose une pièce sur sa face, « Proposer les faces » choisit
  pour toutes (le plus d'appui, le moins de surplombs) ; le choix s'écrit dans le code (`Part.make ~bed`).
- **Plan** (barre du haut) : mise en plan A4 (vues de face, dessus, gauche en projection
  européenne, coupe A-A hachurée, cotes d'encombrement, cartouche) en SVG ; capture PNG de la vue.
- **Raccourcis** : S esquisse, E extrusion, Q pousser/tirer, H perçage, M mesurer, J liaison,
  F ajuster, ? la liste.
- **Fichier** : Ouvrir… un .ml, Enregistrer le code ; le dernier document est repris au
  rechargement de la page.
- **Texte** sur une face, sur une ou plusieurs lignes : police à traits, Fira Code (fournie, licence OFL dans
  `site/fonts/`) ou un fichier .ttf ouvert par l'utilisateur ; en relief, gravé, ou incrusté d'une autre couleur (une
  pièce encastrée, à fleur).
- **Export** STL (pièce en plusieurs corps séparés, comme un bouchon et sa bouteille : un
  fichier par corps ou un seul pour tout) et 3MF (corps ou pièces d'un mécanisme à leur place, réunis
  en un seul objet pour que le trancheur garde leurs places : impression en place ; ou un objet par corps, posés côte à côte).
  Les pièces d'un mécanisme gardent leur couleur (clic droit, « Couleur… ») : un filament par couleur, écrit pour PrusaSlicer ou
  pour OrcaSlicer et Bambu Studio ; « par groupe encastré » laisse chaque plaque avec ses lettres.

Fichiers : `toplevel.ml` (worker, protocole en tête), `export3mf.ml` (paquet 3MF), `text_worker.ml` (aperçu d'un texte), `js_msg.ml` (messages JS), `hook/` (rendez-vous
`model`), `site/` (HTML ; `main.js` : worker, code, résultats, commandes ; `viewport.js`, `view_*.js` : vue three.js, cube de vue ;
`timeline.js` : navigateur, menu ; `history.js` : historique ; `dialogs.js` : dialogues de commande ; `sketch.js` ; `mech.js` ;
`worker.js` qui charge manifold-3d puis le toplevel).

Test : `test_js/worker.mjs` pilote le worker sous Node (dans `@test_js/runtest-js`) ;
`test_ui/` pilote l'interface complète à la souris (Playwright, voir `test_ui/README.md`).

Mesures (Mac M-series) : toplevel prêt en ~0,3 s sous Node ; compilation d'une
pièce 60-130 ms, réévaluation après curseur 1-15 ms. Chromium headless
(rendu logiciel) : premier rendu 1,3 s, compilation 0,4-0,8 s ; à mesurer
dans un vrai navigateur.
