"use client";

import { startTransition, useActionState, useState, useTransition, type FormEvent } from "react";

import { bloquearDias, desbloquearDia, type BloqueoFormState } from "@/app/protected/turnos/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatFecha } from "@/lib/format";
import { diaSemanaDeFecha, formatHora, NOMBRES_DIA } from "@/lib/turnos";
import type { DiaBloqueado } from "@/lib/types";

function fechaConDia(fecha: string) {
  return `${NOMBRES_DIA[diaSemanaDeFecha(fecha)]} ${formatFecha(fecha)}`;
}

/** Spec 92: cerrar días completos (feriados, vacaciones, mantención). */
export function DiasBloqueados({ hoy, bloqueos }: { hoy: string; bloqueos: DiaBloqueado[] }) {
  const [state, formAction, isPending] = useActionState<BloqueoFormState, FormData>(
    bloquearDias,
    {},
  );
  // Aviso que el dueño descartó; se compara por referencia con el último recibido.
  const [descartado, setDescartado] = useState<BloqueoFormState["confirmar"]>(undefined);
  const confirmar = state.confirmar !== descartado ? state.confirmar : undefined;

  // `onSubmit` en vez de `action`: así los campos no se vacían al pedir confirmación.
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => formAction(formData));
  };

  const confirmarBloqueo = () => {
    if (!confirmar) return;
    const formData = new FormData();
    formData.set("desde", confirmar.desde);
    formData.set("hasta", confirmar.hasta);
    formData.set("motivo", confirmar.motivo);
    formData.set("confirmado", "1");
    startTransition(() => formAction(formData));
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6">
        <div>
          <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Días bloqueados
          </h3>
          <p className="text-sm text-muted-foreground">
            En un día bloqueado nadie puede agendar. Los alumnos ven el día como
            &quot;Cerrado&quot; junto con el motivo.
          </p>
        </div>

        <form onSubmit={enviar} className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="bloqueo-desde">Desde</Label>
            <Input id="bloqueo-desde" name="desde" type="date" min={hoy} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="bloqueo-hasta">Hasta (opcional)</Label>
            <Input id="bloqueo-hasta" name="hasta" type="date" min={hoy} />
          </div>
          <div className="grid min-w-[220px] flex-1 gap-1.5">
            <Label htmlFor="bloqueo-motivo">Motivo (opcional)</Label>
            <Input id="bloqueo-motivo" name="motivo" maxLength={120} placeholder="Feriado" />
          </div>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Bloqueando…" : "Bloquear"}
          </Button>
        </form>

        {state.error && <p className="text-sm text-destructive">{state.error}</p>}
        {state.exito && <p className="text-sm text-muted-foreground">{state.exito}</p>}

        {confirmar && (
          <div className="rounded-[9px] border border-destructive/40 bg-destructive/10 p-4">
            <p className="mb-2 text-sm font-semibold text-destructive">
              Se {confirmar.afectadas.length === 1 ? "cancelará 1 reserva" : `cancelarán ${confirmar.afectadas.length} reservas`}
              , sin descontar clases:
            </p>
            <ul className="mb-3 max-h-48 overflow-y-auto text-sm text-foreground">
              {confirmar.afectadas.map((r) => (
                <li key={r.id}>
                  {fechaConDia(r.fecha)} · {formatHora(r.horaInicio)} · {r.alumno}
                </li>
              ))}
            </ul>
            <p className="mb-3 text-xs text-muted-foreground">
              No se envía aviso a los alumnos.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isPending}
                onClick={confirmarBloqueo}
              >
                Bloquear y cancelar reservas
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDescartado(confirmar)}
              >
                Desistir
              </Button>
            </div>
          </div>
        )}

        {bloqueos.length > 0 && (
          <ul className="flex flex-col gap-2">
            {bloqueos.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-[7px] border border-border px-3 py-2 text-sm"
              >
                <span className="text-foreground">
                  {fechaConDia(b.fecha)}
                  {b.motivo && <span className="text-muted-foreground"> · {b.motivo}</span>}
                </span>
                <DesbloquearButton id={b.id} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function DesbloquearButton({ id }: { id: string }) {
  const [isPending, iniciar] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() => iniciar(() => desbloquearDia(id))}
    >
      {isPending ? "…" : "Desbloquear"}
    </Button>
  );
}
