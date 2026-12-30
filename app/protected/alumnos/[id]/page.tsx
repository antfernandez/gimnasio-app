import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  actualizarMembresia,
  createAvance,
  resetearClaveAlumno,
  updateAlumno,
} from "@/app/protected/alumnos/actions";
import { EvaluacionPanel } from "@/components/evaluaciones/evaluacion-panel";
import { cargarDiaRutina, guardarDiaRutina } from "@/app/protected/rutinas/actions";
import { AlumnoForm } from "@/components/alumnos/alumno-form";
import { MembresiaForm } from "@/components/alumnos/membresia-form";
import { ProgresoPdfSelector } from "@/components/alumnos/progreso-pdf-selector";
import { ToggleActivoButton } from "@/components/alumnos/toggle-activo-button";
import { NuevoAvance } from "@/components/avances/nuevo-avance";
import { GraficoPesoDialog } from "@/components/avances/grafico-peso-dialog";
import { MedidasDialog } from "@/components/avances/medidas-dialog";
import { TablaTanita } from "@/components/avances/tabla-tanita";
import { ResetClaveButton } from "@/components/reset-clave-button";
import { ProgresoRutina } from "@/components/bitacora/progreso-rutina";
import { SesionDetalleDialog } from "@/components/bitacora/sesion-detalle-dialog";
import { PersonalizarRutinaForm } from "@/components/rutinas/personalizar-rutina-form";
import { CargarDiaForm } from "@/components/rutinas/cargar-dia-form";
import { Acordeon } from "@/components/ui/acordeon";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Paginador } from "@/components/ui/paginador";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fetchEjercicios, fetchZonas } from "@/lib/ejercicios";
import type { EvaluacionAlumno, TipoEvaluacion } from "@/lib/evaluaciones";
import { formatFecha } from "@/lib/format";
import { cortarPagina, leerPagina } from "@/lib/paginacion";
import { getPerfilActual } from "@/lib/perfil";
import { estadoPlan } from "@/lib/planes";
import { agruparSesiones, detalleSesion } from "@/lib/progreso";
import { createClient } from "@/lib/supabase/server";
import { tieneTanita } from "@/lib/tanita";
import { hoyChileIso, hoyIso } from "@/lib/turnos";
import type {
  Alumno,
  Avance,
  EstadoCobranzaAlumno,
  Plan,
  RegistroRutina,
  Rutina,
  RutinaDia,
  RutinaPlantilla,
} from "@/lib/types";

// Contenido dinámico por usuario (sesión y datos del gimnasio); mismo criterio que el layout.
export const instant = false;

type Vista = "datos" | "membresia" | "progreso" | "evaluacion";

const VISTAS: { value: Vista; label: string }[] = [
  { value: "datos", label: "Datos Personales" },
  { value: "membresia", label: "Membresía" },
  { value: "progreso", label: "Progreso" },
  { value: "evaluacion", label: "Evaluación" },
];

function Seccion({ titulo, children }: { titulo?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="pt-6">
        {titulo && (
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {titulo}
          </h3>
        )}
        {children}
      </CardContent>
    </Card>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 rounded-[9px] border border-success/35 bg-success/10 px-4 py-3 text-sm text-success">
      {children}
    </div>
  );
}

