(* library.exe k n : la k-ième de n parts de la suite. *)
let part = match Sys.argv with [| _; k; n |] -> (int_of_string k, int_of_string n) | _ -> (0, 1)
module _ = Kernel_suites.Library_geom.Make (Kernel_manifold_native) (struct let full = true let part = part end)
