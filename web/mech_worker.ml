(* Mécanismes côté worker : dernier assemblage évalué, sa pose, et les demandes de la vue
   (piloter, tirer une pièce, cercles où accrocher une liaison, jeux). Protocole : voir
   toplevel.ml. *)
open Js_of_ocaml
open Js_msg
module A = Cad_mech.Assembly
module K = Kernel_manifold_js
module E = Cad.Eval.Make (K)
module C = A.Check (K)

let last_asm : A.t option ref = ref None
let last_pose : A.pose ref = ref []
let clear () = last_asm := None

(* Durée du dernier contrôle d'interférences : au-delà de 25 ms, il attend que le mouvement
   s'arrête ([check] faux pendant le geste). *)
let cost = ref 0.

let pose_fields cache ~check a pose =
  let mats = List.concat_map (fun (_, f) -> Array.to_list (Geom.Frame.to_matrix f)) (A.placements a pose) |> List.map num in
  let inter =
    if not (check || !cost < 25.) then null
    else begin
      let t = now () in
      let l = C.interferences ~solid:(E.solid cache) a pose in
      cost := now () -. t;
      jsarr (List.map (fun (x, y, v) -> str (Printf.sprintf "%s / %s : %.1f mm³" x y v)) l)
    end
  in
  [ ("matrices", jsarr mats); ("interferences", inter); ("pose", jsarr (List.map (fun (n, q) -> jsarr [ str n; num q ]) pose)) ]

let kind_name : Cad_mech.Joint.kind -> string = function
  | Fixed -> "fixed" | Revolute -> "revolute" | Prismatic -> "prismatic" | Screw _ -> "screw"
  | Cylindrical -> "cylindrical" | Pin_slot -> "pin_slot" | Planar -> "planar" | Ball -> "ball"

(* Résultat d'évaluation : pièces (dans leur repère), liaisons, pose de repos. *)
let reply cache ~fail id json timings (a : A.t) =
  match A.solve ~from:(A.clamp a !last_pose) a [] |> function Ok p -> Ok p | Error _ -> A.solve a [] with
  | Error e -> fail e
  | Ok pose ->
      last_asm := Some a;
      last_pose := pose;
      let buffers = ref [] in
      let parts =
        List.map
          (fun (p : Cad_mech.Part.t) ->
            let color = match p.color with Some (r, g, b) -> jsarr [ num (float r); num (float g); num (float b) ] | None -> null in
            let mv = match A.driver_of a p.name with Some n -> str n | None -> null in
            let o, tr =
              mesh_msg (E.mesh cache p.shape)
                [ ("name", str p.name); ("color", color); ("driver", mv); ("root", bool (List.mem p.name (A.roots a)));
                  ("ports", jsarr (List.map (fun (n, f) -> jsobj [ ("name", str n); ("matrix", jsarr (List.map num (Array.to_list (Geom.Frame.to_matrix f)))) ]) p.ports)) ]
            in
            buffers := Js.to_array (Js.Unsafe.coerce tr) |> Array.to_list |> List.rev_append !buffers;
            Js.Unsafe.inject o)
          (A.parts a)
      in
      let index ((p : Cad_mech.Part.t), _) =
        let rec go i = function [] -> -1 | (q : Cad_mech.Part.t) :: r -> if q.name = p.name then i else go (i + 1) r in
        num (float (go 0 (A.parts a)))
      in
      let link loop (j : Cad_mech.Joint.t) =
        jsobj [ ("name", str j.name); ("kind", str (kind_name j.kind)); ("a", index j.parent); ("b", index j.child); ("loop", bool loop) ]
      in
      let coords =
        List.concat_map
          (fun (j : Cad_mech.Joint.t) ->
            List.map
              (fun (c : Cad_mech.Joint.coord) ->
                let lo, hi =
                  match (c.limits, j.kind) with
                  | Some r, _ -> r
                  | None, Screw _ -> (-1080., 1080.)
                  | None, _ -> if c.linear then (c.init -. 50., c.init +. 50.) else (-180., 180.)
                in
                jsobj [ ("name", str c.coord); ("lo", num lo); ("hi", num hi); ("unit", str (if c.linear then "mm" else "°")) ])
              j.coords)
          (A.joints a)
      in
      cost := 0.;
      let o =
        obj
          ([ ("kind", str "result"); ("mode", str "mech"); ("id", id); ("ok", bool true); ("journal", str json); ("error", null);
             ("parts", jsarr parts); ("coords", jsarr coords);
             ("links", jsarr (List.map (link false) (A.joints a) @ List.map (link true) (A.loops a)));
             ("timings", jsobj (List.map (fun (k, v) -> (k, num v)) timings)) ]
          @ pose_fields cache ~check:true a pose)
      in
      post o (Js.Unsafe.inject (Js.array (Array.of_list !buffers)))

let send_pose id kvs = post (obj (("kind", str "pose") :: ("id", id) :: kvs)) (jsarr [])

(* Pilotes imposés : [check] demande les interférences même si elles sont longues. *)
let pose cache id ~check drivers =
  match !last_asm with
  | None -> ()
  | Some a -> (
      match A.solve ~from:!last_pose a drivers with
      | Ok p ->
          last_pose := p;
          send_pose id (("ok", bool true) :: pose_fields cache ~check a p)
      | Error e -> send_pose id [ ("ok", bool false); ("error", str e) ])

(* Pièce tirée à la souris : le point [point] (repère de la pièce) suit le rayon. *)
let pull cache id d =
  match !last_asm with
  | None -> ()
  | Some a ->
      let v k = to_vec (Js.Unsafe.get d k) in
      let p = A.pull ~from:!last_pose a ~part:(Js.to_string (Js.Unsafe.get d "part")) ~point:(v "point") ~ray:(v "origin", v "dir") in
      last_pose := p;
      send_pose id (("ok", bool true) :: pose_fields cache ~check:false a p)

(* Cercles de chaque pièce, nommés par la première feature du journal qui les porte :
   {center, normal, r, feature, index, flip} (une sphère : [ball] à la place de [flip]), dans le repère de la pièce. [flip] : la feature est un
   outil retranché, son cercle regarde la matière ; retourné, il en sort. *)
let rims id (journal : Cad.Doc.journal option) =
  match (!last_asm, journal) with
  | Some a, Some j ->
      let of_part (p : Cad_mech.Part.t) =
        let terms = Hashtbl.create 64 and seen = Hashtbl.create 64 in
        List.iter (fun i -> Hashtbl.replace terms i ()) (Cad.Shape.subterms p.shape);
        let key (c : Cad.Rim.t) =
          let r x = Float.round (x *. 1e4) in
          (r c.center.x, r c.center.y, r c.center.z, r c.normal.x, r c.normal.y, r c.normal.z, r c.r)
        in
        let final = Hashtbl.create 64 in
        List.iter (fun c -> Hashtbl.replace final (key c) ()) (Cad.Rim.all p.shape);
        let back (c : Cad.Rim.t) = { c with normal = Geom.V3.neg c.normal } in
        let balls (f : Cad.Doc.feature_info) =
          List.mapi (fun k c -> (k, c)) (Cad.Rim.balls f.f_shape)
          |> List.filter_map (fun (k, (c : Cad.Rim.t)) ->
                 if Hashtbl.mem seen (`Ball (key c)) then None
                 else begin
                   Hashtbl.replace seen (`Ball (key c)) ();
                   Some (jsobj [ ("center", vec c.center); ("normal", vec c.normal); ("r", num c.r); ("feature", str f.f_name); ("index", num (float k)); ("ball", bool true) ])
                 end)
        in
        List.concat_map
          (fun (f : Cad.Doc.feature_info) ->
            if f.f_suppressed || not (Hashtbl.mem terms (Cad.Shape.id f.f_shape)) then []
            else
              List.mapi (fun k c -> (k, c)) (Cad.Rim.all f.f_shape)
              |> List.filter_map (fun (k, (c : Cad.Rim.t)) ->
                     let flip = (not (Hashtbl.mem final (key c))) && Hashtbl.mem final (key (back c)) in
                     let true_c = if flip then back c else c in
                     if Hashtbl.mem seen (`Rim (key true_c)) then None
                     else begin
                       Hashtbl.replace seen (`Rim (key true_c)) ();
                       Some
                         (jsobj [ ("center", vec c.center); ("normal", vec c.normal); ("r", num c.r); ("feature", str f.f_name); ("index", num (float k)); ("flip", bool flip) ])
                     end)
              |> fun l -> l @ balls f)
          j.features
      in
      post (obj [ ("kind", str "rims"); ("id", id); ("parts", jsarr (List.map (fun p -> jsarr (of_part p)) (A.parts a))) ]) (jsarr [])
  | _ -> post (obj [ ("kind", str "rims"); ("id", id); ("parts", jsarr []) ]) (jsarr [])

(* Jeux à la pose courante : paires à moins de [search] mm. *)
let gaps cache id search =
  let l = match !last_asm with Some a -> C.gaps ~solid:(E.solid cache) ~search a !last_pose | None -> [] in
  post (obj [ ("kind", str "gaps"); ("id", id); ("gaps", jsarr (List.map (fun (a, b, g) -> jsarr [ str a; str b; num g ]) l)) ]) (jsarr [])
