(* Un socle, et à côté un mur et son volet, articulés là où ils sont dessinés. *)
open Cad
open Cad_mech
open Geom

let model : Cad_mech.Assembly.t Doc.t =
  let%feat socle1 = Shape.cube (V3.v 20. 20. 4.) in
  let socle = Part.make ~color:(140, 154, 168) "socle" socle1 in
  let%feat mur1 = Shape.cube (V3.v 10. 20. 4.) in
  let mur = Part.make ~at:(Frame.at 50. 0. 0.) ~color:(220, 120, 40) "mur" mur1
      ~ports:[ ("axe", Frame.make ~origin:(V3.v 11. 0. 2.) ~x:V3.ex ~z:(V3.v 0. (-1.) 0.)) ] in
  let%feat volet1 = Shape.translate (V3.v 14. 0. 0.) (Shape.cube (V3.v 10. 20. 4.)) in
  let volet = Part.make ~at:(Frame.at 50. 0. 0.) ~color:(60, 130, 210) "volet" volet1 in
  Doc.return
    (Assembly.assemble ~stages:[ [ ("pli_volet", 90.) ] ]
       [ socle; mur; volet ]
       [ Joint.revolute ~name:"pli_volet" ~limits:(0., 90.) Part.(mur @: "axe") (Part.in_place volet Part.(mur @: "axe")) ])
