open Geom

(* s = Place (rot, Place (translation tr, core)) ; [rot] : rotation pure. *)
type parts = { rot : Frame.t; tr : V3.t; core : Shape.t }
type t = (int, parts) Hashtbl.t

let create () : t = Hashtbl.create 64
let clear = Hashtbl.reset

let axes f = Frame.[ x_axis f; y_axis f; z_axis f ]

(* Quarts de tour : coordonnées 0, 1 ou -1, la rotation n'arrondit rien. *)
let exact f =
  let unit x = x = 0. || Float.abs x = 1. in
  List.for_all (fun (v : V3.t) -> unit v.x && unit v.y && unit v.z) (axes f)

let same f g = List.for_all2 (V3.equal ~eps:1e-12) (axes f) (axes g)
let rotation f = Frame.translate (V3.neg (Frame.origin f)) f
let snap (d : V3.t) =
  let z x = if Float.abs x < 1e-9 then 0. else x in
  V3.v (z d.x) (z d.y) (z d.z)

let shifted d s = if V3.norm d = 0. then s else Shape.translate d s

let rec parts (c : t) s =
  match Hashtbl.find_opt c (Shape.id s) with
  | Some p -> p
  | None ->
      let plain = { rot = Frame.world; tr = V3.zero; core = s } in
      let op a b make =
        let p = parts c a and q = parts c b in
        if exact p.rot || not (same p.rot q.rot) then plain
        else { p with core = make p.core (shifted (snap (V3.sub q.tr p.tr)) q.core) }
      in
      let p =
        match Shape.view s with
        | Shape.Place (f, a) ->
            let q = parts c a in
            let rot = rotation (Frame.compose f q.rot) in
            { rot; tr = V3.add q.tr (Frame.apply (Frame.inverse rot) (Frame.origin f)); core = q.core }
        | Union (a, b) -> op a b Shape.( + )
        | Difference (a, b) -> op a b Shape.( - )
        | Intersection (a, b) -> op a b Shape.( * )
        | _ -> plain
      in
      Hashtbl.replace c (Shape.id s) p;
      p

let rewrite c s =
  match Shape.view s with
  | Shape.Union _ | Difference _ | Intersection _ ->
      let p = parts c s in
      if p.core == s then s else Shape.place (Frame.translate (Frame.apply p.rot p.tr) p.rot) p.core
  | _ -> s
