type quality = { chord_tol : float; min_segments : int; max_segments : int }

let default_quality = { chord_tol = 0.01; min_segments = 12; max_segments = 360 }

let segments q ~r ~deg =
  let frac = Float.abs deg /. 360. in
  let lo = max 1 (int_of_float (Float.ceil (float q.min_segments *. frac))) in
  let hi = max lo (int_of_float (Float.ceil (float q.max_segments *. frac))) in
  if r <= q.chord_tol then lo
  else
    let half = Float.acos (1. -. (q.chord_tol /. r)) in
    let n = int_of_float (Float.ceil (Float.abs deg *. Float.pi /. 180. /. (2. *. half))) in
    max lo (min hi n)

(* Majorant du rayon d'un profil autour de l'origine (pour la révolution). *)
let rec radius p =
  match Profile.view p with
  | Profile.Polygon ps -> List.fold_left (fun m q -> Float.max m (Geom.V2.norm q)) 0. ps
  | Circle r -> r
  | Union (a, b) -> Float.max (radius a) (radius b)
  | Difference (a, _) -> radius a
  | Intersection (a, b) -> Float.min (radius a) (radius b)
  | Offset (d, a) -> radius a +. Float.abs d
  | Translate (v, a) -> radius a +. Geom.V2.norm v
  | Rotate (_, a) -> radius a

