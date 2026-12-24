(* Black Book ch. 5, Practice (cendrier) : pièce telle que la construit le scénario tuto_cendrier.spec.js au clic. *)
open Cad

(* Commencez par « Esquisse » ou « Boîte » dans la barre d'outils. *)
let model : Shape.t Doc.t =
  let plan1 = Geom.Plane.xy in
  let%sketch esquisse1 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 30.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 30. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion1 =
    Shape.(extrude ~h:3. esquisse1 |> place plan1)
  in
  let plan2 = Geom.Plane.xy in
  let%sketch esquisse2 =
    let open Sketch.Syntax in
    let* p0 = Sketch.point ~fixed:true 0. 0.
    in
    let* c0 = Sketch.circle p0 25.
    in
    let+ () =
      Sketch.constrain
        Sketch.[ radius c0 25. ]
    in
    Sketch.(disk c0)
  in
  let%feat extrusion2 =
    let h = 15. in
    Shape.(extrude ~h:h esquisse2 |> translate (Geom.V3.v 0. 0. (-. h)) |> place plan2)
  in
  let%feat resultat2 = Shape.(extrusion1 + extrusion2) in
  let%feat sphere3 = Shape.(sphere ~r:10. |> translate (Geom.V3.v 0. 0. 3.)) in
  let%feat resultat3 = Shape.(resultat2 - sphere3) in
  let%feat tuyau4 =
    Shape.((sweep (Profile.circle ~r:2.25) [ Geom.V3.v 0. 0. 0.; Geom.V3.v 30. 0. 0. ]) |> place (Face.frame extrusion1 1))
  in
  let%feat resultat4 = Shape.(resultat3 - tuyau4) in
  let%feat reseau5 =
    Shape.(union (List.init 3 (fun i -> tuyau4 |> rotate ~axis:Geom.V3.ez ~deg:(float i *. 120.))))
  in
  let%feat resultat5 = Shape.(resultat4 - reseau5) in
  Doc.return resultat5