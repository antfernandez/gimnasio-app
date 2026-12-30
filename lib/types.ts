// Tipos manuales alineados con `supabase/migrations/0001_modelo_negocio.sql`.
// Ver diseño completo en `.claude/diagramas y modelos/modelo-datos-negocio.md`.

export type PlanGimnasio = "prueba" | "inicial" | "crecimiento";
export type EstadoGimnasio = "activo" | "cancelado";
export type RolPerfil = "dueño" | "entrenador";

export interface Gimnasio {
  id: string;
  nombre: string;
  slug: string | null;
  plan: PlanGimnasio;
  estado: EstadoGimnasio;
  fecha_inicio_plan: string;
  /** Sprint 9: opción configurable, no obligatoria (Valinor prefiere transferencia
   * por la comisión que cobra Mercado Pago). El cobro real llega en el Sprint 13. */
  mercado_pago_habilitado: boolean;
  plan_sistema_id: string | null;
  suscripcion_hasta: string | null;
  created_at: string;
}

export interface Perfil {
  id: string;
  gimnasio_id: string;
  nombre_completo: string;
  rol: RolPerfil;
  /** Spec 91: solo dueños; nulo hasta que el superadmin lo ingresa. */
  rut?: number | null;
  dig_ver?: string | null;
  created_at: string;
}

/** Fila en `superadmins` (Sprint 12) — sin `gimnasio_id`: no pertenece a ningún
 * tenant, ver rationale en `supabase/migrations/0008_roles_superadmin_aprobacion.sql`. */
export interface Superadmin {
  id: string;
  created_at: string;
}

export type EstadoAprobacionAlumno = "pendiente" | "aprobado" | "rechazado";

export interface Alumno {
  id: string;
  gimnasio_id: string;
  user_id: string | null;
  rut: number;
  dig_ver: string;
  nombres: string;
  apellidos: string;
  email: string | null;
  telefono: string | null;
  /** Sprint 13: FK a `planes` — reemplaza el texto libre `plan_contratado`. */
  plan_id: string | null;
  fecha_inicio: string;
  fecha_nacimiento: string | null;
  activo: boolean;
  puede_registrar_avances: boolean;
  /** Sprint 13: permiso independiente de `puede_registrar_avances` — habilita el
   * registro propio de sesiones de la bitácora de rutina. */
  puede_registrar_bitacora: boolean;
  /** Spec 28: opciones de la membresía. Sin ellas se oculta Medición corporal / Nutrición. */
  medicion_corporal_habilitada: boolean;
  plan_nutricional_habilitado: boolean;
  /** Aprobación manual del Admin (Sprint 12) — 'aprobado' por defecto para altas
   * hechas por el dueño; 'pendiente' solo en el autorregistro del propio alumno. */
  estado_aprobacion: EstadoAprobacionAlumno;
  /** Ficha de salud (Sprint 9) — todas opcionales, `null` cuando aún no se cargan. */
  alergias: string | null;
  enfermedades: string | null;
  lesiones: string | null;
  objetivos_salud: string | null;
  /** Spec 34: datos de contacto y notas (carga masiva y ficha). */
  sexo: SexoAlumno | null;
  direccion: string | null;
  comuna: string | null;
  contacto_emergencia_nombre: string | null;
  contacto_emergencia_telefono: string | null;
  observaciones: string | null;
  created_at: string;
  updated_at: string;
}

export type SexoAlumno = "femenino" | "masculino" | "otro" | "no_indica";

/** Sprint 13: catálogo de planes por gimnasio (Básico/Intermedio/Avanzado), separado
 * de la Rutina — define cuántos días a la semana entrena el alumno, no el contenido
 * de entrenamiento. */
export type NivelPlan = "basico" | "intermedio" | "avanzado";

export interface Plan {
  id: string;
  gimnasio_id: string;
  nombre: string;
  nivel: NivelPlan;
  precio: number | null;
  dias_por_semana: number;
  fecha_vigencia_desde: string;
  fecha_vigencia_hasta: string | null;
  creado_por: string | null;
  modificado_por: string | null;
  created_at: string;
  updated_at: string;
}

/** Resultado de la RPC `listar_planes_publico`: solo columnas no sensibles, para el
 * selector del registro de alumno. */
