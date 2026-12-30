"use client";

import { Eye, X } from "lucide-react";
import { Fragment, useRef } from "react";

import { IconAction } from "@/components/ui/icon-action";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatFecha } from "@/lib/format";
import { agruparMedidas, listarMedidas } from "@/lib/medidas";
import type { MedidasAvance } from "@/lib/types";

type Props = {
  fecha: string;
  pesoKg: number | null;
  medidas: MedidasAvance;
};

/** Icono "ojo" que abre un modal con todas las medidas del registro. No se
 * renderiza si el avance no tiene medidas. */
export function MedidasDialog({ fecha, pesoKg, medidas }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const lista = listarMedidas(medidas);
  if (lista.length === 0) return null;
  const { simples, pares } = agruparMedidas(medidas);
  const cm = (v: number | undefined) => (v != null ? `${v} cm` : "—");

  return (
    <>
      <IconAction icon={Eye} label="Ver medidas" onClick={() => ref.current?.showModal()} />
      <dialog
        ref={ref}
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
        className="m-auto w-[min(92vw,420px)] rounded-[12px] border border-border bg-card p-6 text-card-foreground backdrop:bg-black/50"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Medidas</h3>
            <p className="text-xs text-muted-foreground">
              {formatFecha(fecha)}
              {pesoKg != null && ` · ${pesoKg} kg`}
            </p>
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
        <div className="flex max-h-[70vh] flex-col gap-5 overflow-y-auto">
          {simples.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medida</TableHead>
                  <TableHead>Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {simples.map((m) => (
                  <TableRow key={m.etiqueta}>
                    <TableCell className="w-1/3 py-2">{m.etiqueta}</TableCell>
                    <TableCell className="py-2 font-medium text-foreground">{cm(m.valor)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {pares.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Zona</TableHead>
                  <TableHead>Izquierda</TableHead>
                  <TableHead>Derecha</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pares.map((p) => (
                  <Fragment key={p.zona}>
                    {(p.izq != null || p.der != null) && (
                      <TableRow>
                        <TableCell className="w-1/3 py-2">{p.zona}</TableCell>
                        <TableCell className="w-1/3 py-2 font-medium text-foreground">{cm(p.izq)}</TableCell>
                        <TableCell className="py-2 font-medium text-foreground">{cm(p.der)}</TableCell>
                      </TableRow>
                    )}
                    {p.antiguo != null && (
                      <TableRow>
                        <TableCell className="w-1/3 py-2">{p.zona}</TableCell>
                        <TableCell colSpan={2} className="py-2 font-medium text-foreground">
                          {cm(p.antiguo)}{" "}
                          <span className="font-normal text-muted-foreground">(sin lado)</span>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </dialog>
    </>
  );
}
