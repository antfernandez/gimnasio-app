import { guardarRegistroEjercicioPropio } from "@/app/portal/actions";
import { seriesDesdeRegistro } from "@/lib/bitacora-series";
import { SesionTabla, type RegistroGuardado } from "@/components/bitacora/sesion-tabla";
import { Acordeon } from "@/components/ui/acordeon";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getAlumnoActual } from "@/lib/alumno-portal";
import { createClient } from "@/lib/supabase/server";
import { hoyIso } from "@/lib/turnos";
import { detectarDia, diasDelPlan, rangoSemana } from "@/lib/rutina-dias";
import type { RutinaDia } from "@/lib/types";

// Contenido dinámico por usuario (sesión y datos del gimnasio); mismo criterio que el layout.
export const instant = false;

/** Spec 59: la bitácora solo permite ingresar el registro de hoy; la rutina vigente se
 * amplía en un acordeón y el historial y el progreso viven en `/portal/progreso`. */
export default async function PortalBitacoraPage({
  searchParams,
}: {
  searchParams: Promise<{ dia?: string }>;
}) {
  const { dia } = await searchParams;
  const alumno = await getAlumnoActual();
  if (!alumno) return null; // el layout ya redirige a /auth/login

  if (alumno.estado_aprobacion !== "aprobado") {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <div className="mb-1 text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Portal del alumno
          </div>
          <h2 className="text-2xl">Bitácora</h2>
        </div>
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Tu solicitud todavía no fue aprobada por tu estudio.
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const hoy = hoyIso();
  const { desde, hasta } = rangoSemana(hoy);
  const [{ data: diasData }, { data: asistencias }, { data: registrosHoy }, totalDias] =
    await Promise.all([
      supabase
        .from("rutina_dias")
        .select("*")
        .eq("alumno_id", alumno.id)
        .order("numero_dia", { ascending: true }),
      supabase
        .from("asistencias")
        .select("fecha, numero_dia")
        .eq("alumno_id", alumno.id)
        .gte("fecha", desde)
        .lte("fecha", hasta),
      supabase
        .from("registros_rutina")
        .select("numero_dia, ejercicio_index, series_realizadas, reps_realizadas, peso_kg, detalle_series, notas")
        .eq("alumno_id", alumno.id)
        .eq("fecha", hoy),
      diasDelPlan(supabase, alumno.id),
    ]);

  const configurados = new Map(((diasData ?? []) as RutinaDia[]).map((d) => [d.numero_dia, d]));
  const dias = Array.from({ length: totalDias ?? 0 }, (_, i) => ({
    numero: i + 1,
    nombre: configurados.get(i + 1)?.nombre ?? `Día ${i + 1}`,
    contenido: configurados.get(i + 1)?.contenido ?? [],
  }));

  // Spec 90: el sistema propone el día que toca; el alumno puede corregirlo con `?dia=`.
  const diaRegistrado = registrosHoy?.length ? ((registrosHoy[0].numero_dia as number | null) ?? 1) : null;
  const diaDetectado = detectarDia(hoy, dias.length, asistencias ?? []);
  const diaParam = Number(dia);
  const diaSel =
    diaRegistrado ?? (dias.some((d) => d.numero === diaParam) ? diaParam : diaDetectado);
  const diaActual = dias.find((d) => d.numero === diaSel);

  // Ejercicios ya guardados hoy en ese día (Spec 33: guardado fila por fila).
  const guardados: Record<number, RegistroGuardado> = {};
  for (const reg of registrosHoy ?? []) {
    if (((reg.numero_dia as number | null) ?? 1) !== diaSel) continue;
    guardados[reg.ejercicio_index] = {
      series: seriesDesdeRegistro(reg),
      notas: reg.notas ?? "",
    };
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="mb-1 text-xs uppercase tracking-[0.2em] text-muted-foreground">
          Portal del alumno
        </div>
        <h2 className="text-2xl">Bitácora</h2>
      </div>

      <Card>
        <CardContent className="pt-6">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Tu rutina por día
          </h3>
          {dias.length === 0 ? (
            <p className="mt-2 text-base text-foreground">
              Tu entrenador aún no te asignó un plan con días de entrenamiento.
            </p>
          ) : (
            dias.map((d) => (
              <Acordeon
                key={d.numero}
                className="mt-2"
                titulo={
                  <p className="flex min-h-11 items-center text-base text-foreground">
                    Día {d.numero}
                    <span className="ml-2 text-sm text-muted-foreground">
                      {d.contenido.length > 0 ? d.nombre : "Sin rutina asignada"}
                    </span>
                  </p>
                }
              >
                {d.contenido.length > 0 && (
                  <ul className="flex flex-col gap-1.5 text-sm">
                    {d.contenido.map((ej, i) => (
                      <li key={i} className="flex flex-wrap gap-x-3 rounded-[9px] bg-secondary/40 px-3.5 py-2">
                        <span className="font-medium text-foreground">{ej.ejercicio}</span>
                        {(ej.series || ej.reps) && (
                          <span className="text-muted-foreground">
                            {ej.series || "—"} × {ej.reps || "—"}
                            {ej.peso ? ` · ${ej.peso}` : ""}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Acordeon>
            ))
          )}
        </CardContent>
      </Card>

      {dias.length > 0 && alumno.puede_registrar_bitacora && (
        <Card>
          <CardContent className="pt-6">
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Registrar sesión de hoy
            </h3>
            <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
              <div className="grid min-w-0 flex-1 gap-2 sm:max-w-xs">
                <Label htmlFor="dia">Día de entrenamiento</Label>
                <Select id="dia" name="dia" defaultValue={diaSel} disabled={diaRegistrado != null}>
                  {dias.map((d) => (
                    <option key={d.numero} value={d.numero}>
                      Día {d.numero}
                      {d.numero === diaDetectado ? " (sugerido)" : ""}
                    </option>
                  ))}
                </Select>
              </div>
              {diaRegistrado == null && (
                <Button type="submit" size="sm" variant="outline">
                  Cambiar día
                </Button>
              )}
              <p className="w-full text-xs text-muted-foreground">
                {diaRegistrado != null
                  ? `Hoy ya registraste ejercicios del Día ${diaRegistrado}.`
                  : "Te sugerimos el día que corresponde según tu semana. Si no es, cámbialo."}
              </p>
            </form>
            {diaActual && diaActual.contenido.length > 0 ? (
              <SesionTabla
                key={`${diaSel}-${hoy}`}
                rutina={diaActual}
                guardar={guardarRegistroEjercicioPropio.bind(null, diaSel)}
                guardados={guardados}
                fechaFutura={false}
              />
            ) : (
              <p className="text-sm text-muted-foreground">Este día no tiene rutina asignada.</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
