"use client";

import { useState } from "react";

import { PaginadorLocal } from "@/components/ui/paginador-local";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatFecha } from "@/lib/format";
import { cortarPagina } from "@/lib/paginacion";
import { CAMPOS_TANITA, referenciasTanita, tieneTanita } from "@/lib/tanita";
import type { Avance, SexoAlumno } from "@/lib/types";

/** Spec 93: historial TANITA con las columnas en el orden de la planilla. */
export function TablaTanita({
  avances,
  sexo,
  paginado = false,
}: {
  avances: Avance[];
  sexo: SexoAlumno | null;
  /** Spec 94: paginación estándar; hoy solo en el panel. */
  paginado?: boolean;
}) {
  const [pagina, setPagina] = useState(1);
  const filas = avances.filter(tieneTanita);
  if (filas.length === 0) return null;
  // Modelo # es del encabezado de la planilla: va al final para no separar Fecha, Tiempo y Peso.
  const [modelo, hora, ...resto] = CAMPOS_TANITA;

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>{hora.etiqueta}</TableHead>
              <TableHead>Peso</TableHead>
              {[...resto, modelo].map((c) => (
                <TableHead key={c.campo} className="whitespace-nowrap">
                  {c.etiqueta}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(paginado ? cortarPagina(filas, pagina) : filas).map((av) => (
              <TableRow key={av.id}>
                <TableCell className="whitespace-nowrap">{formatFecha(av.fecha)}</TableCell>
                <TableCell>{av.tanita?.hora ?? "—"}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {av.peso_kg != null ? `${av.peso_kg} kg` : "—"}
                </TableCell>
                {[...resto, modelo].map((c) => (
                  <TableCell key={c.campo}>{av.tanita?.[c.campo] ?? "—"}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {paginado && <PaginadorLocal pagina={pagina} total={filas.length} onCambiar={setPagina} />}
      <ReferenciasTanita sexo={sexo} />
    </div>
  );
}

export function ReferenciasTanita({ sexo }: { sexo: SexoAlumno | null }) {
  return (
    <ul className="text-xs text-muted-foreground">
      {referenciasTanita(sexo).map((r) => (
        <li key={r.indicador}>
          <span className="font-medium">{r.indicador}:</span> {r.referencia}
        </li>
      ))}
    </ul>
  );
}
