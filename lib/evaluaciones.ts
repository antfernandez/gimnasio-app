/** Spec 95: campos y preguntas de las evaluaciones de la ficha (según la ficha en papel). */

export const TIPOS_EVALUACION = ["salud", "cardio", "priorizacion"] as const;
export type TipoEvaluacion = (typeof TIPOS_EVALUACION)[number];

export type ValorEvaluacion = string | number | boolean | string[];
export type DatosEvaluacion = Record<string, ValorEvaluacion>;

export type EvaluacionAlumno = {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  tipo: TipoEvaluacion;
  fecha: string;
  datos: DatosEvaluacion;
  created_at: string;
  updated_at: string;
};

export type Campo = { campo: string; etiqueta: string } & (
  | { formato: "opcion" | "multi"; opciones: readonly string[] }
  | { formato: "texto" | "entero" | "decimal" | "casilla" }
);

export type Grupo = { titulo: string; campos: Campo[] };

const SI_NO = ["Sí", "No"] as const;
const FRECUENCIA = ["No", "A veces", "A menudo", "Siempre"] as const;

const opcion = (campo: string, etiqueta: string, opciones: readonly string[] = SI_NO): Campo => ({
  campo,
  etiqueta,
  formato: "opcion",
  opciones,
});
const dato = (campo: string, etiqueta: string, formato: "texto" | "entero" | "decimal" | "casilla" = "texto"): Campo => ({
  campo,
  etiqueta,
  formato,
});

export const PREGUNTAS_SALUD: Campo[] = [
  "¿Le ha dicho su médico alguna vez que padece de una enfermedad cardíaca y que sólo debe hacer aquella actividad física que le recomiende su médico?",
  "¿Tiene dolor en el pecho cuando realiza alguna actividad física?",
  "¿Le ha dolido el pecho durante el mes pasado, aunque no hiciese actividad física?",
  "¿Pierde usted el equilibrio a causa de mareos o se ha desmayado alguna vez?",
  "¿Tiene problemas óseos o articulares que puedan empeorar si aumenta su actividad física?",
  "¿Le receta su médico normalmente algún medicamento para la tensión arterial o para alguna enfermedad cardíaca?",
  "¿Conoce cualquier otra razón por la cual no debería practicar una actividad física?",
].map((etiqueta, i) => opcion(`parq_${i + 1}`, etiqueta));

export const CLASIFICACION_SANO = "Aparentemente sano";

