"use client";

import { LineChart as IconoGrafico, X } from "lucide-react";
import { useRef, useState } from "react";

import { BarChart, type BarChartPoint } from "@/components/charts/bar-chart";
import { Button } from "@/components/ui/button";

const PERIODOS = [
  { meses: 6, etiqueta: "6 meses" },
  { meses: 12, etiqueta: "12 meses" },
  { meses: 24, etiqueta: "2 años" },
];

/** Sobre esta cantidad de barras se muestra un solo peso por mes. */
const MAX_BARRAS = 24;

function restarMeses(iso: string, meses: number): string {
  const [anio, mes, dia] = iso.split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1 - meses, dia)).toISOString().slice(0, 10);
}

/** Spec 94: botón "Ver gráfico" que abre la evolución del peso en un modal. `hoy` llega
 * del servidor para no depender del huso horario del navegador. */
export function GraficoPesoDialog({ pesos, hoy }: { pesos: BarChartPoint[]; hoy: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [meses, setMeses] = useState(PERIODOS[0].meses);

  const desde = restarMeses(hoy, meses);
  const delPeriodo = pesos.filter((p) => p.x >= desde).sort((a, b) => a.x.localeCompare(b.x));
  const porMes = delPeriodo.length > MAX_BARRAS;
  // Orden ascendente: en el Map queda el último registro de cada mes.
  const puntos = porMes
    ? [...new Map(delPeriodo.map((p) => [p.x.slice(0, 7), p])).values()]
    : delPeriodo;

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => ref.current?.showModal()}>
        <IconoGrafico className="h-4 w-4" />
        Ver gráfico
      </Button>
      <dialog
        ref={ref}
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
        className="m-auto w-[min(94vw,720px)] rounded-[12px] border border-border bg-card p-6 text-card-foreground backdrop:bg-black/50"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-base font-semibold">Evolución del peso</h3>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => ref.current?.close()}
            className="rounded-full p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          {PERIODOS.map((p) => (
            <Button
              key={p.meses}
              type="button"
              size="sm"
              variant={meses === p.meses ? "default" : "outline"}
              aria-pressed={meses === p.meses}
              onClick={() => setMeses(p.meses)}
            >
              {p.etiqueta}
            </Button>
          ))}
        </div>
        {porMes && (
          <p className="mb-2 text-xs text-muted-foreground">
            Se muestra el último peso de cada mes.
          </p>
        )}
        <BarChart data={puntos} unidad=" kg" height={260} />
      </dialog>
    </>
  );
}
