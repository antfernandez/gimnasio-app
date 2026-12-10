"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { validarSeries, type SerieInput } from "@/lib/bitacora-series";
import { getPerfilActual } from "@/lib/perfil";
import { createClient } from "@/lib/supabase/server";
import { hoyIso } from "@/lib/turnos";
import type { Asistencia, Rutina } from "@/lib/types";

/** Asistencia de una reserva (Spec 16; Bitácora y Turnos usan esta misma acción):
 * - "presente": la clase queda realizada y se descuenta del paquete.
 * - "ausente": no fue; la clase **se cuenta como realizada** (`estado` pasa a
 *   'realizada', lo que dispara `consumir_clase_paquete`, migración 0007) y ya no se
 *   puede reprogramar.
 * - "justificado": no fue, pero la clase **no** se cuenta; `estado` sigue en
 *   'reservada' (no dispara el trigger) y el saldo del paquete queda intacto.
 * Spec 40: una reserva ya 'realizada' con asistencia presente/ausente se puede corregir
 * entre esos dos valores. Solo cambia `asistencia`: `estado` no se toca, así que el
 * trigger de consumo (que exige la transición a 'realizada') no vuelve a descontar.
 * Cualquier otro cambio sobre una reserva realizada se ignora. */
export async function marcarAsistencia(
  reservaId: string,
  asistencia: Asistencia,
): Promise<void> {
  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const { data: reserva } = await supabase
    .from("reservas")
    .select("estado, asistencia")
    .eq("id", reservaId)
    .maybeSingle();

  if (reserva?.estado === "reservada") {
    const update: { asistencia: Asistencia; estado?: "realizada" } = { asistencia };
    if (asistencia !== "justificado") update.estado = "realizada";
    await supabase.from("reservas").update(update).eq("id", reservaId).eq("estado", "reservada");
  } else if (
    reserva?.estado === "realizada" &&
    (reserva.asistencia === "presente" || reserva.asistencia === "ausente") &&
    (asistencia === "presente" || asistencia === "ausente") &&
    asistencia !== reserva.asistencia
  ) {
    await supabase
      .from("reservas")
      .update({ asistencia })
      .eq("id", reservaId)
      .eq("estado", "realizada")
      .eq("asistencia", reserva.asistencia);
  }

  revalidatePath("/protected/bitacora");
  revalidatePath("/protected");
  revalidatePath("/protected/turnos");
}

/** Spec 86: hasta 3 series, cada una con reps y peso. */
export type GuardarEjercicioInput = {
  series: SerieInput[];
  notas: string;
};

export type GuardarEjercicioResult = { ok: true } | { ok: false; error: string };

/** Spec 13: registra (o actualiza) un solo ejercicio de la sesión, para guardar fila
 * por fila a medida que el alumno entrena. Hay un registro por alumno + rutina +
 * fecha + ejercicio: guardar de nuevo la misma fila lo modifica. Cada serie
 * ingresada exige reps y peso (Spec 86); notas no. No se aceptan fechas posteriores a hoy. */
export async function guardarRegistroEjercicio(
  alumnoId: string,
  rutinaId: string,
  fecha: string,
  ejercicioIndex: number,
  input: GuardarEjercicioInput,
): Promise<GuardarEjercicioResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return { ok: false, error: "Fecha inválida." };
  }
  if (fecha > hoyIso()) {
    return { ok: false, error: "No se puede registrar la bitácora de una fecha futura." };
  }

  const validado = validarSeries(input.series);
  if (!validado.ok) return validado;

  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const { data: rutina } = await supabase
    .from("rutinas")
    .select("*")
    .eq("id", rutinaId)
    .eq("alumno_id", alumnoId)
    .maybeSingle();
  const ej = (rutina as Rutina | null)?.contenido[ejercicioIndex];
  if (!rutina || !ej) {
    return { ok: false, error: "No se encontró el ejercicio de la rutina." };
  }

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
    .eq("alumno_id", alumnoId)
    .eq("rutina_id", rutinaId)
    .eq("fecha", fecha)
    .eq("ejercicio_index", ejercicioIndex)
    .limit(1)
    .maybeSingle();

  const { error } = existente
    ? await supabase.from("registros_rutina").update(valores).eq("id", existente.id)
    : await supabase.from("registros_rutina").insert({
        gimnasio_id: perfilData.perfil.gimnasio_id,
        alumno_id: alumnoId,
        rutina_id: rutinaId,
        fecha,
        registrado_por: perfilData.perfil.id,
        origen: "dueño",
        ejercicio_index: ejercicioIndex,
        ejercicio: ej.ejercicio,
        series_planificadas: ej.series || null,
        reps_planificadas: ej.reps || null,
        peso_planificado: ej.peso ?? null,
        ...valores,
      });

  if (error) {
    if (error.message.includes("limite_sesiones_semana")) {
      return { ok: false, error: "El alumno ya completó las sesiones por semana de su plan." };
    }
    return { ok: false, error: "No se pudo guardar el ejercicio. Intenta de nuevo." };
  }

  revalidatePath("/protected/bitacora");
  return { ok: true };
}
