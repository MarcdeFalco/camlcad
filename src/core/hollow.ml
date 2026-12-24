open Geom

let overshoot = 0.05

let face_normal m t =
  let i, j, k = Mesh.triangle m t in
  let a = Mesh.vertex m i in
  V3.cross (V3.sub (Mesh.vertex m j) a) (V3.sub (Mesh.vertex m k) a)

(* Moindres carrés 3×3 : A d = b, A symétrique définie positive (Cramer). *)
let solve a b =
  let at i j = a.((3 * i) + j) in
  let det x y z =
    (x.(0) *. ((y.(1) *. z.(2)) -. (y.(2) *. z.(1))))
    -. (x.(1) *. ((y.(0) *. z.(2)) -. (y.(2) *. z.(0))))
    +. (x.(2) *. ((y.(0) *. z.(1)) -. (y.(1) *. z.(0))))
  in
  let row i = [| at i 0; at i 1; at i 2 |] in
  let r0 = row 0 and r1 = row 1 and r2 = row 2 in
  let d = det r0 r1 r2 in
  if Float.abs d < 1e-300 then V3.zero
  else
    (* A est symétrique : ses colonnes sont ses lignes. *)
    V3.v (det b r1 r2 /. d) (det r0 b r2 /. d) (det r0 r1 b /. d)

let cavity ~t ~openings m =
  let nv = Mesh.n_vertices m and nt = Mesh.n_triangles m in
  if nv = 0 then Mesh.empty
  else begin
    let a = Array.make (9 * nv) 0. and b = Array.make (3 * nv) 0. in
    let planes = List.map (fun f -> (V3.normalize (Frame.z_axis f), Frame.origin f)) openings in
    let opened n i =
      let p = Mesh.vertex m i in
      List.exists (fun (z, o) -> V3.dot z n > 0.99999 && Float.abs (V3.dot z (V3.sub p o)) < 1e-3) planes
    in
    for k = 0 to nt - 1 do
      let n = face_normal m k in
      let l = V3.norm n in
      if l > 1e-14 then begin
        let n = V3.scale (1. /. l) n in
        let i0, i1, i2 = Mesh.triangle m k in
        let shift = if planes <> [] && opened n i0 then overshoot else -.t in
        let c = [| n.x; n.y; n.z |] in
        let at i j k' =
          (* Poids : l'angle du triangle au sommet, indépendant de la triangulation. *)
          let p = Mesh.vertex m i in
          let u = V3.sub (Mesh.vertex m j) p and v = V3.sub (Mesh.vertex m k') p in
          let w = Float.atan2 l (V3.dot u v) in
          for r = 0 to 2 do
            for s = 0 to 2 do
              let o = (9 * i) + (3 * r) + s in
              a.(o) <- a.(o) +. (w *. c.(r) *. c.(s))
            done;
            b.((3 * i) + r) <- b.((3 * i) + r) +. (w *. shift *. c.(r))
          done
        in
        at i0 i1 i2; at i1 i2 i0; at i2 i0 i1
      end
    done;
    let vertices = Array.make (3 * nv) 0. in
    for i = 0 to nv - 1 do
      let ai = Array.sub a (9 * i) 9 in
      (* Régularisation : le long d'une surface lisse, pas de déplacement tangentiel. *)
      let e = 1e-6 *. (ai.(0) +. ai.(4) +. ai.(8) +. 1e-9) in
      ai.(0) <- ai.(0) +. e; ai.(4) <- ai.(4) +. e; ai.(8) <- ai.(8) +. e;
      let d = solve ai (Array.sub b (3 * i) 3) in
      let p = V3.add (Mesh.vertex m i) d in
      vertices.(3 * i) <- p.x; vertices.((3 * i) + 1) <- p.y; vertices.((3 * i) + 2) <- p.z
    done;
    { m with vertices }
  end

(* Triangles nettement retournés : nombre, et part de la surface de [m]. *)
let folds m c =
  let n = ref 0 and bad = ref 0. and all = ref 0. in
  for k = 0 to Mesh.n_triangles m - 1 do
    let u = face_normal m k and v = face_normal c k in
    let lu = V3.norm u and lv = V3.norm v in
    all := !all +. lu;
    if lu > 1e-6 && lv > 1e-6 && V3.dot u v < -0.5 *. lu *. lv then (incr n; bad := !bad +. lu)
  done;
  (!n, if !all > 0. then !bad /. !all else 0.)

let folded m c = fst (folds m c)
let folded_area m c = snd (folds m c)
