"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { cambiarEmailAcceso, crearAccesoAlumno, eliminarAccesoAlumno } from "@/lib/alumno-acceso";
import { getPerfilActual } from "@/lib/perfil";
import { estadoPlan } from "@/lib/planes";
import { parseRut } from "@/lib/rut";
import { registrarEvento } from "@/lib/seguridad-eventos";
import { createClient } from "@/lib/supabase/server";
import { leerNumero, leerTanita } from "@/lib/tanita";
import { resetearClave, type ResetClaveState } from "@/lib/reset-clave";
import { createAdminClient } from "@/lib/supabase/admin";
import { hoyIso } from "@/lib/turnos";
import type { Avance, MedidasAvance } from "@/lib/types";

export type AlumnoFormState = {
  error?: string;
};

type AlumnoInput = {
  nombres: string;
  apellidos: string;
  email: string | null;
  telefono: string | null;
  fecha_nacimiento: string | null;
  plan_id: string | null;
  fecha_inicio: string | undefined;
  alergias: string | null;
  enfermedades: string | null;
  lesiones: string | null;
  objetivos_salud: string | null;
  sexo: string | null;
  direccion: string | null;
  comuna: string | null;
  contacto_emergencia_nombre: string | null;
  contacto_emergencia_telefono: string | null;
  observaciones: string | null;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SEXOS_VALIDOS = ["femenino", "masculino", "otro", "no_indica"];

function readAlumnoForm(formData: FormData): AlumnoInput {
  const trim = (key: string) => String(formData.get(key) ?? "").trim();
  return {
    nombres: trim("nombres"),
    apellidos: trim("apellidos"),
    email: trim("email") || null,
    telefono: trim("telefono") || null,
    fecha_nacimiento: trim("fecha_nacimiento") || null,
    plan_id: trim("plan_id") || null,
    fecha_inicio: trim("fecha_inicio") || undefined,
    alergias: trim("alergias") || null,
    enfermedades: trim("enfermedades") || null,
    lesiones: trim("lesiones") || null,
    objetivos_salud: trim("objetivos_salud") || null,
    sexo: SEXOS_VALIDOS.includes(trim("sexo")) ? trim("sexo") : null,
    direccion: trim("direccion") || null,
    comuna: trim("comuna") || null,
    contacto_emergencia_nombre: trim("contacto_emergencia_nombre") || null,
    contacto_emergencia_telefono: trim("contacto_emergencia_telefono") || null,
    observaciones: trim("observaciones") || null,
  };
}

/** AAAA-MM-DD de un día que existe (descarta, p. ej., 30 de febrero). */
function esFechaIso(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor);
}

function validateAlumnoInput(data: AlumnoInput): string | null {
  if (!data.nombres || !data.apellidos) {
    return "Nombres y apellidos son obligatorios.";
  }
  return null;
}

export async function createAlumno(
  _prevState: AlumnoFormState,
  formData: FormData,
): Promise<AlumnoFormState> {
  const rutInput = String(formData.get("rut") ?? "").trim();
  const parsedRut = parseRut(rutInput);
  if (!parsedRut) {
    return { error: "El RUT ingresado no es válido. Revisa el dígito verificador." };
  }

  const data = readAlumnoForm(formData);
  const validationError = validateAlumnoInput(data);
  if (validationError) return { error: validationError };

  if (!data.email || !EMAIL_RE.test(data.email)) {
    return { error: "El correo electrónico es obligatorio y debe ser válido." };
  }

  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const acceso = await crearAccesoAlumno(
    data.email,
    parsedRut.rut,
    perfilData.perfil.gimnasio_id,
  );
  if ("error" in acceso) return { error: acceso.error };

  const { error } = await supabase.from("alumnos").insert({
    gimnasio_id: perfilData.perfil.gimnasio_id,
    rut: parsedRut.rut,
    dig_ver: parsedRut.dv,
    user_id: acceso.userId,
    ...data,
  });

  if (error) {
    await eliminarAccesoAlumno(acceso.userId);
    if (error.code === "23505") {
      return { error: "Ya existe un alumno con ese RUT en tu gimnasio." };
    }
    return { error: "No se pudo guardar el alumno. Intenta de nuevo." };
  }

  revalidatePath("/protected/alumnos");
  revalidatePath("/protected");
  redirect("/protected/alumnos?creado=1");
}

