# Référence de l'API camlcad (signatures réelles)

Tirée des `.mli` du dépôt. Unités : **mm et degrés**. Tout ce qui n'est pas listé ici
n'existe pas : ne pas inventer de fonction (pas de `fillet`, `chamfer`, `hull`, `text`
3D, `hole`… dans `Shape`).

## Modules accessibles

| Chemin | Après `open Cad` | Après `open Geom` | Rôle |
|---|---|---|---|
| `Cad.Doc` | `Doc` | | monade du document (paramètres, features) |
| `Cad.Shape` | `Shape` | | solides symboliques |
| `Cad.Profile` | `Profile` | | profils 2D |
| `Cad.Sketch` | `Sketch` | | esquisses contraintes |
| `Cad.Face` | `Face` | | faces planes d'un solide, repère d'esquisse sur une face |
| `Cad.Loc` | `Loc` | | positions (`Loc.of_pos __POS__`) |
| `Geom.V2`, `Geom.V3` | | `V2`, `V3` | vecteurs |
| `Geom.Frame`, `Geom.Plane` | | `Frame`, `Plane` | repères, plans d'esquisse |
| `Cad_parts.Gear`, `.Thread`, `.Text`, `.Boss`, `.Snap`, `.Grid`, `.Repeat`, `.Swept` | | | engrenages, filetages, texte, bossages de vissage, clips, motifs de trous, réseaux, ressorts et balayages vrillés |
| `Cad_mech.Part`, `.Joint`, `.Assembly` | | | mécanismes (`open Cad_mech`) |

## Geom

```ocaml
(* V2 *)  type t = { x : float; y : float }
val V2.v : float -> float -> V2.t          val V2.zero : V2.t
val V2.add / sub : t -> t -> t             val V2.scale : float -> t -> t
val V2.rotate : deg:float -> t -> t        val V2.norm / dot / dist / normalize

(* V3 *)  type t = { x : float; y : float; z : float }
val V3.v : float -> float -> float -> V3.t
val V3.zero, V3.ex, V3.ey, V3.ez : V3.t
val V3.add / sub / cross : t -> t -> t     val V3.scale : float -> t -> t
val V3.of_v2 : ?z:float -> V2.t -> V3.t    val V3.neg / norm / normalize / dot / dist

(* Frame : repère orthonormé direct = position + transformation local -> monde *)
val Frame.world : Frame.t
val Frame.at : float -> float -> float -> Frame.t          (* translation pure *)
val Frame.make : origin:V3.t -> x:V3.t -> z:V3.t -> Frame.t (* z prioritaire, y = z × x *)
val Frame.translate : V3.t -> Frame.t -> Frame.t           (* dans le repère monde *)
val Frame.rotate : axis:V3.t -> deg:float -> Frame.t -> Frame.t (* axe par l'origine du monde *)
val Frame.compose : Frame.t -> Frame.t -> Frame.t           (* compose a b : b puis a *)
val Frame.inverse : Frame.t -> Frame.t
val Frame.apply : Frame.t -> V3.t -> V3.t
val Frame.origin / x_axis / y_axis / z_axis : Frame.t -> V3.t

(* Plane = Frame.t : (x, y) local porte l'esquisse, z local = direction d'extrusion *)
val Plane.xy : Plane.t   (* dessus : x = X, y = Y, extrusion +Z *)
val Plane.xz : Plane.t   (* face : x = X, y = Z, extrusion −Y (plan XZ de l'éditeur) *)
val Plane.yz : Plane.t   (* droite : x = Y, y = Z, extrusion +X *)
val Plane.zx : Plane.t   (* x = Z, y = X, extrusion +Y *)
val Plane.offset : float -> Plane.t -> Plane.t (* décale le long de la normale *)
```

## Doc (monade du document)

```ocaml
type 'a t
val return : 'a -> 'a t
val bind : 'a t -> ('a -> 'b t) -> 'b t
val map : ('a -> 'b) -> 'a t -> 'b t
module Syntax : sig  (* let*, let+, and*, and+ *) end
val param : ?loc:Loc.t -> ?range:float * float -> ?unit_:string -> string -> float -> float t
val feature : ?loc:Loc.t -> ?suppressed:bool -> name:string -> Shape.t -> Shape.t t
val fail : ?loc:Loc.t -> string -> 'a t
val run : ?overrides:(string * float) list -> 'a t -> ('a * journal, error) result
```

On n'appelle presque jamais `param` / `feature` directement : le ppx le fait.

### ppx `ppx_cad` (toujours actif dans l'éditeur)

