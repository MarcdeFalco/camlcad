(* Filetages avec un noyau : maillage fermé et léger, même solide que la section extrudée en
   torsion, vis libre dans son taraudage. *)
module Make (K : Cad.Kernel.S) = struct
  module E = Cad.Eval.Make (K)
  open Cad
  open Cad_parts

  let cache = E.create ()
  let solid = E.solid cache

  let () =
    let d = 10. and pitch = 1.5 and h = 24. in
    let rod = Thread.rod ~d ~pitch ~h () in
    let twisted = Shape.extrude ~h ~twist:(360. *. h /. pitch) (Thread.section ~d ~pitch ()) in
    let m = K.to_mesh (solid rod) and v s = K.volume (solid s) in
    let near a b = Float.abs (a -. b) < 0.005 *. b in
    Printf.printf "M10 x 24 : fermé %b, genre %d, moins de 200 triangles par tour %b\n" (Mesh.is_closed m) (K.genus (solid rod))
      (float (Mesh.n_triangles m) < 200. *. h /. pitch);
    let b = K.bbox (solid rod) in
    Printf.printf "de z = %.2f à %.2f, rayon %.2f\n" b.min.z b.max.z b.max.x;
    Printf.printf "même volume que la section en torsion %b, même place %b\n" (near (v rod) (v twisted)) (near (v Shape.(rod * twisted)) (v rod));
    let nut c = Shape.(cylinder ~r:9. ~h:8. () - Thread.tap ~clearance:c ~d ~pitch ~h:8. ()) in
    let turned a = Shape.(rod |> rotate ~axis:Geom.V3.ez ~deg:a |> translate (Geom.V3.v 0. 0. ((pitch *. a /. 360.) -. (5. *. pitch)))) in
    List.iter
      (fun c -> Printf.printf "jeu %.2f : vis et écrou %.2f mm3, écart %.2f mm\n" c (v Shape.(nut c * turned 90.)) (K.min_gap ~search:1. (solid (nut c)) (solid (turned 90.))))
      [ 0.15; 0.4 ];
    Printf.printf "vis d'un demi-pas trop haut : elle coince %b\n" (v Shape.(nut 0.15 * translate (Geom.V3.v 0. 0. (pitch /. 2.)) (turned 0.)) > 10.)
end
