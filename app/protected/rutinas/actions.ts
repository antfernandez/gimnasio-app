"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getPerfilActual } from "@/lib/perfil";
import { asegurarRutinaActiva, diasDelPlan } from "@/lib/rutina-dias";
import { createClient } from "@/lib/supabase/server";
import type { CategoriaRutinaPlantilla, EjercicioRutina } from "@/lib/types";

export type RutinaFormState = {
  error?: string;
};

const CATEGORIAS_VALIDAS: CategoriaRutinaPlantilla[] = [
  "musculacion",
  "cardio",
  "general",
];

type FilaCruda = {
  ejercicio_id: string;
  /** Nombre de una fila heredada "Fuera del catálogo" (sin `ejercicio_id`). */
  legacy: string;
  series: number;
  reps: number;
  peso?: string;
  notas: string;
};

function readFilas(formData: FormData): FilaCruda[] {
  const col = (name: string) => formData.getAll(name).map((v) => String(v).trim());
  const ids = col("ejercicio_id");
  const legacy = col("ejercicio_legacy");
  const series = col("series");
  const reps = col("reps");
  const peso = col("peso");
  const notas = col("notas");

  return ids.map((ejercicio_id, i) => ({
    ejercicio_id,
    legacy: legacy[i] ?? "",
    series: Number(series[i]) || 0,
    reps: Number(reps[i]) || 0,
    peso: peso[i] || undefined,
    notas: notas[i] ?? "",
  }));
}

const ERROR_EJERCICIO = "Elige un ejercicio del catálogo.";

/** Convierte las filas del formulario en `EjercicioRutina[]` tomando el nombre
 * **del catálogo**, nunca del cliente. Cada fila nueva o modificada debe traer un
 * `ejercicio_id` que exista, esté activo y sea del gimnasio de la sesión (RLS
 * filtra por gimnasio; el `eq` es defensa extra). Las filas que ya estaban en la
 * plantilla guardada (`previos`) se conservan tal cual: las heredadas por nombre
 * y las que ya tenían `ejercicio_id`, aunque el ejercicio se haya desactivado
 * después. */
async function resolverEjercicios(
  filas: FilaCruda[],
  gimnasioId: string,
  previos: EjercicioRutina[] = [],
): Promise<{ contenido: EjercicioRutina[] } | { error: string }> {
  if (filas.length === 0) {
    return { error: "Agrega al menos un ejercicio a la rutina." };
  }

  const previosPorId = new Map(
    previos.filter((p) => p.ejercicio_id).map((p) => [p.ejercicio_id!, p.ejercicio]),
  );
  const nombresHeredados = new Set(
    previos.filter((p) => !p.ejercicio_id).map((p) => p.ejercicio),
  );

  const aConsultar = filas
    .filter((f) => f.ejercicio_id && !previosPorId.has(f.ejercicio_id))
    .map((f) => f.ejercicio_id);

  const nombrePorId = new Map<string, string>();
  if (aConsultar.length > 0) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("ejercicios")
      .select("id, nombre")
      .in("id", aConsultar)
      .eq("gimnasio_id", gimnasioId)
      .eq("activo", true);
    for (const e of data ?? []) nombrePorId.set(e.id, e.nombre);
  }

  const contenido: EjercicioRutina[] = [];
  for (const f of filas) {
    let ejercicio: string | undefined;
    let ejercicio_id: string | undefined;

    if (f.ejercicio_id) {
      ejercicio = previosPorId.get(f.ejercicio_id) ?? nombrePorId.get(f.ejercicio_id);
      ejercicio_id = f.ejercicio_id;
    } else if (f.legacy && nombresHeredados.has(f.legacy)) {
      ejercicio = f.legacy;
    }
    if (!ejercicio) return { error: ERROR_EJERCICIO };

    contenido.push({
      ejercicio,
      ...(ejercicio_id ? { ejercicio_id } : {}),
      series: f.series,
      reps: f.reps,
      peso: f.peso,
      notas: f.notas,
    });
  }
  return { contenido };
}

