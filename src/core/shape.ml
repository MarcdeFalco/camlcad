type takeoff = Loft_smooth.takeoff = { weight : float; angle : float }

(* [ghost] : le solide d'une étape désactivée ; [v] est alors [Empty]. *)
type t = { id : int; v : view; ghost : t option }

and view =
  | Empty
  | Cube of { size : Geom.V3.t; center : bool }
  | Cylinder of { r : float; h : float; center : bool }
  | Sphere of float
  | Extrude of { profile : Profile.t; h : float; twist : float; scale_top : float; taper : float }
  | Revolve of { profile : Profile.t; deg : float }
  | Union of t * t
  | Difference of t * t
  | Intersection of t * t
  | Place of Geom.Frame.t * t
  | Mirror of Geom.V3.t * t
  | Scale of Geom.V3.t * t
  | Loft of { sections : (Geom.Frame.t * Profile.t) list; smooth : bool; start : takeoff option; finish : takeoff option }
  | Cavity of { t : float; openings : Geom.Frame.t list; body : t }
  | Rib of { t : float; on : Geom.Frame.t; from : Geom.V2.t; upto : Geom.V2.t; extend : bool; body : t }
  | Sweep of Profile.t * Geom.V3.t list
  | Mesh of Mesh.t

type key =
  | KEmpty
  | KCube of Geom.V3.t * bool
  | KCylinder of float * float * bool
  | KSphere of float
  | KExtrude of int * float * float * float * float
  | KRevolve of int * float
  | KUnion of int * int
  | KDifference of int * int
  | KIntersection of int * int
  | KPlace of Geom.Frame.t * int
  | KMirror of Geom.V3.t * int
  | KScale of Geom.V3.t * int
  | KLoft of (Geom.Frame.t * int) list * bool * takeoff option * takeoff option
  | KCavity of float * Geom.Frame.t list * int
  | KRib of float * Geom.Frame.t * Geom.V2.t * Geom.V2.t * bool * int
  | KSweep of int * Geom.V3.t list
  | KMesh of string
  | KGhost of int

let key = function
  | Empty -> KEmpty
  | Cube { size; center } -> KCube (size, center)
  | Cylinder { r; h; center } -> KCylinder (r, h, center)
  | Sphere r -> KSphere r
  | Extrude { profile; h; twist; scale_top; taper } -> KExtrude (Profile.id profile, h, twist, scale_top, taper)
  | Revolve { profile; deg } -> KRevolve (Profile.id profile, deg)
  | Union (a, b) -> KUnion (a.id, b.id)
  | Difference (a, b) -> KDifference (a.id, b.id)
  | Intersection (a, b) -> KIntersection (a.id, b.id)
  | Place (f, a) -> KPlace (f, a.id)
  | Mirror (n, a) -> KMirror (n, a.id)
  | Scale (f, a) -> KScale (f, a.id)
  | Loft { sections; smooth; start; finish } -> KLoft (List.map (fun (f, p) -> (f, Profile.id p)) sections, smooth, start, finish)
  | Cavity { t; openings; body } -> KCavity (t, openings, body.id)
  | Rib { t; on; from; upto; extend; body } -> KRib (t, on, from, upto, extend, body.id)
  | Sweep (p, path) -> KSweep (Profile.id p, path)
  | Mesh m -> KMesh (Digest.string (Marshal.to_string m []))

let empty = { id = 0; v = Empty; ghost = None }
let table : (key, t) Hashtbl.t = Hashtbl.create 256
let () = Hashtbl.add table KEmpty empty
let counter = ref 0

let make k v ghost =
  match Hashtbl.find_opt table k with
  | Some s -> s
  | None ->
      incr counter;
      let s = { id = !counter; v; ghost } in
      Hashtbl.add table k s;
      s

let mk v = make (key v) v None
let suppressed s = match s.ghost with Some _ -> s | None -> make (KGhost s.id) Empty (Some s)
let original s = s.ghost

let cube ?(center = false) size = mk (Cube { size; center })
let cylinder ?(center = false) ~r ~h () = mk (Cylinder { r; h; center })
let sphere ~r = mk (Sphere r)

let extrude ?(twist = 0.) ?(scale_top = 1.) ?(taper = 0.) ~h profile =
  mk (Extrude { profile; h; twist; scale_top; taper })

let revolve ?(deg = 360.) profile = mk (Revolve { profile; deg })
let ( + ) a b = mk (Union (a, b))
let ( - ) a b = mk (Difference (a, b))
let ( * ) a b = mk (Intersection (a, b))

let union = function
  | [] -> empty
  | s :: rest -> List.fold_left ( + ) s rest

let place f s = mk (Place (f, s))
let on = place
let translate d s = place (Geom.Frame.translate d Geom.Frame.world) s
let rotate ~axis ~deg s = place (Geom.Frame.rotate ~axis ~deg Geom.Frame.world) s
let mirror ~normal s = mk (Mirror (Geom.V3.normalize normal, s))
let scale ?about f s =
  match about with
  | None -> mk (Scale (f, s))
  | Some p -> translate p (mk (Scale (f, translate (Geom.V3.neg p) s)))

let takeoff ?(weight = 1.) ?(angle = 0.) () = { weight; angle }
let loft ?(smooth = false) ?start ?finish sections =
  mk (Loft { sections; smooth = smooth || start <> None || finish <> None; start; finish })
let cavity ~t ~openings body = mk (Cavity { t; openings; body })
let shell ~t ~openings s = s - cavity ~t ~openings s
let rib ?(extend = false) ~t ~on ~from ~upto body = mk (Rib { t; on; from; upto; extend; body })
let sweep profile path = mk (Sweep (profile, path))
let of_mesh m = mk (Mesh m)
let id s = s.id
let equal a b = a.id = b.id

let subterms s =
  let seen = Hashtbl.create 16 in
  let rec go s =
    if not (Hashtbl.mem seen s.id) then begin
      Hashtbl.add seen s.id ();
      match s.v with
      | Union (a, b) | Difference (a, b) | Intersection (a, b) -> go a; go b
      | Place (_, a) | Mirror (_, a) | Scale (_, a) | Cavity { body = a; _ } | Rib { body = a; _ } -> go a
      | Empty | Cube _ | Cylinder _ | Sphere _ | Extrude _ | Revolve _ | Loft _ | Sweep _ | Mesh _ -> ()
    end
  in
  go s;
  Hashtbl.fold (fun id () acc -> id :: acc) seen [] |> List.sort compare

let view s = s.v