/** Spec 14: con el alumno ya creado se modifican teléfono, correo, ficha de salud y
 * fecha de inicio (Spec 98); el resto (RUT, nombre, fecha de nacimiento) queda bloqueado
 * y el plan se cambia desde "Membresía". Se arma el update campo a campo para no pisar
 * nada más. */
export async function updateAlumno(
  id: string,
  _prevState: AlumnoFormState,
  formData: FormData,
): Promise<AlumnoFormState> {
  const data = readAlumnoForm(formData);
  if (!data.email || !EMAIL_RE.test(data.email)) {
    return { error: "El correo electrónico es obligatorio y debe ser válido." };
  }
  if (!data.fecha_inicio || !esFechaIso(data.fecha_inicio)) {
    return { error: "La fecha de inicio es obligatoria y debe ser válida." };
  }
  const supabase = await createClient();

  // Spec 89: el email es el usuario del portal; si cambia, se actualiza también el acceso.
  const { data: actual } = await supabase
    .from("alumnos")
    .select("user_id, email")
    .eq("id", id)
    .maybeSingle();
  if (!actual) return { error: "No se encontró al alumno." };
  const emailCambio = (actual.email ?? "").toLowerCase() !== data.email.toLowerCase();
  if (emailCambio && actual.user_id) {
    const r = await cambiarEmailAcceso(actual.user_id, data.email);
    if ("error" in r) return { error: r.error };
  }

  const { error } = await supabase
    .from("alumnos")
    .update({
      email: data.email,
      telefono: data.telefono,
      fecha_inicio: data.fecha_inicio,
      alergias: data.alergias,
      enfermedades: data.enfermedades,
      lesiones: data.lesiones,
      objetivos_salud: data.objetivos_salud,
      sexo: data.sexo,
      direccion: data.direccion,
      comuna: data.comuna,
      contacto_emergencia_nombre: data.contacto_emergencia_nombre,
      contacto_emergencia_telefono: data.contacto_emergencia_telefono,
      observaciones: data.observaciones,
    })
    .eq("id", id);

  if (error) {
    if (emailCambio && actual.user_id && actual.email) {
      await cambiarEmailAcceso(actual.user_id, actual.email);
    }
    return { error: "No se pudo guardar la ficha. Intenta de nuevo." };
  }

  revalidatePath("/protected/alumnos");
  revalidatePath(`/protected/alumnos/${id}`);
  revalidatePath("/protected");
  redirect("/protected/alumnos?actualizado=1");
}

export async function setAlumnoActivo(id: string, activo: boolean) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("alumnos")
    .update({ activo })
    .eq("id", id);

  if (error) {
    throw new Error("No se pudo actualizar el estado del alumno.");
  }
  if (!activo) {
    const perfilData = await getPerfilActual();
    await registrarEvento("alumno_dado_de_baja", {
      gimnasioId: perfilData?.perfil.gimnasio_id ?? null,
      usuarioId: perfilData?.perfil.id ?? null,
      detalle: { alumno: id },
    });
  }

  revalidatePath("/protected/alumnos");
  revalidatePath(`/protected/alumnos/${id}`);
  revalidatePath("/protected");
}

/** Cola de aprobación (Sprint 12, Parte D): alumnos que se autorregistraron y
 * todavía no fueron revisados por el Admin. */
export async function aprobarAlumno(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("alumnos")
    .update({ estado_aprobacion: "aprobado" })
    .eq("id", id);

  if (error) {
    throw new Error("No se pudo aprobar al alumno.");
  }

  revalidatePath("/protected/alumnos/pendientes");
  revalidatePath("/protected/alumnos");
  revalidatePath("/protected");
}

