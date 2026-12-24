type t = { x : float; y : float }

let v x y = { x; y }
let zero = { x = 0.; y = 0. }
let add a b = { x = a.x +. b.x; y = a.y +. b.y }
let sub a b = { x = a.x -. b.x; y = a.y -. b.y }
let neg a = { x = -.a.x; y = -.a.y }
let scale k a = { x = k *. a.x; y = k *. a.y }
let dot a b = (a.x *. b.x) +. (a.y *. b.y)
let cross a b = (a.x *. b.y) -. (a.y *. b.x)
let norm a = Float.sqrt (dot a a)

let normalize a =
  let n = norm a in
  if n = 0. then invalid_arg "V2.normalize : vecteur nul" else scale (1. /. n) a

(* cos (π/2) vaut 6e-17 en flottants : un perçage tourné d'un quart de tour ne débouchait plus tout à
   fait sur la face, une pellicule sans épaisseur bouchait la moitié du trou. *)
let cos_sin deg =
  let q = deg /. 90. in
  if Float.is_integer q then
    match (int_of_float (Float.rem q 4.) + 4) mod 4 with 0 -> (1., 0.) | 1 -> (0., 1.) | 2 -> (-1., 0.) | _ -> (0., -1.)
  else
    let t = deg *. Float.pi /. 180. in
    (Float.cos t, Float.sin t)

let rotate ~deg a =
  let c, s = cos_sin deg in
  { x = (c *. a.x) -. (s *. a.y); y = (s *. a.x) +. (c *. a.y) }

let dist a b = norm (sub a b)
let equal ?(eps = 1e-9) a b = Float.abs (a.x -. b.x) <= eps && Float.abs (a.y -. b.y) <= eps
let pp ppf p = Format.fprintf ppf "(%g, %g)" p.x p.y
