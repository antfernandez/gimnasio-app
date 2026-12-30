"use client";

import { Plus } from "lucide-react";
import { startTransition, useActionState, useState } from "react";

import type { EvaluacionFormState } from "@/app/protected/alumnos/evaluaciones-actions";
import { guardarEvaluacion } from "@/app/protected/alumnos/evaluaciones-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CLASIFICACION_SANO,
  COLUMNAS_PRIORIDAD,
  edad,
  GRUPOS_CARDIO,
  GRUPOS_PRIORIDAD,
  GRUPOS_SALUD,
  karvonen,
  PORCENTAJES_KARVONEN,
  PREGUNTAS_SALUD,
  prioridadRepetida,
  type Campo,
  type DatosEvaluacion,
  type EvaluacionAlumno,
  type Grupo,
  type TipoEvaluacion,
} from "@/lib/evaluaciones";
import { formatFecha } from "@/lib/format";

type Props = {
  alumnoId: string;
  tipo: TipoEvaluacion;
  evaluaciones: EvaluacionAlumno[];
  hoy: string;
  rut: string;
  fechaNacimiento: string | null;
};

/** Specs 95 y 97: fechas realizadas, botón de nueva y formulario de un tipo de evaluación. */
export function EvaluacionPanel(props: Props) {
  const { evaluaciones, hoy } = props;
  // null: sin nada abierto; "": evaluación nueva.
  const [seleccion, setSeleccion] = useState<string | null>(evaluaciones[0]?.id ?? null);
  const actual = evaluaciones.find((e) => e.id === seleccion);
  // Solo hay una evaluación por día y tipo.
  const hayDeHoy = evaluaciones.some((e) => e.fecha === hoy);
  // Vive aquí porque el formulario se vuelve a montar con los datos guardados.
  const [guardado, setGuardado] = useState(false);
  const elegir = (id: string) => {
    setSeleccion(id);
    setGuardado(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {seleccion !== null && (
          <div className="grid gap-1.5">
            <Label htmlFor="ev_fecha">Fecha de la evaluación</Label>
            <Select
              id="ev_fecha"
              className="w-56"
              value={actual?.id ?? ""}
              onChange={(e) => elegir(e.target.value)}
            >
              {!actual && <option value="">{formatFecha(hoy)} (nueva)</option>}
              {evaluaciones.map((e) => (
                <option key={e.id} value={e.id}>
                  {formatFecha(e.fecha)}
                </option>
              ))}
            </Select>
          </div>
        )}
        <Button
          type="button"
          size="sm"
          className="ml-auto"
          disabled={seleccion === "" || hayDeHoy}
          title={hayDeHoy ? "Ya hay una evaluación con la fecha de hoy." : undefined}
          onClick={() => elegir("")}
        >
          <Plus className="h-4 w-4" />
          Nueva evaluación
        </Button>
      </div>
      {seleccion === null ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Aún no hay evaluaciones para este alumno.
        </p>
      ) : (
        <Formulario
          key={actual ? `${actual.id}-${actual.updated_at}` : "nueva"}
          {...props}
          actual={actual}
          onGuardado={(id) => {
            setSeleccion(id);
            setGuardado(true);
          }}
        />
      )}
      {guardado && (
        <p className="text-sm text-success" role="status">
          Evaluación guardada.
        </p>
      )}
    </div>
  );
}

