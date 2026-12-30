"use client";

import { useActionState } from "react";

import type { AvanceFormState } from "@/app/protected/alumnos/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CAMPOS_MEDIDA } from "@/lib/medidas";
import { CAMPOS_TANITA } from "@/lib/tanita";

type Props = {
  action: (
    state: AvanceFormState,
    formData: FormData,
  ) => Promise<AvanceFormState>;
  origen?: "biompedancia";
};

export function AvanceForm({ action, origen }: Props) {
  const [state, formAction, isPending] = useActionState(action, {});
  const hoy = new Date().toISOString().slice(0, 10);
  // React reinicia el formulario tras la acción: los valores devueltos lo repueblan.
  const v = state.valores ?? {};
  const hayTanita = CAMPOS_TANITA.some((c) => v[c.campo]);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {origen && <input type="hidden" name="origen" value={origen} />}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <div className="grid gap-2">
          <Label htmlFor="fecha">Fecha</Label>
          <Input
            id="fecha"
            name="fecha"
            type="date"
            defaultValue={v.fecha ?? hoy}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="peso_kg">Peso (kg)</Label>
          <Input
            id="peso_kg"
            name="peso_kg"
            inputMode="decimal"
            defaultValue={v.peso_kg}
            placeholder="72.5"
            autoFocus
          />
        </div>
      </div>

      <div className="grid gap-3">
        <Label>Medidas (cm)</Label>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {CAMPOS_MEDIDA.map((m) => (
            <div key={m.campo} className="grid gap-1.5">
              <span className="text-xs text-muted-foreground">{m.etiqueta}</span>
              <Input
                name={m.campo}
                type="number"
                min="1"
                step="0.1"
                defaultValue={v[m.campo]}
                placeholder={m.placeholder}
              />
            </div>
          ))}
        </div>
      </div>

      <details key={String(hayTanita)} open={hayTanita || origen === "biompedancia"} className="rounded-[9px] border border-border p-4">
        <summary className="cursor-pointer text-sm font-medium">TANITA</summary>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {CAMPOS_TANITA.map((c) => (
            <label key={c.campo} className="grid gap-1.5">
              <span className="text-xs text-muted-foreground">{c.etiqueta}</span>
              <Input
                name={c.campo}
                type={c.formato === "hora" ? "time" : "text"}
                inputMode={
                  c.formato === "entero" ? "numeric" : c.formato === "decimal" ? "decimal" : undefined
                }
                defaultValue={v[c.campo]}
              />
            </label>
          ))}
        </div>
      </details>

      <div className="grid gap-2">
        <Label htmlFor="notas">Notas del entrenador</Label>
        <Textarea
          id="notas"
          name="notas"
          defaultValue={v.notas}
          placeholder="Opcional"
          className="min-h-[70px]"
        />
      </div>

      {state.error && (
        <p className="text-sm text-destructive">{state.error}</p>
      )}

      {state.existe && (
        <p className="text-sm text-muted-foreground" role="status">
          Ya hay un avance en esa fecha. Puedes completarlo o crear otro.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {state.existe ? (
          <>
            <Button type="submit" name="modo" value="completar" size="sm" disabled={isPending}>
              Completar ese registro
            </Button>
            <Button type="submit" name="modo" value="nuevo" size="sm" variant="outline" disabled={isPending}>
              Crear otro
            </Button>
          </>
        ) : (
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Guardando…" : "Registrar avance"}
          </Button>
        )}
      </div>
    </form>
  );
}