export interface PlanPublico {
  id: string;
  nombre: string;
  nivel: NivelPlan;
  precio: number | null;
  dias_por_semana: number;
}

/** Resultado de la función `buscar_gimnasios` (RPC): solo columnas no
 * sensibles, para el selector público del registro de alumno. */
export interface GimnasioPublico {
  id: string;
  nombre: string;
  slug: string | null;
}

export type MetodoPago = "efectivo" | "transferencia" | "tarjeta" | "otro";

export interface Pago {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  monto: number;
  fecha_pago: string;
  metodo: MetodoPago;
  periodo_desde: string;
  periodo_hasta: string;
  /** Sprint 14: snapshot del plan elegido en ese pago — `null` para pagos que no
   * generan paquete (ej. un ajuste). */
  plan_id: string | null;
  created_at: string;
}

export type EstadoPago = "al_dia" | "por_vencer" | "atrasado" | "sin_pagos";

export interface EstadoPagoAlumno {
  alumno_id: string;
  gimnasio_id: string;
  nombres: string;
  apellidos: string;
  activo: boolean;
  vencimiento_actual: string | null;
  estado_pago: EstadoPago;
}

/** Fila de la vista `v_estado_cobranza_alumnos` (Spec 01, R1) — único estado de
 * pago que consume el panel del dueño. `vencimiento_actual` es el más tardío entre
 * el último pago y el último paquete. */
export interface EstadoCobranzaAlumno extends EstadoPagoAlumno {
  telefono: string | null;
  plan_id: string | null;
  plan_nombre: string | null;
  plan_precio: number | null;
  dias_atraso: number;
  /** Método del último pago; null si el alumno no tiene pagos. */
  ultimo_metodo: MetodoPago | null;
}

export interface Paquete {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  pago_id: string | null;
  clases_incluidas: number;
  clases_consumidas: number;
  fecha_inicio: string;
  /** Generada en la base: `fecha_inicio` + 1 mes corrido (no ciclo calendario). */
  fecha_vencimiento: string;
  created_at: string;
  updated_at: string;
}

export type EstadoPaquete = "vigente" | "por_vencer" | "atrasado" | "sin_paquete";

/** Fila de la vista `v_estado_paquetes_alumnos` — equivalente para paquetes a
 * `EstadoPagoAlumno`. Los campos de paquete son `null` cuando `estado_paquete` es
 * `atrasado` (el paquete ya venció) o `sin_paquete` (nunca tuvo uno). */
export interface EstadoPaqueteAlumno {
  alumno_id: string;
  gimnasio_id: string;
  nombres: string;
  apellidos: string;
  activo: boolean;
  paquete_id: string | null;
  clases_incluidas: number | null;
  clases_consumidas: number | null;
  clases_restantes: number | null;
  fecha_inicio: string | null;
  vencimiento_actual: string | null;
  estado_paquete: EstadoPaquete;
}

export type ClasificacionAlumno = "activo" | "inactivo" | "de_prueba";

/** Fila de la vista `v_clasificacion_alumnos`. */
export interface ClasificacionAlumnoRow {
  alumno_id: string;
  gimnasio_id: string;
  nombres: string;
  apellidos: string;
  activo: boolean;
  clasificacion: ClasificacionAlumno;
  ficha_salud_pendiente: boolean;
}

/** Catálogo de ejercicios (migración 0016) — por gimnasio, gestionado por el dueño. */
export interface ZonaCuerpo {
  id: string;
  gimnasio_id: string;
  nombre: string;
  orden: number;
  /** "Cardio" y "Personalizados": no se pueden eliminar ni renombrar. */
  es_sistema: boolean;
  created_at: string;
  updated_at: string;
}

export interface Ejercicio {
  id: string;
  gimnasio_id: string;
  zona_id: string;
  nombre: string;
  subgrupo: string | null;
  equipo: string | null;
  musculo_principal: string | null;
  musculos_secundarios: string | null;
  posicion_inicial: string | null;
  ejecucion: string | null;
  notas: string | null;
  url_referencia: string | null;
  origen: "seed" | "manual";
  activo: boolean;
  creado_por: string | null;
  modificado_por: string | null;
  created_at: string;
  updated_at: string;
}