function Formulario({
  alumnoId,
  tipo,
  hoy,
  rut,
  fechaNacimiento,
  actual,
  onGuardado,
}: Props & { actual?: EvaluacionAlumno; onGuardado: (id: string) => void }) {
  const datos: DatosEvaluacion = actual?.datos ?? {};
  const [state, formAction, isPending] = useActionState(
    async (prev: EvaluacionFormState, formData: FormData) => {
      const res = await guardarEvaluacion(alumnoId, tipo, actual?.id ?? null, prev, formData);
      if (res.id) onGuardado(res.id);
      return res;
    },
    {},
  );
  // Copia de lo digitado, solo para los cálculos y avisos en pantalla.
  const [vivos, setVivos] = useState<Record<string, string>>({});
  const valor = (campo: string) => vivos[campo] ?? String(datos[campo] ?? "");
  // Spec 97: solo se modifica la evaluación de hoy.
  const soloLectura = !!actual && actual.fecha !== hoy;

  const sugerida = fechaNacimiento ? 220 - edad(fechaNacimiento, hoy) : null;
  const fcMax = valor("fc_max") || (!actual && vivos.fc_max === undefined && sugerida ? String(sugerida) : "");
  const haySi = PREGUNTAS_SALUD.some((p) => valor(p.campo) === "Sí");
  const repetida = tipo === "priorizacion" ? prioridadRepetida(valor) : null;

  return (
    <form
      className="flex flex-col gap-6"
      // Sin `action`: así el formulario no se vacía si la validación falla.
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        startTransition(() => formAction(formData));
      }}
      onChange={(e) => {
        const campo = e.target as unknown as HTMLInputElement;
        if (campo.name) setVivos((v) => ({ ...v, [campo.name]: campo.value }));
      }}
    >
      {soloLectura && (
        <p className="text-sm text-muted-foreground">
          Solo lectura: únicamente se puede modificar la evaluación de hoy.
        </p>
      )}
      <fieldset disabled={soloLectura} className="flex min-w-0 flex-col gap-6">
      {tipo === "salud" &&
        GRUPOS_SALUD.map((g) => (
          <GrupoCampos key={g.titulo} grupo={g} datos={datos} unaColumna={g.campos === PREGUNTAS_SALUD}>
            {g.titulo === "Cierre" && (
              <>
                <p className="text-sm text-muted-foreground">RUT: {rut}</p>
                {haySi && valor("clasificacion") === CLASIFICACION_SANO && (
                  <p className="text-sm text-destructive" role="status">
                    Hay respuestas &quot;Sí&quot; en la evaluación de salud. Revisa la clasificación.
                  </p>
                )}
              </>
            )}
          </GrupoCampos>
        ))}

      {tipo === "cardio" && (
        <>
          {GRUPOS_CARDIO.map((g) => (
            <GrupoCampos
              key={g.titulo}
              grupo={g}
              datos={!actual && sugerida ? { fc_max: sugerida } : datos}
            >
              {sugerida && !soloLectura && (
                <p className="text-xs text-muted-foreground">
                  Máxima sugerida por edad (220 − edad): {sugerida} lpm.
                </p>
              )}
            </GrupoCampos>
          ))}
          <div>
            <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Frecuencia cardíaca de trabajo (Karvonen)
            </h4>
            <Table>
              <TableHeader>
                <TableRow>
                  {PORCENTAJES_KARVONEN.map((p) => (
                    <TableHead key={p}>{p} %</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  {PORCENTAJES_KARVONEN.map((p) => (
                    <TableCell key={p} className="font-medium text-foreground">
                      {karvonen(Number(fcMax), Number(valor("fc_reposo")), p) ?? "—"}
                    </TableCell>
                  ))}
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {tipo === "priorizacion" && (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground">1 = más importante.</p>
          {GRUPOS_PRIORIDAD.map((g) => (
            <Table key={g.titulo} className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-1/2">{g.titulo}</TableHead>
                  {COLUMNAS_PRIORIDAD.map((c) => (
                    <TableHead key={c.clave}>{c.etiqueta}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {g.musculos.map((m) => (
                  <TableRow key={m.clave}>
                    <TableCell className="text-foreground">{m.etiqueta}</TableCell>
                    {COLUMNAS_PRIORIDAD.map((c) => {
                      const campo = `${c.clave}_${m.clave}`;
                      return (
                        <TableCell key={c.clave}>
                          <Select
                            name={campo}
                            aria-label={`${c.etiqueta}: ${m.etiqueta}`}
                            defaultValue={String(datos[campo] ?? "")}
                            className="max-w-24"
                          >
                            <option value="">—</option>
                            {g.musculos.map((_, i) => (
                              <option key={i} value={i + 1}>
                                {i + 1}
                              </option>
                            ))}
                          </Select>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ))}
        </div>
      )}

      </fieldset>

      {(repetida || state.error) && (
        <p className="text-sm text-destructive" role="alert">
          {repetida ?? state.error}
        </p>
      )}
      {!soloLectura && (
        <Button size="sm" type="submit" className="self-start" disabled={isPending || !!repetida}>
          {isPending ? "Guardando…" : actual ? "Guardar cambios" : "Guardar evaluación"}
        </Button>
      )}
    </form>
  );
}

function GrupoCampos({
  grupo,
  datos,
  unaColumna,
  children,
}: {
  grupo: Grupo;
  datos: DatosEvaluacion;
  unaColumna?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {grupo.titulo}
      </legend>
      <div className={unaColumna ? "divide-y divide-border/60" : "grid gap-4 sm:grid-cols-2"}>
        {grupo.campos.map((c, i) =>
          unaColumna ? (
            <label key={c.campo} className="flex items-center justify-between gap-4 py-2 text-sm">
              <span>
                {i + 1}. {c.etiqueta}
              </span>
              <span className="w-28 shrink-0">
                <Control campo={c} datos={datos} />
              </span>
            </label>
          ) : c.formato === "multi" ? (
            <div key={c.campo} className="flex flex-col gap-2 text-sm">
              <span>{c.etiqueta}</span>
              <span className="flex flex-wrap gap-4">
                {c.opciones.map((o) => (
                  <label key={o} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      name={c.campo}
                      value={o}
                      defaultChecked={(datos[c.campo] as string[] | undefined)?.includes(o)}
                      className="h-4 w-4 accent-primary"
                    />
                    {o}
                  </label>
                ))}
              </span>
            </div>
          ) : c.formato === "casilla" ? (
            <label key={c.campo} className="flex items-center gap-2 self-end pb-3 text-sm">
              <input
                type="checkbox"
                name={c.campo}
                defaultChecked={datos[c.campo] === true}
                className="h-4 w-4 accent-primary"
              />
              {c.etiqueta}
            </label>
          ) : (
            <label key={c.campo} className="flex flex-col justify-between gap-1.5 text-sm">
              <span>{c.etiqueta}</span>
              <Control campo={c} datos={datos} />
            </label>
          ),
        )}
      </div>
      {children}
    </fieldset>
  );
}

function Control({ campo: c, datos }: { campo: Campo; datos: DatosEvaluacion }) {
  const inicial = String(datos[c.campo] ?? "");
  if (c.formato === "opcion") {
    return (
      <Select name={c.campo} defaultValue={inicial}>
        <option value="">—</option>
        {c.opciones.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </Select>
    );
  }
  return (
    <Input
      name={c.campo}
      defaultValue={inicial}
      maxLength={300}
      inputMode={c.formato === "entero" ? "numeric" : c.formato === "decimal" ? "decimal" : undefined}
    />
  );
}