export default async function FichaAlumnoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ vista?: string; tab?: string; ok?: string; ajuste?: string; avance?: string; anio?: string; mes?: string; desde?: string; hasta?: string; pagina?: string }>;
}) {
  const { id } = await params;
  const { vista: vistaParam, tab, ok, ajuste, avance: avanceOk, anio: anioParam, mes: mesParam, ...filtrosPagos } = await searchParams;
  const vista: Vista = VISTAS.some((v) => v.value === vistaParam)
    ? (vistaParam as Vista)
    : "datos";

  const perfilData = await getPerfilActual();
  if (!perfilData) return null; // el layout ya redirige a /auth/login

  const supabase = await createClient();
  const { data: alumno } = await supabase
    .from("alumnos")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!alumno) notFound();

  const a = alumno as Alumno;
  const hoy = hoyIso();
  const gimnasioId = perfilData.perfil.gimnasio_id;

  const [{ data: estadoCobranzaRow }, { data: planes }, { data: rutinas }] = await Promise.all([
    // Spec 01, R1: mismo estado de pago que ve el listado de Pagos y el panel Hoy.
    supabase.from("v_estado_cobranza_alumnos").select("*").eq("alumno_id", a.id).maybeSingle(),
    supabase
      .from("planes")
      .select("*")
      .eq("gimnasio_id", gimnasioId)
      .order("dias_por_semana", { ascending: true }),
    supabase
      .from("rutinas")
      .select("*")
      .eq("alumno_id", a.id)
      .order("fecha_asignacion", { ascending: false }),
  ]);
  const estadoCobranza = estadoCobranzaRow as EstadoCobranzaAlumno | null;
  const listaPlanes = (planes ?? []) as Plan[];
  const listaRutinas = (rutinas ?? []) as Rutina[];
  const rutinaActiva = listaRutinas.find((r) => r.activa);

  const updateAlumnoConId = updateAlumno.bind(null, a.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/protected/alumnos"
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver a alumnos
        </Link>
        <div className="mb-1 text-xs uppercase tracking-[0.2em] text-muted-foreground">
          Ficha de alumno
        </div>
        <h2 className="text-2xl">
          {a.nombres} {a.apellidos}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-1 self-start rounded-full border border-border p-1">
        {VISTAS.map((v) => (
          <Button key={v.value} asChild size="sm" variant={vista === v.value ? "default" : "ghost"}>
            <Link href={v.value === "datos" ? `/protected/alumnos/${a.id}` : `/protected/alumnos/${a.id}?vista=${v.value}`}>
              {v.label}
            </Link>
          </Button>
        ))}
      </div>

      {vista === "datos" && (
        <>
          <Card>
            <CardContent className="pt-6">
              {/* Spec 62: Dar de baja al nivel del título "Datos personales", a la derecha. */}
              <AlumnoForm
                action={updateAlumnoConId}
                alumno={a}
                submitLabel="Guardar cambios"
                accionTitulo={
                  <div className="flex items-start gap-2">
                    {perfilData.perfil.rol === "dueño" && (
                      <ResetClaveButton
                        accion={resetearClaveAlumno.bind(null, a.id)}
                        nombre={`${a.nombres} ${a.apellidos}`}
                        motivoDeshabilitado={
                          a.user_id ? undefined : "Sin acceso al portal"
                        }
                      />
                    )}
                    <ToggleActivoButton
                      id={a.id}
                      activo={a.activo}
                      nombreCompleto={`${a.nombres} ${a.apellidos}`}
                    />
                  </div>
                }
              />
            </CardContent>
          </Card>
        </>
      )}

      {vista === "membresia" && (
        <MembresiaVista
          alumno={a}
          hoy={hoy}
          gimnasioId={gimnasioId}
          estadoCobranza={estadoCobranza}
          planes={listaPlanes}
          ok={ok === "1"}
          ajuste={ajuste === "1"}
        />
      )}

      {vista === "evaluacion" && (
        <EvaluacionVista alumno={a} tab={tab} hoy={hoyChileIso()} avanceOk={avanceOk === "1"} />
      )}

      {vista === "progreso" && (
        <ProgresoVista
          alumno={a}
          rutinas={listaRutinas}
          avanceOk={avanceOk === "1"}
          hoy={hoy}
          tab={tab === "medidas" ? "medidas" : "ejercicios"}
          pagina={leerPagina(filtrosPagos.pagina)}
          anioFiltro={/^\d{4}$/.test(anioParam ?? "") ? anioParam : undefined}
          mesFiltro={/^([1-9]|1[0-2])$/.test(mesParam ?? "") ? mesParam : undefined}
        />
      )}
    </div>
  );
}

