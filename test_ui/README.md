# Scénarios d'interface (Playwright)

La vraie interface (toplevel OCaml compilé dans le worker, manifold-3d WASM, three.js,
CodeMirror) pilotée comme un utilisateur : clics, glisser, double-clic, clic droit et
clavier sur ce qui est affiché. `page.evaluate` ne sert qu'à **lire** (où se trouve un
point d'esquisse à l'écran, orientation de la caméra, code) pour savoir où cliquer et
vérifier le résultat, jamais à agir.

```
dune build --profile release @web/site
cd test_ui && npm ci && npx playwright install chromium   # une fois
npx playwright test                                     # captures dans test_ui/shots/
```

Le site est servi depuis `_build/default/web/site` par interception des requêtes
(`fixtures.js`, hôte `http://camlcad.test`), sans serveur ; three, CodeMirror et
manifold-3d viennent des CDN, ou de npm (`scripts/cdn-local.sh`, CAMLCAD_CDN) comme en CI. `CAMLCAD_CHROMIUM` choisit un autre exécutable Chromium
(sur le Mac : celui du cache Playwright déjà présent). Sous le bac à sable de Claude Code
sur macOS, Chromium ne démarre pas : lancer hors bac à sable.

## En CI

Le job `site` construit l'éditeur une fois ; `plan` répartit les fichiers `*.spec.js` entre
les jobs `ui (1)` à `ui (6)`, équilibrés par les durées des exécutions précédentes
(`ci_plan.mjs`) ; `bilan` (`ci_bilan.mjs`) échoue si un scénario n'a pas tourné, a été sauté ou
a échoué. **`bilan` vert = tout est vert.** Un nouveau fichier `*.spec.js` est pris en compte
sans rien déclarer. Les scénarios ne sont pas lancés quand une PR ne modifie que des `.md`.
Un échec se relance seul (« Re-run failed jobs »), sans refaire le reste.

## Sans compiler l'OCaml (conteneurs cloud)

La CI publie le site construit de `main` et de chaque PR, quelques minutes après la poussée ;
`scripts/ui-cloud.sh` prend son worker, les fichiers `web/site` de la copie de travail et les
bibliothèques des CDN sur npm, puis lance les scénarios, sans opam ni js_of_ocaml :

```
scripts/ui-cloud.sh --test vue.spec.js                      # web/site local, worker de main
scripts/ui-cloud.sh --pr 72 --attendre --test vue.spec.js   # worker du dernier commit de la PR 72
scripts/ui-cloud.sh --pr 72 --tel-quel --test               # tout le site de la PR 72, tous les scénarios
```

Une PR qui modifie l'OCaml doit être poussée pour que son worker soit construit.

