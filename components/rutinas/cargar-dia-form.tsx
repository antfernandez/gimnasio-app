"use client";

import { useActionState } from "react";

import type { RutinaFormState } from "@/app/protected/rutinas/actions";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

type Props = {
  action: (state: RutinaFormState, formData: FormData) => Promise<RutinaFormState>;
  numeroDia: number;
  plantillas: { id: string; nombre: string }[];
  /** Otros días del alumno con contenido, para repetirlos en este día. */
  diasCopiables: { numero: number; nombre: string }[];
};

/** Spec 90: carga un día desde el catálogo, copiándolo de otro día o vaciándolo. Los
 * ejercicios cargados se pueden ajustar después sin afectar a los demás días. */
export function CargarDiaForm({ action, numeroDia, plantillas, diasCopiables }: Props) {
  const [state, formAction, isPending] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div className="grid min-w-0 flex-1 gap-2 sm:max-w-sm">
        <label htmlFor={`origen-${numeroDia}`} className="text-sm font-medium">
          Cargar el Día {numeroDia} desde
        </label>
        <Select id={`origen-${numeroDia}`} name="origen" defaultValue="">
          <option value="" disabled>
            — Elige una opción —
          </option>
          {plantillas.length > 0 && (
            <optgroup label="Rutinas del catálogo">
              {plantillas.map((p) => (
                <option key={p.id} value={`plantilla:${p.id}`}>
                  {p.nombre}
                </option>
              ))}
            </optgroup>
          )}
          {diasCopiables.length > 0 && (
            <optgroup label="Copiar de otro día">
              {diasCopiables.map((d) => (
                <option key={d.numero} value={`dia:${d.numero}`}>
                  Día {d.numero} · {d.nombre}
                </option>
              ))}
            </optgroup>
          )}
          <option value="vacio">Vaciar este día</option>
        </Select>
      </div>
      <Button size="sm" type="submit" variant="outline" disabled={isPending}>
        {isPending ? "Cargando…" : "Cargar"}
      </Button>
      {state.error && <p className="w-full text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