export interface EjercicioRutina {
  /** Nombre del ejercicio como snapshot (se toma del catálogo al guardar). */
  ejercicio: string;
  /** Catálogo de ejercicios: referencia al ejercicio elegido. Ausente en filas
   * heredadas con nombre libre ("Fuera del catálogo"). */
  ejercicio_id?: string;
  series: number;
  reps: number;
  /** Sprint 15: peso sugerido/planificado, texto libre corto (ej. "40 kg",
   * "corporal", "barra vacía") — no numérico estricto. Opcional. */
  peso?: string;
  notas: string;
}

/** Sprint 14: catálogo de plantillas de rutina por gimnasio, reutilizable entre
 * alumnos — separado de `Rutina`, que sigue siendo el registro de asignación
 * (snapshot copiado de una plantilla a un alumno en una fecha). */
export type CategoriaRutinaPlantilla = "musculacion" | "cardio" | "general";

export interface RutinaPlantilla {
  id: string;
  gimnasio_id: string;
  nombre: string;
  categoria: CategoriaRutinaPlantilla;
  objetivo: string | null;
  contenido: EjercicioRutina[];
  /** Spec 15: false = rutina dada de baja (migración 0019). Ausente antes de aplicarla. */
  activa?: boolean;
  creado_por: string | null;
  modificado_por: string | null;
  created_at: string;
  updated_at: string;
}

export interface Rutina {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  creado_por: string | null;
  nombre: string;
  objetivo: string | null;
  contenido: EjercicioRutina[];
  fecha_asignacion: string;
  activa: boolean;
  /** Sprint 14: trazabilidad de qué plantilla originó esta asignación — `null`
   * para rutinas creadas antes de este sprint o sin plantilla de origen. */
  plantilla_id: string | null;
  created_at: string;
}

/** Spec 90: rutina y ejercicios de un día de entrenamiento (Día 1..N) del alumno. */
export interface RutinaDia {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  numero_dia: number;
  plantilla_id: string | null;
  nombre: string;
  contenido: EjercicioRutina[];
  created_at: string;
  updated_at: string;
}

/** Spec 90: asistencia de un alumno a una fecha de clase. */
export interface AsistenciaDia {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  fecha: string;
  numero_dia: number | null;
  origen: "bitacora" | "manual";
  registrado_por: string | null;
  created_at: string;
}

export interface MedidasAvance {
  /** Spec 34: estatura inicial de la carga masiva. */
  estatura_cm?: number;
  cintura_cm?: number;
  cadera_cm?: number;
  pecho_cm?: number;
  cuello_cm?: number;
  brazo_izq_cm?: number;
  brazo_der_cm?: number;
  muslo_izq_cm?: number;
  muslo_der_cm?: number;
  pantorrilla_izq_cm?: number;
  pantorrilla_der_cm?: number;
  /** Registros anteriores a la separación izquierda/derecha; no se migran. */
  brazo_cm?: number;
  muslos_cm?: number;
  pantorrillas_cm?: number;
}

/** Spec 93: lecturas de la báscula TANITA. */
export interface TanitaAvance {
  modelo?: string;
  hora?: string;
  grasa_pct?: number;
  agua_pct?: number;
  masa_muscular_kg?: number;
  valoracion_fisica?: number;
  masa_osea_kg?: number;
  dci_bmr_kcal?: number;
  edad_metabolica?: number;
  grasa_visceral?: number;
}

export interface Avance {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  registrado_por: string | null;
  fecha: string;
  peso_kg: number | null;
  medidas: MedidasAvance;
  /** Spec 93; ausente mientras no se aplique la migración 0052. */
  tanita?: TanitaAvance;
  notas: string | null;
  created_at: string;
}

/** Sprint 13: bitácora de rutina — una fila por ejercicio y sesión. `*_planificadas`
 * es un snapshot de la rutina al momento del registro (no se reescribe si luego se
 * edita la rutina); `*_realizadas`/`peso_kg` es lo que efectivamente se hizo. */