```ocaml
let%param nom = 12. [@range 5., 40.] [@unit "mm"] in   (* -> Doc.param, nom : float *)
let%feat nom = <Shape.t> in                            (* -> Doc.feature ~name:"nom" *)
let%feat x = <Shape.t> [@name "autre_nom"] in          (* nom de feature imposé *)
let%feat x = <Shape.t> [@@suppress] in                 (* suppression temporaire : rend Shape.empty *)
let%sketch p = <Sketch.region Sketch.t> in             (* résolu -> p : Profile.t ; échec localisé *)
```

- `let%param` : valeur par défaut **littérale**, flottante (`5.`) pour une cote, entière pour un compte (ci-dessous), seule dans
  l'expression, pour que le curseur de l'éditeur puisse la réécrire. `[@range lo, hi]` et
  `[@unit "…"]` facultatifs mais conseillés (curseur). Override hors bornes = erreur.
- Noms de paramètres uniques ; noms de features uniques ; le motif est une variable.
- Entier : `let%param dents = 24 [@range 8, 120] in` donne un `int` (bornes entières, réglé par pas de 1).
- `module` est un mot-clé : `module_`.

## Shape (solides, purs, hash-consés)

```ocaml
val empty : t
val cube : ?center:bool -> Geom.V3.t -> t           (* coin en 0 ; ~center:true centré *)
val cylinder : ?center:bool -> r:float -> h:float -> unit -> t   (* axe Z, de z = 0 à h ; noter le () *)
val sphere : r:float -> t                             (* centrée en 0 *)
val extrude : ?twist:float -> ?scale_top:float -> ?taper:float -> h:float -> Profile.t -> t
  (* le long de +Z depuis z = 0 ; twist en degrés ; scale_top : facteur du haut (cône si
     profil centré) ; taper : dépouille en degrés (profils simples, sans twist ni scale_top) *)
val revolve : ?deg:float -> Profile.t -> t
  (* profil dans (x, y) avec x = rayon >= 0, y = hauteur ; tourne autour de Z ; défaut 360 *)
val union : t list -> t
val ( + ) : t -> t -> t        (* union *)
val ( - ) : t -> t -> t        (* différence *)
val ( * ) : t -> t -> t        (* intersection *)
val place : Geom.Frame.t -> t -> t   (* local -> repère donné *)
val on : Geom.Plane.t -> t -> t      (* synonyme de place *)
val translate : Geom.V3.t -> t -> t
val rotate : axis:Geom.V3.t -> deg:float -> t -> t  (* autour d'un axe passant par l'ORIGINE *)
val mirror : normal:Geom.V3.t -> t -> t             (* plan par l'origine, de normale donnée *)
val scale : ?about:Geom.V3.t -> Geom.V3.t -> t -> t
val loft : ?smooth:bool -> ?start:takeoff -> ?finish:takeoff -> (Geom.Plane.t * Profile.t) list -> t
  (* profils simples ; ~smooth:true : flancs lisses par tous les profils ;
     ~start:(Shape.takeoff ()) : flancs perpendiculaires au premier profil, donc tangents à l'extrusion qu'il
     termine ; ~finish : de même au dernier *)
val takeoff : ?weight:float -> ?angle:float -> unit -> takeoff  (* étendue du raccord (1.), évasement en degrés (0.) *)
val sweep : Profile.t -> Geom.V3.t list -> t        (* profil simple le long d'une ligne brisée *)
val shell : t:float -> openings:Geom.Frame.t list -> t -> t   (* coque : paroi t, faces planes ouvertes (Face.on f "haut") *)
val cavity : t:float -> openings:Geom.Frame.t list -> t -> t  (* le vide seul, à retrancher : Shape.(corps + anse - cavity ~t:1. ~openings corps) *)
val of_mesh : Mesh.t -> t                            (* ex. Shape.of_mesh (Cad_export.Stl.of_file "x.stl") *)
```

Idiomes : `Shape.(a + b - c)` ; `Shape.(cube (V3.v 10. 10. 2.) |> translate (V3.v 0. 0. 5.))` ;
réseau : `Shape.union (List.init n (fun i -> Shape.rotate ~axis:V3.ez ~deg:(360. *. float i /. float n) s))`.

⚠ Dans `Shape.( … )`, `+`, `-`, `*`, `union`, `scale`, `rotate`, `translate`, `empty`,
`id` sont ceux de `Shape` : l'arithmétique entière `i + 1` y est impossible (la faire hors
des parenthèses) ; l'arithmétique flottante `+.` `-.` `*.` `/.` reste disponible.

## Face (faces planes, calculées sur l'arbre)

