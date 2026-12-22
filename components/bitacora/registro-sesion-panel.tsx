"use client";

import { useState, useTransition } from "react";

import type { GuardarEjercicioInput, GuardarEjercicioResult } from "@/app/protected/bitacora/actions";
import { AsistenciaAlumno } from "@/components/bitacora/lista-alumnos-bloque";
import { SesionTabla, type RegistroGuardado } from "@/components/bitacora/sesion-tabla";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { Asistencia, EjercicioRutina, EstadoReserva } from "@/lib/types";

export type ItemRegistroSesion = {
  reservaId: string;
  alumnoId: string;
  nombre: string;
  hora: string;
  estado: EstadoReserva;
  asistencia: Asistencia | null;
  /** Spec 90: Día 1..N según el plan contratado. */
  dias: { numero: number; nombre: string; contenido: EjercicioRutina[] }[];
  /** Día que el sistema detectó para la fecha elegida. */
  diaDetectado: number;
  /** Día con el que ya se registró esa fecha, si hay registros. */
  diaRegistrado: number | null;
  /** Origen de la asistencia por fecha (Spec 90), si ya está marcada. */
  asistenciaDia: "bitacora" | "manual" | null;
  guardados: Record<number, RegistroGuardado>;
  guardar: (
    numeroDia: number,
    ejercicioIndex: number,
    input: GuardarEjercicioInput,
  ) => Promise<GuardarEjercicioResult>;
  marcarAsistenciaDia: (numeroDia: number) => Promise<GuardarEjercicioResult>;
  quitarAsistenciaDia: () => Promise<GuardarEjercicioResult>;
};

/** Spec 61: la edición (asistencia y registro de sesión) vive aquí, debajo de la lista;
 * los acordeones de arriba son solo de lectura. Spec 90: el día de entrenamiento se
 * detecta según la fecha y se puede corregir. */
export function RegistroSesionPanel({
  items,
  fecha,
  fechaFutura,
  marcarAsistencia,
}: {
  items: ItemRegistroSesion[];
  fecha: string;
  fechaFutura: boolean;
  marcarAsistencia: (reservaId: string, asistencia: Asistencia) => Promise<void>;
}) {
  const [sel, setSel] = useState(items[0]?.reservaId ?? "");
  const [diaElegido, setDiaElegido] = useState<Record<string, number>>({});
  const [errorDia, setErrorDia] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const item = items.find((i) => i.reservaId === sel) ?? items[0];
  if (!item) return null;

  const diaSel = diaElegido[item.reservaId] ?? item.diaRegistrado ?? item.diaDetectado;
  const dia = item.dias.find((d) => d.numero === diaSel);
  const guardados = item.diaRegistrado === diaSel ? item.guardados : {};
  const otroDiaRegistrado = item.diaRegistrado != null && item.diaRegistrado !== diaSel;

  const ejecutar = (fn: () => Promise<GuardarEjercicioResult>) =>
    startTransition(async () => {
      const res = await fn();
      setErrorDia(res.ok ? null : res.error);
    });

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6">
        <h3 className="text-lg">Registrar sesión</h3>
        <div className="grid max-w-sm gap-2">
          <Label htmlFor="registro-alumno">Alumno</Label>
          <Select
            id="registro-alumno"
            value={item.reservaId}
            onChange={(e) => {
              setSel(e.target.value);
              setErrorDia(null);
            }}
          >
            {items.map((i) => (
              <option key={i.reservaId} value={i.reservaId}>
                {i.hora} h — {i.nombre}
              </option>
            ))}
          </Select>
        </div>
        <AsistenciaAlumno
          key={`asist-${item.reservaId}-${item.estado}-${item.asistencia}`}
          reservaId={item.reservaId}
          estado={item.estado}
          asistencia={item.asistencia}
          marcarAsistencia={marcarAsistencia}
        />

        {item.dias.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            El alumno no tiene un plan asignado: no hay días de entrenamiento.
          </p>
        ) : (
          <>
            <div className="grid max-w-sm gap-2">
              <Label htmlFor="registro-dia">Día de entrenamiento</Label>
              <Select
                id="registro-dia"
                value={diaSel}
                onChange={(e) => {
                  setDiaElegido((p) => ({ ...p, [item.reservaId]: Number(e.target.value) }));
                  setErrorDia(null);
                }}
              >
                {item.dias.map((d) => (
                  <option key={d.numero} value={d.numero}>
                    Día {d.numero}
                    {d.contenido.length > 0 ? ` · ${d.nombre}` : " · sin rutina"}
                    {d.numero === item.diaDetectado ? " (detectado)" : ""}
                  </option>
                ))}
              </Select>
              <p className="text-xs text-muted-foreground">
                El sistema propone el día según lo ya registrado esa semana. Si no corresponde,
                elige el que sea.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {item.asistenciaDia ? (
                <>
                  <Badge variant="success">Asistió el {fecha.split("-").reverse().join("-")}</Badge>
                  {item.asistenciaDia === "manual" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={pendiente}
                      onClick={() => ejecutar(item.quitarAsistenciaDia)}
                    >
                      Quitar asistencia
                    </Button>
                  )}
                </>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pendiente || fechaFutura}
                  onClick={() => ejecutar(() => item.marcarAsistenciaDia(diaSel))}
                >
                  Marcar asistencia sin ejercicios
                </Button>
              )}
            </div>
            {errorDia && <p className="text-sm text-destructive">{errorDia}</p>}

            {otroDiaRegistrado && (
              <p className="rounded-[9px] border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
                Esa fecha ya tiene ejercicios registrados del Día {item.diaRegistrado}. Para
                registrar otro día, elige otra fecha.
              </p>
            )}

            {otroDiaRegistrado ? null : dia && dia.contenido.length > 0 ? (
              <SesionTabla
                key={`${item.alumnoId}-${fecha}-${diaSel}`}
                rutina={dia}
                guardar={(i, input) => item.guardar(diaSel, i, input)}
                guardados={guardados}
                fechaFutura={fechaFutura}
              />
            ) : (
              <p className="text-sm text-muted-foreground">Este día no tiene rutina asignada.</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
