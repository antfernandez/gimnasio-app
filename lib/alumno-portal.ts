import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Alumno } from "@/lib/types";

/**
 * Spec 89: el alumno solo existe si el administrador lo creó (y con él su acceso). Aquí
 * únicamente se busca la fila vinculada a la cuenta por `user_id`; ya no se crea ninguna
 * fila a partir de `user_metadata` (el autorregistro fue eliminado).
 */
async function ensureAlumnoLink(
  supabase: SupabaseClient,
  user: User,
): Promise<Alumno | null> {
  const { data } = await supabase
    .from("alumnos")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  return (data as Alumno | null) ?? null;
}

export const getAlumnoActual = cache(async (): Promise<Alumno | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const alumno = await ensureAlumnoLink(supabase, user);
  if (!alumno) return null;

  // Spec 43: aplica los cambios de plan aprobados cuyo periodo ya terminó.
  const { data: aplicados } = await supabase.rpc("aplicar_cambios_plan_vencidos");
  if (!aplicados) return alumno;
  const { data: actualizado } = await supabase
    .from("alumnos")
    .select("*")
    .eq("id", alumno.id)
    .maybeSingle();
  return (actualizado as Alumno | null) ?? alumno;
});
