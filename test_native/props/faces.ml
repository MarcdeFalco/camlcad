(* Faces planes calculées sur l'arbre : chacune doit porter une vraie face du maillage. *)
open Gen
open Cad
open Geom

let poly = Profile.polygon

(* Aire des triangles du maillage portés par ce plan orienté. *)
let support (m : Mesh.t) (p : Face.plane) =
  let a = ref 0. in
  for t = 0 to Mesh.n_triangles m - 1 do
    let i, j, k = Mesh.triangle m t in
    let u = Mesh.vertex m i and v = Mesh.vertex m j and w = Mesh.vertex m k in
    let n = V3.cross (V3.sub v u) (V3.sub w u) in
    let l = V3.norm n in
    if l > 1e-9 && V3.dot n p.normal > 0.9999 *. l && List.for_all (fun q -> Float.abs (V3.dot p.normal (V3.sub q p.point)) < 1e-3) [ u; v; w ] then a := !a +. (l /. 2.)
  done;
  !a

let shape =
  let size = mm 3. 30. in
  let* s =
    G.oneof
      [ (let+ v = G.map3 V3.v size size size and+ center = G.bool in ("cube", 6, Shape.cube ~center v));
        (let+ r = size and+ h = size and+ center = G.bool in ("cylindre", 2, Shape.cylinder ~center ~r ~h ()));
        (let+ ps = convex 5. 20. and+ h = size and+ rev = G.bool in ("extrusion", 2 + List.length ps, Shape.extrude ~h (poly (if rev then List.rev ps else ps))));
        (let+ ps = star ~min_n:8 10. 20. and+ h = size in ("extrusion percée", 2 + List.length ps + 4, Shape.extrude ~h Profile.(difference (poly ps) (rect ~center:true ~w:1. ~h:1. ()))));
        (let+ ps = convex 5. 20. and+ h = size and+ k = mm 0.3 2. in ("lissage", 2, Shape.loft [ (Plane.xy, poly ps); (Plane.offset h Plane.xy, poly (List.map (V2.scale k) ps)) ]));
        (let+ w = size and+ h = size and+ x = size and+ deg = mm 10. 350. and+ neg = G.bool in let deg = if neg then -.deg else deg in ("révolution", 4, Shape.revolve ~deg (Profile.translate (V2.v x 0.) (Profile.rect ~w ~h ()))));
        (let+ v = G.map3 V3.v (mm 10. 30.) (mm 10. 30.) (mm 10. 30.) and+ t = mm 0.5 3. in ("vide de coque", 6, Shape.cavity ~t ~openings:[ Frame.at 0. 0. v.z ] (Shape.cube v))) ]
  in
  let* f = frame 40. in let* n = dir in
  let f3 = G.map2 (fun b x -> if b then x else -.x) G.bool (mm 0.5 2.) in
  let* k = G.map3 V3.v f3 f3 f3 in
  let+ m = G.int_range 0 3 in
  let name, faces, s = s in
  match m with
  | 0 -> (name, faces, s) | 1 -> (name ^ " placé", faces, Shape.place f s)
  | 2 -> (name ^ " en miroir", faces, Shape.mirror ~normal:n (Shape.place f s))
  | _ -> (name ^ " à l'échelle", faces, Shape.scale k (Shape.place f s))

let run () =
  prop ~count:300 "faces : chaque plan annoncé est une face, normale sortante" ~print:(fun (n, _, _) -> n) shape
    (fun (sorte, n, s) ->
      let m = K.to_mesh (solid s) in
      let l = Face.planes s in
      if List.length l <> n then fail "%d faces au lieu de %d" (List.length l) n;
      List.iteri (fun i (p : Face.plane) ->
          near "normale unitaire" (V3.norm p.normal) 1.;
          if support m p < 1e-2 then fail "face %d (normale %s) sans triangle" i (p3 p.normal);
          let f = Face.frame s i in
          near ~abs:1e-5 "repère sur la face" (V3.dot p.normal (V3.sub (Frame.origin f) p.point)) 0.;
          near "z du repère" (V3.dot (Frame.z_axis f) p.normal) 1.;
          match Face.find s p with None -> fail "face %d introuvable" i | Some _ -> ()) l;
      (* Par nom : la même face ; sommets dans leur plan. *)
      let names = Face.names s and corners = Face.named_corners s in
      if List.length names <> n || List.length corners <> n then fail "noms ou sommets : pas un par face";
      List.iteri (fun i (p : Face.plane) ->
          (match List.nth names i with
           (* Deux polygones sans esquisse ont chacun un côté « c0 » : ambigu, sans nom. *)
           | None when String.starts_with ~prefix:"extrusion percée" sorte -> ()
           | None | Some "" -> fail "face %d sans nom unique" i
           | Some nom -> if Face.find s { p with point = Frame.origin (Face.on s nom) } = None || V3.dist (Frame.z_axis (Face.on s nom)) p.normal > 1e-6 then fail "« %s » n'est pas la face %d" nom i);
          List.iter (fun (_, v) -> near ~abs:1e-5 "sommet dans la face" (V3.dot p.normal (V3.sub v p.point)) 0.) (List.nth corners i)) l)
