/** Spec 86: registro de bitácora por series (hasta 3), con reps y peso en cada una. */

export const MAX_SERIES = 3;

export type SerieInput = { reps: string; peso: string };
export type SerieRegistrada = { serie: number; reps: number; peso: number };

function numero(v: string): number | null {
  const t = v.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Series vacías para completar (siempre MAX_SERIES filas). */
export function seriesVacias(): SerieInput[] {
  return Array.from({ length: MAX_SERIES }, () => ({ reps: "", peso: "" }));
}

/** Estado de cada fila: vacía, completa o a medias (solo uno de los dos campos). */
export function estadoSerie(s: SerieInput): "vacia" | "completa" | "parcial" {
  const r = s.reps.trim() !== "";
  const p = s.peso.trim() !== "";
  if (!r && !p) return "vacia";
  return r && p ? "completa" : "parcial";
}

/** Se puede guardar si hay al menos una serie completa y ninguna a medias. */
export function seriesGuardables(series: SerieInput[]): boolean {
  const estados = series.map(estadoSerie);
  return estados.includes("completa") && !estados.includes("parcial");
}

export type ResultadoSeries =
  | { ok: true; detalle: SerieRegistrada[]; resumen: { series: number; reps: number; peso: number } }
  | { ok: false; error: string };

/** Valida en servidor y calcula el resumen que va a las columnas históricas. */
export function validarSeries(series: SerieInput[]): ResultadoSeries {
  if (!Array.isArray(series) || series.length > MAX_SERIES) {
    return { ok: false, error: "Se permiten hasta 3 series." };
  }
  const detalle: SerieRegistrada[] = [];
  for (let i = 0; i < series.length; i++) {
    const s = series[i];
    const estado = estadoSerie({ reps: String(s?.reps ?? ""), peso: String(s?.peso ?? "") });
    if (estado === "vacia") continue;
    if (estado === "parcial") {
      return { ok: false, error: `Serie ${i + 1}: ingresa repeticiones y peso.` };
    }
    const reps = numero(String(s.reps));
    const peso = numero(String(s.peso));
    if (reps === null || !Number.isInteger(reps) || reps < 1) {
      return { ok: false, error: `Serie ${i + 1}: las repeticiones deben ser un entero mayor a 0.` };
    }
    if (peso === null || peso < 0 || peso > 9999) {
      return { ok: false, error: `Serie ${i + 1}: el peso no es válido.` };
    }
    detalle.push({ serie: i + 1, reps, peso });
  }
  if (detalle.length === 0) {
    return { ok: false, error: "Ingresa al menos una serie con repeticiones y peso." };
  }
  return {
    ok: true,
    detalle,
    resumen: {
      series: detalle.length,
      reps: Math.max(...detalle.map((d) => d.reps)),
      peso: Math.max(...detalle.map((d) => d.peso)),
    },
  };
}

/** Series para precargar el formulario desde un registro guardado (nuevo o antiguo). */
export function seriesDesdeRegistro(reg: {
  detalle_series?: SerieRegistrada[] | null;
  series_realizadas: number | null;
  reps_realizadas: number | null;
  peso_kg: number | null;
}): SerieInput[] {
  const out = seriesVacias();
  if (Array.isArray(reg.detalle_series) && reg.detalle_series.length > 0) {
    for (const d of reg.detalle_series) {
      if (d.serie >= 1 && d.serie <= MAX_SERIES) {
        out[d.serie - 1] = { reps: String(d.reps), peso: String(d.peso) };
      }
    }
    return out;
  }
  // Registro anterior a la Spec 86: se replica el mismo reps/peso en sus series.
  const n = Math.min(Math.max(reg.series_realizadas ?? 1, 1), MAX_SERIES);
  if (reg.reps_realizadas != null && reg.peso_kg != null) {
    for (let i = 0; i < n; i++) {
      out[i] = { reps: String(reg.reps_realizadas), peso: String(reg.peso_kg) };
    }
  }
  return out;
}