export async function rechazarAlumno(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("alumnos")
    .update({ estado_aprobacion: "rechazado" })
    .eq("id", id);

  if (error) {
    throw new Error("No se pudo rechazar al alumno.");
  }

  revalidatePath("/protected/alumnos/pendientes");
  revalidatePath("/protected/alumnos");
  revalidatePath("/protected");
}

export type MembresiaFormState = {
  error?: string;
};

/** Spec 14: plan y rutina del alumno se cambian solo cuando terminó el ciclo (no hay
 * período pagado en curso); si todavía no tiene plan o rutina, se puede asignar en
 * cualquier momento. La rutina se asigna copiando la del catálogo como snapshot por
 * alumno (RPC transaccional `asignar_rutina_alumno`, Sprint 15). `fecha` es la fecha
 * de asignación de la rutina. Las reglas se validan acá aunque la UI ya bloquee. */
export async function actualizarMembresia(
  alumnoId: string,
  _prevState: MembresiaFormState,
  formData: FormData,
): Promise<MembresiaFormState> {
  const planId = String(formData.get("plan_id") ?? "").trim();
  const rutinaCatalogoId = String(formData.get("plantilla_id") ?? "").trim();
  const fecha = String(formData.get("fecha_asignacion") ?? "").trim() || null;
  const medicionCorporal = formData.get("medicion_corporal_habilitada") === "on";
  const planNutricional = formData.get("plan_nutricional_habilitado") === "on";

  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const gimnasioId = perfilData.perfil.gimnasio_id;
  const hoy = hoyIso();

  const [{ data: alumno }, { data: cobranza }, { data: rutinaActiva }] = await Promise.all([
    supabase.from("alumnos").select("plan_id").eq("id", alumnoId).maybeSingle(),
    supabase
      .from("v_estado_cobranza_alumnos")
      .select("vencimiento_actual")
      .eq("alumno_id", alumnoId)
      .maybeSingle(),
    supabase
      .from("rutinas")
      .select("plantilla_id")
      .eq("alumno_id", alumnoId)
      .eq("activa", true)
      .maybeSingle(),
  ]);
  if (!alumno) return { error: "No se encontró al alumno." };

  // Spec 28: opciones de la membresía. Los datos guardados no se tocan.
  const { error: errorOpciones } = await supabase
    .from("alumnos")
    .update({
      medicion_corporal_habilitada: medicionCorporal,
      plan_nutricional_habilitado: planNutricional,
    })
    .eq("id", alumnoId);
  if (errorOpciones) return { error: "No se pudieron guardar las opciones. Intenta de nuevo." };

  const cicloEnCurso = !!cobranza?.vencimiento_actual && cobranza.vencimiento_actual >= hoy;

  if (planId && planId !== alumno.plan_id) {
    if (cicloEnCurso && alumno.plan_id) {
      return { error: "El plan solo se puede cambiar cuando termina el ciclo en curso." };
    }
    const { data: plan } = await supabase
      .from("planes")
      .select("id, fecha_vigencia_desde, fecha_vigencia_hasta")
      .eq("id", planId)
      .eq("gimnasio_id", gimnasioId)
      .maybeSingle();
    if (!plan || estadoPlan(plan, hoy) === "de_baja") {
      return { error: "El plan seleccionado no está vigente." };
    }
    const { error } = await supabase.from("alumnos").update({ plan_id: planId }).eq("id", alumnoId);
    if (error) return { error: "No se pudo cambiar el plan. Intenta de nuevo." };
  }

  if (rutinaCatalogoId && rutinaCatalogoId !== rutinaActiva?.plantilla_id) {
    if (cicloEnCurso && rutinaActiva) {
      return { error: "La rutina solo se puede cambiar cuando termina el ciclo en curso." };
    }
    const { data: rutinaCatalogo } = await supabase
      .from("rutina_plantillas")
      .select("activa")
      .eq("id", rutinaCatalogoId)
      .eq("gimnasio_id", gimnasioId)
      .maybeSingle();
    if (!rutinaCatalogo || rutinaCatalogo.activa === false) {
      return { error: "La rutina seleccionada no está disponible." };
    }
    const { error } = await supabase.rpc("asignar_rutina_alumno", {
      p_alumno_id: alumnoId,
      p_gimnasio_id: gimnasioId,
      p_plantilla_id: rutinaCatalogoId,
      p_creado_por: perfilData.perfil.id,
      p_fecha_asignacion: fecha,
    });
    if (error) {
      return { error: error.message || "No se pudo asignar la rutina. Intenta de nuevo." };
    }
  }

  revalidatePath(`/protected/alumnos/${alumnoId}`);
  revalidatePath("/protected/alumnos");
  revalidatePath("/protected/nutricion/asignar");
  revalidatePath("/protected");
  revalidatePath("/portal", "layout");
  redirect(`/protected/alumnos/${alumnoId}?vista=membresia&ok=1`);
}