- `Face.on s "haut" : Geom.Frame.t` : repère d'esquisse d'une face désignée par son nom. **À préférer au
  numéro** : le nom résiste à une encoche, à un congé, au découpage d'un arc ; une face disparue est une
  erreur, jamais une autre face. Noms : cube `bas haut avant arriere gauche droite` ; cylindre et extrusion
  `bas haut`, puis les flancs `p3-p7` (côté entre les points 3 et 7 de l'esquisse, comptés depuis 0 dans
  l'ordre de création, le plus petit d'abord) ou `c0 c1 …` (côtés d'un `Profile.polygon`) ; union et
  différence : `g/…` ou `d/…` (opérande), facultatif si le nom est unique. `Face.upto f s "haut"` : hauteur
  du plan depuis le repère `f` (comme `Face.distance`).
- `Face.frame s k : Geom.Frame.t` : repère d'esquisse de la face plane `k` de `s` (z = normale sortante,
  origine = projection de l'origine du monde ; face debout : y = verticale). Il suit les paramètres :
  `let plan = Face.frame plaque 1 in … |> place plan` pose une esquisse sur le dessus de `plaque`,
  quelle que soit sa hauteur. Lève `Invalid_argument` si la face n'existe pas (solide vide, étape
  supprimée temporairement : repère du monde).
- Ordre des faces : cube −z, +z, −y, +y, −x, +x ; cylindre bas, haut ; extrusion bas, haut, puis un flanc
  par côté des polygones du profil ; union / différence : gauche puis droite (droite retournée) ;
  placements traversés. `Face.planes s` les liste, `Face.find s plan` retrouve un numéro.
- `Face.point_x s "haut" "p3"`, `Face.point_y s "haut" "p3"` : sommet d'une face par nom, dans le repère `Face.on s "haut"` :
  point de l'esquisse pour un bout, `"p3/haut"` sur un flanc, numéro (`"2"`) pour un cube ou un `Profile.polygon`.