| Scénario | Parcours |
|---|---|
| `esquisse.spec.js` | Esquisse sur le plan XY, rectangle et cercle (élastique), longueur et rayon, cote modifiée par double-clic sur le dessin, extrusion Joindre ; esquisse sur la face du dessus, cercle, extrusion Couper |
| `pivot.spec.js` | Rotation de la vue autour de la face ou de l'étape choisie, de la pièce sélectionnée d'un assemblage, sinon du centre de la pièce, ou du point visé après un zoom : le pivot reste au même pixel ; touche C, cube de vue pendant un zoom |
| `esquisse_outils.spec.js` | Black Book ch. 2 : rectangle par le centre, polygone régulier, point, outil Cote (D), cote modifiée, extrusion |
| `esquisse_arcs.spec.js` | Black Book ch. 2 : congé d'esquisse sur un coin, oblong, arc par le centre, cotes d'arcs, extrusion |
| `construction.spec.js` | Black Book ch. 3 : plan décalé, esquisse dessus et extrusion ; révolution d'un profil (boîte englobante vérifiée) |
| `features.spec.js` | Black Book ch. 4 : perçage à lamage sur une face cliquée, réseau 4 × 2 du perçage, symétrie de la boîte |
| `edition.spec.js` | Black Book ch. 6 : étapes combinées dans la frise (badge Joindre), retour arrière, Combiner (couper), Déplacer |
| `inspecter.spec.js` | Black Book ch. 8 : propriétés (volume ≈ 12 cm³ de l'équerre), mesure de 15 mm à la souris, coupe |
| `mesurer.spec.js` | Black Book ch. 8 (Measure) au clic humain : diamètre et entraxe de trous, alésage, axe à la face, arête, sommet ; entre deux pièces d'un mécanisme : écart des diamètres, faces parallèles, mesure qui suit l'animation |
| `impression.spec.js` | Black Book ch. 1 (3D Print) : face posée sur le plateau, encombrement, STL orienté (z de 0 à 25) |
| `esquisse_copies.spec.js` | Black Book ch. 2 : symétrie d'un rectangle et d'un cercle par rapport à une ligne de construction, réseau d'un cercle |
| `esquisse_modifier.spec.js` | Black Book ch. 2 (Edit Sketch) : esquisse extrudée rouverte (navigateur, menu de la frise), cote changée, l'extrusion suit |
| `esquisse_decalage.spec.js` | Black Book ch. 2 (Offset) : rectangle décalé de 3 mm vers l'intérieur, cadre extrudé (volume 3,54 cm³) |
| `filetage.spec.js` | Black Book ch. 4 : perçage taraudé M6 dans un bloc, tige filetée M6 (boîte englobante) |
| `pousser.spec.js` | Black Book ch. 4 et 6 : tirer puis pousser la face du dessus d'une boîte ; ressort et tore (boîtes englobantes) |
| `parametres_entiers.spec.js` | Nombre de dents réglé par pas de 1, valeur décimale tapée arrondie, entier écrit dans le code |
| `bibliotheque.spec.js` | Chaque mécanisme du menu Exemples s'ouvre, se pilote au curseur, sans interférence |
| `liaison.spec.js` | Black Book ch. 7 : deux pièces tapées dans le code, liaison pivot créée au dialogue, pilotée au curseur |
| `esquisse_supprimer.spec.js` | Black Book ch. 2 et 3 : Suppr d'un cercle et d'un côté (contour ouvert), projection du contour d'une face, cercle accroché à un coin projeté |
| `conge.spec.js` | Black Book ch. 6 : congé R3 puis chanfrein 2 sur deux arêtes d'une boîte (volumes) |
| `conge_parametres.spec.js` | Deux congés voisins, écrits par le nom des faces de leur arête : longueur, hauteur et rayon changés, volume exact |
| `cube_pliant_1.spec.js` à `_4` | Cube pliant refait au clic depuis un document vide : six plaques dessinées en place, cinq charnières à axe pris, logements, taquets en dépouille, puis un chiffre incrusté par plaque et le 3MF en couleurs ; toutes les cotes en paramètres |
| `plan.spec.js` | Black Book ch. 11 et 1 : plan automatique de l'équerre (5 vues dont coupe A-A et isométrique, cotes 60 / 30 / 25, échelle 2:1), capture PNG de la vue |
| `tuto_humain_ch11_practical1.spec.js` | Ch. 11, Practical 1 au clic humain : bague du kit (refaite), vue de dessus 1:1 et projetée, repères de centre, cotes Ø64, Ø35, 2× Ø6, 2× Ø10, 14, 10, isométrique, coupe, cartouche, SVG et PDF ; le diamètre passe à 70, les cotes suivent |
| `tuto_humain_ch11_practical2.spec.js` | Ch. 11, Practical 2 : mise en plan de l'assemblage bielle-manivelle, nomenclature et bulles |
| `tuto_ch11_practice.spec.js` | Ch. 11, Practice : plan automatique et PDF des pièces du ch. 5 (`kit/ch5_*.ml`) ; vues dans le cadre, sans chevauchement, cotes d'encombrement justes |
| `eclate.spec.js` | Black Book ch. 10 : vue éclatée de la bielle-manivelle, puis rassemblée (images comparées) |
| `parametres.spec.js` | Black Book ch. 6 : paramètre utilisateur créé au dialogue, cote d'une boîte en paramètre (ƒx), réglée : la pièce suit |
| `reseau_circulaire.spec.js` | Black Book ch. 2 : six trous en couronne (réseau circulaire d'esquisse, volume) ; menu du clic droit → Mesurer |
| `construction2.spec.js` | Black Book ch. 3 : plan milieu (refus si faces non parallèles), plan à un angle ; annuler (Ctrl+Z) et rétablir |
| `diviser.spec.js` | Black Book ch. 6 : boîte divisée par un plan décalé, moitiés écartées de 6 mm, volume conservé |
| `interferences.spec.js` | Black Book ch. 8 : bras qui pénètre le bâti, interférence de 240 mm³ signalée et rougie |
| `fleche.spec.js` | Black Book ch. 3 : distance d'extrusion réglée en tirant la flèche dans la vue |
| `fichier.spec.js` | Black Book ch. 1 : Enregistrer (.ml), rechargement (document repris), Ouvrir… un fichier |
| `nervure.spec.js` | Black Book ch. 4 : deux nervures en croix sur une plaque (hauteur, volume) |
| `tuyau.spec.js` | Black Book ch. 4 : tube creux Ø8 paroi 1 le long d'un chemin en L (boîte, volume) |
| `lien.spec.js` | Black Book ch. 7 : lien de mouvement de rapport −1 entre deux pivots, le second suit en sens inverse |
| `video.spec.js` | Black Book ch. 10 : vidéo WebM d'un cycle de la bielle-manivelle |
| `plan3.spec.js` | Black Book ch. 3 et 8 : plan par trois coins d'une boîte, zébrures activées puis retirées |
| `esquisse_echelle.spec.js` | Black Book ch. 2 : chanfrein d'esquisse 4, échelle 1,5 (cote 20 → 30), volume extrudé |
| `inference.spec.js` | Black Book ch. 2 : ligne accrochée au milieu d'un côté et sur l'autre, la cote change, le milieu suit |
| `coque.spec.js` | Black Book ch. 6 : extrusion transformée en bac ouvert, parois et fond de 2 mm (volume exact) |
| `percages_points.spec.js` | Black Book ch. 4 : quatre trous Ø3,4 posés par des points d'esquisse (volume) |
| `cotes_parametres.spec.js` | Black Book ch. 6 : cotes « largeur » et « largeur/2 », paramètre changé (pièce 50 × 25), esquisse rouverte |
| `raccourcis.spec.js` | Black Book ch. 1 : « ? » liste les raccourcis ; Q, M, H lancent les commandes |
| `rendu.spec.js` | Black Book ch. 10 : style Rendu (ombres activées, image changée), retour au style ombré |
| `courbe.spec.js` | Black Book ch. 2 : courbe lisse fermée par cinq points, extrudée, esquisse rouverte |
| `palette.spec.js` | Black Book ch. 2 : accroche à la grille (1 mm), palette repliée pour dessiner dessous |
| `ellipse.spec.js` | Black Book ch. 2 : ellipse 15 × 6 extrudée (volume), esquisse rouverte |
| `profils.spec.js` | Black Book ch. 3 : deux rectangles, un seul contour coché dans l'extrusion, un seul pavé |
| `echelle.spec.js` | Black Book ch. 6 : pièce ×2 autour de son centre (volume × 8), puis z × 0,5 |
| `ajuster.spec.js` | Black Book ch. 2 : deux rectangles chevauchants, quatre morceaux intérieurs ajustés (T), un contour extrudé (volume de l'union) |
| `prolonger.spec.js` | Black Book ch. 2 : ligne prolongée jusqu'au bord d'un rectangle, ligne coupée au croisement puis bout ajusté |
| `lissage.spec.js` | Black Book ch. 3 : carré gardé seul sur XY, cercle sur un plan décalé, lissage (Shape.loft, volume) |
| `balayage.spec.js` | Black Book ch. 3 : cercle gardé seul, chemin en L, balayage (Shape.sweep, coude en onglet, volume) |
| `depouille.spec.js` | Black Book ch. 3 : carré de 20 extrudé de 10 avec dépouille atan(0,5) : tronc de pyramide (volume) |
| `etude.spec.js` | Black Book ch. 7 : bielle-manivelle, étude de mouvement à trois étapes lue dans la vue |
| `texte.spec.js` | Black Book ch. 2 et 3 : texte en relief puis gravé sur le dessus d'un pavé (Cad_parts.Text, volumes) |
| `texte_police.spec.js` | Texte sur deux lignes dans Fira Code, gravé ; lettre incrustée d'une autre couleur, à fleur, 3MF à deux filaments, rechargement ; police ouverte par l'utilisateur, illisible refusée, manquante redemandée |
| `esquisse_points.spec.js` | Black Book ch. 2 : rectangle par trois points (aire), cercles par deux et trois points, arc par trois points |
| `couches.spec.js` | Impression 3D : 150 couches de 0,2 mm sur l'équerre, première couche (contour), couche du milieu au clavier, couches de 0,3 mm |
| `esquisse_construction.spec.js` | Black Book ch. 2 : hexagone circonscrit (apothème), rectangle passé en construction (X) puis rétabli, seul l'hexagone extrudé |
| `importer.spec.js` | Black Book ch. 1 : STL binaire choisi au sélecteur de fichiers, corps importé (volume), revenu après rechargement |
| `coupe.spec.js` | Black Book ch. 8 (Section Analysis) : flèche tirée, aire tranchée, plan sur une face cliquée, épaisseur mesurée dans la coupe ; mécanisme coupé en mouvement, masse et centre de gravité par matière |
| `eclater_images.spec.js` | Black Book ch. 10 : vue éclatée le long d'un axe (pièces disjointes), animée, exportée en images et en vidéo ; course du mécanisme en 24 images |
| `importer_maillage.spec.js` | 3MF exporté puis réinséré (volume), 3MF compressé en pouces à objet composé et symétrique, STL abîmé réparé, maillage ouvert montré, refusé, bouché sur demande, fichier tronqué ; fichier absent du navigateur redemandé |
| `importer_maillage.spec.js` | 3MF exporté puis réinséré (volume), 3MF compressé en pouces à objet composé et symétrique, STL abîmé réparé, maillage ouvert montré, refusé, bouché sur demande, fichier tronqué |
| `importer_dessin.spec.js` | Black Book ch. 2 (Insert SVG, DXF) : plaque SVG à coins ronds, trou et lumière en Béziers, oblong DXF en pouces avec blocs, extrudés (volumes calculés) ; gros dessin extrudé d'un bloc ; dessin sans trait refusé |
| `exemplaires.spec.js` | Impression 3D : 4 puis 16 équerres en grille, encombrement, écart, STL à 4 × les triangles |
| `copier.spec.js` | Black Book ch. 6 : pavé copié à 30 mm, puis la paire copiée tournée de 90° (volume × 4) |
| `trou_serrure.spec.js` | Black Book ch. 2 : cercle et rectangle ajustés en trou de serrure (un contour lignes + arc, aire) |
| `liaisons_mobiles.spec.js` | Black Book ch. 7, types de liaison : rotule imprimable montée au clic (centres de sphères, débattement, jeu, bras tiré), bague cylindrique puis rainure puis plane |
| `assemblage_entretien.spec.js` | Liaison renommée, changée de type, supprimée ; composant renommé, supprimé : les liens de mouvement suivent |
| `liaison_limites.spec.js` | Black Book ch. 7 : pivot créé avec limites 0°–90° et position initiale 30°, curseur borné |
| `apparence.spec.js` | Black Book ch. 6 et 10 : équerre en PLA rouge puis en aluminium, apparence revenue après rechargement |
| `jusqua.spec.js` | Black Book ch. 3 : cylindre extrudé « jusqu'à » la face du dessus d'une boîte (h = 10, volume) |
| `revolution_sym.spec.js` | Black Book ch. 3 : demi-tour symétrique autour de l'axe de l'esquisse (boîte englobante) |
| `reseau_sym.spec.js` | Black Book ch. 4 : trois boîtes au pas de 30 centrées sur l'original (−30 à 50 en x, volume × 3) |
| `epaisseur.spec.js` | Black Book ch. 8 : bac à parois de 1 mm (coque), épaisseur minimale 1 mm, parois sous le seuil colorées |
| `oblong_centre.spec.js` | Black Book ch. 2 : oblong par le centre, extrudé (centré, volume) |
| `reseau_circ_sym.spec.js` | Black Book ch. 4 : deux boîtes à ±45° autour de z (réseau circulaire symétrique) |
| `frise.spec.js` | Double-clic sur une feature, cote modifiée ; marqueur glissé (corps présents à l'étape), menu contextuel « Revenir avant cette étape », lecteur |
| `vue.spec.js` | Cube de vue : face Dessus, flèches vers les faces voisines, orbite à la souris, vue de départ, face Avant |
| `export.spec.js` | Bouton STL : fichier téléchargé, STL binaire cohérent avec la pièce ; pièce en deux corps : un STL par corps ou un seul, 3MF en un objet qui garde les places ou un objet par corps |
| `export_couleurs.spec.js` | Plaque et lettres d'une autre couleur : couleur choisie au clic droit et gardée dans le code, 3MF à un filament par couleur, écrit pour PrusaSlicer ou OrcaSlicer, en place, par groupe encastré ou pièce par pièce |
| `lissage_raccord.spec.js` | Raccord tangent d'un lissage au départ d'un cylindre, puis évasé de 30° |
| `mecanisme.spec.js` | Bielle-manivelle : onglet MÉCANISME, animation (l'image change), curseur de mouvement, interférences |
| `tuto_demarrage.spec.js` | Audit UX : ouverture sur un document vide (carte de départ, Esquisse qui pulse), plaque extrudée, nom du document, exemple puis ↶, Nouveau |
| `tuto_extrusion_face.spec.js` | Audit UX (ch. 3, Extrude d'une face) : face cliquée puis E (Joindre), Extrusion puis face, Couper dans la matière (volume) |
| `tuto_parametres.spec.js` | Audit UX (ch. 6) : noms « Largeur », « Épaisseur totale » ramenés à des identifiants, « type » et doublon refusés dans le dialogue, paramètres non liés signalés, cote d'esquisse et hauteur liées (ƒx), aperçu direct |
| `tuto_navigateur.spec.js` | Audit UX (ch. 1, Browser / Timeline) : esquisse, face extrudée, perçage ; navigateur Esquisses + Corps (œil), trois étapes dans la frise seulement |
| `tuto_practical1.spec.js` | Black Book ch. 5, Practical 1 : cercles Ø50 et Ø20, rectangle par le centre 5 × 25, quatre ajustements (arcs coupés, diagonale de construction ignorée), extrusion de 25 : bague à alésage rainuré (volume) |
| `tuto_cotes_trace.spec.js` | Black Book ch. 5 (Practical 2, début) : rectangle par le centre 60 Tab 50 Entrée et cercle 20 Entrée tapés pendant le tracé, cotés d'office ; palette sous le navigateur ; plaque percée (volume) |
| `tuto_practical2.spec.js` | Black Book ch. 5, Practical 2 (plaque) : rectangle 50 × 60 tapé, axe en construction (X), ligne inclinée 70 / 80° (angle orienté), symétrique raccordée au coin, fermeture (contour reconnu), oblong par le centre 16 × 15 tapé, ajustement, extrusion (volume) |
| `tuto_flasque.spec.js` | Black Book ch. 5 (Practical 2, flasque) : esquisse sur la face avant, rectangle accroché au sommet de la face (point fixe), 50 × 35 et deux Ø10 tapés, extrusion jointe (volume) |
| `tuto_practical3.spec.js` | Black Book ch. 5, Practical 3 (sans les dents) : Ø100, Ø20, Ø8 tapés ; anneau Ø20/Ø8 extrudé seul (régions, symétrique 15), puis l'esquisse reprise du navigateur pendant Extrusion : couronne Ø100/Ø20 (symétrique 13, jointe) ; esquisse écrite une fois (volume) |
| `tuto_nervure_milieu.spec.js` | Black Book ch. 5 (Practical 2, fin) : plaque et flasque, plan milieu entre les faces latérales (seconde face vue au cube, pièce recadrée), esquisse dessus, triangle accroché aux sommets de la pièce projetés, extrusion symétrique : nervure (volume) |
| `tuto_rochet.spec.js` | Black Book ch. 5, Practical 3 (roue à rochet) : Ø100, Ø20, Ø8 ; dent (ligne + arc 3 points), réseau circulaire ×10, dix ajustements du Ø100 coupé par les lignes et les arcs, contour denté reconnu, extrusion |
| `tuto_practical4.spec.js` | Black Book ch. 5, Practical 4 (support de palier) : Ø70, Ø40, 3 × Ø20 tapés, arcs R20, lignes, congés R8 touchant le Ø70, sans ajuster ; dessin découpé en régions à l'extrusion : bride (12) puis anneau Ø70/Ø40 (50) de la même esquisse ; plan décalé YZ 24,5, oreille (Ø30, Ø15, lignes tangentes) extrudée de 14, symétrie par YZ (volumes) |
| `tuto_cendrier.spec.js` | Black Book ch. 5, Practice 1 (cendrier) : disques Ø60 × 3 et Ø50 × 15 (plan XY du navigateur), sphère R10 coupée, rainure (tuyau Ø4,5 coupé), réseau circulaire ×3 qui coupe aussi (volume) |
| `tuto_coude.spec.js` | Black Book ch. 5, Practice 2 (coude) : sur le plan XZ, ligne, arc R20 par le centre, ligne ; Tuyau Ø40 paroi 2 qui suit l'arc (balayage lisse, volume) |
| `tuto_axe.spec.js` | Black Book ch. 5, Practice 3 (axe tourné) : demi-profil de huit côtés sur le plan XZ, Révolution autour de l'axe y de l'esquisse (volume, hauteur 110) |
| `tuto_rotule.spec.js` | Black Book ch. 5, Practice 4 (rotule) : tige Ø20 × 60, six pans 25,4 sur plats tapé au tracé, col Ø17 × 3, boule R18,75 (volume) |
| `tuto_chaine.spec.js` | Black Book ch. 5, Practice 5 (chaîne) : maillon = tuyau Ø5 le long d'un oblong (contour fermé balayé en deux moitiés), copie tournée de 90° et décalée (Déplacer, Copie), réseau ×2 du premier maillon (volume) |
| `tuto_terminer.spec.js` | Retour de Marc : « Terminer l'esquisse » enregistre sans extruder (retour au solide) ; E extrude ensuite la dernière esquisse libre ; « Extruder » de l'onglet Esquisse fait les deux |
| `tuto_accroches.spec.js` | Retour de Marc : accroches de Fusion en esquisse : origine du plan (point fixe), croisement de deux lignes (sur les deux), intersection ligne-cercle (sur le cercle), anneau d'accroche au survol |
| `tuto_humain_practical1.spec.js` | Practical 1 au clic humain (décalé de quelques pixels, `humanClick`) : plan XY visé, centres accrochés à l'origine, saisies tapées, Terminer (esquisse visible), E, 25 ; comparaison avec le livre : page « Practical 1 côte à côte » |
| `tuto_humain_practical2.spec.js` | Practical 2 au clic humain, figure par figure : ligne de 70 à 80° tapée au tracé, symétrie, Terminer puis E aussitôt, flasque sur la face du bout (esquisse à l'endroit, −5 tapé), plan milieu, nervure d'une seule ligne jusqu'à la pièce |
| `tuto_humain_practical3.spec.js` | Practical 3 au clic humain : arc coté R60 et 35, réseau ×10 (ligne courte sélectionnée sous sa cote), moyeu puis couronne par Répéter l'extrusion au clic droit (esquisse redessinée) ; esquisse écrite par paquets (pas de « Stack overflow ») |
| `tuto_humain_practical4.spec.js` | Practical 4 à la lettre du livre, geste pour geste : Horizontaux/Verticaux sur deux cercles, arcs par trois points rendus concentriques, congés R8 tangents au Ø70 (Tangents arc-cercle), Ajuster jusqu'au départ d'un congé (entièrement contrainte) ; Répéter l'extrusion au clic droit ; oreille avec Coupe de la pièce et Intersecter, lignes posées sur la section, -14, -14, -4 en coupe, symétrie du corps (volumes à chaque étape) |
| `faces_stables.spec.js` | Bossage sur un flanc, puis l'esquisse du dessous change (trou supprimé, congé) : le bossage reste sur son flanc (`Face.on extrusion1 "p2-p3"`) ; une face disparue est signalée par son nom |
| `tuto_face_parametrique.spec.js` | Esquisse sur la face du dessus d'une boîte : écrite sur `Face.on boite1 "haut"` ; la hauteur (paramètre) passe de 10 à 30, le bossage esquissé suit ; l'esquisse se rouvre sur la face |
| `tuto_humain_ch6_crochet.spec.js` | Black Book ch. 6, Practical 1 (crochet) à la lettre : ligne partie du quadrant du Ø120, arc 3 points, ajuster, congé R20 entre la ligne et le cercle ; plan décalé au haut du chemin, profil Ø25, commande Balayage hors esquisse (chemin puis profil), congé de 10 sur le bord rond du bout, cliqué |
| `tuto_humain_ch6_ecrou.spec.js` | Black Book ch. 6, Practical 2 (écrou papillon) au clic humain : paramètre D, trapèze accroché à l'axe x et coté en expressions de D, révolution, aile cotée en D (tangentes au rond), symétrie ; toute la pièce suit D = 8, 12, 14, 10 (volume contrôlé), puis filetage intérieur M10 |
| `tuto_humain_practice6.spec.js` | Black Book ch. 5, Practice 6 (équerre à oreilles) au clic humain : demi-pièce, trou à 20 et 27,5 des bords, symétrie de toute la pièce, logement tourné à 45° (volume, boîte) |
| `tuto_humain_practice7.spec.js` | Black Book ch. 5, Practice 7 (bloc à filetage) au clic humain : demi-section à angles cotés, logement dans la pente, symétrie, tige filetée M60 × 5,5, fente esquissée sur la face vue (volume, boîte) |
| `tuto_humain_practice8.spec.js` | Black Book ch. 5, Practice 8 (coulisseau) au clic humain : demi-profil tapé, symétrie, bloc sur le dessus, perçages Ø20 et Ø10 borgnes par leurs distances aux bords (volume, boîte) |
| `tuto_humain_practice9.spec.js` | Black Book ch. 5, Practice 9 (levier) au clic humain : deux cercles et leurs tangentes, bossages par les régions de l'esquisse reprise, nervure de paroi à paroi, trous au centre des bords ronds (volume, hauteurs) |
| `tuto_humain_practice10.spec.js` | Black Book ch. 5, Practice 10 (vis à tête conique) au clic humain : révolution puis filetage M50 × 4 sur 60 d'une face cylindrique (volume) |
| `tuto_humain_ch6_practice1.spec.js` | Black Book ch. 6, Practice 1 (bielle) au clic humain : plaques à oreilles (R13, cinq R72), corps (R83, R35), dessus en R78 et pente, rainure à âme, alésages (volume à chaque étape, boîte, trous) |
| `pliage.spec.js` | cube imprimé à plat : cinq charnières « en place » au clic, étapes, pliage, contrôle (serré, collision), dépliage, plaque tirée ; groupe articulé renommé, déplacé, copié |
| `esquisse_touche_e.spec.js` | E en esquisse ouvre l'extrusion sans s'écrire dans le champ Distance |
| `esquisse_conge_courbes.spec.js` | congé entre deux cercles, un cercle et une ligne, rayon impossible refusé ; angle tapé de 1,5° gardé ; côté de contour symétrisé resté du profil |
| `tuto_humain_ch6_practice2.spec.js` | Black Book ch. 6, Practice 2 (écrou annulaire) au clic humain : plan décalé, extrusions et cotes en expressions de D ; D = 5, 6, 8, 10 (boîte, volume en D³) |
| `tuto_humain_ch9_avion.spec.js` | Black Book ch. 9, Practical 1 (avion jouet) au clic humain : ellipses aux axes tapés, quart d'ellipse par Ajuster, lignes accrochées aux points de tangence, cotes depuis l'origine, zoom à la molette sous le curseur, lissages entre plans, aile copiée par symétrie d'un clic sur la pièce, pare-brise coupé ; STL fermé, envergure, volume, symétrie |
| `tuto_humain_ch9_souris.spec.js` | Black Book ch. 9, Practice 1 (souris) au clic humain : profil de lignes et d'arcs (dos tangent), extrusion symétrique, creux lissé entre une face et un plan décalé, copié en creux par symétrie, fente sur la face inclinée, molette en tore d'axe Y ; STL fermé, profondeurs |
| `tuto_humain_ch9_bouteille.spec.js` | Black Book ch. 9, Practice 2 (bouteille) au clic humain, aux cotes du plan : demi-profil entièrement contraint, révolution, coque de 1 mm (goulot en `Face.on revolution1 "p8-p9"`), bouchon à 0,3 mm de jeu, languette par régions cliquées ; STL fermé, paroi, fond, col, jeu |
| `tuto_humain_ch9_cruche.spec.js` | Black Book ch. 9, Practical 2 (cruche) au clic humain : cinq plans décalés chaînés (distance tapée aussitôt), bec par deux cercles ajustés l'un contre l'autre, lissage lisse des six profils, anse balayée le long d'un arc, coque de 1 mm du lissage seul ; STL exporté relu (`geometry.js`) : fermé, volume, paroi et fond de 1 mm, intérieur dégagé |
| `tuto_humain_ch2_practical1.spec.js` | Black Book ch. 2, Practical 1 au clic humain : contour de huit lignes à longueurs tapées, calées sur l'horizontale ou la verticale quand le curseur en est proche ; esquisse entièrement contrainte |
| `tuto_humain_ch7_poignee.spec.js` | Black Book ch. 7, Practical 1 (poignée) au clic humain, depuis un document vide : moyeu, composant « poignée » tourné, encastrement par clic sur deux bords ronds, copie, second encastrement ; position au centième, aucune interférence, jeux, 3MF |
| `tuto_humain_ch7_f1_1…5` | Black Book ch. 7, Practical 2 (répartiteur de freinage) au clic humain, en cinq étapes (la troisième en deux fichiers) : support et barre filetée M14, vérin, liaisons cliquées, second côté copié et barre en vis de pas 2 (un tour : 2 mm), butées, collisions sur ±540°, jeux, 3MF |
| `tuto_humain_ch7_moteur_1…4` | Black Book ch. 7, Practice 1 (moteur) au clic humain, en quatre étapes (la troisième en trois fichiers) : seize pièces, trois engrenages coniques, l'arbre moteur mène les deux galets ; aucune collision sur un tour, jeux, 3MF |
| `tuto_humain_ch7_vilebrequin_1…7` | Black Book ch. 7, Practice 2 (vilebrequin) au clic humain, en sept étapes (les 4, 5 et 6 en plusieurs fichiers, moins de 2 min chacun en CI) : vingt pièces, bielles sur les manetons, coussinets, quatre pistons guidés (boucles fermées) ; course égale à la formule, aucune collision sur un tour, jeux, 3MF |
| `impression_mecanismes.spec.js` | Répartiteur, moteur et vilebrequin du ch. 7 : « 3MF, pièces à plat » pose chaque pièce à z = 0, sans chevauchement |
| `engrenage.spec.js` | Commande Engrenage : roue droite et roue conique |
| `tuto_humain_ch2_practical2.spec.js` | Black Book ch. 2, Practical 2 au clic humain : Arc tangent de rayon tapé (fin accrochée à l'axe y), congé dans un tracé ouvert, sélection par fenêtre puis symétrie, écart entre deux parallèles ; entièrement contrainte, trois régions |
| `esquisse_angle.spec.js` | Outil Cote : angle dessiné entre deux lignes qui se touchent (proposé à sa mesure, affiché, modifié et relu tel quel) ; point + ligne = distance au côté |
| `tuto_humain_ch2_practical3.spec.js` | Black Book ch. 2, Practical 3 au clic humain : 35 à 93° et 7 à 140° tapés (angles dessinés), symétrie par fenêtre, trois arcs tangents R10, R22, R7, tangente et verticale, écart 22 |
| `esquisse_accroche_cede.spec.js` | Alignement de quadrant posé d'office qui cède devant une tangence choisie ensuite (pas d'incompatibilité) |
| `tuto_humain_ch2_practice1.spec.js` | Black Book ch. 2, Practice 1 au clic humain : quatre congés R8 voisins, oblong tapé calé à l'horizontale, rectangle à congés R2, centres sur l'axe y cotés ; entièrement contrainte |
| `tuto_humain_ch2_practice2.spec.js` | Black Book ch. 2, Practice 2 au clic humain : contour de onze lignes tapées, Arc tangent R20 concave dont la fin tombe sur le bout d'une ligne existante, carré et trous |
| `tuto_humain_ch2_practice3.spec.js` | Black Book ch. 2, Practice 3 au clic humain : contour de douze lignes tapées, séparations, cercles concentriques et quatre trous |
| `tuto_humain_ch2_practice4.spec.js` | Black Book ch. 2, Practice 4 au clic humain : profil de chape en U de vingt-quatre lignes tapées, congés R15 et R6 ; entièrement contraint |
| `tuto_coin_de_face.spec.js` | Point accroché à un coin de la face d'appui : écrit `Face.corner_x/y boite1 1 i`, il suit la face ; la largeur (paramètre) double, le bossage reste dans le coin ; l'esquisse se rouvre |
| `tuto_regions_clic.spec.js` | Comme dans Fusion : pendant l'extrusion, régions choisies d'un clic dans la vue (anneau seul, puis la couronne ajoutée) |
| `robustesse_*.spec.js` | Chasse aux bugs (gestes hors des tutoriels, pertes de travail, résultats faux), un fichier par thème (dialogues, valeurs tapées, fichiers et feuilles, dessins et polices lus, travail gardé, faces, évaluation, affichage) : un test par défaut corrigé, rouge avant sa correction. |
| `securite.spec.js` | Site public : un modèle reçu n’envoie rien sur le réseau et ne lit pas les fichiers gardés ; 3MF piégé refusé. |
| `historique.spec.js` | Pile verticale : esquisses, plans et cotes lisibles, esquisse montrée sur la pièce, menu ⋯, flèches, retour en arrière ; étape en erreur en rouge ; assemblage groupé par pièce, 60 étapes, petit écran, navigateur replié |
| `frise_ordre.spec.js` | Frise réordonnée par glisser : poche passée avant la seconde boîte (volume), base immobile, Ctrl+Z |
| `ch3_extrusion_options.spec.js` | Black Book ch. 3 (Extrude) au clic humain : deux côtés, découpe traversante, paroi mince, départ sur une face qui suit la hauteur (volumes du STL) ; tableau des outils : `docs/couverture-ch3-ch4.md` |
| `ch4_bossage.spec.js` | Black Book ch. 4 (Boss) au clic humain : quatre fûts M3 à insert nervurés aux coins d’une plaque, trous borgnes relus dans le STL, qui suivent l’épaisseur ; taille sans insert refusée |
| `ch4_clip.spec.js` | Black Book ch. 4 (Snap Fit) au clic humain : couvercle à deux crochets, corps à deux logements ; jeu de 0,2 et recul de la lame relus dans les deux STL ; clip trop court refusé |
| `ch4_motif.spec.js` | Black Book ch. 4 (Geometric Pattern) au clic humain : paroi d’un bac ajourée d’hexagones sans toucher celle du fond, ronds dans la zone d’une esquisse et recalculés quand sa cote change (nombre de trous lu dans le STL) |
| `ch4_reseaux.spec.js` | Black Book ch. 4 (Circular Pattern, Pattern on Path) au clic humain : trous autour d’un moyeu décentré dont on clique le flanc, une copie omise dans la vue ; trous le long du contour d’une face, à 5 mm du bord ; étendue totale ; chemin ouvert dessiné en esquisse |
| `ch4_symetrie.spec.js` | Black Book ch. 4 (Mirror) au clic humain : pièce complétée par symétrie sur une de ses faces, qui suit sa longueur ; feature en miroir d’un plan de construction (positions et volume du STL) |
| `ch3_plans.spec.js` | Black Book ch. 3 (Tangent Plane, Plane at Angle, Plane Along Path) au clic humain : trou borgne sur un plan tangent à un arbre, fût sur une face tournée autour de son arête, fût au bout d’un chemin en L (positions relues dans le STL) |
| `ch3_ressort_balayage.spec.js` | Black Book ch. 3 (Coil, Sweep, Loft) au clic humain : ressort conique à gauche de section carrée, balayage vrillé, réduit et partiel, lissage d’un profil jusqu’à une pointe (volumes du STL) |
| `ch3_texte_arbre.spec.js` | Black Book ch. 3 (Emboss) au clic humain : texte gravé autour d’un arbre, puis en relief le long de son axe (profondeur et longueur relues dans le STL) |
| `ch3_intersection.spec.js` | Black Book ch. 3 (Intersect, extrusion en intersection) au clic humain : la coupe d’un arbre par le plan d’esquisse devient un profil, prolongé puis intersecté |
| `ch3_lissage_regle.spec.js` | Black Book ch. 3 (Loft) au clic humain : trois carrés empilés, flancs réglés, volume des deux troncs de pyramide |
| `debutant_porte_cles.spec.js` | Second passage d’un débutant : prénom accentué d’un porte-clés (aperçu en forme de lettres, vide entre lettres mesuré dans le STL), mode d’emploi de l’outil d’esquisse, double-clic, Réseau sans sélection |
| `esquisse_dessous.spec.js` | Esquisse sous une pièce posée sur XY : la face l’emporte sur le plan confondu, qui se prend toujours à côté de la pièce |
| `ch4_percage_types.spec.js` | Black Book ch. 4 (Hole) au clic humain : perçage borgne à fond plat, fraisure à 90° traversante (cotes et volumes du STL) |
| `pieces_equerre`, `pieces_boitier`, `pieces_organiseur`, `pieces_support`, `pieces_bouton`, `pieces_tournees` (poulie, adaptateur), `pieces_atelier` (passe-câble, pince, pied réglable) | Dix objets utiles à imprimer, au clic humain depuis un document vide (`atelier.js`), cotes fixées d'avance en fonction de paramètres ; puis trois paramètres changés, encombrement et volume comparés au calcul à la main |

## Longs exercices en étapes

Un exercice de plus d'une minute est coupé en fichiers `NOM_1…`, `NOM_2…`, lancés séparément en CI.
Le scénario qui finit une étape vérifie que le code obtenu au clic est celui de `etapes/NOM_k.ml`
(`etape`, `lib7.js`) ; le suivant ouvre ce fichier (`reprendre`) et continue : la chaîne reste
prouvée depuis le document vide. Après un changement voulu : `ETAPES=1 npx playwright test NOM`
récrit les fichiers, à relire avant de les valider.
