# Couverture des chapitres 3 et 4 (Fusion 360 Black Book)

Chaque outil présenté dans ces deux chapitres, avec ses options, comparé à camlcad. Le but
n'est pas de copier Fusion : un outil absent n'est ajouté que s'il sert l'impression 3D ou les
mécanismes. « Testé » : un scénario de `test_ui/` ou une suite OCaml vérifie la géométrie.

- **testé** : présent, vérifié par le scénario cité ;
- **non testé** : présent, sans contrôle dédié ;
- **à faire** : absent et utile ici ;
- **sans intérêt** : absent, et laissé de côté (raison donnée).

## Chapitre 3 : esquisse 3D, sélection, solides, construction

| Outil | Option | État | Scénario ou raison |
|---|---|---|---|
| Esquisse 3D | lignes hors d'un plan | sans intérêt | un cadre filaire ne s'imprime pas ; un chemin 3D s'écrit dans le code (`Shape.sweep` prend des points 3D) |
| Sélection | clic, fenêtre en esquisse | testé | `tuto_humain_ch2_practical2` |
| Sélection | lasso, peinture, par nom, taille, limites, graine | sans intérêt | la frise, le navigateur et le clic suffisent à la taille des pièces visées |
| Extrusion | distance, flèche, régions, opposé, symétrique | testé | `esquisse`, `fleche`, `tuto_regions_clic`, `tuto_practical3` |
| Extrusion | dépouille | testé | `depouille` |
| Extrusion | jusqu'à une face, qui suit les paramètres | testé | `jusqua` |
| Extrusion | deux côtés de longueurs différentes | testé | `ch3_extrusion_options` |
| Extrusion | traversant | testé | `ch3_extrusion_options` |
| Extrusion | départ décalé, ou depuis une face (qui suit) | testé | `ch3_extrusion_options` |
| Extrusion | paroi mince (intérieure, extérieure, centrée) | testé | `ch3_extrusion_options` (intérieure) |
| Extrusion | joindre, couper | testé | `esquisse` |
| Extrusion | intersection | testé | `ch3_intersection` |
| Extrusion | préréglages de dialogue | sans intérêt | les paramètres du document jouent ce rôle |
| Révolution | axe de l'esquisse ou ligne, angle, symétrique | testé | `construction`, `tuto_axe`, `revolution_sym` |
| Révolution | deux angles différents, jusqu'à un objet | sans intérêt | rare ; symétrique et Déplacer couvrent le besoin |
| Balayage | profil le long d'un chemin plan | testé | `balayage`, `tuto_coude` |
| Balayage | torsion, longueur partielle, échelle à l'arrivée | testé | `ch3_ressort_balayage`, `parts_geom.ml` |
| Balayage | rail ou surface guide | sans intérêt | le lissage à plusieurs profils donne ces formes |
| Plan | décalé (plan ou face, chaîné) | testé | `construction`, `tuto_humain_ch9_cruche` |
| Plan | à un angle, autour d'un axe d'origine | testé | `construction2` |
| Plan | à un angle, autour d'une arête de la pièce | testé | `ch3_plans` |
| Plan | tangent à un cylindre, en un point | testé | `ch3_plans` |
| Plan | milieu | testé | `construction2`, `tuto_nervure_milieu` |
| Plan | par trois points | testé | `plan3` |
| Plan | par deux arêtes | sans intérêt | trois points donnent le même plan |
| Plan | le long d'un chemin | testé | `ch3_plans` |
| Axe | cylindre, arête, deux points, deux plans, normale à une face | sans intérêt | pas comme objets : cylindre et arête se cliquent là où un axe sert (réseau, plan à un angle) |
| Point | sommet, centre, intersections | testé | accroches de l'esquisse et clics sur la pièce : `tuto_accroches`, `plan3` |
| Projeter | contour d'une face sur l'esquisse | testé | `esquisse_supprimer` |
| Intersection | coupe de la pièce par le plan d'esquisse | testé | `ch3_intersection` |
| Projeter | géométrie 3D incluse, sur une surface, courbe d'intersection | sans intérêt | suppose des courbes 3D |

## Chapitre 4 : modélisation avancée