- `Face.corners s k` : sommets de la face (monde) ; `Face.corner_x s k i`, `Face.corner_y s k i` : sommet `i` dans le
  repère `Face.frame s k`. Une esquisse sur une face y cale un point (cotes `hdistance`/`vdistance` depuis l'origine) :
  il suit la face quand un paramètre l'allonge.
- `Face.distance f s k : float` : distance signée, le long de z du repère `f`, jusqu'au plan de la face `k` ;
  `extrude ~h:(Float.abs (Face.distance plan boite 1))` monte « jusqu'à » la face et la suit.

## Profile (2D, purs)

```ocaml
val polygon : Geom.V2.t list -> t     (* contour simple, sens indifférent *)
val path : string -> t                (* tracé façon SVG, absolu, mm, y vers le haut : "M 0 0 L 10 0 10 5 Z M 2 1 L 4 1 4 3 Z" ; contour intérieur = trou *)
val rect : ?center:bool -> w:float -> h:float -> unit -> t   (* coin en 0 ; noter le () *)
val circle : r:float -> t
val union / difference / intersection : t -> t -> t
val offset : float -> t -> t          (* décalage à coins ARRONDIS ; négatif = vers l'intérieur *)
val translate : Geom.V2.t -> t -> t
val rotate : deg:float -> t -> t
val regions : t -> t list             (* régions d'un profil d'esquisse : chaque contour moins ceux qu'il contient *)
val region : int -> t -> t            (* la k-ième (0 = extérieur) ; Invalid_argument hors bornes *)
```

Une esquisse, plusieurs extrusions (comme cliquer des régions dans un modeleur) :
avec `esquisse1 = Sketch.(loop [...] - disk c20 + disk c8)` (contour, Ø20, Ø8 concentriques), les régions sont
0 : contour − Ø20, 1 : Ø20 − Ø8 (l'anneau), 2 : Ø8 ; `Shape.extrude ~h:15. (Profile.region 1 esquisse1)`
extrude l'anneau seul.

Rectangle à coins arrondis de rayon r :
`Profile.(offset r (rect ~center:true ~w:(w -. 2. *. r) ~h:(h -. 2. *. r) ()))`.
Paroi intérieure d'épaisseur e : `Profile.offset (-. e) exterieur`.

## Sketch (esquisses contraintes, monade)

```ocaml
type 'a t   type point   type line   type circle   type arc   type ellipse
module Syntax : sig (* let*, let+, and*, and+ *) end
val point : ?fixed:bool -> float -> float -> point t     (* valeurs INITIALES *)
val line : point -> point -> line t
val circle : ?fixed_radius:bool -> point -> float -> circle t
val arc : point -> point -> point -> arc t   (* arc c a b : centre c, de a vers b, sens trigo *)
val ellipse : point -> point -> float -> ellipse t   (* centre, bout du grand axe, demi-petit axe *)
val oval_arc : ellipse -> point -> point -> arc t    (* arc de l'ellipse, sens trigo ; s'emploie avec along / back *)
val start_ / end_ : line -> point     val center : circle -> point
val arc_center / arc_start / arc_end : arc -> point

val constrain : constr list -> unit t
(* contraintes *)
fix p x y  coincident p q  horizontal l  vertical l  distance p q d  length l d
equal_length l1 l2  parallel l1 l2  perpendicular l1 l2  angle l1 l2 deg
on_line p l  point_line_distance p l d  midpoint p l  radius c r  equal_radius c1 c2
on_circle p c  tangent l c  concentric c1 c2  arc_radius a r  tangent_arc l a
on_ellipse p e  tangent_ellipse l e p (* p : point de contact *)
symmetric p q l  hdistance p q dx (* x q - x p, signé *)  vdistance p q dy

(* régions (résultat de l'esquisse) *)
val loop : point list -> region          (* polygone, orientation corrigée *)
val disk : circle -> region
val oval : ellipse -> region
val path : edge list -> region           (* edges : pt p | along a | back a | spline ps *)
val ( + ) / ( - ) : region -> region -> region

val solve : region t -> (solved, string) result   (* solved.dof, .redundant, .points *)
val to_doc : ?loc:Loc.t -> region t -> Profile.t Doc.t   (* ce que fait let%sketch *)
```

Forme type (celle que l'éditeur écrit) :

```ocaml
let profil ~l ~h =
  let open Sketch.Syntax in
  let* a = Sketch.point ~fixed:true 0. 0. in
  let* b = Sketch.point 40. 0. and* c = Sketch.point 40. 20. and* d = Sketch.point 0. 20. in
  let* ab = Sketch.line a b and* bc = Sketch.line b c
  and* cd = Sketch.line c d and* da = Sketch.line d a in
  let+ () = Sketch.constrain Sketch.[ horizontal ab; vertical bc; horizontal cd; vertical da;
                                      length ab l; length bc h ] in
  Sketch.loop [ a; b; c; d ]
```

Bilan des degrés de liberté : 2 inconnues par point non fixé, +1 par cercle (rayon) sauf
`~fixed_radius:true`. `horizontal`, `vertical`, `length`, `distance`, `hdistance`,
`vdistance`, `angle`, `parallel`, `perpendicular`, `radius`, `tangent`, `on_line`,
`on_circle`… valent 1 équation ; `coincident`, `fix`, `midpoint`, `symmetric` en valent 2.
Viser 0 degré de liberté sans redondance : le rectangle ci-dessus a 6 inconnues (a fixé)
et 6 équations (4 horizontal/vertical + 2 longueurs). `Sketch.solve` rend `dof` et
`redundant` pour vérifier. Les positions initiales doivent être proches de la solution
(Gauss-Newton part de là) et dans le bon ordre (pas de contour croisé).

## Cad_parts

```ocaml
(* Gear : engrenage droit à développante, alpha 20° par défaut *)
val Gear.spur : ?pressure_angle:float -> ?backlash:float -> ?flank_points:int ->
                module_:float -> teeth:int -> unit -> Cad.Profile.t   (* centré, dent sur +x *)
val Gear.pitch_radius / tip_radius / root_radius : module_:float -> teeth:int -> float
val Gear.center_distance : module_:float -> int -> int -> float       (* m (z1 + z2) / 2 *)
(* Roues prêtes : droite (moyeu : diamètre, longueur) et conique à axes perpendiculaires, posée
   sur son dessous, sommet du cône à [mount] au-dessus (au moins bevel_mount) *)
val Gear.wheel : ?pressure_angle:float -> ?backlash:float -> ?bore:float -> ?hub:float * float ->
  module_:float -> teeth:int -> width:float -> unit -> Cad.Shape.t
val Gear.bevel : ?pressure_angle:float -> ?backlash:float -> ?bore:float -> ?hub:float -> ?mount:float ->
  module_:float -> teeth:int -> mate:int -> width:float -> unit -> Cad.Shape.t
val Gear.bevel_mount : module_:float -> teeth:int -> mate:int -> float
  (* Invalid_argument si teeth < 4 ou module_ <= 0 *)

(* Thread : filetage ISO à 60°, axe Z de 0 à h *)
val Thread.pitch : float -> float          (* pas gros M2…M24 ; Invalid_argument sinon *)
val Thread.rod : ?segments:int -> d:float -> pitch:float -> h:float -> unit -> Cad.Shape.t   (* vis *)
val Thread.tap : ?clearance:float -> ?segments:int -> d:float -> pitch:float -> h:float -> unit -> Cad.Shape.t
  (* outil de taraudage à SOUSTRAIRE ; clearance 0.15 par défaut *)

(* Text : police à traits, A-Z 0-9 espace - . : / + = ? (minuscules -> majuscules) *)
val Text.profile : ?center:bool -> ?stroke:float -> size:float -> string -> Cad.Profile.t
val Text.width : size:float -> string -> float
val Text.on_cylinder : ?stroke:float -> ?cut:bool -> ?turn:float -> r:float -> depth:float -> size:float -> string -> Cad.Shape.t
  (* autour d'un arbre d'axe Z, centré en (r, 0, 0) ; cut : outil à soustraire ; turn 90 : le long de l'axe *)

(* Boss : fût de vissage d'axe Z posé sur z = 0 ; paroi d par défaut *)
type Boss.fit = Tap | Insert | Clearance    (* vis dans le plastique, insert à chaud, passage *)
val Boss.post : ?fit:Boss.fit -> ?wall:float -> ?depth:float -> ?ribs:int -> d:float -> h:float -> unit -> Cad.Shape.t
val Boss.hole : Boss.fit -> float -> float  (* diamètre du trou pour une vis M d *)
val Boss.outer : ?fit:Boss.fit -> ?wall:float -> d:float -> unit -> float

(* Snap (languette à plat Snap.arm : voir mecanismes.md) ; lame selon Z depuis z = 0, dent vers +y ; catch 45 (démontable) à 90 (définitif) *)
val Snap.hook : ?catch:float -> w:float -> l:float -> t:float -> d:float -> unit -> Cad.Shape.t
val Snap.socket : ?catch:float -> ?clearance:float -> w:float -> l:float -> t:float -> d:float -> unit -> Cad.Shape.t
  (* outil à SOUSTRAIRE de l'autre pièce, vers z < 0, mêmes cotes ; clearance 0.2 par défaut *)
val Snap.hook_strain : ?catch:float -> l:float -> t:float -> d:float -> unit -> float   (* 0.02 = 2 % *)

(* Grid : grille d'aération, allègement ; ouvertures entières dans la région, margin = wall par défaut *)
type Grid.shape = Hex | Round | Square      (* size : plat à plat, diamètre ou côté *)
val Grid.holes : ?shape:Grid.shape -> ?margin:float -> size:float -> wall:float -> Cad.Profile.t -> Cad.Profile.t
  (* à retirer du profil (Profile.difference) ou à extruder pour couper *)
val Grid.centres : ?shape:Grid.shape -> ?margin:float -> size:float -> wall:float -> Cad.Profile.t -> Geom.V2.t list

(* Repeat : réunion de n copies, l'original compris ; skip : numéros omis, à partir de 0 *)
val Repeat.around : ?deg:float -> ?center:bool -> ?skip:int list -> at:Geom.V3.t -> axis:Geom.V3.t -> n:int -> Cad.Shape.t -> Cad.Shape.t
val Repeat.along : ?align:bool -> ?closed:bool -> ?step:float -> ?skip:int list -> from:Geom.V2.t -> n:int
  -> Geom.Frame.t -> Geom.V2.t list -> Cad.Shape.t -> Cad.Shape.t
  (* le long d'un chemin du plan xy du repère ; from : centre de la forme dans ce plan ; align : tourne avec le chemin *)
val Repeat.mirror : Geom.Plane.t -> Cad.Shape.t -> Cad.Shape.t   (* image par un plan quelconque, original non compris *)
val Repeat.outline : Cad.Profile.t -> Geom.V2.t list   (* contour d'un profil simple, chemin fermé *)

(* Swept : profils simples seulement (polygone, cercle) *)
val Swept.sweep : ?twist:float -> ?scale_end:float -> ?length:float -> Cad.Profile.t -> Geom.V3.t list -> Cad.Shape.t
type Swept.wire = Round | Square
val Swept.spring : ?wire:Swept.wire -> ?left:bool -> ?r_end:float -> r:float -> d:float -> pitch:float -> h:float -> unit -> Cad.Shape.t
  (* ressort d'axe Z ; r : rayon du centre du fil, d : diamètre du fil, r_end : rayon en haut *)
val Swept.point : h:float -> Geom.Plane.t -> Cad.Profile.t -> Cad.Shape.t   (* pointe à h au-dessus du profil *)
```

## Cad_mech

Voir `mecanismes.md`.