export const GRUPOS_SALUD: Grupo[] = [
  { titulo: "Evaluación de salud", campos: PREGUNTAS_SALUD },
  {
    titulo: "Cierre",
    campos: [
      opcion("clasificacion", "Clasificación", [CLASIFICACION_SANO, "De riesgo", "Enfermo"]),
      dato("firmado", "Firmado en papel", "casilla"),
    ],
  },
  {
    titulo: "Estilo de vida: resumen",
    campos: [
      opcion("fumar", "Fumar", FRECUENCIA),
      opcion("alcohol", "Alcohol", FRECUENCIA),
      opcion("alimentacion", "Hábitos alimenticios", ["Malos", "Regulares", "Buenos", "Excelentes"]),
      opcion("actividad_fisica", "Actividad física", FRECUENCIA),
      opcion("otras_actividades", "Realiza otras actividades", FRECUENCIA),
      dato("otras_actividades_detalle", "¿Cuál (es)? ¿Dónde?"),
    ],
  },
  {
    titulo: "Hábito de fumar",
    campos: [
      opcion("fumado_alguna_vez", "¿Ha fumado alguna vez cigarrillos, puros o pipa?"),
      opcion("fuma_actualmente", "¿Fuma actualmente?"),
      dato("cigarrillos_dia", "¿Cuántos al día?", "entero"),
      dato("edad_inicio_fumar", "¿A qué edad comenzó a fumar?", "entero"),
    ],
  },
  {
    titulo: "Hábito de beber alcohol",
    campos: [
      dato("vasos_semana", "En promedio, ¿cuántos vasos de cerveza, vino o licor consume a la semana?", "entero"),
      opcion("restringe_alcohol", "¿Podría restringir esta ingesta sin problemas?"),
      dato("pasa_de_copas", "¿Con qué frecuencia se \"pasa de copas\"?"),
    ],
  },
  {
    titulo: "Hábitos en relación con el ejercicio",
    campos: [
      opcion("ejercicio_regular", "¿Se ejercita físicamente de forma regular?"),
      dato("ejercicio_donde", "¿Dónde?"),
      dato("ejercicio_actividades", "¿En qué actividades participa de forma regular?"),
      dato("ejercicio_minutos", "¿Cuántos minutos dura cada sesión?", "entero"),
      dato("ejercicio_sesiones", "¿Cuántas sesiones realiza a la semana como promedio?", "entero"),
    ],
  },
  {
    titulo: "Hábitos dietéticos",
    campos: [
      dato("peso_actual_kg", "¿Cuál es su peso actual? (kg)", "decimal"),
      dato("estatura_m", "¿Su estatura? (m)", "decimal"),
      dato("peso_deseado_kg", "¿Cuánto le gustaría pesar? (kg)", "decimal"),
      dato("peso_maximo_kg", "¿Cuál es el peso máximo que ha alcanzado? (kg)", "decimal"),
      dato("peso_minimo_kg", "¿Cuál es el peso mínimo que ha tenido? (kg)", "decimal"),
      dato("metodos_bajar_peso", "¿Qué métodos para perder peso ha utilizado?"),
      dato("peso_recuperado", "¿Ha recuperado ese peso posteriormente, en cuánto tiempo?"),
      { campo: "comidas", etiqueta: "¿Cuáles son sus comidas regulares?", formato: "multi", opciones: ["Desayuno", "Almuerzo", "Once", "Comida"] },
      dato("comidas_otras", "Otras comidas"),
      opcion("raciones", "¿Cuál es el tamaño de las raciones que toma normalmente?", ["Pequeño", "Moderado", "Grande", "Muy grande", "Incierto"]),
      opcion("repite_platos", "¿Con cuánta frecuencia repite los platos?", ["Siempre", "Normalmente", "Algunas veces", "Nunca"]),
      dato("minutos_comida", "¿Cuánto tiempo invierte normalmente para tomar una comida? (minutos)", "entero"),
      dato("golosinas", "¿Come golosinas? ¿Cuántas y cuándo?"),
      dato("comida_rapida", "¿Come comida rápida? ¿Cuántas veces por semana?"),
      dato("cafe", "¿Toma café? ¿Cuántas tazas al día?"),
    ],
  },
];

export const GRUPOS_CARDIO: Grupo[] = [
  {
    titulo: "Evaluación cardiovascular en reposo",
    campos: [
      dato("fc_reposo", "Frecuencia cardíaca de reposo (lpm)", "entero"),
      dato("presion_sistolica", "Presión arterial sistólica (mmHg)", "entero"),
      dato("presion_diastolica", "Presión arterial diastólica (mmHg)", "entero"),
      dato("fc_max", "Frecuencia cardíaca máxima (lpm)", "entero"),
    ],
  },
];

export const MUSCULOS_PRINCIPALES = [
  { clave: "brazos", etiqueta: "Brazos (bíceps, tríceps)" },
  { clave: "pecho", etiqueta: "Pecho (pectorales)" },
  { clave: "espalda", etiqueta: "Espalda (dorsales)" },
  { clave: "hombros", etiqueta: "Hombros (deltoides, trapecio)" },
  { clave: "piernas", etiqueta: "Piernas (muslos, glúteos)" },
] as const;

export const ACCESORIOS = [
  { clave: "abdominales", etiqueta: "Abdominales" },
  { clave: "pantorrillas", etiqueta: "Pantorrillas" },
  { clave: "antebrazos", etiqueta: "Antebrazos" },
] as const;

export const COLUMNAS_PRIORIDAD = [
  { clave: "alumno", etiqueta: "Alumno" },
  { clave: "profesor", etiqueta: "Profesor" },
] as const;

