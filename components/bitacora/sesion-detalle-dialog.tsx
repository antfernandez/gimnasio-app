"use client";

import { Eye, X } from "lucide-react";
import { useRef } from "react";

import { IconAction } from "@/components/ui/icon-action";
import { formatFecha } from "@/lib/format";
import type { DetalleSesion } from "@/lib/progreso";

const COLUMNAS = "grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]";

/** Icono "ojo" que abre un modal con lo que consideraba la rutina y lo registrado en
 * la bitácora de esa sesión. */
export function SesionDetalleDialog({ detalle }: { detalle: DetalleSesion }) {
  const ref = useRef<HTMLDialogElement>(null);

  return (
    <>
      <IconAction icon={Eye} label="Ver detalle" onClick={() => ref.current?.showModal()} />
      <dialog
        ref={ref}
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
        className="m-auto w-[min(94vw,720px)] rounded-[12px] border border-border bg-card p-6 text-left text-card-foreground backdrop:bg-black/50"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">{detalle.rutinaNombre}</h3>
            <p className="text-xs text-muted-foreground">{formatFecha(detalle.fecha)}</p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => ref.current?.close()}
            className="rounded-full p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto text-sm">
          <div className={`${COLUMNAS} sticky top-0 hidden border-b border-border bg-card pb-2 text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground/80 sm:grid`}>
            <span>Ejercicio</span>
            <span>Rutina</span>
            <span>Registro</span>
          </div>
          <ul className="divide-y divide-border/60">
            {detalle.filas.map((f, i) => (
              <li key={i} className={`${COLUMNAS} grid py-3`}>
                <div className="font-medium text-foreground">{f.ejercicio}</div>
                <div className="flex gap-2 text-muted-foreground">
                  <span className="w-16 shrink-0 sm:hidden">Rutina</span>
                  <span>{f.planificado}</span>
                </div>
                <div className="flex gap-2 text-foreground">
                  <span className="w-16 shrink-0 text-muted-foreground sm:hidden">Registro</span>
                  <span>{f.realizado}</span>
                </div>
                {f.notas && (
                  <div className="text-xs text-muted-foreground sm:col-span-3">Nota: {f.notas}</div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
