"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { leerEvaluacion, TIPOS_EVALUACION, type TipoEvaluacion } from "@/lib/evaluaciones";
import { getPerfilActual } from "@/lib/perfil";
import { createClient } from "@/lib/supabase/server";
import { hoyChileIso } from "@/lib/turnos";

export type EvaluacionFormState = { error?: string; id?: string };

/** Specs 95 y 97: crea (`id` null, con fecha de hoy) o edita la de hoy. */
export async function guardarEvaluacion(
  alumnoId: string,
  tipo: TipoEvaluacion,
  id: string | null,
  _prevState: EvaluacionFormState,
  formData: FormData,
): Promise<EvaluacionFormState> {
  // Los argumentos de una acción llegan del cliente: se vuelven a validar.
  if (!TIPOS_EVALUACION.includes(tipo)) return { error: "Tipo de evaluación no válido." };
  const lectura = leerEvaluacion(tipo, formData);
  if ("error" in lectura) return { error: lectura.error };

  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");
  const gimnasioId = perfilData.perfil.gimnasio_id;

  const supabase = await createClient();
  const fila = { datos: lectura.datos };
  const { data, error } = id
    ? await supabase
        .from("evaluaciones_alumno")
        .update(fila)
        .eq("id", id)
        .eq("alumno_id", alumnoId)
        .eq("tipo", tipo)
        .eq("fecha", hoyChileIso())
        .eq("gimnasio_id", gimnasioId)
        .select("id")
        .single()
    : await supabase
        .from("evaluaciones_alumno")
        .insert({ ...fila, fecha: hoyChileIso(), gimnasio_id: gimnasioId, alumno_id: alumnoId, tipo })
        .select("id")
        .single();

  if (error?.code === "23505") {
    return { error: "Ya hay una evaluación con la fecha de hoy. Elígela en la lista para editarla." };
  }
  // Sin filas al editar: la evaluación ya no es la de hoy.
  if (id && error?.code === "PGRST116") {
    return { error: "Solo se puede modificar la evaluación de hoy." };
  }
  if (error || !data) return { error: "No se pudo guardar la evaluación. Intenta de nuevo." };

  revalidatePath(`/protected/alumnos/${alumnoId}`);
  return { id: data.id as string };
}
