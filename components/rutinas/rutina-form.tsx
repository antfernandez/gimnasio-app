"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import type { RutinaFormState } from "@/app/protected/rutinas/actions";
import {
  EjercicioCombobox,
  type EjercicioOpcion,
  type ZonaOpcion,
} from "@/components/ejercicios/ejercicio-combobox";
import { EjercicioInfo } from "@/components/ejercicios/ejercicio-info";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { RutinaPlantilla } from "@/lib/types";

const CATEGORIAS: { value: string; label: string }[] = [
  { value: "musculacion", label: "Musculación" },
  { value: "cardio", label: "Cardio" },
  { value: "general", label: "General" },
];

type Props = {
  action: (
    state: RutinaFormState,
    formData: FormData,
  ) => Promise<RutinaFormState>;
  plantilla?: RutinaPlantilla;
  submitLabel: string;
  /** Catálogo de ejercicios activos con el que se arma la rutina. */
  zonas: ZonaOpcion[];
  ejercicios: EjercicioOpcion[];
  esDueno: boolean;
};

let nextRowId = 1;

type Fila = {
  id: number;
  /** Id del ejercicio del catálogo; vacío si aún no se eligió o si es una fila
   * heredada con nombre libre. */
  ejercicio_id: string;
  /** Nombre guardado en la rutina (snapshot). */
  ejercicio: string;
  series: number | string;
  reps: number | string;
  peso: string;
  notas: string;
};

const filaVacia = (): Fila => ({
  id: nextRowId++,
  ejercicio_id: "",
  ejercicio: "",
  series: "",
  reps: "",
  peso: "",
  notas: "",
});

export function RutinaForm({
  action,
  plantilla,
  submitLabel,
  zonas,
  ejercicios,
  esDueno,
}: Props) {
  const [state, formAction, isPending] = useActionState(action, {});
  const [filas, setFilas] = useState<Fila[]>(
    plantilla && plantilla.contenido.length > 0
      ? plantilla.contenido.map((ej) => ({
          id: nextRowId++,
          peso: "",
          ...ej,
          ejercicio_id: ej.ejercicio_id ?? "",
        }))
      : [filaVacia()],
  );

  const elegirEjercicio = (id: number, ejercicioId: string) =>
    setFilas((f) =>
      f.map((fila) =>
        fila.id === id
          ? {
              ...fila,
              ejercicio_id: ejercicioId,
              ejercicio: ejercicios.find((e) => e.id === ejercicioId)?.nombre ?? "",
            }
          : fila,
      ),
    );

  const agregarFila = () => setFilas((f) => [...f, filaVacia()]);
  const quitarFila = (id: number) =>
    setFilas((f) => (f.length > 1 ? f.filter((fila) => fila.id !== id) : f));

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <div className="grid gap-2">
          <Label htmlFor="nombre">Nombre de la rutina</Label>
          <Input
            id="nombre"
            name="nombre"
            placeholder="Ej. Musculación — full body"
            defaultValue={plantilla?.nombre}
            required
            autoFocus
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="categoria">Categoría</Label>
          <Select
            id="categoria"
            name="categoria"
            defaultValue={plantilla?.categoria ?? "general"}
            required
          >
            {CATEGORIAS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-2 sm:col-span-2 xl:col-span-3">
          <Label htmlFor="objetivo">Objetivo</Label>
          <Textarea
            id="objetivo"
            name="objetivo"
            placeholder="Ej. Hipertrofia, baja de peso…"
            defaultValue={plantilla?.objetivo ?? ""}
            className="min-h-[44px]"
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Label>Ejercicios</Label>
        {ejercicios.length === 0 && (
          <div className="rounded-[9px] border border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
            {esDueno ? (
              <>
                El catálogo de ejercicios está vacío.{" "}
                <Link
                  href="/protected/ejercicios"
                  className="text-primary hover:underline"
                >
                  Ve a Ejercicios para cargarlo
                </Link>
                .
              </>
            ) : (
              "El catálogo de ejercicios está vacío. Pídele al dueño que cargue el catálogo."
            )}
          </div>
        )}
        {filas.map((fila, i) => (
          <div
            key={fila.id}
            className="grid gap-3 rounded-[9px] border border-border p-4 grid-cols-1 sm:grid-cols-[minmax(0,1fr)_5rem_5rem_6rem_minmax(0,1fr)_auto]"
          >
            <div className="grid min-w-0 grid-cols-1 content-start gap-1.5">
              {i === 0 && (
                <span className="text-xs text-muted-foreground">
                  Ejercicio
                </span>
              )}
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <EjercicioCombobox
                    zonas={zonas}
                    ejercicios={ejercicios}
                    value={fila.ejercicio_id}
                    onChange={(eid) => elegirEjercicio(fila.id, eid)}
                    etiquetaFallback={fila.ejercicio || undefined}
                  />
                </div>
                <EjercicioInfo
                  ejercicio={ejercicios.find((o) => o.id === fila.ejercicio_id)}
                  zona={
                    zonas.find(
                      (z) =>
                        z.id ===
                        ejercicios.find((o) => o.id === fila.ejercicio_id)?.zona_id,
                    )?.nombre
                  }
                />
              </div>
              <input type="hidden" name="ejercicio_id" value={fila.ejercicio_id} />
              <input
                type="hidden"
                name="ejercicio_legacy"
                value={fila.ejercicio_id ? "" : fila.ejercicio}
              />
              <EjercicioAyuda
                fila={fila}
                ejercicios={ejercicios}
              />
            </div>
            <div className="grid gap-1.5">
              {i === 0 && (
                <span className="text-xs text-muted-foreground">Series</span>
              )}
              <Input
                name="series"
                type="number"
                min="1"
                placeholder="4"
                defaultValue={fila.series || undefined}
              />
            </div>
            <div className="grid gap-1.5">
              {i === 0 && (
                <span className="text-xs text-muted-foreground">Reps</span>
              )}
              <Input
                name="reps"
                type="number"
                min="1"
                placeholder="12"
                defaultValue={fila.reps || undefined}
              />
            </div>
            <div className="grid gap-1.5">
              {i === 0 && (
                <span className="text-xs text-muted-foreground">Peso</span>
              )}
              <Input name="peso" placeholder="40 kg" defaultValue={fila.peso} />
            </div>
            <div className="grid gap-1.5">
              {i === 0 && (
                <span className="text-xs text-muted-foreground">Notas</span>
              )}
              <Input name="notas" placeholder="Opcional" defaultValue={fila.notas} />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={filas.length === 1}
                onClick={() => quitarFila(fila.id)}
                aria-label="Quitar ejercicio"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={agregarFila}
        >
          <Plus className="h-4 w-4" />
          Agregar ejercicio
        </Button>
      </div>

      {state.error && (
        <p className="text-sm text-destructive">{state.error}</p>
      )}

      <div className="flex gap-3">
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Guardando…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function EjercicioAyuda({
  fila,
  ejercicios,
}: {
  fila: Fila;
  ejercicios: EjercicioOpcion[];
}) {
  if (!fila.ejercicio_id && fila.ejercicio) {
    return (
      <span className="text-xs text-highlight">
        Fuera del catálogo: «{fila.ejercicio}». Puedes conservarlo o elegir uno del
        catálogo.
      </span>
    );
  }
  const e = ejercicios.find((o) => o.id === fila.ejercicio_id);
  if (!e && fila.ejercicio_id) {
    return (
      <span className="text-xs text-muted-foreground">
        Ya no está activo en el catálogo; se conserva como estaba guardado.
      </span>
    );
  }
  return null;
}
