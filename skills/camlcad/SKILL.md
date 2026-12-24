---
name: camlcad
description: Écrire un fichier de modèle camlcad (.ml, CAO paramétrique en OCaml pour l'impression 3D et les mécanismes) qui s'ouvre tel quel dans l'éditeur camlcad. À utiliser quand on demande une pièce, un boîtier, un support, un engrenage, une charnière ou un mécanisme « pour camlcad » ou en OCaml paramétrique.
---

# Écrire un fichier camlcad

camlcad est une CAO paramétrique où **le code OCaml est la seule source de vérité**. L'éditeur
(https://marcdefalco.github.io/camlcad/) compile le fichier, affiche la pièce ou anime le mécanisme,
montre une étape par `let%feat` et un curseur par `let%param`. Livrable : **un seul fichier `.ml`
complet**, que l'utilisateur ouvre par *Fichier > Ouvrir…* ou colle dans le panneau Code.

Avant d'écrire, lire `references/api.md` (signatures exactes ; ce qui n'y est pas n'existe pas),
`references/mecanismes.md` si quelque chose bouge, se clipse, se replie ou a plusieurs couleurs, `references/impression-3d.md` pour les cotes. Puis
partir de l'exemple le plus proche : tous compilent et sont vérifiés (solides fermés, course sans
contact, sauf les dents d'un clip au passage).

| Exemple | Montre |
|---|---|
| `examples/boitier.ml` | boîtier de carte électronique : coins arrondis, bossages de vis, grille d'aération, ouverture de connecteur, couvercle vissé |
| `examples/equerre.ml` | esquisse contrainte `let%sketch` sur `Plane.xz`, gousset, trous fraisés |
| `examples/molette.ml` | révolution, réseau circulaire, taraudage ISO, texte gravé |
| `examples/boite_clipsee.ml` | couvercle à crochets (`Snap`), retourné par son port, texte gravé sous une pièce |
| `examples/porte_nom.ml` | deux couleurs : texte en vraie police incrusté à fleur, chanfrein du tour d'une face |
| `examples/boite_a_plat.ml` | boîte imprimée à plat puis repliée : charnières en place, étapes de pliage |
| `examples/reducteur.ml` | engrenages : phase, couplages, roues clipsées sur leurs axes |
| `examples/coffret.ml` | charnière imprimée en place, deux coques |
| `examples/boite_vissee.ml` | filets imprimés, liaison vis, pièce retournée pour l'impression |
| `examples/quatre_barres.ml` | boucle fermée, poses de départ, bras superposés |
| `examples/came.ml` | loi de mouvement, glissière en queue d'aronde |

## Structure

```ocaml
(* Plaque percée. S'imprime à plat, sans support. *)
open Cad
open Geom

let model : Shape.t Doc.t =
  let%param longueur = 60. [@range 20., 150.] [@unit "mm"] in
  let%param epaisseur = 4. [@range 2., 10.] [@unit "mm"] in
  let%param diametre = 5. [@range 2., 10.] [@unit "mm"] in
  let%param trous = 3 [@range 1, 6] in
  let pas = longueur /. float trous in
  if pas < diametre +. 2. then Doc.fail "trous trop serrés : allongez la plaque ou réduisez leur nombre"
  else
    let%feat plaque = Shape.cube (V3.v longueur 20. epaisseur) in
    let%feat percages =
      let trou i =
        Shape.(cylinder ~r:(diametre /. 2.) ~h:(epaisseur +. 2.) () |> translate (V3.v ((float i +. 0.5) *. pas) 10. (-1.)))
      in
      Shape.union (List.init trous trou)
    in
    let%feat piece = Shape.(plaque - percages) in
    Doc.return piece
```

- Une valeur **`model`** au niveau supérieur, annotée `Shape.t Doc.t` (une pièce, ou plusieurs corps
  posés côte à côte) ou `Assembly.t Doc.t` (mécanisme, ou pièce en plusieurs couleurs, avec `open Cad_mech`).
- `let%param nom = valeur [@range min, max] [@unit "mm"] in` : la valeur est un **littéral**, seul dans
  l'expression. Flottant pour une cote (`5.`, bornes flottantes), entier pour un compte (`3`, bornes
  entières, rend un `int`). Unités : `"mm"`, `"°"` ; aucune pour un compte ou un rapport. `let%param f = 0.4` sans
  bornes n'a pas de curseur. Pas de booléen : un entier 0/1, et `Shape.empty` si l'option est absente.
- `let%feat nom = solide in` : une étape de la frise, au nom parlant et unique. Le résultat final en est
  une aussi. Noms en minuscules sans accent, hors mots-clés OCaml (`module_` et non `module`).
- `let%sketch p = profil ~cote in` : résout une fonction qui rend `Sketch.region Sketch.t`, et donne un
  `Profile.t`.
- Le reste est de l'OCaml ordinaire entre les `let%` : calculs, fonctions locales ou de niveau
  supérieur, `if … then Doc.fail "message" else` suivi de la suite. Le `let%` ne s'emploie que dans
  `model` (ou une fonction qui rend un `Doc.t`), jamais dans l'expression d'un `let%feat`.
- Bibliothèque standard OCaml, `Cad`, `Geom`, `Cad_parts`, `Cad_mech` ; aucune autre.

## Ce qui fait échouer

- **Arithmétique flottante** : `+. -. *. /.`, `float i`, `2. *. r`, et parenthèses autour d'un argument
  négatif : `V3.v (-1.) 0. (-.h)`.
- Le `()` final de `Shape.cylinder ~r ~h ()`, `Profile.rect ~w ~h ()` et des fonctions de `Cad_parts` à
  arguments optionnels.
- `Shape.rotate` tourne autour de **l'origine** : tourner d'abord, translater ensuite. +90° autour de Y
  amène l'axe Z sur +X ; −90° autour de X l'amène sur +Y.
- Un profil extrudé monte de z = 0 à h. `|> place Plane.xz` le met debout, face à soi, et l'extrude vers
  **−Y** : le décaler par `Plane.offset`.
- Un outil de coupe **dépasse** la matière de 1 mm ; deux corps à réunir **se pénètrent** (0,01 mm au
  moins) : des faces seulement confondues laissent une peau ou deux morceaux.
- Congé et chanfrein 3D : seulement sur le tour entier d'une face plane (`Cad_parts.Edges`). Sinon,
  arrondi vertical par `Profile.offset`, chanfrein par le profil d'une révolution, `~scale_top` ou `~taper`.
- **Les bornes des paramètres** : l'utilisateur ira aux deux bouts de chaque curseur. Lier les cotes
  dépendantes par le calcul, resserrer les `[@range]`, et pour les combinaisons impossibles,
  `Doc.fail` avec un message qui dit quoi changer, **avant** la construction. Une fonction de
  bibliothèque qui refuse une cote lève `Invalid_argument` : l'éditeur l'affiche, mais moins clairement.

## Impression 3D

- Pièce (`Shape.t`) posée à **z = 0**, plus grande face plane en bas, dessinée dans sa position d'impression.
  Plusieurs corps : côte à côte, tous à z = 0, écartés de 5 mm au moins.
- Parois ≥ 1,2 mm (2 mm pour un boîtier), surplombs ≤ 45°, ponts courts.
- Jeu : un `let%param` par usage ; 0,2 mm pour un emboîtement, 0,3 pour ce qui bouge ou se visse,
  0,15 à 0,2 entre dents d'engrenage, 0,5 autour d'une carte ou d'un objet du commerce.
- L'éditeur contrôle surplombs, épaisseurs, corps que la hauteur de couche souderait et interférences :
  *Impression 3D* et *Interférences*.

## Démarche

1. Fixer la fonction, l'encombrement, les interfaces (vis, axes, carte, pièces voisines) et
   l'orientation d'impression. Si une cote manque, en choisir une plausible et le dire.
2. Écrire les paramètres, puis les étapes dans l'ordre : corps, ajouts, enlèvements, résultat.
3. Relire en calculant à la main : l'encombrement, le z minimal de chaque corps, un jeu réel, et chaque
   paramètre à ses deux bornes.
4. Vérifier chaque appel dans `references/api.md` (labels, `()`, ordre des arguments).
5. Livrer le fichier, puis en quelques lignes : paramètres principaux, orientation d'impression, ce qui
   est à mesurer au premier essai (jeux).

Avec le dépôt camlcad sous la main, `scripts/verifier-modele.sh fichier.ml` compile le modèle, contrôle
chaque solide, la course du mécanisme et tous les paramètres à leurs bornes.
