import type { MedidasAvance } from "@/lib/types";

/** Medidas que se registran hoy, en el orden en que se muestran. */
export const CAMPOS_MEDIDA = [
  { campo: "cintura_cm", etiqueta: "Cintura", placeholder: "80" },
  { campo: "cadera_cm", etiqueta: "Cadera", placeholder: "95" },
  { campo: "pecho_cm", etiqueta: "Pecho", placeholder: "100" },
  { campo: "cuello_cm", etiqueta: "Cuello", placeholder: "35" },
  { campo: "brazo_izq_cm", etiqueta: "Brazo izq.", placeholder: "32" },
  { campo: "brazo_der_cm", etiqueta: "Brazo der.", placeholder: "32" },
  { campo: "muslo_izq_cm", etiqueta: "Muslo izq.", placeholder: "55" },
  { campo: "muslo_der_cm", etiqueta: "Muslo der.", placeholder: "55" },
  { campo: "pantorrilla_izq_cm", etiqueta: "Pantorrilla izq.", placeholder: "36" },
  { campo: "pantorrilla_der_cm", etiqueta: "Pantorrilla der.", placeholder: "36" },
] as const satisfies readonly {
  campo: keyof MedidasAvance;
  etiqueta: string;
  placeholder: string;
}[];

/** Claves de registros antiguos (sin lado); solo lectura. */
const CAMPOS_MEDIDA_ANTIGUOS = [
  { campo: "brazo_cm", etiqueta: "Brazo (sin lado)" },
  { campo: "muslos_cm", etiqueta: "Muslos (sin lado)" },
  { campo: "pantorrillas_cm", etiqueta: "Pantorrillas (sin lado)" },
] as const satisfies readonly { campo: keyof MedidasAvance; etiqueta: string }[];

/** Pares etiqueta/valor de las medidas cargadas, incluidas las claves antiguas. */
export function listarMedidas(medidas: MedidasAvance): { etiqueta: string; valor: number }[] {
  return [...CAMPOS_MEDIDA, ...CAMPOS_MEDIDA_ANTIGUOS]
    .filter((m) => medidas[m.campo] != null)
    .map((m) => ({ etiqueta: m.etiqueta, valor: medidas[m.campo]! }));
}

const SIN_LADO = [
  { campo: "cuello_cm", etiqueta: "Cuello" },
  { campo: "pecho_cm", etiqueta: "Pecho" },
  { campo: "cintura_cm", etiqueta: "Cintura" },
  { campo: "cadera_cm", etiqueta: "Cadera" },
] as const;

const CON_LADO = [
  { zona: "Brazo", izq: "brazo_izq_cm", der: "brazo_der_cm", antiguo: "brazo_cm" },
  { zona: "Muslo", izq: "muslo_izq_cm", der: "muslo_der_cm", antiguo: "muslos_cm" },
  { zona: "Pantorrilla", izq: "pantorrilla_izq_cm", der: "pantorrilla_der_cm", antiguo: "pantorrillas_cm" },
] as const;

/** Spec 94: medidas sin lado (de arriba hacia abajo) y pares izquierda / derecha;
 * `antiguo` es el valor de registros previos a la separación por lado. */
export function agruparMedidas(medidas: MedidasAvance) {
  const simples = SIN_LADO.filter((m) => medidas[m.campo] != null).map((m) => ({
    etiqueta: m.etiqueta,
    valor: medidas[m.campo]!,
  }));
  const pares = CON_LADO.map((p) => ({
    zona: p.zona,
    izq: medidas[p.izq],
    der: medidas[p.der],
    antiguo: medidas[p.antiguo],
  })).filter((p) => p.izq != null || p.der != null || p.antiguo != null);
  return { simples, pares };
}

export function formatMedidas(medidas: MedidasAvance): string {
  const partes = listarMedidas(medidas).map((m) => `${m.etiqueta} ${m.valor}cm`);
  return partes.length > 0 ? partes.join(" · ") : "—";
}
