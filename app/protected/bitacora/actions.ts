"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { validarSeries, type SerieInput } from "@/lib/bitacora-series";
import { getPerfilActual } from "@/lib/perfil";
import { createClient } from "@/lib/supabase/server";
import { hoyIso } from "@/lib/turnos";
import { asegurarRutinaActiva, ejerciciosDelDia, errorSiFechaTieneOtroDia } from "@/lib/rutina-dias";
import type { Asistencia } from "@/lib/types";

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
 * por fila a medida que el alumno entrena. Hay un registro por alumno + fecha +
 * ejercicio del día: guardar de nuevo la misma fila lo modifica. Cada serie
 * ingresada exige reps y peso (Spec 86); notas no. No se aceptan fechas posteriores a hoy.
 * Spec 90: el registro queda con la fecha de la clase y el número de día (Día 1..N);
 * guardarlo marca además la asistencia de esa fecha (trigger de la migración 0049). */
export async function guardarRegistroEjercicio(
  alumnoId: string,
  fecha: string,
  numeroDia: number,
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
  const dia = await ejerciciosDelDia(supabase, alumnoId, numeroDia);
  if (!dia.ok) return dia;
  const ej = dia.ejercicios[ejercicioIndex];
  if (!ej) {
    return { ok: false, error: "No se encontró el ejercicio de la rutina." };
  }

  const otroDia = await errorSiFechaTieneOtroDia(supabase, alumnoId, fecha, numeroDia);
  if (otroDia) return { ok: false, error: otroDia };

  const rutinaId = await asegurarRutinaActiva(
    supabase,
    alumnoId,
    perfilData.perfil.gimnasio_id,
    perfilData.perfil.id,
  );
  if (!rutinaId) return { ok: false, error: "No se pudo preparar la rutina del alumno." };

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
        numero_dia: numeroDia,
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

/** Spec 90: marca la asistencia de un alumno a una fecha sin registrar ejercicios. */
export async function marcarAsistenciaDia(
  alumnoId: string,
  fecha: string,
  numeroDia: number,
): Promise<GuardarEjercicioResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoyIso()) {
    return { ok: false, error: "Elige una fecha válida (no futura)." };
  }
  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const { error } = await supabase.from("asistencias").upsert(
    {
      gimnasio_id: perfilData.perfil.gimnasio_id,
      alumno_id: alumnoId,
      fecha,
      numero_dia: numeroDia,
      origen: "manual",
      registrado_por: perfilData.perfil.id,
    },
    { onConflict: "alumno_id,fecha", ignoreDuplicates: true },
  );
  if (error) return { ok: false, error: "No se pudo marcar la asistencia." };

  revalidatePath("/protected/bitacora");
  revalidatePath(`/protected/alumnos/${alumnoId}`);
  return { ok: true };
}

/** Spec 90: quita una asistencia marcada por error; solo si esa fecha no tiene ejercicios. */
export async function quitarAsistenciaDia(
  alumnoId: string,
  fecha: string,
): Promise<GuardarEjercicioResult> {
  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const { count } = await supabase
    .from("registros_rutina")
    .select("id", { count: "exact", head: true })
    .eq("alumno_id", alumnoId)
    .eq("fecha", fecha);
  if (count) {
    return { ok: false, error: "Esa fecha tiene ejercicios registrados; la asistencia no se puede quitar." };
  }

  const { error } = await supabase
    .from("asistencias")
    .delete()
    .eq("alumno_id", alumnoId)
    .eq("fecha", fecha);
  if (error) return { ok: false, error: "No se pudo quitar la asistencia." };

  revalidatePath("/protected/bitacora");
  revalidatePath(`/protected/alumnos/${alumnoId}`);
  return { ok: true };
}