async function MembresiaVista({
  alumno: a,
  hoy,
  gimnasioId,
  estadoCobranza,
  planes,
  ok,
  ajuste,
}: {
  alumno: Alumno;
  hoy: string;
  gimnasioId: string;
  estadoCobranza: EstadoCobranzaAlumno | null;
  planes: Plan[];
  ok: boolean;
  ajuste: boolean;
}) {
  const supabase = await createClient();
  const [{ data: catalogo }, zonas, ejercicios, { count: asignacionesNutricion }, { data: diasData }] = await Promise.all([
    supabase
      .from("rutina_plantillas")
      .select("*")
      .eq("gimnasio_id", gimnasioId)
      .order("nombre", { ascending: true }),
    fetchZonas(),
    fetchEjercicios({ soloActivos: true }),
    supabase
      .from("asignaciones_nutricionales")
      .select("id", { count: "exact", head: true })
      .eq("alumno_id", a.id)
      .eq("estado", "activo"),
    supabase
      .from("rutina_dias")
      .select("*")
      .eq("alumno_id", a.id)
      .order("numero_dia", { ascending: true }),
  ]);
  const dias = (diasData ?? []) as RutinaDia[];
  const planActual = planes.find((p) => p.id === a.plan_id);
  const rutinasCatalogo = (catalogo ?? []) as RutinaPlantilla[];

  const vencimiento = estadoCobranza?.vencimiento_actual ?? null;
  const cicloEnCurso = !!vencimiento && vencimiento >= hoy;
  // Se ofrecen los planes vigentes y, siempre, el que el alumno ya tiene.
  const planesOpcion = planes
    .filter((p) => p.id === a.plan_id || estadoPlan(p, hoy) !== "de_baja")
    .map((p) => ({ id: p.id, nombre: p.nombre }));

  return (
    <>
      <Seccion titulo="Membresía">
        {ok && <Aviso>Membresía actualizada correctamente.</Aviso>}
        <MembresiaForm
          action={actualizarMembresia.bind(null, a.id)}
          planes={planesOpcion}
          planActualId={a.plan_id}
          cicloEnCurso={cicloEnCurso}
          medicionCorporal={a.medicion_corporal_habilitada}
          planNutricional={a.plan_nutricional_habilitado}
          tieneAsignacionNutricional={!!asignacionesNutricion}
        />

        <DiasEntrenamiento
          alumnoId={a.id}
          diasPlan={planActual?.dias_por_semana ?? null}
          dias={dias}
          plantillas={rutinasCatalogo
            .filter((r) => r.activa !== false)
            .map((r) => ({ id: r.id, nombre: r.nombre }))}
          zonas={zonas}
          ejercicios={ejercicios}
          ajuste={ajuste}
        />
      </Seccion>
    </>
  );
}

