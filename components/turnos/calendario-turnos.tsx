"use client";

import Link from "next/link";
import { Fragment, useActionState, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  diaSemanaDeFecha,
  esMismoMes,
  formatHora,
  grillaMes,
  inicioDeSemana,
  NOMBRES_DIA,
  NOMBRES_DIA_CORTO,
  NOMBRES_MES,
  ORDEN_DIAS,
  sumarDias,
  sumarMinutos,
  yaPaso,
} from "@/lib/turnos";
import type { Asistencia, ReservaConAlumno } from "@/lib/types";
import type { SlotBase } from "@/lib/turnos";

export type Vista = "mes" | "semana" | "dia";
export type ReservaFormState = { error?: string };

export interface SlotOcupado extends SlotBase {
  cuposOcupados: number;
  reservas: ReservaConAlumno[];
}

type Bloqueos = Record<string, string | null>;

type AlumnoOpcion = { id: string; nombres: string; apellidos: string };

type Props = {
  rol: "dueño" | "alumno";
  vista: Vista;
  fecha: string;
  slots: SlotOcupado[];
  /** Spec 92: fecha bloqueada -> motivo. */
  bloqueos: Bloqueos;
  alumnoActualId?: string;
  /** Días/semana del plan del alumno (cupo contratado); solo rol alumno. */
  diasPlan?: number | null;
  /** Clases vigentes (no canceladas) del alumno en la semana de `fecha`. */
  agendadasSemana?: number;
  alumnos?: AlumnoOpcion[];
  crearReserva: (
    state: ReservaFormState,
    formData: FormData,
  ) => Promise<ReservaFormState>;
  cancelarReserva: (id: string) => Promise<void>;
  reprogramarReserva: (
    state: ReservaFormState,
    formData: FormData,
  ) => Promise<ReservaFormState>;
  marcarVisto?: (id: string) => Promise<void>;
  marcarAsistencia?: (id: string, asistencia: Asistencia) => Promise<void>;
};

function hrefVista(vista: Vista, fecha: string) {
  return `?vista=${vista}&fecha=${fecha}`;
}

function ocupacionColor(pct: number): string {
  if (pct === 0) return "bg-secondary/40";
  if (pct < 0.4) return "bg-success/25";
  if (pct < 0.8) return "bg-highlight/30";
  return "bg-destructive/30";
}

function claveSlot(fecha: string, horaInicio: string): string {
  return `${fecha}|${horaInicio}`;
}

