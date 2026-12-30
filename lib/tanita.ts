import type { SexoAlumno, TanitaAvance } from "@/lib/types";

/** Spec 93: campos de la planilla TANITA. El peso va en `avances.peso_kg`.
 * Solo se valida el formato de cada dato, sin mínimos ni máximos. */
export const CAMPOS_TANITA = [
  { campo: "modelo", etiqueta: "Modelo #", formato: "texto" },
  { campo: "hora", etiqueta: "Tiempo", formato: "hora" },
  { campo: "grasa_pct", etiqueta: "% Grasa corporal", formato: "decimal" },
  { campo: "agua_pct", etiqueta: "% Agua corporal", formato: "decimal" },
  { campo: "masa_muscular_kg", etiqueta: "Masa músculo", formato: "decimal" },
  { campo: "valoracion_fisica", etiqueta: "Valoración física", formato: "entero" },
  { campo: "masa_osea_kg", etiqueta: "Masa ósea", formato: "decimal" },
  { campo: "dci_bmr_kcal", etiqueta: "DCI / BMR", formato: "entero" },
  { campo: "edad_metabolica", etiqueta: "Edad metabólica", formato: "entero" },
  { campo: "grasa_visceral", etiqueta: "Grasa visceral", formato: "decimal" },
] as const satisfies readonly {
  campo: keyof TanitaAvance;
  etiqueta: string;
  formato: "texto" | "hora" | "decimal" | "entero";
}[];

const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ENTERO_RE = /^\d+$/;
const DECIMAL_RE = /^\d+([.,]\d+)?$/;

/** Número sin signo, con coma o punto decimal; `null` si el formato no corresponde. */
export function leerNumero(texto: string, formato: "decimal" | "entero"): number | null {
  if (!(formato === "entero" ? ENTERO_RE : DECIMAL_RE).test(texto)) return null;
  const valor = Number(texto.replace(",", "."));
  return Number.isFinite(valor) ? valor : null;
}

/** Lee los campos TANITA de un formulario; los vacíos se omiten. */
export function leerTanita(formData: FormData): { tanita: TanitaAvance } | { error: string } {
  const tanita: Record<string, string | number> = {};
  for (const { campo, etiqueta, formato } of CAMPOS_TANITA) {
    const texto = String(formData.get(campo) ?? "").trim();
    if (!texto) continue;
    if (formato === "texto") {
      tanita[campo] = texto;
    } else if (formato === "hora") {
      if (!HORA_RE.test(texto)) return { error: `${etiqueta}: usa el formato HH:MM.` };
      tanita[campo] = texto;
    } else {
      const valor = leerNumero(texto, formato);
      if (valor === null) {
        const esperado = formato === "entero" ? "un número entero" : "un número";
        return { error: `${etiqueta}: ingresa ${esperado}.` };
      }
      tanita[campo] = valor;
    }
  }
  return { tanita: tanita as TanitaAvance };
}

export function tieneTanita(avance: { tanita?: TanitaAvance | null }): boolean {
  return Object.keys(avance.tanita ?? {}).length > 0;
}

/** Pares etiqueta/valor de los datos cargados, en el orden de la planilla. */
export function listarTanita(tanita?: TanitaAvance | null) {
  return CAMPOS_TANITA.filter((c) => tanita?.[c.campo] != null).map((c) => ({
    etiqueta: c.etiqueta,
    valor: tanita![c.campo]!,
  }));
}

/** Referencias impresas en la planilla. Son informativas: no validan datos. */
export function referenciasTanita(sexo: SexoAlumno | null): { indicador: string; referencia: string }[] {
  const porSexo =
    sexo === "femenino"
      ? [
          { indicador: "% Agua corporal", referencia: "45–60 %" },
          { indicador: "Masa ósea media", referencia: "menos de 50 kg: 1,95 · 50–75 kg: 2,40 · más de 75 kg: 2,95" },
        ]
      : sexo === "masculino"
        ? [
            { indicador: "% Agua corporal", referencia: "50–65 %" },
            { indicador: "Masa ósea media", referencia: "menos de 65 kg: 2,66 · 65–95 kg: 3,29 · más de 95 kg: 3,69" },
          ]
        : [];
  return [
    ...porSexo,
    { indicador: "Grasa visceral", referencia: "1–12 saludable · 13–59 exceso" },
    { indicador: "Valoración física", referencia: "matriz 3×3: filas por % de grasa, columnas por masa muscular" },
  ];
}
