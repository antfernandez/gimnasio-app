import type { SupabaseClient } from "@supabase/supabase-js";

import { inicioDeSemana, sumarDias } from "@/lib/turnos";
import type { EjercicioRutina } from "@/lib/types";

/** Spec 90: días de entrenamiento (Día 1..N, N = días por semana del plan). */

/** Asistencias que ya consumieron un día dentro de la semana de `fecha`. */
export type AsistenciaConDia = { fecha: string; numero_dia: number | null };

/** Día que le corresponde a `fecha`: el ya registrado ese día, o el primer día de la
 * semana (lunes a viernes; sábado y domingo cuentan con la semana del lunes anterior)
 * que aún no tiene asistencia. Si todos están usados, el último. Siempre corregible. */
export function detectarDia(
  fecha: string,
  totalDias: number,
  asistencias: AsistenciaConDia[],
): number {
  if (totalDias < 1) return 1;
  const delDia = asistencias.find((a) => a.fecha === fecha && a.numero_dia != null);
  if (delDia?.numero_dia && delDia.numero_dia <= totalDias) return delDia.numero_dia;

  const lunes = inicioDeSemana(fecha);
  const domingo = sumarDias(lunes, 6);
  const usados = new Set(
    asistencias
      .filter((a) => a.fecha >= lunes && a.fecha <= domingo && a.fecha !== fecha && a.numero_dia != null)
      .map((a) => a.numero_dia as number),
  );
  for (let d = 1; d <= totalDias; d++) if (!usados.has(d)) return d;
  return totalDias;
}

/** Ventana de fechas para consultar asistencias relevantes a la detección. */
export function rangoSemana(fecha: string): { desde: string; hasta: string } {
  const lunes = inicioDeSemana(fecha);
  return { desde: lunes, hasta: sumarDias(lunes, 6) };
}

/** Días por semana del plan del alumno (null si no tiene plan). */
export async function diasDelPlan(
  supabase: SupabaseClient,
  alumnoId: string,
): Promise<number | null> {
  const { data } = await supabase
    .from("alumnos")
    .select("plan:planes(dias_por_semana)")
    .eq("id", alumnoId)
    .maybeSingle();
  const plan = data?.plan as { dias_por_semana: number } | { dias_por_semana: number }[] | null | undefined;
  const p = Array.isArray(plan) ? plan[0] : plan;
  return p?.dias_por_semana ?? null;
}

/** Id de la rutina vigente del alumno; si no tiene, crea una contenedora. La bitácora
 * sigue colgando de `rutinas` (historial); el contenido real vive en `rutina_dias`. */
export async function asegurarRutinaActiva(
  supabase: SupabaseClient,
  alumnoId: string,
  gimnasioId: string,
  creadoPor: string | null,
): Promise<string | null> {
  const { data: activa } = await supabase
    .from("rutinas")
    .select("id")
    .eq("alumno_id", alumnoId)
    .eq("activa", true)
    .limit(1)
    .maybeSingle();
  if (activa) return activa.id as string;

  const { data: creada } = await supabase
    .from("rutinas")
    .insert({
      gimnasio_id: gimnasioId,
      alumno_id: alumnoId,
      creado_por: creadoPor,
      nombre: "Rutina por días",
      contenido: [],
      activa: true,
    })
    .select("id")
    .single();
  return (creada?.id as string | undefined) ?? null;
}

/** Ejercicios del día `numeroDia` para registrar la bitácora. Valida que el día exista
 * dentro de lo contratado. Sin `rutina_dias` configurados, el Día 1 usa la rutina vigente. */
export async function ejerciciosDelDia(
  supabase: SupabaseClient,
  alumnoId: string,
  numeroDia: number,
): Promise<{ ok: true; ejercicios: EjercicioRutina[] } | { ok: false; error: string }> {
  const total = await diasDelPlan(supabase, alumnoId);
  if (!Number.isInteger(numeroDia) || numeroDia < 1 || (total && numeroDia > total)) {
    return { ok: false, error: "El día elegido no corresponde al plan del alumno." };
  }
  const { data: dia } = await supabase
    .from("rutina_dias")
    .select("contenido")
    .eq("alumno_id", alumnoId)
    .eq("numero_dia", numeroDia)
    .maybeSingle();
  let ejercicios = (dia?.contenido as EjercicioRutina[] | undefined) ?? [];
  if (!dia && numeroDia === 1) {
    const { data: rutina } = await supabase
      .from("rutinas")
      .select("contenido")
      .eq("alumno_id", alumnoId)
      .eq("activa", true)
      .limit(1)
      .maybeSingle();
    ejercicios = (rutina?.contenido as EjercicioRutina[] | undefined) ?? [];
  }
  return { ok: true, ejercicios };
}

/** Una fecha corresponde a un solo día de entrenamiento: si ya tiene registros de otro
 * día (los anteriores a Spec 90 cuentan como Día 1) no se pueden mezclar. */
export async function errorSiFechaTieneOtroDia(
  supabase: SupabaseClient,
  alumnoId: string,
  fecha: string,
  numeroDia: number,
): Promise<string | null> {
  const { data } = await supabase
    .from("registros_rutina")
    .select("numero_dia")
    .eq("alumno_id", alumnoId)
    .eq("fecha", fecha)
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const existente = (data.numero_dia as number | null) ?? 1;
  return existente === numeroDia
    ? null
    : `Esa fecha ya tiene ejercicios registrados del Día ${existente}.`;
}