export function CalendarioTurnos(props: Props) {
  const { vista, fecha, slots, bloqueos } = props;
  // Se guarda solo la CLAVE del slot elegido (no el objeto), y se recalcula desde
  // `slots` en cada render — así, cuando una acción (reservar/cancelar/reprogramar)
  // dispara `revalidatePath` y el servidor manda `slots` frescos, el panel de
  // detalle muestra el estado actualizado en vez de quedar pegado con el snapshot
  // de cuando se hizo clic.
  const [claveSeleccionada, setClaveSeleccionada] = useState<string | null>(null);
  const slotSeleccionado =
    claveSeleccionada != null
      ? (slots.find((s) => claveSlot(s.fecha, s.horaInicio) === claveSeleccionada) ?? null)
      : null;

  const diasPropios = new Set<string>();
  if (props.rol === "alumno") {
    for (const s of slots) {
      if (
        s.reservas.some((r) => r.alumno_id === props.alumnoActualId && r.estado !== "cancelada")
      ) {
        diasPropios.add(s.fecha);
      }
    }
  }
  const limiteAlcanzado =
    props.rol === "alumno" &&
    props.diasPlan != null &&
    (props.agendadasSemana ?? 0) >= props.diasPlan;

  return (
    <div className="flex flex-col gap-5">
      <NavegacionCalendario vista={vista} fecha={fecha} />

      {props.rol === "alumno" && props.diasPlan != null && vista !== "mes" && (
        <CupoContratado diasPlan={props.diasPlan} agendadas={props.agendadasSemana ?? 0} />
      )}

      {vista === "mes" && <VistaMes fecha={fecha} slots={slots} bloqueos={bloqueos} diasPropios={diasPropios} />}
      {vista === "semana" && (
        <VistaSemana
          fecha={fecha}
          slots={slots}
          bloqueos={bloqueos}
          rol={props.rol}
          alumnoActualId={props.alumnoActualId}
          diasPropios={diasPropios}
          claveSeleccionada={claveSeleccionada}
          onSeleccionar={(s) => setClaveSeleccionada(claveSlot(s.fecha, s.horaInicio))}
        />
      )}
      {vista === "dia" && (
        <VistaDia
          fecha={fecha}
          slots={slots}
          bloqueos={bloqueos}
          rol={props.rol}
          alumnoActualId={props.alumnoActualId}
          claveSeleccionada={claveSeleccionada}
          onSeleccionar={(s) => setClaveSeleccionada(claveSlot(s.fecha, s.horaInicio))}
        />
      )}

      {(vista === "semana" || vista === "dia") && slotSeleccionado && (
        <PanelDetalle
          slot={slotSeleccionado}
          cerrado={slotSeleccionado.fecha in bloqueos}
          rol={props.rol}
          alumnoActualId={props.alumnoActualId}
          limiteAlcanzado={limiteAlcanzado}
          alumnos={props.alumnos}
          crearReserva={props.crearReserva}
          cancelarReserva={props.cancelarReserva}
          reprogramarReserva={props.reprogramarReserva}
          marcarVisto={props.marcarVisto}
          marcarAsistencia={props.marcarAsistencia}
          onCerrar={() => setClaveSeleccionada(null)}
        />
      )}
    </div>
  );
}

function CupoContratado({ diasPlan, agendadas }: { diasPlan: number; agendadas: number }) {
  if (agendadas < diasPlan) {
    return (
      <p className="rounded-[7px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
        Tienes {agendadas} de {diasPlan} clases agendadas esta semana. Te faltan{" "}
        {diasPlan - agendadas}.
      </p>
    );
  }
  return (
    <p className="rounded-[7px] border border-border bg-secondary/30 px-3 py-2 text-sm text-muted-foreground">
      Tienes {agendadas} de {diasPlan} clases agendadas esta semana: cupo completo.
    </p>
  );
}

function NavegacionCalendario({ vista, fecha }: { vista: Vista; fecha: string }) {
  const [y, m] = fecha.split("-").map(Number);
  const anterior =
    vista === "mes"
      ? `${y}-${String(m === 1 ? 12 : m - 1).padStart(2, "0")}-01`
      : sumarDias(fecha, vista === "semana" ? -7 : -1);
  const siguiente =
    vista === "mes"
      ? `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`
      : sumarDias(fecha, vista === "semana" ? 7 : 1);
  const hoy = new Date();
  const hoyIso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;

  const tituloMes = `${NOMBRES_MES[m - 1]} ${y}`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href={hrefVista(vista, anterior)}>← Anterior</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href={hrefVista(vista, hoyIso)}>Hoy</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href={hrefVista(vista, siguiente)}>Siguiente →</Link>
        </Button>
        <span className="basis-full text-sm font-medium text-foreground sm:ml-2 sm:basis-auto">
          {vista === "mes" ? tituloMes : formatFechaLarga(fecha)}
        </span>
      </div>
      <div className="flex items-center gap-1 rounded-full border border-border p-1">
        {(["mes", "semana", "dia"] as Vista[]).map((v) => (
          <Button
            key={v}
            asChild
            size="sm"
            variant={v === vista ? "default" : "ghost"}
            className="capitalize"
          >
            <Link href={hrefVista(v, fecha)}>{v === "dia" ? "Día" : v}</Link>
          </Button>
        ))}
      </div>
    </div>
  );
}