export type AvanceFormState = {
  error?: string;
  /** Spec 93: ya hay un avance en la fecha; se ofrece completarlo. */
  existe?: boolean;
  /** Lo digitado, para no perderlo cuando el formulario se devuelve. */
  valores?: Record<string, string>;
};

const CAMPOS_MEDIDA: (keyof MedidasAvance)[] = [
  "cintura_cm",
  "cadera_cm",
  "pecho_cm",
  "cuello_cm",
  "brazo_izq_cm",
  "brazo_der_cm",
  "muslo_izq_cm",
  "muslo_der_cm",
  "pantorrilla_izq_cm",
  "pantorrilla_der_cm",
];

function readMedidas(formData: FormData): MedidasAvance {
  const medidas: MedidasAvance = {};
  for (const campo of CAMPOS_MEDIDA) {
    const raw = String(formData.get(campo) ?? "").trim();
    if (!raw) continue;
    const valor = Number(raw);
    if (Number.isFinite(valor) && valor > 0) medidas[campo] = valor;
  }
  return medidas;
}

/** Movido tal cual desde `app/protected/avances/actions.ts` (Sprint 14, Parte C):
 * "Avances" deja de existir como pantalla propia, el registro se hace desde la
 * ficha del alumno. */
export async function createAvance(
  alumnoId: string,
  _prevState: AvanceFormState,
  formData: FormData,
): Promise<AvanceFormState> {
  const trim = (key: string) => String(formData.get(key) ?? "").trim();
  const valores = Object.fromEntries(
    [...formData.entries()].map(([clave, valor]) => [clave, String(valor)]),
  );
  const fallo = (error: string) => ({ error, valores });

  const fecha = trim("fecha");
  if (!fecha) {
    return fallo("Selecciona una fecha.");
  }

  const pesoInput = trim("peso_kg");
  let pesoKg: number | null = null;
  if (pesoInput) {
    pesoKg = leerNumero(pesoInput, "decimal");
    if (pesoKg === null || pesoKg <= 0) {
      return fallo("Ingresa un peso válido.");
    }
  }

  const medidas = readMedidas(formData);
  const lectura = leerTanita(formData);
  if ("error" in lectura) return fallo(lectura.error);
  const { tanita } = lectura;
  const hayTanita = Object.keys(tanita).length > 0;
  const notas = trim("notas") || null;

  if (pesoKg === null && Object.keys(medidas).length === 0 && !hayTanita && !notas) {
    return fallo("Registra al menos el peso, una medida, un dato TANITA o una nota.");
  }

  const perfilData = await getPerfilActual();
  if (!perfilData) redirect("/auth/login");

  const supabase = await createClient();
  const modo = trim("modo");
  let previo: Avance | null = null;

  if (modo !== "nuevo") {
    const { data, error } = await supabase
      .from("avances")
      .select("*")
      .eq("alumno_id", alumnoId)
      .eq("gimnasio_id", perfilData.perfil.gimnasio_id)
      .eq("fecha", fecha)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) return fallo("No se pudo registrar el avance. Intenta de nuevo.");
    previo = (data?.[0] as Avance | undefined) ?? null;
    if (previo && modo !== "completar") {
      return { existe: true, valores };
    }
  }

  // Al completar, lo digitado reemplaza solo su propio campo; el resto se conserva.
  // `tanita` se envía solo si hay datos, para no exigir la migración 0052 al resto.
  const { error } = previo
    ? await supabase
        .from("avances")
        .update({
          peso_kg: pesoKg ?? previo.peso_kg,
          medidas: { ...previo.medidas, ...medidas },
          ...(hayTanita && { tanita: { ...previo.tanita, ...tanita } }),
          notas: [previo.notas, notas].filter(Boolean).join("\n") || null,
        })
        .eq("id", previo.id)
        .select("id")
        .single()
    : await supabase.from("avances").insert({
        gimnasio_id: perfilData.perfil.gimnasio_id,
        alumno_id: alumnoId,
        registrado_por: perfilData.perfil.id,
        fecha,
        peso_kg: pesoKg,
        medidas,
        ...(hayTanita && { tanita }),
        notas,
      });

  if (error) {
    return fallo("No se pudo registrar el avance. Intenta de nuevo.");
  }

  revalidatePath(`/protected/alumnos/${alumnoId}`);
  revalidatePath("/portal", "layout");
  const destino =
    trim("origen") === "biompedancia"
      ? "vista=evaluacion&tab=biompedancia"
      : "vista=progreso&tab=medidas";
  redirect(`/protected/alumnos/${alumnoId}?${destino}&avance=1`);
}