export const GRUPOS_PRIORIDAD = [
  { titulo: "Músculos principales", musculos: MUSCULOS_PRINCIPALES },
  { titulo: "Accesorios", musculos: ACCESORIOS },
] as const;

const CAMPOS_POR_TIPO: Record<TipoEvaluacion, Campo[]> = {
  salud: GRUPOS_SALUD.flatMap((g) => g.campos),
  cardio: GRUPOS_CARDIO.flatMap((g) => g.campos),
  priorizacion: COLUMNAS_PRIORIDAD.flatMap((c) =>
    GRUPOS_PRIORIDAD.flatMap((g) =>
      g.musculos.map((m) =>
        opcion(
          `${c.clave}_${m.clave}`,
          `${c.etiqueta}: ${m.etiqueta}`,
          g.musculos.map((_, i) => String(i + 1)),
        ),
      ),
    ),
  ),
};

/** Devuelve el mensaje de error si una prioridad se repite dentro de su columna y grupo. */
export function prioridadRepetida(valor: (campo: string) => string): string | null {
  for (const c of COLUMNAS_PRIORIDAD) {
    for (const g of GRUPOS_PRIORIDAD) {
      const usadas = g.musculos.map((m) => valor(`${c.clave}_${m.clave}`)).filter(Boolean);
      if (new Set(usadas).size !== usadas.length) {
        return `Hay una prioridad repetida en ${g.titulo.toLowerCase()} (${c.etiqueta}).`;
      }
    }
  }
  return null;
}

const MAX_TEXTO = 300;

/** Lee solo las claves definidas para el tipo y valida su formato. */
export function leerEvaluacion(
  tipo: TipoEvaluacion,
  formData: FormData,
): { datos: DatosEvaluacion } | { error: string } {
  const datos: DatosEvaluacion = {};
  for (const c of CAMPOS_POR_TIPO[tipo]) {
    if (c.formato === "casilla") {
      if (formData.get(c.campo) === "on") datos[c.campo] = true;
      continue;
    }
    if (c.formato === "multi") {
      const elegidas = formData.getAll(c.campo).map(String);
      if (elegidas.some((v) => !c.opciones.includes(v))) return { error: `Revisa "${c.etiqueta}".` };
      if (elegidas.length) datos[c.campo] = elegidas;
      continue;
    }
    const texto = String(formData.get(c.campo) ?? "").trim();
    if (!texto) continue;
    if (c.formato === "opcion") {
      if (!c.opciones.includes(texto)) return { error: `Revisa "${c.etiqueta}".` };
      datos[c.campo] = texto;
    } else if (c.formato === "texto") {
      if (texto.length > MAX_TEXTO) return { error: `"${c.etiqueta}" admite hasta ${MAX_TEXTO} caracteres.` };
      datos[c.campo] = texto;
    } else {
      const normal = texto.replace(",", ".");
      const patron = c.formato === "entero" ? /^\d{1,4}$/ : /^\d{1,4}(\.\d{1,2})?$/;
      if (!patron.test(normal)) return { error: `"${c.etiqueta}" debe ser un número válido.` };
      datos[c.campo] = Number(normal);
    }
  }
  if (tipo === "priorizacion") {
    const error = prioridadRepetida((campo) => String(datos[campo] ?? ""));
    if (error) return { error };
  }
  return { datos };
}

export const PORCENTAJES_KARVONEN = [90, 80, 70, 60] as const;

/** `(FC máxima − FC reposo) × porcentaje + FC reposo`, con un decimal. */
export function karvonen(fcMax: number, fcReposo: number, porcentaje: number): number | null {
  if (!(fcReposo > 0) || !(fcMax > fcReposo)) return null;
  return Math.round(((fcMax - fcReposo) * porcentaje) / 10 + fcReposo * 10) / 10;
}

/** Años cumplidos a la fecha dada (ambas "YYYY-MM-DD"). */
export function edad(nacimiento: string, fecha: string): number {
  const anios = Number(fecha.slice(0, 4)) - Number(nacimiento.slice(0, 4));
  return fecha.slice(5) < nacimiento.slice(5) ? anios - 1 : anios;
}