async function ProgresoVista({
  alumno: a,
  rutinas,
  avanceOk,
  hoy,
  tab,
  pagina,
  anioFiltro,
  mesFiltro,
}: {
  alumno: Alumno;
  rutinas: Rutina[];
  avanceOk: boolean;
  hoy: string;
  tab: "ejercicios" | "medidas";
  pagina: number;
  anioFiltro?: string;
  mesFiltro?: string;
}) {
  const supabase = await createClient();
  const [{ data: registros }, { data: avances }] = await Promise.all([
    supabase
      .from("registros_rutina")
      .select("*")
      .eq("alumno_id", a.id)
      .order("fecha", { ascending: false }),
    a.medicion_corporal_habilitada
      ? supabase.from("avances").select("*").eq("alumno_id", a.id).order("fecha", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  const listaRegistros = (registros ?? []) as RegistroRutina[];
  const historialAvances = (avances ?? []) as Avance[];
  // Spec 62: año y período filtran la grilla de sesiones.
  const sesiones = agruparSesiones(listaRegistros, rutinas).filter(
    (s) =>
      (!anioFiltro || s.fecha.slice(0, 4) === anioFiltro) &&
      (!mesFiltro || Number(s.fecha.slice(5, 7)) === Number(mesFiltro)),
  );
  const rutinaPorId = new Map(rutinas.map((r) => [r.id, r]));

  const anioActual = Number(hoy.slice(0, 4));
  const anios = [
    ...new Set([
      anioActual,
      ...listaRegistros.map((r) => Number(r.fecha.slice(0, 4))),
      ...historialAvances.map((av) => Number(av.fecha.slice(0, 4))),
    ]),
  ].sort((x, y) => y - x);

  // Spec 38: sin Medición corporal no hay pestañas, solo Ejercicios.
  const hayMedidas = a.medicion_corporal_habilitada;
  const tabActiva = hayMedidas ? tab : "ejercicios";
  const hrefTab = (t: string) => `/protected/alumnos/${a.id}?vista=progreso&tab=${t}`;
  const avancesPagina = cortarPagina(historialAvances, pagina);

  return (
    <>
      {hayMedidas && (
        <div className="flex flex-wrap items-center gap-1 self-start rounded-full border border-border p-1">
          {(
            [
              ["ejercicios", "Ejercicios"],
              ["medidas", "Medidas corporales"],
            ] as const
          ).map(([value, label]) => (
            <Button key={value} asChild size="sm" variant={tabActiva === value ? "default" : "ghost"}>
              <Link href={hrefTab(value)}>{label}</Link>
            </Button>
          ))}
        </div>
      )}

      {tabActiva === "ejercicios" && (
      <>
      <Seccion>
        <div className="mb-6">
          <ProgresoPdfSelector
            alumnoId={a.id}
            anios={anios}
            anioInicial={anioActual}
            anioFiltro={anioFiltro}
            mesFiltro={mesFiltro}
          />
        </div>
        {sesiones.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Aún no hay sesiones registradas en la bitácora.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Rutina</TableHead>
                <TableHead>Notas</TableHead>
                <TableHead className="w-px text-right">Detalle</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cortarPagina(sesiones, pagina).map((s) => (
                <TableRow key={s.clave}>
                  <TableCell className="whitespace-nowrap">{formatFecha(s.fecha)}</TableCell>
                  <TableCell className="font-medium text-foreground">{s.rutinaNombre}</TableCell>
                  <TableCell className="max-w-[320px] truncate text-muted-foreground" title={s.notas || undefined}>
                    {s.notas || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end">
                      <SesionDetalleDialog
                        detalle={detalleSesion(s, rutinaPorId.get(s.registros[0].rutina_id))}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Paginador
          pathname={`/protected/alumnos/${a.id}`}
          query={{ vista: "progreso", tab: "ejercicios", anio: anioFiltro, mes: mesFiltro }}
          pagina={pagina}
          total={sesiones.length}
        />
      </Seccion>

      <Seccion titulo="Progreso por ejercicio">
        <ProgresoRutina registros={listaRegistros} />
      </Seccion>

      </>
      )}

      {tabActiva === "medidas" && (
      <Seccion titulo="Medidas corporales">
        {avanceOk && <Aviso>Avance registrado correctamente.</Aviso>}
        <div className="mb-5">
          <NuevoAvance
            action={createAvance.bind(null, a.id)}
            acciones={
              <GraficoPesoDialog
                hoy={hoy}
                pesos={historialAvances
                  .filter((av) => av.peso_kg != null)
                  .map((av) => ({ x: av.fecha, y: av.peso_kg! }))}
              />
            }
          />
        </div>

        <div>
          {historialAvances.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Aún no hay avances registrados para este alumno.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Peso</TableHead>
                  <TableHead>Medidas</TableHead>
                  <TableHead>Notas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {avancesPagina.map((avance) => (
                  <TableRow key={avance.id}>
                    <TableCell>{formatFecha(avance.fecha)}</TableCell>
                    <TableCell className="font-medium text-foreground">
                      {avance.peso_kg ? `${avance.peso_kg} kg` : "—"}
                    </TableCell>
                    <TableCell>
                      <MedidasDialog
                        fecha={avance.fecha}
                        pesoKg={avance.peso_kg}
                        medidas={avance.medidas}
                      />
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate text-muted-foreground">
                      {avance.notas || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Paginador
            pathname={`/protected/alumnos/${a.id}`}
            query={{ vista: "progreso", tab: "medidas" }}
            pagina={pagina}
            total={historialAvances.length}
          />
        </div>
      </Seccion>
      )}
    </>
  );
}

/** Spec 95: evaluaciones de la ficha. La biompedancia son las mediciones TANITA de `avances`. */
async function EvaluacionVista({
  alumno: a,
  tab,
  hoy,
  avanceOk,
}: {
  alumno: Alumno;
  tab?: string;
  hoy: string;
  avanceOk: boolean;
}) {
  const tabs = [
    // Igual que Medidas corporales: solo con Medición corporal habilitada.
    ...(a.medicion_corporal_habilitada ? [["biompedancia", "Biompedancia"]] : []),
    ["salud", "Salud"],
    ["cardio", "Cardiovascular"],
    ["priorizacion", "Priorización"],
  ];
  const activa = tabs.find(([value]) => value === tab)?.[0] ?? tabs[0][0];
  const titulo = tabs.find(([value]) => value === activa)![1];
  const supabase = await createClient();

  let contenido: React.ReactNode;
  if (activa === "biompedancia") {
    const { data } = await supabase
      .from("avances")
      .select("*")
      .eq("alumno_id", a.id)
      .order("fecha", { ascending: false });
    const avances = (data ?? []) as Avance[];
    contenido = (
      <>
        {avanceOk && <Aviso>Avance registrado correctamente.</Aviso>}
        <div className="mb-5">
          <NuevoAvance action={createAvance.bind(null, a.id)} origen="biompedancia" />
        </div>
        {avances.some(tieneTanita) ? (
          <TablaTanita avances={avances} sexo={a.sexo} paginado />
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Aún no hay mediciones de biompedancia para este alumno.
          </p>
        )}
      </>
    );
  } else {
    const tipo = activa as TipoEvaluacion;
    const { data, error } = await supabase
      .from("evaluaciones_alumno")
      .select("*")
      .eq("alumno_id", a.id)
      .eq("tipo", tipo)
      .order("fecha", { ascending: false });
    contenido = error ? (
      <p className="py-6 text-center text-sm text-destructive">
        No se pudieron cargar las evaluaciones. Intenta de nuevo.
      </p>
    ) : (
      <EvaluacionPanel
        key={tipo}
        alumnoId={a.id}
        tipo={tipo}
        evaluaciones={(data ?? []) as EvaluacionAlumno[]}
        hoy={hoy}
        rut={`${a.rut}-${a.dig_ver}`}
        fechaNacimiento={a.fecha_nacimiento}
      />
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-1 self-start rounded-full border border-border p-1">
        {tabs.map(([value, label]) => (
          <Button key={value} asChild size="sm" variant={activa === value ? "default" : "ghost"}>
            <Link href={`/protected/alumnos/${a.id}?vista=evaluacion&tab=${value}`}>{label}</Link>
          </Button>
        ))}
      </div>
      <Seccion titulo={titulo}>{contenido}</Seccion>
    </>
  );
}

/** Spec 90: un bloque por día de entrenamiento (Día 1..N según el plan contratado).
 * Los días sobrantes de un plan anterior no se muestran pero tampoco se borran. */
function DiasEntrenamiento({
  alumnoId,
  diasPlan,
  dias,
  plantillas,
  zonas,
  ejercicios,
  ajuste,
}: {
  alumnoId: string;
  diasPlan: number | null;
  dias: RutinaDia[];
  plantillas: { id: string; nombre: string }[];
  zonas: Awaited<ReturnType<typeof fetchZonas>>;
  ejercicios: Awaited<ReturnType<typeof fetchEjercicios>>;
  ajuste: boolean;
}) {
  if (!diasPlan) {
    return (
      <p className="mt-5 text-sm text-muted-foreground">
        Asigna un plan para configurar la rutina de cada día de entrenamiento.
      </p>
    );
  }
  const porNumero = new Map(dias.map((d) => [d.numero_dia, d]));
  const numeros = Array.from({ length: diasPlan }, (_, i) => i + 1);

  return (
    <div className="mt-6 flex flex-col gap-3">
      <div>
        <h3 className="text-lg">Rutina por día</h3>
        <p className="text-sm text-muted-foreground">
          Su plan incluye {diasPlan} día{diasPlan > 1 ? "s" : ""} por semana. Cada día puede tener
          una rutina y ejercicios distintos, o repetir los de otro día.
        </p>
      </div>
      {ajuste && <Aviso>Rutina del día guardada.</Aviso>}
      {numeros.map((n) => {
        const dia = porNumero.get(n);
        const cantidad = dia?.contenido.length ?? 0;
        return (
          <div key={n} className="rounded-[9px] border border-border p-4">
            <Acordeon
              defaultOpen={false}
              titulo={
                <div>
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">Día {n}</div>
                  <div className="text-base font-semibold text-foreground">
                    {cantidad > 0 ? dia?.nombre : "Sin rutina asignada"}
                    {cantidad > 0 && (
                      <span className="ml-2 text-sm font-normal text-muted-foreground">
                        {cantidad} ejercicio{cantidad > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                </div>
              }
            >
              <div className="flex flex-col gap-5">
                <CargarDiaForm
                  action={cargarDiaRutina.bind(null, alumnoId, n)}
                  numeroDia={n}
                  plantillas={plantillas}
                  diasCopiables={dias
                    .filter((d) => d.numero_dia !== n && d.numero_dia <= diasPlan && d.contenido.length > 0)
                    .map((d) => ({ numero: d.numero_dia, nombre: d.nombre }))}
                />
                <PersonalizarRutinaForm
                  key={`${n}-${dia?.updated_at ?? "nuevo"}`}
                  action={guardarDiaRutina.bind(null, alumnoId, n)}
                  contenido={dia?.contenido ?? []}
                  zonas={zonas}
                  ejercicios={ejercicios}
                />
              </div>
            </Acordeon>
          </div>
        );
      })}
    </div>
  );
}