/** Spec 91: el dueño/a resetea la clave de un alumno de su gimnasio. */
export async function resetearClaveAlumno(alumnoId: string): Promise<ResetClaveState> {
  const perfilData = await getPerfilActual();
  if (!perfilData || perfilData.perfil.rol !== "dueño") {
    return { error: "No tienes permiso para resetear claves." };
  }
  const { id: duenoId, gimnasio_id: gimnasioId } = perfilData.perfil;

  const supabase = await createClient();
  const { data: alumno } = await supabase
    .from("alumnos")
    .select("user_id, email, rut")
    .eq("id", alumnoId)
    .eq("gimnasio_id", gimnasioId)
    .maybeSingle();
  if (!alumno) return { error: "No se encontró al alumno." };
  if (!alumno.user_id) return { error: "El alumno no tiene acceso al portal." };

  // La ficha no basta: una mal vinculada permitiría tomar la cuenta de otra persona.
  const admin = createAdminClient();
  const [cuenta, perfil, superadmin] = await Promise.all([
    admin.auth.admin.getUserById(alumno.user_id),
    admin.from("perfiles").select("id").eq("id", alumno.user_id).maybeSingle(),
    admin.from("superadmins").select("id").eq("id", alumno.user_id).maybeSingle(),
  ]);
  const user = cuenta.data.user;
  const gimnasioCuenta = user?.app_metadata?.gimnasio_id;
  if (
    !user ||
    perfil.error ||
    perfil.data ||
    superadmin.error ||
    superadmin.data ||
    !alumno.email ||
    user.email?.toLowerCase() !== alumno.email.toLowerCase() ||
    (gimnasioCuenta && gimnasioCuenta !== gimnasioId)
  ) {
    return { error: "La cuenta vinculada no corresponde a este alumno. Contacta a soporte." };
  }

  const resultado = await resetearClave(user.id, alumno.rut);
  if (resultado.ok) {
    await registrarEvento("clave_reseteada", {
      gimnasioId,
      usuarioId: duenoId,
      detalle: { alumno: alumnoId },
    });
  }
  return resultado;
}
