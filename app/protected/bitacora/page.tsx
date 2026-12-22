import {
  guardarRegistroEjercicio,
  marcarAsistencia,
  marcarAsistenciaDia,
  quitarAsistenciaDia,
} from "@/app/protected/bitacora/actions";
import { RegistroSesionPanel } from "@/components/bitacora/registro-sesion-panel";
import { seriesDesdeRegistro } from "@/lib/bitacora-series";
import type { RegistroGuardado } from "@/components/bitacora/sesion-tabla";
import { ExportMenu } from "@/components/export/export-menu";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getPerfilActual } from "@/lib/perfil";
import { createClient } from "@/lib/supabase/server";
import { formatHora, hoyIso } from "@/lib/turnos";
import { detectarDia, rangoSemana } from "@/lib/rutina-dias";
import type { AsistenciaDia, ReservaConAlumno, RutinaDia } from "@/lib/types";

// Contenido dinámico por usuario (sesión y datos del gimnasio); mismo criterio que el layout.
export const instant = false;

/** Spec 74: bitácora del dueño = filtro de fecha + alumnos agendados ese día + formulario
 * de registro de sesión. Sin bloques de horarios. Mobile first. */
export default async function BitacoraPage({
  searchParams,
}: {
  searchParams: Promise<{ fecha?: string }>;
}) {
  const params = await searchParams;
  const fecha =
    params.fecha && /^\d{4}-\d{2}-\d{2}$/.test(params.fecha) ? params.fecha : hoyIso();

  const perfilData = await getPerfilActual();
  if (!perfilData) return null; // el layout ya redirige a /auth/login
  const gimnasioId = perfilData.perfil.gimnasio_id;

  const supabase = await createClient();

  const { data: reservasDelDia } = await supabase
    .from("reservas")
    .select("*, alumno:alumnos(nombres, apellidos)")
    .eq("gimnasio_id", gimnasioId)
    .eq("fecha", fecha)
    .neq("estado", "cancelada")
    .order("hora_inicio", { ascending: true });

  const reservas = (reservasDelDia ?? []) as ReservaConAlumno[];
  const alumnoIds = [...new Set(reservas.map((r) => r.alumno_id))];

  // Spec 90: días de entrenamiento de cada alumno, lo ya registrado esa fecha y las
  // asistencias de la semana (para detectar qué día corresponde).
  const { desde, hasta } = rangoSemana(fecha);
  const diasPorAlumno = new Map<string, RutinaDia[]>();
  const totalDiasPorAlumno = new Map<string, number>();
  const asistenciasPorAlumno = new Map<string, AsistenciaDia[]>();
  const guardadosPorAlumno = new Map<string, Record<number, RegistroGuardado>>();
  const diaRegistradoPorAlumno = new Map<string, number>();
  if (alumnoIds.length > 0) {
    const [{ data: dias }, { data: alumnos }, { data: asistencias }, { data: registros }] =
      await Promise.all([
        supabase.from("rutina_dias").select("*").in("alumno_id", alumnoIds),
        supabase.from("alumnos").select("id, plan:planes(dias_por_semana)").in("id", alumnoIds),
        supabase
          .from("asistencias")
          .select("*")
          .in("alumno_id", alumnoIds)
          .gte("fecha", desde)
          .lte("fecha", hasta),
        supabase
          .from("registros_rutina")
          .select("alumno_id, numero_dia, ejercicio_index, series_realizadas, reps_realizadas, peso_kg, detalle_series, notas")
          .in("alumno_id", alumnoIds)
          .eq("fecha", fecha)
          .order("created_at", { ascending: true }),
      ]);
    for (const d of (dias ?? []) as RutinaDia[]) {
      const l = diasPorAlumno.get(d.alumno_id) ?? [];
      l.push(d);
      diasPorAlumno.set(d.alumno_id, l);
    }
    for (const al of alumnos ?? []) {
      const plan = al.plan as unknown as { dias_por_semana: number } | { dias_por_semana: number }[] | null;
      const p = Array.isArray(plan) ? plan[0] : plan;
      if (p) totalDiasPorAlumno.set(al.id, p.dias_por_semana);
    }
    for (const a of (asistencias ?? []) as AsistenciaDia[]) {
      const l = asistenciasPorAlumno.get(a.alumno_id) ?? [];
      l.push(a);
      asistenciasPorAlumno.set(a.alumno_id, l);
    }
    for (const reg of registros ?? []) {
      const dia = (reg.numero_dia as number | null) ?? 1;
      diaRegistradoPorAlumno.set(reg.alumno_id, dia);
      const g = guardadosPorAlumno.get(reg.alumno_id) ?? {};
      g[reg.ejercicio_index] = {
        series: seriesDesdeRegistro(reg),
        notas: reg.notas ?? "",
      };
      guardadosPorAlumno.set(reg.alumno_id, g);
    }
  }

  const fechaFutura = fecha > hoyIso();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-1 text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Panel del dueño
          </div>
          <h2 className="text-2xl">Bitácora</h2>
        </div>
        <ExportMenu resource="bitacora" />
      </div>

      <Card>
        <CardContent className="pt-6">
          <form method="get" className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-0 flex-1 gap-2 sm:max-w-[220px]">
              <Label htmlFor="fecha">Fecha</Label>
              <Input id="fecha" name="fecha" type="date" defaultValue={fecha} required className="h-11" />
            </div>
            <Button type="submit" size="sm">
              Filtrar
            </Button>
          </form>
        </CardContent>
      </Card>

      {reservas.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No hay alumnos agendados en esta fecha.
          </CardContent>
        </Card>
      )}

      {reservas.length > 0 && (
        <RegistroSesionPanel
          items={reservas.map((r) => {
            const total = totalDiasPorAlumno.get(r.alumno_id) ?? 0;
            const configurados = new Map(
              (diasPorAlumno.get(r.alumno_id) ?? []).map((d) => [d.numero_dia, d]),
            );
            const asistencias = asistenciasPorAlumno.get(r.alumno_id) ?? [];
            return {
              reservaId: r.id,
              alumnoId: r.alumno_id,
              nombre: `${r.alumno?.nombres ?? ""} ${r.alumno?.apellidos ?? ""}`.trim(),
              hora: formatHora(r.hora_inicio),
              estado: r.estado,
              asistencia: r.asistencia,
              dias: Array.from({ length: total }, (_, i) => ({
                numero: i + 1,
                nombre: configurados.get(i + 1)?.nombre ?? `Día ${i + 1}`,
                contenido: configurados.get(i + 1)?.contenido ?? [],
              })),
              diaDetectado: detectarDia(fecha, total, asistencias),
              diaRegistrado: diaRegistradoPorAlumno.get(r.alumno_id) ?? null,
              asistenciaDia: asistencias.find((a) => a.fecha === fecha)?.origen ?? null,
              guardados: guardadosPorAlumno.get(r.alumno_id) ?? {},
              guardar: guardarRegistroEjercicio.bind(null, r.alumno_id, fecha),
              marcarAsistenciaDia: marcarAsistenciaDia.bind(null, r.alumno_id, fecha),
              quitarAsistenciaDia: quitarAsistenciaDia.bind(null, r.alumno_id, fecha),
            };
          })}
          fecha={fecha}
          fechaFutura={fechaFutura}
          marcarAsistencia={marcarAsistencia}
        />
      )}
    </div>
  );
}
