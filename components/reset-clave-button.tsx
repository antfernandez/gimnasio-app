"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { ResetClaveState } from "@/lib/reset-clave";

/** Spec 91: botón de reseteo de clave. `motivoDeshabilitado` explica por qué no se puede. */
export function ResetClaveButton({
  accion,
  nombre,
  motivoDeshabilitado,
}: {
  accion: () => Promise<ResetClaveState>;
  nombre: string;
  motivoDeshabilitado?: string;
}) {
  const [state, setState] = useState<ResetClaveState>({});
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    const msg = `¿Resetear la clave de ${nombre}? Quedará en los 6 primeros dígitos del RUT + Vl.`;
    if (!window.confirm(msg)) return;
    setState({});
    startTransition(async () => {
      setState(await accion());
    });
  };

  return (
    <div className="flex flex-col items-end gap-1 text-right">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isPending || Boolean(motivoDeshabilitado)}
        onClick={handleClick}
      >
        {isPending ? "Reseteando…" : "Resetear clave"}
      </Button>
      {motivoDeshabilitado && (
        <p className="text-xs text-muted-foreground">{motivoDeshabilitado}</p>
      )}
      {state.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state.ok && (
        <p className="text-xs text-primary">Clave reseteada. Deberá cambiarla al ingresar.</p>
      )}
    </div>
  );
}
