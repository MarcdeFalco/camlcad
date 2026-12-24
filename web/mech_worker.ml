(* Mécanismes côté worker : dernier assemblage évalué, sa pose, et les demandes de la vue
   (piloter, tirer une pièce, cercles où accrocher une liaison, jeux). Protocole : voir
   toplevel.ml. *)
open Js_of_ocaml
open Js_msg
module A = Cad_mech.Assembly
module K = Kernel_manifold_js
module E = Cad.Eval.Make (K)
module C = A.Check (K)
module F = Cad_mech.Folding.Make (K)

let last_asm : A.t option ref = ref None
let last_pose : A.pose ref = ref []
let clear () = last_asm := None

(* Contrôle du pliage en cours : paires vues depuis son début. *)
let passes : Cad_mech.Clash.pass list ref = ref []

(* Durée du dernier contrôle d'interférences : au-delà de 25 ms, il attend que le mouvement
   s'arrête ([check] faux pendant le geste). *)
let cost = ref 0.

let pose_fields cache ~check a pose =
  let mats = List.concat_map (fun (_, f) -> Array.to_list (Geom.Frame.to_matrix f)) (A.placements a pose) |> List.map num in
  let inter, overlaps =
    if not (check || !cost < 25.) then (null, null)
    else begin
      let t = now () in
      let l = C.items ~solid:(E.solid cache) ~skip:(fun _ _ -> false) ~search:0. a pose in
      cost := now () -. t;
      ( jsarr (List.map (fun (i : Cad_mech.Clash.item) -> str (Printf.sprintf "%s / %s : %.1f mm³" i.a i.b i.v)) l),
        jsarr (List.map (fun (i : Cad_mech.Clash.item) -> jsarr [ str i.a; str i.b; num i.v; num i.t ]) l) )
    end
  in
  [ ("matrices", jsarr mats); ("interferences", inter); ("overlaps", overlaps); ("pose", jsarr (List.map (fun (n, q) -> jsarr [ str n; num q ]) pose)) ]

let kind_name : Cad_mech.Joint.kind -> string = function
  | Fixed -> "fixed" | Revolute -> "revolute" | Prismatic -> "prismatic" | Screw _ -> "screw"
  | Cylindrical -> "cylindrical" | Pin_slot -> "pin_slot" | Planar -> "planar" | Ball -> "ball"

(* Résultat d'évaluation : pièces (dans leur repère), liaisons, pose de repos. *)
let reply cache ?(empty = []) ~fail id json timings (a : A.t) =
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
                [ ("name", str p.name); ("color", color); ("bed", match Cad_mech.Part.down p with Some n -> vec n | None -> null); ("driver", mv); ("root", bool (List.mem p.name (A.roots a)));
                  ("at", jsarr (List.map num (Array.to_list (Geom.Frame.to_matrix p.at))));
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
                let lo, hi = A.travel a c.coord in
                jsobj [ ("name", str c.coord); ("lo", num lo); ("hi", num hi); ("init", num c.init); ("unit", str (if c.linear then "mm" else "°")) ])
              j.coords)
          (A.joints a)
      in
      cost := 0.;
      let o =
        obj
          ([ ("kind", str "result"); ("mode", str "mech"); ("id", id); ("ok", bool true); ("journal", str json); ("error", null);
             ("empty", jsarr (List.map str empty)); ("parts", jsarr parts); ("coords", jsarr coords);
             ("stages", jsarr (List.map (fun l -> jsarr (List.map (fun (n, q) -> jsarr [ str n; num q ]) l)) (A.stages a)));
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

(* Pliage par étapes : la pose à l'avancement [u], pour les étapes du message (celles du dialogue,
   peut-être pas encore dans le code). [search] : contrôle de cette pose, ajouté à ceux qui
   précèdent, ou repris de zéro si [first]. *)
let fold cache id d =
  match !last_asm with
  | None -> ()
  | Some a -> (
      let get k = Js.Unsafe.get d k in
      let list x f = Js.to_array (Js.Unsafe.coerce x) |> Array.to_list |> List.map f in
      let stages = list (get "stages") (fun l -> list l (fun p -> (Js.to_string (Js.Unsafe.get p 0), Js.float_of_number (Js.Unsafe.get p 1)))) in
      let u = Js.float_of_number (get "u") in
      match A.with_stages a stages with
      | exception Invalid_argument e -> send_pose id [ ("ok", bool false); ("error", str e) ]
      | a -> (
          match A.solve ~from:!last_pose a (A.stage a u) with
          | Error e -> send_pose id [ ("ok", bool false); ("error", str e) ]
          | Ok p ->
              last_pose := p;
              let seen =
                if not (Js.Optdef.test (get "search")) then []
                else begin
                  let search = Js.float_of_number (Js.Unsafe.coerce (get "search")) in
                  if Js.to_bool (get "first") then passes := [];
                  passes := Cad_mech.Clash.follow u (C.items ~solid:(E.solid cache) ~search a p) !passes;
                  let pass (p : Cad_mech.Clash.pass) =
                    jsobj [ ("a", str (fst p.pair)); ("b", str (snd p.pair)); ("gap", num p.gap); ("volume", num p.volume); ("thickness", num p.thickness);
                            ("first", num p.first); ("last", num p.last); ("worst", num p.worst) ]
                  in
                  [ ("passes", jsarr (List.map pass !passes)); ("around", jsarr (List.map num (Cad_mech.Clash.around ~step:(Js.float_of_number (Js.Unsafe.coerce (get "step"))) !passes))) ]
                end
              in
              send_pose id ((("ok", bool true) :: pose_fields cache ~check:false a p) @ seen)))

(* Ordre de pliage sans collision pour les buts [goals] ; [stages] nul s'il n'y en a pas. [auto] :
   les articulations qui suivent les autres (boucle, couplage) sont écartées ; [free] : celles gardées. *)
let fold_order cache id d =
  match !last_asm with
  | None -> ()
  | Some a ->
      let goals = Js.to_array (Js.Unsafe.get d "goals") |> Array.to_list |> List.map (fun p -> (Js.to_string (Js.Unsafe.get p 0), Js.float_of_number (Js.Unsafe.get p 1))) in
      let goals = if Js.to_bool (Js.Unsafe.get d "auto") then Cad_mech.Folding.independent a goals else goals in
      let r = try F.order ~solid:(E.solid cache) ~search:(Js.float_of_number (Js.Unsafe.get d "search")) ~grip:(Js.float_of_number (Js.Unsafe.get d "grip")) a goals with Invalid_argument _ -> None in
      let stages = match r with None -> null | Some s -> jsarr (List.map (fun l -> jsarr (List.map (fun (n, q) -> jsarr [ str n; num q ]) l)) s) in
      post (obj [ ("kind", str "order"); ("id", id); ("stages", stages); ("free", jsarr (List.map (fun (n, _) -> str n) goals)) ]) (jsarr [])

(* Pièce tirée à la souris : le point [point] (repère de la pièce) suit le rayon. *)
let pull cache id d =
  match !last_asm with
  | None -> ()
  | Some a ->
      (* Un assemblage à replier : chaque charnière se plie seule. *)
      let alone = A.stages a <> [] || Js.to_bool (Js.Unsafe.get d "alone") in
      let v k = to_vec (Js.Unsafe.get d k) in
      let p = A.pull ~from:!last_pose ~alone a ~part:(Js.to_string (Js.Unsafe.get d "part")) ~point:(v "point") ~ray:(v "origin", v "dir") in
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