type PlantillaInput = {
  nombre: string;
  categoria: CategoriaRutinaPlantilla;
  objetivo: string | null;
};

function readPlantillaForm(formData: FormData): PlantillaInput | { error: string } {
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) {
    return { error: "Ingresa un nombre para la rutina." };
  }

  const categoria = String(formData.get("categoria") ?? "").trim() as CategoriaRutinaPlantilla;
  if (!CATEGORIAS_VALIDAS.includes(categoria)) {
    return { error: "Selecciona una categoría válida." };
  }

  const objetivo = String(formData.get("objetivo") ?? "").trim() || null;

  return { nombre, categoria, objetivo };
}

export async function createRutina(
  _prevState: RutinaFormState,
  formData: FormData,
): Promise<RutinaFormState> {
  const data = readPlantillaForm(formData);
  if ("error" in data) return data;

  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const resuelto = await resolverEjercicios(
    readFilas(formData),
    perfilData.perfil.gimnasio_id,
  );
  if ("error" in resuelto) return resuelto;

  const supabase = await createClient();
  const { error } = await supabase.from("rutina_plantillas").insert({
    gimnasio_id: perfilData.perfil.gimnasio_id,
    creado_por: perfilData.perfil.id,
    ...data,
    contenido: resuelto.contenido,
  });

  if (error) {
    return { error: "No se pudo guardar la rutina. Intenta de nuevo." };
  }

  revalidatePath("/protected/rutinas");
  redirect("/protected/rutinas?creada=1");
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Alumnos que tienen esta rutina del catálogo vigente (asignación activa). Las
 * asignaciones anteriores son copias históricas y no bloquean. */
async function alumnosConRutina(supabase: Supabase, id: string): Promise<number> {
  const { count } = await supabase
    .from("rutinas")
    .select("*", { count: "exact", head: true })
    .eq("plantilla_id", id)
    .eq("activa", true);
  return count ?? 0;
}

function mensajeAsignada(accion: "editar" | "dar de baja", n: number): string {
  return `No se puede ${accion}: la rutina está asignada a ${n} alumno${n === 1 ? "" : "s"}.`;
}

export async function updateRutina(
  id: string,
  _prevState: RutinaFormState,
  formData: FormData,
): Promise<RutinaFormState> {
  const data = readPlantillaForm(formData);
  if ("error" in data) return data;

  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const { data: actual } = await supabase
    .from("rutina_plantillas")
    .select("contenido")
    .eq("id", id)
    .maybeSingle();
  if (!actual) return { error: "La rutina no existe." };

  const asignados = await alumnosConRutina(supabase, id);
  if (asignados > 0) {
    return { error: mensajeAsignada("editar", asignados) };
  }

  const resuelto = await resolverEjercicios(
    readFilas(formData),
    perfilData.perfil.gimnasio_id,
    actual.contenido as EjercicioRutina[],
  );
  if ("error" in resuelto) return resuelto;

  const { error } = await supabase
    .from("rutina_plantillas")
    .update({
      ...data,
      contenido: resuelto.contenido,
      modificado_por: perfilData.perfil.id,
    })
    .eq("id", id);

  if (error) {
    return { error: "No se pudo guardar la rutina. Intenta de nuevo." };
  }

  revalidatePath("/protected/rutinas");
  redirect("/protected/rutinas?actualizada=1");
}

/** Spec 14: ajuste personalizado de la rutina ya asignada a un alumno (p. ej. cambiar
 * un ejercicio durante el período). `rutinas` es una copia (snapshot) por alumno, así
 * que editar su `contenido` no toca la rutina del catálogo ni la de otros alumnos. */
export async function personalizarRutinaAlumno(
  alumnoId: string,
  rutinaId: string,
  _prevState: RutinaFormState,
  formData: FormData,
): Promise<RutinaFormState> {
  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const { data: actual } = await supabase
    .from("rutinas")
    .select("contenido")
    .eq("id", rutinaId)
    .eq("alumno_id", alumnoId)
    .eq("activa", true)
    .maybeSingle();
  if (!actual) return { error: "La rutina del alumno no existe o ya no está vigente." };

  const resuelto = await resolverEjercicios(
    readFilas(formData),
    perfilData.perfil.gimnasio_id,
    actual.contenido as EjercicioRutina[],
  );
  if ("error" in resuelto) return resuelto;

  const { error } = await supabase
    .from("rutinas")
    .update({ contenido: resuelto.contenido })
    .eq("id", rutinaId)
    .eq("alumno_id", alumnoId);
  if (error) {
    return { error: "No se pudo guardar el ajuste. Intenta de nuevo." };
  }

  revalidatePath(`/protected/alumnos/${alumnoId}`);
  redirect(`/protected/alumnos/${alumnoId}?vista=membresia&ajuste=1`);
}

/** Spec 90: valida que el alumno tenga plan y que `numeroDia` esté dentro de lo contratado. */
async function validarDia(
  supabase: Awaited<ReturnType<typeof createClient>>,
  alumnoId: string,
  numeroDia: number,
): Promise<string | null> {
  const dias = await diasDelPlan(supabase, alumnoId);
  if (!dias) return "El alumno no tiene un plan asignado.";
  if (!Number.isInteger(numeroDia) || numeroDia < 1 || numeroDia > dias) {
    return `El plan del alumno incluye ${dias} día(s) por semana.`;
  }
  return null;
}

/** Spec 90: guarda los ejercicios de un día (Día N) del alumno. Los nombres salen del
 * catálogo, igual que en las plantillas. Un día puede quedar sin ejercicios. */
export async function guardarDiaRutina(
  alumnoId: string,
  numeroDia: number,
  _prevState: RutinaFormState,
  formData: FormData,
): Promise<RutinaFormState> {
  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");
  const gimnasioId = perfilData.perfil.gimnasio_id;

  const supabase = await createClient();
  const errorDia = await validarDia(supabase, alumnoId, numeroDia);
  if (errorDia) return { error: errorDia };

  const { data: actual } = await supabase
    .from("rutina_dias")
    .select("contenido, nombre, plantilla_id")
    .eq("alumno_id", alumnoId)
    .eq("numero_dia", numeroDia)
    .maybeSingle();

  const filas = readFilas(formData);
  let contenido: EjercicioRutina[] = [];
  if (filas.length > 0) {
    const resuelto = await resolverEjercicios(
      filas,
      gimnasioId,
      (actual?.contenido as EjercicioRutina[] | undefined) ?? [],
    );
    if ("error" in resuelto) return resuelto;
    contenido = resuelto.contenido;
  }

  const { error } = await supabase.from("rutina_dias").upsert(
    {
      gimnasio_id: gimnasioId,
      alumno_id: alumnoId,
      numero_dia: numeroDia,
      plantilla_id: actual?.plantilla_id ?? null,
      nombre: actual?.nombre ?? `Día ${numeroDia}`,
      contenido,
    },
    { onConflict: "alumno_id,numero_dia" },
  );
  if (error) return { error: "No se pudo guardar el día. Intenta de nuevo." };

  await asegurarRutinaActiva(supabase, alumnoId, gimnasioId, perfilData.perfil.id);

  revalidatePath(`/protected/alumnos/${alumnoId}`);
  revalidatePath("/protected/bitacora");
  redirect(`/protected/alumnos/${alumnoId}?vista=membresia&ajuste=1`);
}

/** Spec 90: carga un día desde una rutina del catálogo ("plantilla:<id>"), copiando el
 * contenido de otro día del mismo alumno ("dia:<n>") o vaciándolo ("vacio"). Cada día
 * queda independiente: es una copia, no un vínculo. */
export async function cargarDiaRutina(
  alumnoId: string,
  numeroDia: number,
  _prevState: RutinaFormState,
  formData: FormData,
): Promise<RutinaFormState> {
  const origen = String(formData.get("origen") ?? "");
  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");
  const gimnasioId = perfilData.perfil.gimnasio_id;

  const supabase = await createClient();
  const errorDia = await validarDia(supabase, alumnoId, numeroDia);
  if (errorDia) return { error: errorDia };

  let plantillaId: string | null = null;
  let nombre = `Día ${numeroDia}`;
  let contenido: EjercicioRutina[] = [];

  if (origen.startsWith("plantilla:")) {
    const { data: plantilla } = await supabase
      .from("rutina_plantillas")
      .select("id, nombre, contenido, activa")
      .eq("id", origen.slice(10))
      .eq("gimnasio_id", gimnasioId)
      .maybeSingle();
    if (!plantilla || plantilla.activa === false) {
      return { error: "La rutina seleccionada no está disponible." };
    }
    plantillaId = plantilla.id;
    nombre = plantilla.nombre;
    contenido = plantilla.contenido as EjercicioRutina[];
  } else if (origen.startsWith("dia:")) {
    const otro = Number(origen.slice(4));
    const { data: fuente } = await supabase
      .from("rutina_dias")
      .select("plantilla_id, nombre, contenido")
      .eq("alumno_id", alumnoId)
      .eq("numero_dia", otro)
      .maybeSingle();
    if (!fuente) return { error: `El Día ${otro} no tiene contenido para copiar.` };
    plantillaId = fuente.plantilla_id;
    nombre = fuente.nombre;
    contenido = fuente.contenido as EjercicioRutina[];
  } else if (origen !== "vacio") {
    return { error: "Elige de dónde cargar el día." };
  }

  const { error } = await supabase.from("rutina_dias").upsert(
    {
      gimnasio_id: gimnasioId,
      alumno_id: alumnoId,
      numero_dia: numeroDia,
      plantilla_id: plantillaId,
      nombre,
      contenido,
    },
    { onConflict: "alumno_id,numero_dia" },
  );
  if (error) return { error: "No se pudo cargar el día. Intenta de nuevo." };

  await asegurarRutinaActiva(supabase, alumnoId, gimnasioId, perfilData.perfil.id);

  revalidatePath(`/protected/alumnos/${alumnoId}`);
  revalidatePath("/protected/bitacora");
  redirect(`/protected/alumnos/${alumnoId}?vista=membresia&ajuste=1`);
}

/** Spec 15: da de baja una rutina del catálogo (deja de ofrecerse para asignar). No se
 * puede si hay alumnos con ella vigente; se valida acá aunque la UI ya lo bloquee. */
export async function darDeBajaRutina(id: string): Promise<RutinaFormState> {
  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const asignados = await alumnosConRutina(supabase, id);
  if (asignados > 0) return { error: mensajeAsignada("dar de baja", asignados) };

  const { error } = await supabase
    .from("rutina_plantillas")
    .update({ activa: false, modificado_por: perfilData.perfil.id })
    .eq("id", id)
    .eq("gimnasio_id", perfilData.perfil.gimnasio_id);
  if (error) return { error: "No se pudo dar de baja la rutina. Intenta de nuevo." };

  revalidatePath("/protected/rutinas");
  return {};
}

export async function reactivarRutina(id: string): Promise<RutinaFormState> {
  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const { error } = await supabase
    .from("rutina_plantillas")
    .update({ activa: true, modificado_por: perfilData.perfil.id })
    .eq("id", id)
    .eq("gimnasio_id", perfilData.perfil.gimnasio_id);
  if (error) return { error: "No se pudo reactivar la rutina. Intenta de nuevo." };

  revalidatePath("/protected/rutinas");
  return {};
}

type ItemPreset = [
  nombreCatalogo: string,
  series: number,
  reps: number,
  peso: string | undefined,
  notas: string,
];

/** Set curado de plantillas genéricas de musculación y cardio, para que el dueño
 * tenga un punto de partida editable — mismo criterio que `aplicarPresetValinor`
 * (turnos/actions.ts, Sprint 8): se aplica cuando el dueño lo pide, no se impone
 * en cada gimnasio nuevo. Cada ítem referencia un ejercicio del catálogo por su
 * nombre exacto del seed (`lib/ejercicios-seed.ts`), por lo que exige el catálogo
 * inicial cargado. El minutaje de los ejercicios de cardio va en `notas` porque
 * el modelo de ejercicio no distingue tiempo de repeticiones. */
export async function aplicarPresetRutinas(): Promise<RutinaFormState> {
  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const musculacion: ItemPreset[] = [
    ["Sentadilla", 4, 10, "40 kg", ""],
    ["Peso muerto con barra", 4, 8, "50 kg", ""],
    ["Press de banca con barra", 4, 10, "30 kg", ""],
    ["Press de banca inclinado con barra", 3, 10, "20 kg", ""],
    ["Press militar", 3, 10, "15 kg", ""],
    ["Sentadilla búlgara con propio peso", 3, 12, "corporal", "Por pierna"],
    ["Remo con barra", 4, 10, "30 kg", ""],
    ["Elevaciones en barra fija (dominadas)", 3, 8, "corporal", "Asistidas si es necesario"],
  ];

  const cardio: ItemPreset[] = [
    ["Bicicleta estática", 1, 0, undefined, "15 minutos, ritmo moderado"],
    ["Cinta / trote", 1, 0, undefined, "20 minutos"],
    ["Salto a la cuerda", 4, 0, undefined, "1 minuto por serie"],
    ["Burpees", 4, 15, undefined, ""],
    ["Remo en máquina", 1, 0, undefined, "10 minutos"],
  ];

  const supabase = await createClient();
  const nombres = [...new Set([...musculacion, ...cardio].map((i) => i[0]))];
  const { data: encontrados } = await supabase
    .from("ejercicios")
    .select("id, nombre")
    .eq("gimnasio_id", perfilData.perfil.gimnasio_id)
    .eq("activo", true)
    .in("nombre", nombres);

  const idPorNombre = new Map((encontrados ?? []).map((e) => [e.nombre, e.id]));
  const faltan = nombres.filter((n) => !idPorNombre.has(n));
  if (faltan.length > 0) {
    return {
      error: `Carga primero el catálogo inicial en Ejercicios. No se encontró en el catálogo: ${faltan.join(", ")}.`,
    };
  }

  const aContenido = (items: ItemPreset[]): EjercicioRutina[] =>
    items.map(([ejercicio, series, reps, peso, notas]) => ({
      ejercicio,
      ejercicio_id: idPorNombre.get(ejercicio),
      series,
      reps,
      peso,
      notas,
    }));

  const { error } = await supabase.from("rutina_plantillas").insert([
    {
      gimnasio_id: perfilData.perfil.gimnasio_id,
      creado_por: perfilData.perfil.id,
      nombre: "Musculación — full body",
      categoria: "musculacion" as CategoriaRutinaPlantilla,
      objetivo: "Fuerza e hipertrofia general",
      contenido: aContenido(musculacion),
    },
    {
      gimnasio_id: perfilData.perfil.gimnasio_id,
      creado_por: perfilData.perfil.id,
      nombre: "Cardio — circuito",
      categoria: "cardio" as CategoriaRutinaPlantilla,
      objetivo: "Resistencia cardiovascular",
      contenido: aContenido(cardio),
    },
  ]);

  if (error) {
    return { error: "No se pudo cargar el set de ejemplo. Intenta de nuevo." };
  }

  revalidatePath("/protected/rutinas");
  return {};
}
