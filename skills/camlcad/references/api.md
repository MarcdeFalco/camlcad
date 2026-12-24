# Référence de l'API camlcad

Signatures réelles, vérifiées contre le code à chaque modification du dépôt. Unités : **mm et
degrés**. Ce qui n'est pas ici n'existe pas : pas de congé ni de chanfrein d'une arête
seule (le tour entier d'une face : `Edges`), ni de `hull`, `minkowski`, `hole`.

En tête de fichier, ouvrir ce qui sert : `open Cad` (Doc, Shape, Profile, Sketch, Face, Rim),
`open Geom` (V2, V3, Frame, Plane), `open Cad_parts` (pièces toutes faites), `open Cad_mech`
(mécanismes : voir `mecanismes.md`). Ouvrir les quatre ne crée pas de conflit.

## Geom : vecteurs, repères, plans

```ocaml
module V2 : sig
  type t = { x : float; y : float }
  val v : float -> float -> t
  val zero : t
  val add : t -> t -> t   val sub : t -> t -> t   val neg : t -> t   val scale : float -> t -> t
  val dot : t -> t -> float   val norm : t -> float   val dist : t -> t -> float   val normalize : t -> t
  val rotate : deg:float -> t -> t
  val cos_sin : float -> float * float   (* angle en degrés, exact aux quarts de tour *)
end
module V3 : sig
  type t = { x : float; y : float; z : float }
  val v : float -> float -> float -> t
  val zero : t   val ex : t   val ey : t   val ez : t
  val add : t -> t -> t   val sub : t -> t -> t   val neg : t -> t   val scale : float -> t -> t
  val dot : t -> t -> float   val cross : t -> t -> t   val norm : t -> float
  val dist : t -> t -> float   val normalize : t -> t
  val of_v2 : ?z:float -> V2.t -> t
end
(* Repère orthonormé : une position et trois axes, ou la transformation local -> monde. *)
module Frame : sig
  type t
  val world : t
  val at : float -> float -> float -> t               (* translation pure *)
  val make : origin:V3.t -> x:V3.t -> z:V3.t -> t      (* y = z × x *)
  val origin : t -> V3.t   val x_axis : t -> V3.t   val y_axis : t -> V3.t   val z_axis : t -> V3.t
  val translate : V3.t -> t -> t                       (* dans le repère du monde *)
  val rotate : axis:V3.t -> deg:float -> t -> t        (* axe passant par l'origine du monde *)
  val shift : ?x:float -> ?y:float -> ?z:float -> ?deg:float -> t -> t   (* le long de ses propres axes, puis tour autour de son z *)
  val flip : t -> t                                    (* demi-tour autour de son x : z retourné *)
  val between : t -> t -> t                            (* plan milieu de deux faces parallèles *)
  val compose : t -> t -> t                            (* compose a b : b exprimé dans a *)
  val inverse : t -> t
  val apply : t -> V3.t -> V3.t                        (* point local -> monde *)
end
(* Plan d'esquisse : (x, y) local porte le dessin, z local est le sens d'extrusion. *)
module Plane : sig
  type t = Frame.t
  val xy : t   (* vu de dessus : x = X, y = Y, extrusion +Z *)
  val xz : t   (* vu de face : x = X, y = Z, extrusion -Y *)
  val yz : t   (* vu de droite : x = Y, y = Z, extrusion +X *)
  val zx : t   (* x = Z, y = X, extrusion +Y *)
  val offset : float -> t -> t   (* le long de la normale *)
end
```

## Doc : paramètres, étapes, erreurs

`let%param`, `let%feat` et `let%sketch` (voir SKILL.md) écrivent `Doc` à ta place. Restent :

```ocaml
module Doc : sig
  type 'a t
  val return : 'a -> 'a t
  val bind : 'a t -> ('a -> 'b t) -> 'b t
  val map : ('a -> 'b) -> 'a t -> 'b t
  val fail : ?loc:Loc.t -> string -> 'a t   (* arrête le modèle avec ce message *)
end
```

## Profile : dessins 2D

```ocaml
module Profile : sig
  type t
  val polygon : V2.t list -> t                    (* sens indifférent, sans auto-intersection *)
  val path : string -> t   (* tracé SVG absolu, y vers le haut, M L Z seulement ; contour intérieur = trou *)
  val rect : ?center:bool -> w:float -> h:float -> unit -> t   (* coin en 0 par défaut *)
  val circle : r:float -> t
  val union : t -> t -> t   val difference : t -> t -> t   val intersection : t -> t -> t
  val offset : float -> t -> t                    (* coins ARRONDIS ; négatif : vers l'intérieur *)
  val translate : V2.t -> t -> t
  val rotate : deg:float -> t -> t
  val regions : t -> t list                       (* chaque contour moins ceux qu'il contient *)
  val region : int -> t -> t                      (* la k-ième ; 0 = extérieure *)
end
```

`Shape.loft`, `Shape.sweep`, `extrude ~taper` et `Swept` demandent un profil **simple** : `polygon`, `rect`
ou `circle`, déplacé ou tourné, ou l'un d'eux élargi par `offset` (rectangle arrondi). Une union ou un
trou y donnent un solide vide. Pour une pièce creuse, faire deux lissages et les soustraire.

```ocaml
(* Rectangle centré à coins arrondis de rayon r. *)
let arrondi ~w ~h ~r = Profile.(offset r (rect ~center:true ~w:(w -. (2. *. r)) ~h:(h -. (2. *. r)) ()))
(* Oblong de longueur hors tout l, largeur d, centré, le long de x. *)
let oblong ~l ~d = Profile.(offset (d /. 2.) (rect ~center:true ~w:(l -. d) ~h:0.01 ()))
(* Hexagone de cote sur plats s (empreinte d'écrou). *)
let hexagone s = Profile.polygon (List.init 6 (fun i -> V2.rotate ~deg:(60. *. float i) (V2.v (s /. Float.sqrt 3.) 0.)))
```

## Shape : solides

```ocaml
module Shape : sig
  type t
  val empty : t
  val cube : ?center:bool -> V3.t -> t                              (* coin en 0 ; ~center:true : centré en x, y ET z *)
  val cylinder : ?center:bool -> r:float -> h:float -> unit -> t    (* axe Z, de z = 0 à h *)
  val sphere : r:float -> t                                         (* centrée en 0 *)
  val extrude : ?twist:float -> ?scale_top:float -> ?taper:float -> h:float -> Profile.t -> t
    (* de z = 0 à h ; twist : degrés sur toute la hauteur, sens direct vu de dessus ; scale_top : échelle du haut autour
       de l'origine ; tout profil convient, trous compris, sauf pour taper : taper : dépouille en degrés, positive : le haut rétrécit *)
  val revolve : ?deg:float -> Profile.t -> t                        (* x du profil = rayon >= 0, y = hauteur ; l'axe devient Z *)
  val union : t list -> t
  val ( + ) : t -> t -> t   val ( - ) : t -> t -> t   val ( * ) : t -> t -> t   (* union, différence, intersection *)
  val place : Frame.t -> t -> t                                     (* du repère local au repère donné *)
  val translate : V3.t -> t -> t
  val rotate : axis:V3.t -> deg:float -> t -> t                     (* axe passant par l'ORIGINE *)
  val mirror : normal:V3.t -> t -> t                                (* image seule, plan par l'origine *)
  val scale : ?about:V3.t -> V3.t -> t -> t
  type takeoff
  val takeoff : ?weight:float -> ?angle:float -> unit -> takeoff
  val loft : ?smooth:bool -> ?start:takeoff -> ?finish:takeoff -> (Plane.t * Profile.t) list -> t
    (* profils simples, chacun dans son plan ; smooth : flancs lisses ; start, finish : départ perpendiculaire au profil *)
  val sweep : Profile.t -> V3.t list -> t                           (* profil simple, centré sur une ligne brisée *)
  val shell : t:float -> openings:Plane.t list -> t -> t            (* coque de paroi t, ouverte par des faces planes *)
  val rib : ?extend:bool -> t:float -> on:Plane.t -> from:V2.t -> upto:V2.t -> t -> t
    (* nervure d'épaisseur t dans le plan [on], de la ligne from-upto jusqu'à la pièce, du côté GAUCHE en allant de from
       à upto ; suit la pièce : Shape.(corps + rib ~t:3. ~on:plan ~from ~upto corps). extend:true : ligne prolongée jusqu'aux parois *)
  val cavity : t:float -> openings:Plane.t list -> t -> t           (* le vide seul de cette coque, à retrancher *)
end
```

`Shape.(a + b - c)` se lit de gauche à droite. Dans `Shape.( … )`, `+ - *`, `union`, `scale`,
`rotate`, `translate`, `empty` sont ceux de `Shape` : l'arithmétique flottante `+. -. *. /.` y reste
possible, l'arithmétique **entière** (`i + 1`) se fait dehors.

```ocaml
(* Trou vertical traversant une plaque d'épaisseur e : l'outil dépasse de 1 mm de chaque côté. *)
let percage ~x ~y ~d ~e = Shape.(cylinder ~r:(d /. 2.) ~h:(e +. 2.) () |> translate (V3.v x y (-1.)))
(* Trou fraisé, tête en haut à z = e (cône à 90°, tête de diamètre 2 d). *)
let fraise ~x ~y ~d ~e =
  let r = d /. 2. in
  Shape.(percage ~x ~y ~d ~e + (extrude ~h:(r +. 0.01) ~scale_top:2. (Profile.circle ~r) |> translate (V3.v x y (e -. r))))
(* Cylindre couché le long de x, de x0 à x1, axe à la hauteur z. *)
let tube_x ~r ~x0 ~x1 ~z = Shape.(cylinder ~r ~h:(x1 -. x0) () |> rotate ~axis:V3.ey ~deg:90. |> translate (V3.v x0 0. z))
(* Profil du plan XZ extrudé sur t, centré en y = 0. *)
let debout ~t p = Shape.(extrude ~h:t p |> place (Plane.offset (-.t /. 2.) Plane.xz))
let nervure ~l ~h ~t = debout ~t (Profile.polygon [ V2.v 0. 0.; V2.v l 0.; V2.v 0. h ])
(* Texte en relief de t sur une façade verticale qui regarde -Y, en y = y0 ; centré en (x, z), lisible de face. *)
let etiquette ~y0 ~x ~z ~size ~t s =
  Shape.(extrude ~h:(t +. 0.01) (Text.profile ~center:true ~size s) |> place (Plane.offset (-0.01) Plane.xz) |> translate (V3.v x y0 z))
(* Vase vrillé et évasé, creux, à fond plein : le vide suit la même torsion, coupé à la hauteur du fond. *)
let vase ~cote ~h ~twist ~evase ~paroi ~fond =
  let corps p = Shape.extrude ~h ~twist ~scale_top:evase p in
  let vide = corps (arrondi ~w:(cote -. (2. *. paroi)) ~h:(cote -. (2. *. paroi)) ~r:(8. -. paroi)) in
  let dessus = Shape.(cube ~center:true (V3.v 500. 500. h) |> translate (V3.v 0. 0. ((h /. 2.) +. fond))) in
  Shape.(corps (arrondi ~w:cote ~h:cote ~r:8.) - (vide * dessus))
(* Entonnoir carré arrondi en bas, rond en haut, à paroi mince : deux lissages. *)
let entonnoir ~cote ~d ~h ~paroi =
  let forme r_moins = [ (Plane.xy, arrondi ~w:(cote -. (2. *. r_moins)) ~h:(cote -. (2. *. r_moins)) ~r:(10. -. r_moins));
                        (Plane.offset h Plane.xy, Profile.circle ~r:((d /. 2.) -. r_moins)) ] in
  let etire = V3.v 1. 1. 1.02 in   (* le vide dépasse en haut et en bas *)
  Shape.(loft (forme 0.) - (loft (forme paroi) |> scale ~about:(V3.v 0. 0. (h /. 2.)) etire))
```

## Face et Rim : s'appuyer sur une face, un bord rond

Un repère pris sur la pièce suit les paramètres, là où une cote recopiée devient fausse.

```ocaml
module Face : sig
  val on : Shape.t -> string -> Frame.t               (* repère d'esquisse de la face nommée, z sortant *)
  val at : Shape.t -> string -> V3.t -> Frame.t       (* le même, son origine au point du monde donné, projeté sur la face *)
  val upto : Frame.t -> Shape.t -> string -> float    (* distance signée, le long du z du repère, jusqu'à la face *)
  val point_x : Shape.t -> string -> string -> float  (* sommet d'une face, par noms, dans le repère [on s face] *)
  val point_y : Shape.t -> string -> string -> float
  val meet : Frame.t -> Shape.t -> string -> string -> V2.t   (* croisement de deux faces dans le plan : coin de la coupe, bout d'une [Shape.rib] *)
  val outline : Shape.t -> string -> string -> V2.t list  (* contour de la face passant par ce sommet, dans [on s face] ; contour arrondi par Profile.offset : "r0" *)
end
module Rim : sig
  val frame : Shape.t -> int -> Frame.t               (* centre du k-ième bord rond, z vers l'extérieur *)
  val ball : Shape.t -> int -> Frame.t   (* repère au centre de la k-ième sphère : port d'une rotule *)
end
module Edge : sig
  val between : ?concave:bool -> Shape.t -> string -> string -> Frame.t   (* arête de deux faces nommées : z le long, x dans la première, y vers la seconde *)
  val length : Shape.t -> string -> string -> float
end
```

```ocaml
(* Bossage au centre du dessus d'une plaque, puis perçage qui traverse les deux. *)
let bossage ~longueur ~largeur ~epaisseur =
  let plaque = Shape.cube (V3.v longueur largeur epaisseur) in
  let centre = V3.v (longueur /. 2.) (largeur /. 2.) 0. in
  let pion = Shape.(cylinder ~r:6. ~h:8. () |> translate (V3.v 0. 0. (-0.01)) |> place (Face.at plaque "haut" centre)) in
  let corps = Shape.(plaque + pion) in
  let dessus = Face.at corps "d/haut" centre in
  let h = Float.abs (Face.upto dessus corps "g/bas") in
  Shape.(corps - (cylinder ~r:2. ~h:(h +. 0.2) () |> translate (V3.v 0. 0. (-.h -. 0.1)) |> place dessus))
```

```ocaml
(* Arrondi d'une arête vive, qui suit les cotes de la pièce. *)
let conge_arete ~r piece a b =
  let coin = Profile.(rect ~w:(r +. 0.01) ~h:(r +. 0.01) () |> translate (V2.v (-0.01) (-0.01))) in
  let outil = Profile.(difference coin (translate (V2.v r r) (circle ~r))) in
  let h = Edge.length piece a b +. 0.02 in
  Shape.(piece - (extrude ~h outil |> translate (V3.v 0. 0. (-0.01)) |> place (Edge.between piece a b)))

let plaque_arrondie ~l = conge_arete ~r:3. (Shape.cube (V3.v l 20. 8.)) "haut" "droite"
```

- Noms des faces : cube `bas haut avant arriere gauche droite` (avant : -y, gauche : -x) ; cylindre et
  extrusion `bas haut`. Flancs d'une extrusion : `c0 c1 …` pour les côtés d'un `Profile.polygon`, dans
  l'ordre des points (`c0` joint les points 0 et 1) ; `p3-p7` pour le côté entre les points 3 et 7 d'une esquisse (numérotés depuis 0 dans
  l'ordre de création, le plus petit d'abord). Révolution partielle et `loft` : `debut fin`.
- Union, intersection, différence : `g/` (opérande de gauche) ou `d/` (de droite) devant le nom, à omettre
  si un seul plan porte ce nom. `a + b + c` se lit `(a + b) + c` : les faces de `a` y sont `g/g/…`.
- Placement, symétrie et échelle gardent les noms de la forme d'origine : `haut` désigne toujours la même
  face, même si la pièce est retournée.
- Un nom inconnu ou ambigu est une erreur, qui liste les noms possibles.
- Origine de `Face.on` : l'origine **du monde** projetée sur la face, pas le centre de la face ; pour dessiner
  au milieu, `Face.at` avec un point connu de la pièce.
  Face couchée : x = X du monde. Face debout ou en pente : x horizontal, y vers le haut de la face.
- Ouvrir une coque par le dessous : `Shape.shell ~t:2. ~openings:[ Face.on corps "bas" ] corps`. Prendre les
  repères des autres détails sur `corps`, le solide plein, dont les noms sont les plus simples.
- Sommets pour `point_x` et `point_y` : `"p3"` (point de l'esquisse) sur le dessus ou le dessous,
  `"p3/haut"` sur un flanc, un numéro (`"2"`) pour un cube ou un `Profile.polygon`.
- Face inclinée par un paramètre : ajouter au nom la face vers laquelle pointe y, `Face.on toit "p1-p2^haut"`
  (`^-haut` : à l'opposé) ; sinon le repère tourne de 90° sur lui-même quand la normale passe à 26° de la verticale.
- `Face.frame s k` et `Face.distance f s k`, par numéro, se lisent dans d'anciens fichiers : préférer les noms,
  un numéro désigne une autre face dès qu'un côté s'ajoute au profil.
- Bords ronds : cylindre bas, haut ; extrusion d'un disque bas, haut ; différence : ceux de gauche puis
  l'embouchure de chaque trou rond.

## Sketch : esquisses contraintes

Utile quand la forme se définit par des contraintes (tangences, égalités, symétries) ou doit se rouvrir
à la souris dans l'éditeur. Pour un contour aux coordonnées évidentes, `Profile.polygon` suffit.

```ocaml
module Sketch : sig
  type 'a t   type point   type line   type circle   type arc   type ellipse
  module Syntax : sig
    val ( let* ) : 'a t -> ('a -> 'b t) -> 'b t   val ( let+ ) : 'a t -> ('a -> 'b) -> 'b t
    val ( and* ) : 'a t -> 'b t -> ('a * 'b) t    val ( and+ ) : 'a t -> 'b t -> ('a * 'b) t
  end
  (* Entités : les coordonnées sont des valeurs de DÉPART, les contraintes fixent la forme. *)
  val point : ?fixed:bool -> float -> float -> point t
  val line : point -> point -> line t
  val circle : ?fixed_radius:bool -> point -> float -> circle t
  val arc : point -> point -> point -> arc t             (* arc c a b : centre c, de a à b, sens direct *)
  val ellipse : point -> point -> float -> ellipse t     (* centre, bout du grand axe, demi-petit axe *)
  val oval_arc : ellipse -> point -> point -> arc t
  val start_ : line -> point   val end_ : line -> point   val center : circle -> point
  val arc_center : arc -> point   val arc_start : arc -> point   val arc_end : arc -> point
  type constr
  val constrain : constr list -> unit t
  val fix : point -> float -> float -> constr                       (* 2 équations *)
  val coincident : point -> point -> constr                         (* 2 *)
  val midpoint : point -> line -> constr                            (* 2 *)
  val symmetric : point -> point -> line -> constr                  (* 2 *)
  val concentric : circle -> circle -> constr                       (* 2 ; toutes les autres : 1 *)
  val horizontal : line -> constr   val vertical : line -> constr
  val length : line -> float -> constr   val equal_length : line -> line -> constr
  val distance : point -> point -> float -> constr
  val hdistance : point -> point -> float -> constr                 (* x q - x p, signé *)
  val vdistance : point -> point -> float -> constr                 (* y q - y p, signé *)
  val parallel : line -> line -> constr   val perpendicular : line -> line -> constr
  val angle : line -> line -> float -> constr                       (* orienté, de la 1re à la 2e *)
  val on_line : point -> line -> constr
  val point_line_distance : point -> line -> float -> constr
  val radius : circle -> float -> constr   val equal_radius : circle -> circle -> constr
  val on_circle : point -> circle -> constr   val tangent : line -> circle -> constr
  val arc_radius : arc -> float -> constr   val tangent_arc : line -> arc -> constr
  val tangent_circles : circle -> circle -> constr   val tangent_circle_arc : circle -> arc -> constr
  val tangent_arcs : arc -> arc -> constr   (* extérieure ou intérieure : la plus proche *)
  val on_ellipse : point -> ellipse -> constr
  val tangent_ellipse : line -> ellipse -> point -> constr
  (* Résultat : une région, faite de contours réunis et retranchés. *)
  type region   type edge
  val loop : point list -> region                        (* polygone *)
  val disk : circle -> region   val oval : ellipse -> region
  val path : edge list -> region                         (* contour avec arcs *)
  val pt : point -> edge   val along : arc -> edge   val back : arc -> edge   (* arc parcouru à l'envers *)
  val spline : point list -> edge                        (* courbe lisse par les points *)
  val ( + ) : region -> region -> region   val ( - ) : region -> region -> region
end
```

Degrés de liberté : 2 par point non fixé, 1 par cercle (rayon) ; un arc retire 1 (ses deux bouts à
même distance du centre). Le nombre d'équations doit égaler celui des inconnues, sans redondance. Les
positions de départ sont proches du résultat et le contour n'y est pas croisé.

```ocaml
(* Oblong percé : deux demi-cercles joints par deux lignes. 5 points libres et 1 rayon : 11 inconnues ;
   9 équations et 2 pour les arcs. *)
let patte ~entraxe ~r ~d =
  let open Sketch.Syntax in
  let* o = Sketch.point ~fixed:true 0. 0. and* c = Sketch.point 40. 0. in
  let* a = Sketch.point 0. (-10.) and* b = Sketch.point 40. (-10.) in
  let* e = Sketch.point 40. 10. and* f = Sketch.point 0. 10. in
  let* bas = Sketch.line a b and* axe = Sketch.line o c in
  let* droite = Sketch.arc c b e and* gauche = Sketch.arc o f a in
  let* trou = Sketch.circle o 3. in
  let+ () =
    Sketch.constrain
      Sketch.[ horizontal axe; length axe entraxe; horizontal bas; hdistance o a 0.; hdistance c b 0.; hdistance c e 0.;
               vdistance o a (-.r); hdistance o f 0.; radius trou (d /. 2.) ]
  in
  Sketch.(path [ along gauche; along droite ] - disk trou)
```

## Cad_parts : pièces toutes faites

```ocaml
(* Engrenages. Rayon primitif module × dents / 2 ; deux roues engrènent si elles ont le même module. *)
module Gear : sig
  val pitch_radius : module_:float -> teeth:int -> float
  val tip_radius : module_:float -> teeth:int -> float   val root_radius : module_:float -> teeth:int -> float
  val center_distance : module_:float -> int -> int -> float
  val spur : ?pressure_angle:float -> ?backlash:float -> ?flank_points:int -> module_:float -> teeth:int -> unit -> Profile.t
    (* contour 2D, une dent centrée sur +x ; 4 dents au moins, 12 pour un bon engrènement ; backlash 0.15 à 0.2 *)
  val wheel : ?pressure_angle:float -> ?backlash:float -> ?bore:float -> ?hub:float * float -> module_:float -> teeth:int -> width:float -> unit -> Shape.t
    (* bore : diamètre ; hub : diamètre et longueur du moyeu, SOUS la denture (de z = 0 à sa longueur) *)
  val bevel_mount : module_:float -> teeth:int -> mate:int -> float
  val bevel : ?pressure_angle:float -> ?backlash:float -> ?bore:float -> ?hub:float -> ?mount:float -> module_:float -> teeth:int -> mate:int -> width:float -> unit -> Shape.t
    (* roue conique, axes perpendiculaires, base à z = 0, sommet du cône à z = mount, dent sur +x ; width le long du cône,
       un tiers de sa longueur au plus ; bore et hub : diamètres. *)
  val bevel_ports : ?mount:float -> ?mate_mount:float -> module_:float -> teeth:int -> mate:int -> unit -> Frame.t * Frame.t
    (* où poser (roue, conjuguée) pour qu'elles engrènent, phase comprise : sommet commun à l'origine, roue d'axe Z dessous,
       conjuguée d'axe X du côté +x. Ports du bâti ; ceux des roues sont Frame.world *)
end
(* Filetage ISO à 60°, axe Z de 0 à h. *)
module Thread : sig
  val pitch : float -> float   (* pas gros, M2 à M24, interpolé entre deux diamètres normalisés *)
  val rod : ?segments:int -> d:float -> pitch:float -> h:float -> unit -> Shape.t
  val tap : ?clearance:float -> ?segments:int -> d:float -> pitch:float -> h:float -> unit -> Shape.t   (* à SOUSTRAIRE ; dépasse de 0,01 à chaque bout *)
  val coarse : float -> float   (* pas (mm) du diamètre normalisé le plus proche, M2 à M64 : jamais refusé *)
  val cut : ?span:int -> ?clearance:float -> ?pitch:float -> ?h:float -> ?far:bool -> Shape.t -> string -> Shape.t
    (* outil à SOUSTRAIRE pour fileter une face ronde de la pièce, arbre ou trou : Shape.(corps - Cad_parts.Thread.cut corps "d/flanc").
       Diamètre, longueur visible et place lus sur la pièce, donc suivis ; h : filet partiel, far:true : depuis l'autre bout.
       Trou : la face est l'avant-trou (Ø5 : M6).
       Noms : cylinder "flanc" ; extrude d'un cercle "cercle0", "cercle1"… ; revolve le côté du profil, "c1" ; g/ et d/ comme pour Face *)
  val sleeve : ?span:int -> ?clearance:float -> ?pitch:float -> ?h:float -> ?far:bool -> Shape.t -> string -> Shape.t
    (* matière à AJOUTER dans un trou percé au nominal (Ø10 pour M10) : Shape.(corps + Cad_parts.Thread.sleeve corps "d/flanc").
       Pas déduit du diamètre ; erreur si aucune taille normalisée à 0,25 mm près : donner alors ~pitch *)
end
(* Texte dans une vraie police (fichier .ttf). L'éditeur connaît "FiraCode-Regular.ttf" et "FiraCode-Bold.ttf" ; une autre police
   doit y être ouverte par l'utilisateur : ne citer qu'un fichier qu'il a donné. "\n" : à la ligne. *)
module Font : sig
  type t
  type align = Left | Center | Right
  val of_file : string -> t
  val width : size:float -> t -> string -> float
  val height : ?line:float -> size:float -> t -> string -> float
  val profile : ?center:bool -> ?align:align -> ?line:float -> size:float -> t -> string -> Profile.t
    (* size : hauteur des capitales ; line : interligne, 1. par défaut ; center : en x et en y *)
end
(* Texte à traits : A-Z avec accents, 0-9 espace - . , : / + = ? ! ( ) _ & , apostrophe et guillemet droits ; minuscules prises en capitales ; "\n" : à la ligne. *)
module Text : sig
  val width : size:float -> string -> float
  val height : size:float -> string -> float
  val profile : ?center:bool -> ?stroke:float -> size:float -> string -> Profile.t
    (* size : hauteur des capitales ; un caractère avance de size, un accent monte à 1,4 size ; center : en x et en y. Gravé sous une pièce
       (face sur le plateau) : le retourner par Shape.mirror ~normal:V3.ex *)
  val on_cylinder : ?stroke:float -> ?cut:bool -> ?turn:float -> r:float -> depth:float -> size:float -> string -> Shape.t
    (* centré en (r, 0, 0) sur un arbre d'axe Z ; cut:true : outil à soustraire ; turn 90. : le long de l'axe *)
end
(* Fût de vissage debout sur z = 0 ; d : diamètre nominal de la vis (3. pour M3). *)
module Boss : sig
  type fit = Tap | Insert | Clearance   (* vis dans le plastique, insert à chaud, passage *)
  val hole : fit -> float -> float      (* diamètre du trou ; M2 à M12 (insert : M2 à M6) *)
  val outer : ?fit:fit -> ?wall:float -> d:float -> unit -> float   (* diamètre du fût *)
  val post : ?fit:fit -> ?wall:float -> ?depth:float -> ?ribs:int -> d:float -> h:float -> unit -> Shape.t
    (* percé depuis le dessus sur depth (défaut : tout) *)
end
(* Grille d'aération, allègement : ouvertures entières qui tiennent dans la région. *)
module Grid : sig
  type shape = Hex | Round | Square
    (* size : plat à plat, diamètre ou côté ; wall : matière entre deux ouvertures ; margin : jusqu'au bord, wall par
       défaut ; hexagones pointe vers +y. Aucune ne tient : profil vide, donc rien à retrancher. *)
  val holes : ?shape:shape -> ?margin:float -> size:float -> wall:float -> Profile.t -> Profile.t
  val centres : ?shape:shape -> ?margin:float -> size:float -> wall:float -> Profile.t -> V2.t list
end
(* Copies, l'original compris ; skip : numéros omis, à partir de 0. *)
module Repeat : sig
  val around : ?deg:float -> ?center:bool -> ?skip:int list -> at:V3.t -> axis:V3.t -> n:int -> Shape.t -> Shape.t
  val along : ?align:bool -> ?closed:bool -> ?step:float -> ?skip:int list -> from:V2.t -> n:int -> Frame.t -> V2.t list -> Shape.t -> Shape.t
    (* le long d'une ligne brisée du plan xy du repère ; from : centre de la forme dans ce plan *)
  val mirror : Plane.t -> Shape.t -> Shape.t            (* image par un plan quelconque, original NON compris *)
  val outline : Profile.t -> V2.t list                  (* contour d'un profil simple, comme chemin fermé *)
end
(* Congé, chanfrein de tout le tour d'une face plane : la matière à retirer. Coins vifs ou arrondis ;
   r plus petit que l'arrondi des coins. ~hole:true : la face est autour du contour (bord d'une poche). *)
module Edges : sig
  val fillet : ?hole:bool -> r:float -> Frame.t -> V2.t list -> Shape.t
  val chamfer : ?hole:bool -> d:float -> Frame.t -> V2.t list -> Shape.t
end
(* Balayages. Profils simples. *)
module Swept : sig
  val sweep : ?twist:float -> ?scale_end:float -> ?length:float -> Profile.t -> V3.t list -> Shape.t
  type wire = Round | Square
  val spring : ?wire:wire -> ?left:bool -> ?r_end:float -> r:float -> d:float -> pitch:float -> h:float -> unit -> Shape.t
    (* r : rayon du centre du fil ; d : diamètre du fil *)
  val point : h:float -> Plane.t -> Profile.t -> Shape.t   (* pointe à h au-dessus du profil *)
end
```

- **Filets** : à droite ; `tap` évide aussi l'âme ; profondeur 0,61 × pas. `rod` et `tap` de même pas,
  tracés depuis le même z = 0, s'emboîtent. Décalés de `dz` le long de l'axe, il faut les tourner de
  `360. *. dz /. pas` : `port_filet` dans `mecanismes.md`. `clearance` de `tap` s'ajoute au rayon.
- **Dessus arrondi d'une boîte** : `Shape.(boite - Edges.fillet ~r:3. (Face.on boite "haut") (Face.outline boite "haut" "0"))` ;
  le sommet, `"0"` pour un cube ou un `Profile.polygon`, `"p3"` pour une esquisse, dit quel contour suivre.
- **Tête de vis fraisée** : diamètre 2 × celui de la vis (M3 : 6, M4 : 8), cône à 90°.
- **Clip de couvercle** : `Snap`, dans `mecanismes.md`, avec un exemple.

Clips (`Snap`), axes (`Pivot`), queue d'aronde (`Slide`), couronnes et crémaillères (`Gearing`), vis
sans fin (`Worm`), cames (`Cam`) : `mecanismes.md`.
