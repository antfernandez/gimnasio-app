"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getAlumnoActual } from "@/lib/alumno-portal";
import { validarEmail, validarTelefono } from "@/lib/contacto";
import { createClient } from "@/lib/supabase/server";
import { validarSeries } from "@/lib/bitacora-series";
import type { GuardarEjercicioInput, GuardarEjercicioResult } from "@/app/protected/bitacora/actions";
import { hoyIso } from "@/lib/turnos";
import { asegurarRutinaActiva, ejerciciosDelDia, errorSiFechaTieneOtroDia } from "@/lib/rutina-dias";

export type ContactoFormState = {
  error?: string;
  ok?: boolean;
};

export async function updateContactoAlumno(
  _prevState: ContactoFormState,
  formData: FormData,
): Promise<ContactoFormState> {
  const email = String(formData.get("email") ?? "").trim() || null;
  const telefono = String(formData.get("telefono") ?? "").trim() || null;

  const errorValidacion = validarTelefono(telefono ?? "") ?? validarEmail(email ?? "");
  if (errorValidacion) return { error: errorValidacion };

  const alumno = await getAlumnoActual();
  if (!alumno) redirect("/auth/login");

  const supabase = await createClient();
  const { error } = await supabase
    .from("alumnos")
    .update({ email, telefono })
    .eq("id", alumno.id);

  if (error) {
    return { error: "No se pudieron guardar tus datos. Intenta de nuevo." };
  }

  revalidatePath("/portal");
  return { ok: true };
}

/** Spec 33: el alumno guarda un solo ejercicio de la sesión de hoy (fila por fila).
 * La fecha se fuerza a hoy; un registro por ejercicio + día. Respeta
 * `puede_registrar_bitacora`; el tope semanal lo valida el trigger de la migración 0025.
 * Spec 90: se registra con el número de día de entrenamiento elegido. */
export async function guardarRegistroEjercicioPropio(
  numeroDia: number,
  ejercicioIndex: number,
  input: GuardarEjercicioInput,
): Promise<GuardarEjercicioResult> {
  const validado = validarSeries(input.series);
  if (!validado.ok) return validado;

  const alumno = await getAlumnoActual();
  if (!alumno) redirect("/auth/login");
  if (!alumno.puede_registrar_bitacora) {
    return { ok: false, error: "Tu entrenador aún no habilitó el registro de bitácora propio." };
  }

  const supabase = await createClient();
  const dia = await ejerciciosDelDia(supabase, alumno.id, numeroDia);
  if (!dia.ok) return dia;
  const ej = dia.ejercicios[ejercicioIndex];
  if (!ej) {
    return { ok: false, error: "No se encontró el ejercicio de la rutina." };
  }

  const fecha = hoyIso();
  const otroDia = await errorSiFechaTieneOtroDia(supabase, alumno.id, fecha, numeroDia);
  if (otroDia) return { ok: false, error: otroDia };

  const rutinaId = await asegurarRutinaActiva(supabase, alumno.id, alumno.gimnasio_id, null);
  if (!rutinaId) return { ok: false, error: "No se pudo preparar tu rutina. Avisa a tu entrenador." };

  const valores = {
    series_realizadas: validado.resumen.series,
    reps_realizadas: validado.resumen.reps,
    peso_kg: validado.resumen.peso,
    detalle_series: validado.detalle,
    notas: input.notas.trim() || null,
  };

  const { data: existente } = await supabase
    .from("registros_rutina")
    .select("id")
    .eq("alumno_id", alumno.id)
    .eq("fecha", fecha)
    .eq("ejercicio_index", ejercicioIndex)
    .limit(1)
    .maybeSingle();

  const { error } = existente
    ? await supabase.from("registros_rutina").update(valores).eq("id", existente.id)
    : await supabase.from("registros_rutina").insert({
        gimnasio_id: alumno.gimnasio_id,
        alumno_id: alumno.id,
        rutina_id: rutinaId,
        numero_dia: numeroDia,
        fecha,
        origen: "alumno",
        ejercicio_index: ejercicioIndex,
        ejercicio: ej.ejercicio,
        series_planificadas: ej.series || null,
        reps_planificadas: ej.reps || null,
        peso_planificado: ej.peso ?? null,
        ...valores,
      });

  if (error) {
    if (error.message.includes("limite_sesiones_semana")) {
      return { ok: false, error: "Ya registraste las sesiones por semana de tu plan." };
    }
    return { ok: false, error: "No se pudo guardar el ejercicio. Intenta de nuevo." };
  }

  revalidatePath("/portal/bitacora");
  return { ok: true };
}