export interface RegistroRutina {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  rutina_id: string;
  ejercicio_index: number;
  ejercicio: string;
  series_planificadas: number | null;
  reps_planificadas: number | null;
  series_realizadas: number | null;
  reps_realizadas: number | null;
  peso_kg: number | null;
  /** Spec 86: detalle por serie (hasta 3); nulo en registros anteriores. */
  detalle_series: { serie: number; reps: number; peso: number }[] | null;
  /** Sprint 15: snapshot del peso planificado (campo `peso` de la plantilla) al
   * momento de registrar la sesión — mismo criterio que `*_planificadas`. */
  peso_planificado: string | null;
  /** Spec 90: día de entrenamiento (Día 1..N); nulo en registros anteriores. */
  numero_dia: number | null;
  fecha: string;
  registrado_por: string | null;
  origen: OrigenCambio;
  notas: string | null;
  created_at: string;
}

/** 0 = domingo … 6 = sábado — igual a `extract(dow)` en Postgres y a
 * `Date#getUTCDay()` en JS (ver `lib/turnos.ts`). */
export type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface HorarioDisponible {
  id: string;
  gimnasio_id: string;
  dia_semana: DiaSemana;
  hora_inicio: string; // "HH:MM:SS"
  duracion_min: number;
  cupos: number;
  activo: boolean;
  created_at: string;
}

/** Spec 92: día completo cerrado por el dueño. */
export interface DiaBloqueado {
  id: string;
  gimnasio_id: string;
  fecha: string; // "YYYY-MM-DD"
  motivo: string | null;
  created_at: string;
}

export type EstadoReserva = "reservada" | "realizada" | "cancelada";
export type OrigenCambio = "dueño" | "alumno";
/** Sprint 19, Parte 1: asistencia real del alumno al bloque, independiente de
 * `estado` — ver migración `0014_asistencia_reservas.sql`. `null` mientras nadie la
 * registra todavía. */
export type Asistencia = "presente" | "ausente" | "justificado";

export interface Reserva {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  fecha: string; // "YYYY-MM-DD"
  hora_inicio: string; // "HH:MM:SS"
  duracion_min: number;
  estado: EstadoReserva;
  asistencia: Asistencia | null;
  creado_por: OrigenCambio;
  cancelado_por: OrigenCambio | null;
  cancelado_dentro_ventana: boolean | null;
  atendido_por_dueno: boolean;
  /** Spec 16: reserva registrada por encima del cupo del bloque (migración 0018). */
  sobrecupo?: boolean;
  reserva_previa_id: string | null;
  notas: string | null;
  created_at: string;
  updated_at: string;
}

/** Reserva con el nombre del alumno ya unido (join solo disponible para el dueño). */
export interface ReservaConAlumno extends Reserva {
  alumno: Pick<Alumno, "nombres" | "apellidos"> | null;
}

/** Fila devuelta por la RPC `turnos_disponibilidad`: ocupación agregada por turno,
 * sin identidad de alumnos (lo que puede ver el rol Alumno de los demás). */
export interface DisponibilidadTurno {
  fecha: string;
  hora_inicio: string;
  duracion_min: number;
  cupos: number;
  cupos_ocupados: number;
}

export type MetodoSolicitud = "mercado_pago" | "transferencia" | "manual";
export type EstadoSolicitud = "pendiente" | "confirmado" | "rechazado";

export interface SolicitudPago {
  id: string;
  gimnasio_id: string;
  flujo: "alumno" | "suscripcion";
  alumno_id: string | null;
  plan_id: string | null;
  plan_sistema_id: string | null;
  meses: number;
  monto: number;
  /** Recargo por comisión de Mercado Pago (spec 84); `monto` es solo el precio del plan. */
  recargo: number;
  metodo: MetodoSolicitud;
  estado: EstadoSolicitud;
  comprobante_path: string | null;
  fecha_transferencia: string | null;
  nota: string | null;
  motivo_rechazo: string | null;
  created_at: string;
}

export type EstadoCambioPlan = "pendiente" | "aprobada" | "rechazada" | "cancelada" | "aplicada";

export interface SolicitudCambioPlan {
  id: string;
  gimnasio_id: string;
  alumno_id: string;
  plan_actual_id: string | null;
  plan_nuevo_id: string;
  nota: string | null;
  estado: EstadoCambioPlan;
  aplica_desde: string | null;
  resuelta_at: string | null;
  aplicada_at: string | null;
  created_at: string;
}

export interface CuentaTransferencia {
  id: string;
  gimnasio_id: string | null;
  banco: string;
  tipo_cuenta: string;
  numero_cuenta: string;
  titular: string;
  rut_titular: string;
  email_contacto: string | null;
}
