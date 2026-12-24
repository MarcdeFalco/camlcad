let eps = 1e-9

let rec at table x =
  match table with
  | (a, y) :: _ when Float.abs (x -. a) < eps -> Some y
  | (a, ya) :: ((b, yb) :: _ as rest) ->
      if x > a && x < b -. eps then Some (ya +. ((yb -. ya) *. (x -. a) /. (b -. a))) else at rest x
  | _ -> None