| Outil | Option | État | Scénario ou raison |
|---|---|---|---|
| Lissage | deux ou plusieurs profils, flancs lisses | testé | `lissage`, `tuto_humain_ch9_cruche` |
| Lissage | flancs réglés à plusieurs profils | testé | `ch3_lissage_regle` |
| Lissage | jusqu'à une pointe | testé | `ch3_ressort_balayage`, `parts_geom.ml` |
| Lissage | rails, ligne centrale, conditions de tangence | sans intérêt | des profils intermédiaires suffisent |
| Nervure | mur sur le plan ; dans le plan jusqu'à la pièce | testé | `nervure`, `tuto_humain_practical2` |
| Âme (Web) | plusieurs lignes d'un coup | testé | `nervure` (deux lignes en croix) |
| Relief (Emboss) | texte sur une face plane, en relief ou gravé | testé | `texte` |
| Relief (Emboss) | dessin quelconque sur une face plane | testé | c'est une extrusion : `tuto_extrusion_face` |
| Relief (Emboss) | sur une face cylindrique | testé | `ch3_texte_arbre`, `parts_geom.ml` |
| Perçage | simple, lamage, traversant | testé | `features` |
| Perçage | taraudé | testé | `filetage` |
| Perçage | fraisure, borgne | testé | `ch4_percage_types` |
| Perçage | plusieurs, aux points d'une esquisse | testé | `percages_points` |
| Perçage | cotes depuis les bords | en cours | PR 70 |
| Filetage | tige ISO | testé | `filetage` |
| Filetage | face cylindrique cliquée | en cours | PR 70 |
| Boîte, cylindre, sphère, tore | dimensions, position | testé | `features`, `edition`, `tuto_cendrier`, `pousser` |
| Ressort | rayon, fil, pas, tours | testé | `pousser` |
| Ressort | hauteur, sens à gauche, conique, section carrée | testé | `ch3_ressort_balayage`, `parts_geom.ml` |
| Tuyau | plein, creux, chemin ouvert ou fermé | testé | `tuyau`, `tuto_coude`, `tuto_chaine` |
| Tuyau | section carrée ou triangulaire | sans intérêt | c'est un balayage |
| Réseau | rectangulaire, deux directions, symétrique | testé | `features`, `reseau_sym` |
| Réseau | circulaire autour d'un axe d'origine | testé | `tuto_cendrier`, `reseau_circ_sym` |
| Réseau | circulaire autour d'un cylindre de la pièce, cliqué | testé | `ch4_reseaux`, `parts_geom.ml` |
| Réseau | étendue totale au lieu du pas ; copies omises d’un clic | testé | `ch4_reseaux` |
| Réseau | le long du contour d'une face ou d'une esquisse, d'un chemin ouvert | testé | `ch4_reseaux`, `parts_geom.ml` |
| Réseau | géométrique : trous répartis sur une face ou dans une esquisse | testé | `ch4_motif`, `parts_geom.ml` |
| Symétrie | plan d'origine | testé | `features` |
| Symétrie | plan de construction ou face de la pièce | testé | `ch4_symetrie` |
| Épaissir, remplissage de frontière | | sans intérêt | supposent des surfaces ; paroi mince et coque les remplacent |
| Forme libre, feature de base, circuit imprimé | | sans intérêt | hors du modèle paramétrique en code |
| Règles plastiques | | sans intérêt | propres au moulage par injection |
| Clip (Snap Fit) | crochet et logement assortis, démontable ou définitif, allongement affiché | testé | `ch4_clip`, `parts_geom.ml` |
| Clip (Snap Fit) | crochet et boucle, choix des deux corps en une fois | sans intérêt | un document camlcad porte une pièce : le logement se pose dans l’autre |
| Bossage (Boss) | fût de vissage (vis, insert, passage), borgne, nervures, aux quatre coins | testé | `ch4_bossage`, `parts_geom.ml` |
| Bossage (Boss) | visserie dessinée, demi-emboîtement des deux côtés | sans intérêt | la vis ne s’imprime pas ; un lamage fait l’autre côté |
| Appui (Rest) | méplat sur une surface | sans intérêt | une extrusion coupée le fait |