function formatFechaLarga(fechaIso: string): string {
  const [y, m, d] = fechaIso.split("-").map(Number);
  const dia = diaSemanaDeFecha(fechaIso);
  return `${NOMBRES_DIA[dia]} ${d} de ${NOMBRES_MES[m - 1]} ${y}`;
}

function VistaMes({
  fecha,
  slots,
  bloqueos,
  diasPropios,
}: {
  fecha: string;
  slots: SlotOcupado[];
  bloqueos: Bloqueos;
  diasPropios: Set<string>;
}) {
  const dias = grillaMes(fecha);
  const porFecha = new Map<string, SlotOcupado[]>();
  for (const s of slots) {
    const lista = porFecha.get(s.fecha) ?? [];
    lista.push(s);
    porFecha.set(s.fecha, lista);
  }

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[560px] grid-cols-7 gap-1.5 text-xs">
        {ORDEN_DIAS.map((d) => (
          <div
            key={d}
            className="px-2 pb-1 text-center font-semibold uppercase tracking-wide text-muted-foreground"
          >
            {NOMBRES_DIA_CORTO[d]}
          </div>
        ))}
        {dias.map((dia) => {
          const slotsDelDia = porFecha.get(dia) ?? [];
          const cupos = slotsDelDia.reduce((acc, s) => acc + s.cupos, 0);
          const ocupados = slotsDelDia.reduce((acc, s) => acc + s.cuposOcupados, 0);
          const pct = cupos > 0 ? ocupados / cupos : 0;
          const [, , dNum] = dia.split("-");
          const conClase = diasPropios.has(dia);
          const cerrado = dia in bloqueos;

          return (
            <Link
              key={dia}
              href={hrefVista("dia", dia)}
              className={`flex flex-col gap-1 rounded-[9px] border p-2 transition-colors hover:border-primary ${
                conClase ? "border-2 border-primary ring-1 ring-primary" : "border-border"
              } ${esMismoMes(dia, fecha) ? "" : "opacity-40"} ${cerrado ? "bg-muted" : ocupacionColor(pct)}`}
            >
              <span className="flex items-center gap-1 font-medium text-foreground">
                {Number(dNum)}
                {conClase && (
                  <span
                    className="size-1.5 rounded-full bg-primary"
                    role="img"
                    aria-label="Tienes clase este día"
                  />
                )}
              </span>
              {cerrado ? (
                <span className="text-[0.65rem] font-semibold text-muted-foreground">
                  Cerrado
                </span>
              ) : slotsDelDia.length > 0 && (
                <span className="text-[0.65rem] text-muted-foreground">
                  {ocupados}/{cupos} cupos
                </span>
              )}
            </Link>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        El color de cada día muestra qué tan lleno está: más intenso = más ocupado.
        Haz clic en un día para ver el detalle.
        {diasPropios.size > 0 && " Los días con borde y punto de acento son tus clases."}
      </p>
    </div>
  );
}

/** Exportada para reutilizarse tal cual (sin duplicar la grilla) en el bloque
 * "Ocupación semanal" del dashboard (Sprint 10) — ver
 * `components/turnos/ocupacion-semanal.tsx`. */
export function VistaSemana({
  fecha,
  slots,
  bloqueos = {},
  rol,
  alumnoActualId,
  diasPropios,
  claveSeleccionada,
  onSeleccionar,
}: {
  fecha: string;
  slots: SlotOcupado[];
  bloqueos?: Bloqueos;
  rol: "dueño" | "alumno";
  alumnoActualId?: string;
  diasPropios?: Set<string>;
  claveSeleccionada: string | null;
  onSeleccionar: (s: SlotOcupado) => void;
}) {
  const inicioSemana = inicioDeSemana(fecha);
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(inicioSemana, i));

  const horas = Array.from(new Set(slots.map((s) => s.horaInicio))).sort();

  if (horas.length === 0 && !dias.some((d) => d in bloqueos)) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No hay horarios configurados para esta semana.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <div
        className="grid min-w-[720px] gap-1 text-xs"
        style={{ gridTemplateColumns: `5rem repeat(7, 1fr)` }}
      >
        <div />
        {dias.map((d) => (
          <div
            key={d}
            className={`px-1 pb-1 text-center font-semibold ${
              diasPropios?.has(d)
                ? "rounded-[7px] bg-primary/15 text-primary"
                : "text-foreground"
            }`}
          >
            {NOMBRES_DIA_CORTO[diaSemanaDeFecha(d)]}{" "}
            <span className="text-muted-foreground">{d.slice(8, 10)}</span>
            {d in bloqueos && (
              <div className="text-[0.65rem] font-semibold text-muted-foreground">Cerrado</div>
            )}
          </div>
        ))}
        {horas.map((hora) => (
          <Fragment key={hora}>
            <div className="flex items-center justify-end pr-2 text-muted-foreground">
              {formatHora(hora)}
            </div>
            {dias.map((d) => {
              const slot = slots.find((s) => s.fecha === d && s.horaInicio === hora);
              if (!slot) return <div key={`${d}-${hora}`} />;
              // En un día cerrado solo quedan a la vista los turnos con sesiones.
              if (d in bloqueos && !slot.reservas.some((r) => r.estado !== "cancelada")) {
                return (
                  <div
                    key={`${d}-${hora}`}
                    className="rounded-[7px] border border-border bg-muted p-1.5 text-center text-muted-foreground"
                  >
                    —
                  </div>
                );
              }
              const esPropio =
                rol === "alumno" &&
                slot.reservas.some(
                  (r) => r.alumno_id === alumnoActualId && r.estado !== "cancelada",
                );
              const seleccionado = claveSeleccionada === claveSlot(slot.fecha, slot.horaInicio);
              return (
                <button
                  key={`${d}-${hora}`}
                  type="button"
                  onClick={() => onSeleccionar(slot)}
                  className={`rounded-[7px] border p-1.5 text-center outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring ${
                    esPropio
                      ? "border-2 border-primary ring-1 ring-primary"
                      : seleccionado
                        ? "border-primary"
                        : "border-border hover:border-primary"
                  } ${ocupacionColor(slot.cupos > 0 ? slot.cuposOcupados / slot.cupos : 0)}`}
                >
                  <div className="font-medium text-foreground">
                    {slot.cuposOcupados}/{slot.cupos}
                  </div>
                  {esPropio && (
                    <Badge variant="default" className="mt-0.5 px-1.5 py-0 text-[0.55rem]">
                      Tu turno
                    </Badge>
                  )}
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function VistaDia({
  fecha,
  slots,
  bloqueos,
  rol,
  alumnoActualId,
  claveSeleccionada,
  onSeleccionar,
}: {
  fecha: string;
  slots: SlotOcupado[];
  bloqueos: Bloqueos;
  rol: "dueño" | "alumno";
  alumnoActualId?: string;
  claveSeleccionada: string | null;
  onSeleccionar: (s: SlotOcupado) => void;
}) {
  const cerrado = fecha in bloqueos;
  const delDia = slots
    .filter((s) => s.fecha === fecha)
    .filter((s) => !cerrado || s.reservas.some((r) => r.estado !== "cancelada"))
    .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));

  if (delDia.length === 0 && !cerrado) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        No hay turnos configurados para este día.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {cerrado && (
        <p className="rounded-[9px] border border-border bg-muted p-3 text-sm text-foreground">
          <span className="font-semibold">Cerrado</span>
          {bloqueos[fecha] ? `: ${bloqueos[fecha]}` : ""}
        </p>
      )}
      {delDia.map((slot) => {
        const seleccionado = claveSeleccionada === claveSlot(slot.fecha, slot.horaInicio);
        const esPropio =
          rol === "alumno" &&
          slot.reservas.some(
            (r) => r.alumno_id === alumnoActualId && r.estado !== "cancelada",
          );
        return (
          <button
            key={slot.horaInicio}
            type="button"
            onClick={() => onSeleccionar(slot)}
            className={`flex items-center justify-between rounded-[9px] border p-3 text-left outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring ${
              seleccionado ? "border-primary" : "border-border hover:border-primary"
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="font-medium text-foreground">
                {formatHora(slot.horaInicio)} – {formatHora(sumarMinutos(slot.horaInicio, slot.duracionMin))}
              </span>
              {rol === "dueño" &&
                slot.reservas
                  .filter((r) => r.estado !== "cancelada")
                  .map((r) => (
                    <span key={r.id} className="text-xs text-muted-foreground">
                      {r.alumno?.nombres} {r.alumno?.apellidos}
                    </span>
                  ))}
              {esPropio && <Badge>Tu turno</Badge>}
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ocupacionColor(
                slot.cupos > 0 ? slot.cuposOcupados / slot.cupos : 0,
              )}`}
            >
              {slot.cuposOcupados}/{slot.cupos} cupos
            </span>
          </button>
        );
      })}
    </div>
  );
}

function PanelDetalle({
  slot,
  cerrado,
  rol,
  alumnoActualId,
  limiteAlcanzado,
  alumnos,
  crearReserva,
  cancelarReserva,
  reprogramarReserva,
  marcarVisto,
  marcarAsistencia,
  onCerrar,
}: {
  slot: SlotOcupado;
  cerrado: boolean;
  rol: "dueño" | "alumno";
  alumnoActualId?: string;
  limiteAlcanzado?: boolean;
  alumnos?: AlumnoOpcion[];
  crearReserva: Props["crearReserva"];
  cancelarReserva: Props["cancelarReserva"];
  reprogramarReserva: Props["reprogramarReserva"];
  marcarVisto?: Props["marcarVisto"];
  marcarAsistencia?: Props["marcarAsistencia"];
  onCerrar: () => void;
}) {
  const [reservaEnReprogramacion, setReservaEnReprogramacion] = useState<string | null>(
    null,
  );
  const vigentes = slot.reservas.filter((r) => r.estado !== "cancelada");
  const hayCupo = slot.cuposOcupados < slot.cupos;
  const miReserva =
    rol === "alumno"
      ? vigentes.find((r) => r.alumno_id === alumnoActualId)
      : undefined;

  return (
    <div className="rounded-[9px] border border-border bg-secondary/30 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-sm font-semibold text-foreground">
          {formatFechaLarga(slot.fecha)} · {formatHora(slot.horaInicio)}
        </h4>
        <Button type="button" variant="ghost" size="sm" onClick={onCerrar}>
          Cerrar
        </Button>
      </div>

      {rol === "dueño" && (
        <div className="mb-4 flex flex-col gap-2">
          {vigentes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin reservas todavía.</p>
          ) : (
            vigentes.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-[7px] border border-border bg-card px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm text-foreground">
                    {r.alumno?.nombres} {r.alumno?.apellidos}
                  </span>
                  {r.asistencia ? (
                    <Badge variant={ASISTENCIA_BADGE[r.asistencia].variant}>
                      {ASISTENCIA_BADGE[r.asistencia].label}
                    </Badge>
                  ) : (
                    r.estado === "realizada" && <Badge variant="secondary">Realizada</Badge>
                  )}
                  {r.sobrecupo && <Badge variant="outline">Sobrecupo</Badge>}
                  {!r.atendido_por_dueno && (
                    <Badge variant="destructive">Cambio del alumno</Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {r.estado === "reservada" && marcarAsistencia && !r.asistencia &&
                    yaPaso(slot.fecha, slot.horaInicio) && (
                      <AsistenciaBotones id={r.id} marcarAsistencia={marcarAsistencia} />
                    )}
                  {r.estado === "reservada" && !r.asistencia ? (
                    reservaEnReprogramacion === r.id ? (
                      <ReprogramarForm
                        reservaId={r.id}
                        reprogramarReserva={reprogramarReserva}
                        onListo={() => setReservaEnReprogramacion(null)}
                      />
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setReservaEnReprogramacion(r.id)}
                        >
                          Reprogramar
                        </Button>
                        <CancelarButton id={r.id} cancelarReserva={cancelarReserva} />
                      </>
                    )
                  ) : null}
                  {!r.atendido_por_dueno && marcarVisto && (
                    <MarcarVistoButton id={r.id} marcarVisto={marcarVisto} />
                  )}
                </div>
              </div>
            ))
          )}

          {!cerrado && (
            <ReservarDuenoForm
              slot={slot}
              alumnos={alumnos ?? []}
              crearReserva={crearReserva}
              sobrecupo={!hayCupo}
            />
          )}
        </div>
      )}

      {rol === "alumno" && (
        <div className="flex flex-col gap-3">
          {miReserva ? (
            <div className="flex items-center justify-between rounded-[7px] border border-border bg-card px-3 py-2">
              <span className="text-sm text-foreground">
                {miReserva.estado === "realizada"
                  ? "Esta sesión ya quedó registrada como realizada."
                  : "Tienes una reserva en este turno."}
              </span>
              {miReserva.estado === "reservada" && (
                <div className="flex items-center gap-2">
                  {reservaEnReprogramacion === miReserva.id ? (
                    <ReprogramarForm
                      reservaId={miReserva.id}
                      reprogramarReserva={reprogramarReserva}
                      onListo={() => setReservaEnReprogramacion(null)}
                    />
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setReservaEnReprogramacion(miReserva.id)}
                      >
                        Reprogramar
                      </Button>
                      <CancelarButton id={miReserva.id} cancelarReserva={cancelarReserva} />
                    </>
                  )}
                </div>
              )}
            </div>
          ) : cerrado ? (
            <p className="text-sm text-muted-foreground">Este día está cerrado.</p>
          ) : limiteAlcanzado ? (
            <p className="text-sm text-destructive">
              Ya agendaste todas las clases que incluye tu plan esta semana. Cancela o
              reprograma una para reservar otra.
            </p>
          ) : hayCupo ? (
            <ReservarAlumnoForm slot={slot} crearReserva={crearReserva} />
          ) : (
            <p className="text-sm text-muted-foreground">
              No quedan cupos disponibles para este turno.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Cancelar o reprogramar con 24 h o más de anticipación no tiene costo. Con
            menos de 24 h, o si no asistes, la sesión se descuenta igual.
          </p>
        </div>
      )}
    </div>
  );
}

function CancelarButton({
  id,
  cancelarReserva,
}: {
  id: string;
  cancelarReserva: Props["cancelarReserva"];
}) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="destructive"
      size="sm"
      disabled={isPending}
      onClick={() => startTransition(() => cancelarReserva(id))}
    >
      {isPending ? "…" : "Cancelar"}
    </Button>
  );
}

const ASISTENCIA_BADGE: Record<
  Asistencia,
  { label: string; variant: "success" | "destructive" | "secondary" }
> = {
  presente: { label: "Presente", variant: "success" },
  ausente: { label: "Ausente", variant: "destructive" },
  justificado: { label: "Justificado", variant: "secondary" },
};

/** Spec 16: Presente / Ausente / Justificado, cada uno como una acción. */
function AsistenciaBotones({
  id,
  marcarAsistencia,
}: {
  id: string;
  marcarAsistencia: NonNullable<Props["marcarAsistencia"]>;
}) {
  const [isPending, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-1.5">
      {(["presente", "ausente", "justificado"] as Asistencia[]).map((a) => (
        <Button
          key={a}
          type="button"
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={() => startTransition(() => marcarAsistencia(id, a))}
        >
          {ASISTENCIA_BADGE[a].label}
        </Button>
      ))}
    </div>
  );
}

function MarcarVistoButton({
  id,
  marcarVisto,
}: {
  id: string;
  marcarVisto: NonNullable<Props["marcarVisto"]>;
}) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={isPending}
      onClick={() => startTransition(() => marcarVisto(id))}
    >
      {isPending ? "…" : "Marcar visto"}
    </Button>
  );
}

function ReprogramarForm({
  reservaId,
  reprogramarReserva,
  onListo,
}: {
  reservaId: string;
  reprogramarReserva: Props["reprogramarReserva"];
  onListo: () => void;
}) {
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const confirmar = () => {
    if (!fecha || !hora) {
      setError("Completa la nueva fecha y hora.");
      return;
    }
    const formData = new FormData();
    formData.set("reserva_id", reservaId);
    formData.set("fecha", fecha);
    formData.set("hora_inicio", hora);
    startTransition(async () => {
      const result = await reprogramarReserva({}, formData);
      if (result?.error) setError(result.error);
      else onListo();
    });
  };

  return (
    <div className="flex items-center gap-2">
      <Input
        type="date"
        value={fecha}
        onChange={(e) => setFecha(e.target.value)}
        className="h-9 w-[9.5rem]"
      />
      <Input
        type="time"
        value={hora}
        onChange={(e) => setHora(e.target.value)}
        className="h-9 w-[6.5rem]"
      />
      <Button type="button" size="sm" disabled={isPending} onClick={confirmar}>
        {isPending ? "…" : "Confirmar"}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onListo}>
        Cancelar
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}

function ReservarDuenoForm({
  slot,
  alumnos,
  crearReserva,
  sobrecupo,
}: {
  slot: SlotOcupado;
  alumnos: AlumnoOpcion[];
  crearReserva: Props["crearReserva"];
  /** Bloque lleno: la reserva se registra como sobrecupo. */
  sobrecupo: boolean;
}) {
  const [state, formAction, isPending] = useActionState(crearReserva, {});
  const disponibles = alumnos.filter(
    (a) => !slot.reservas.some((r) => r.alumno_id === a.id && r.estado !== "cancelada"),
  );

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="fecha" value={slot.fecha} />
      <input type="hidden" name="hora_inicio" value={slot.horaInicio} />
      <input type="hidden" name="duracion_min" value={slot.duracionMin} />
      {sobrecupo && <input type="hidden" name="sobrecupo" value="1" />}
      <div className="grid gap-1">
        <Label htmlFor={`alumno-${slot.fecha}-${slot.horaInicio}`} className="text-xs">
          {sobrecupo ? "Sin cupos: registrar sobrecupo para" : "Reservar para"}
        </Label>
        <Select
          id={`alumno-${slot.fecha}-${slot.horaInicio}`}
          name="alumno_id"
          required
          className="h-9"
        >
          <option value="">Selecciona un alumno…</option>
          {disponibles.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombres} {a.apellidos}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" size="sm" disabled={isPending || disponibles.length === 0}>
        {isPending ? "Reservando…" : sobrecupo ? "Registrar sobrecupo" : "Reservar"}
      </Button>
      {state.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}

function ReservarAlumnoForm({
  slot,
  crearReserva,
}: {
  slot: SlotOcupado;
  crearReserva: Props["crearReserva"];
}) {
  const [state, formAction, isPending] = useActionState(crearReserva, {});

  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="fecha" value={slot.fecha} />
      <input type="hidden" name="hora_inicio" value={slot.horaInicio} />
      <input type="hidden" name="duracion_min" value={slot.duracionMin} />
      <Button size="sm" type="submit" disabled={isPending}>
        {isPending ? "Reservando…" : "Reservar este turno"}
      </Button>
      {state.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}