(* Déplacement rigide du plan : rotation puis translation. *)
type motion = { rot : float; tr : Geom.V2.t; step : float }
(* [step] : longueur maximale d'un côté de polygone, au-delà de laquelle il est redécoupé. *)

let identity = { rot = 0.; tr = Geom.V2.zero; step = infinity }

let subdivide step ps =
  match ps with
  | p0 :: _ :: _ when step < infinity && step > 0. ->
      let rec go = function
        | a :: rest ->
            let b = match rest with b :: _ -> b | [] -> p0 in
            let k = max 1 (min 1000 (int_of_float (Float.ceil (Geom.V2.dist a b /. step)))) in
            List.init k (fun i -> Geom.V2.(add a (scale (float i /. float k) (sub b a)))) @ go rest
        | [] -> []
      in
      go ps
  | _ -> ps

(* La règle de remplissage « positive » du noyau ne garde que les contours directs. *)
let direct ps = if Loft.area (Array.of_list ps) < 0. then List.rev ps else ps
let move m p = Geom.V2.add (Geom.V2.rotate ~deg:m.rot p) m.tr

module Make (K : Kernel.S) = struct
  type t = {
    quality : quality;
    solids : (int, K.solid) Hashtbl.t;
    sections : (int, K.section) Hashtbl.t;
    frames : Common_frame.t;
    mutable calls : int;
    mutable hits : int;
  }

  let create ?(quality = default_quality) () =
    { quality; solids = Hashtbl.create 64; sections = Hashtbl.create 64; frames = Common_frame.create (); calls = 0; hits = 0 }

  let rec section_m c m p =
    let compute () =
      match Profile.view p with
      | Profile.Polygon ps -> K.section_of_contours [ List.map (move m) (subdivide m.step (direct ps)) ]
      | Circle r when not (r > 0.) -> K.section_of_contours []
      | Circle r ->
          let n = segments c.quality ~r ~deg:360. in
          let pts =
            List.init n (fun i ->
                let a = 2. *. Float.pi *. float i /. float n in
                move m (Geom.V2.v (r *. Float.cos a) (r *. Float.sin a)))
          in
          K.section_of_contours [ pts ]
      | Union (a, b) -> K.section_union (section_m c m a) (section_m c m b)
      | Difference (a, b) -> K.section_difference (section_m c m a) (section_m c m b)
      | Intersection (a, b) -> K.section_intersection (section_m c m a) (section_m c m b)
      | Offset (d, a) -> K.section_offset ~delta:d (section_m c m a)
      | Translate (v, a) ->
          section_m c { m with tr = Geom.V2.add (Geom.V2.rotate ~deg:m.rot v) m.tr } a
      | Rotate (d, a) -> section_m c { m with rot = m.rot +. d } a
    in
    if m <> identity then compute ()
    else
      match Hashtbl.find_opt c.sections (Profile.id p) with
      | Some s -> c.hits <- c.hits + 1; s
      | None ->
          let s = compute () in
          (match Profile.view p with
           | Translate _ | Rotate _ -> ()
           | _ -> c.calls <- c.calls + 1);
          Hashtbl.replace c.sections (Profile.id p) s;
          s

  let section c p = section_m c identity p

  (* Longue union (réseau de 100 trous…) : une chaîne ((a + b) + c) + … referait n booléens sur un
     solide qui grossit, et sa profondeur fait déborder la pile du noyau. On l'évalue en arbre
     équilibré, dont chaque nœud est un terme rangé dans la mémoire comme les autres : changer un
     opérande n'en refait que log n. Les unions courtes gardent leur ordre ; un sous-arbre d'un
     arbre équilibré l'est aussi (même terme). *)
  let balanced s =
    let rec leaves s l = match Shape.view s with Shape.Union (a, b) -> leaves a (leaves b l) | _ -> s :: l in
    let rec pairs = function a :: b :: r -> Shape.(a + b) :: pairs r | l -> l in
    let rec up = function [ s ] -> s | l -> up (pairs l) in
    let l = leaves s [] in
    if List.compare_length_with l 8 > 0 then up l else s

  (* Forme sous laquelle un booléen est évalué ; [s] lui-même s'il n'y a rien à réécrire. *)
  let prepared c s =
    let t = match Shape.view s with Shape.Union _ -> balanced s | _ -> s in
    if t == s then Common_frame.rewrite c.frames s else t

  let rec solid c s =
    match Hashtbl.find_opt c.solids (Shape.id s) with
    | Some k -> c.hits <- c.hits + 1; k
    | None ->
        let q = c.quality in
        let k =
          match Shape.view s with
          | Shape.Empty -> K.empty
          (* Cote nulle, négative ou indéfinie : solide vide, élément neutre de la suite. *)
          | Cube { size; _ } when not (size.x > 0. && size.y > 0. && size.z > 0.) -> K.empty
          | Cylinder { r; h; _ } when not (r > 0. && h > 0.) -> K.empty
          | Sphere r when not (r > 0.) -> K.empty
          | Extrude { h; _ } when not (h > 0.) -> K.empty
          | Revolve { deg; _ } when not (Float.abs deg > 0.) -> K.empty
          | Scale (f, _) when f.x = 0. || f.y = 0. || f.z = 0. -> K.empty
          | Cube { size; center } ->
              let k = K.cube ~size in
              if center then K.transform (Geom.Frame.translate (Geom.V3.scale (-0.5) size) Geom.Frame.world) k
              else k
          | Cylinder { r; h; center } ->
              let k = K.cylinder ~r ~h ~segments:(segments q ~r ~deg:360.) in
              if center then K.transform (Geom.Frame.at 0. 0. (-.h /. 2.)) k else k
          | Sphere r -> K.sphere ~r ~segments:(segments q ~r ~deg:360.)
          | Extrude { profile; h; twist; scale_top; taper = 0. } when twist <> 0. ->
              (* Un long côté vrillé est une surface gauche : deux triangles par tranche s'en
                 écartent de (côté × angle / 4). On le découpe en pas d'un cinquième du rayon. *)
              K.extrude (section_m c { identity with step = 0.2 *. radius profile } profile) ~h ~twist ~scale_top
          | Extrude { profile; h; twist; scale_top; taper = 0. } -> K.extrude (section c profile) ~h ~twist ~scale_top
          | Extrude { profile; h; taper; twist = 0.; scale_top = 1. } -> (
              match Loft.outline ~segments:(segments q ~r:(radius profile) ~deg:360.) profile with
              | None -> K.empty
              | Some o ->
                  let top = Loft.offset_outline (-.h *. Float.tan (taper *. Float.pi /. 180.)) o in
                  if not (Loft.offset_valid o top) then K.empty
                  else K.of_mesh (Loft.mesh ~matched:true [ (Geom.Frame.world, o); (Geom.Frame.at 0. 0. h, top) ]))
          | Extrude _ -> K.empty
          | Revolve { profile; deg } ->
              let a = Float.min 360. (Float.abs deg) in
              let k = K.revolve (section c profile) ~deg:a ~segments:(segments q ~r:(radius profile) ~deg:a) in
              if deg < 0. && a < 360. then K.transform (Geom.Frame.rotate ~axis:Geom.V3.ez ~deg Geom.Frame.world) k else k
          | (Union (a, b) | Difference (a, b) | Intersection (a, b)) as op ->
              let t = prepared c s in
              if t != s then solid c t
              else
                let f = match op with Union _ -> K.union | Difference _ -> K.difference | _ -> K.intersection in
                let ka = solid c a in
                f ka (solid c b)
          | Place (f, a) -> K.transform f (solid c a)
          | Mirror (n, a) -> K.mirror ~normal:n (solid c a)
          | Scale (f, a) -> K.scale f (solid c a)
          | Cavity { t; openings; body } ->
              let m = K.to_mesh (solid c body) in
              let v = Hollow.cavity ~t ~openings m in
              (* Paroi plus épaisse que la pièce : il ne reste pas de vide, la coque est pleine. *)
              if Mesh.volume v <= 1e-6 *. Mesh.volume m || Hollow.folded_area m v > 0.25 then K.empty else K.of_mesh v
          | Rib { t; _ } when not (t > 0.) -> K.empty
          | Rib { t; on; from; upto; extend; body } -> (
              match Rib.region ~extend ~bite:(t /. 2.) (Rib.section (K.to_mesh (solid c body)) on) from upto with
              | None -> K.empty
              | Some ps ->
                  let k = K.extrude (K.section_of_contours [ ps ]) ~h:t ~twist:0. ~scale_top:1. in
                  K.transform (Geom.Frame.compose on (Geom.Frame.at 0. 0. (-.t /. 2.))) k)
          | Loft { sections = l; smooth; start; finish } ->
              let outline p = Loft.outline ~segments:(segments q ~r:(radius p) ~deg:360.) p in
              let ls = List.filter_map (fun (f, p) -> Option.map (fun o -> (f, o)) (outline p)) l in
              if List.length ls <> List.length l then K.empty else K.of_mesh (if smooth then Loft_smooth.mesh ?start ?finish ls else Loft.mesh ls)
          | Sweep (p, path) -> (
              match Loft.outline ~segments:(segments q ~r:(radius p) ~deg:360.) p with
              | None -> K.empty
              | Some o -> K.of_mesh (Loft.mesh ~matched:true (Loft.sweep_sections o path)))
          | Mesh m -> K.of_mesh m
        in
        c.calls <- c.calls + 1;
        Hashtbl.replace c.solids (Shape.id s) k;
        k

  let mesh c s = K.to_mesh (solid c s)
  let stats c = (c.calls, c.hits)

  let sweep c ~keep =
    let shapes = Hashtbl.create 64 and profiles = Hashtbl.create 64 in
    let once seen id f = if not (Hashtbl.mem seen id) then (Hashtbl.replace seen id (); f ()) in
    let rec profile p =
      once profiles (Profile.id p) (fun () ->
          match Profile.view p with
          | Polygon _ | Circle _ -> ()
          | Union (a, b) | Difference (a, b) | Intersection (a, b) -> profile a; profile b
          | Offset (_, a) | Translate (_, a) | Rotate (_, a) -> profile a)
    in
    let rec shape s =
      once shapes (Shape.id s) (fun () ->
          match Shape.view s with
          | Empty | Cube _ | Cylinder _ | Sphere _ | Mesh _ -> ()
          | Extrude { profile = p; _ } | Revolve { profile = p; _ } | Sweep (p, _) -> profile p
          | Loft { sections; _ } -> List.iter (fun (_, p) -> profile p) sections
          | Union (a, b) | Difference (a, b) | Intersection (a, b) ->
              let t = prepared c s in
              if t == s then (shape a; shape b) else shape t
          | Place (_, a) | Mirror (_, a) | Scale (_, a) | Cavity { body = a; _ } | Rib { body = a; _ } -> shape a)
    in
    Common_frame.clear c.frames;
    List.iter shape keep;
    (* Un même solide peut être rangé sous deux termes (a + vide = a) : on ne le rend que si
       aucun terme gardé ne l'a, et une seule fois. *)
    let purge table live free =
      let old = Hashtbl.fold (fun id k l -> if Hashtbl.mem live id then l else (id, k) :: l) table [] in
      List.iter (fun (id, _) -> Hashtbl.remove table id) old;
      let kept = Hashtbl.fold (fun _ k l -> k :: l) table [] in
      let gone = List.fold_left (fun l (_, k) -> if List.memq k kept || List.memq k l then l else k :: l) [] old in
      List.iter free gone;
      List.length old
    in
    ignore (purge c.sections profiles K.free_section);
    purge c.solids shapes K.free

  let clear c =
    Hashtbl.reset c.solids;
    Hashtbl.reset c.sections;
    Common_frame.clear c.frames;
    c.calls <- 0;
    c.hits <- 0
end
