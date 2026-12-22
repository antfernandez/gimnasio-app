# Spec 90: rutina y ejercicios por día de entrenamiento, detección de día en bitácora y asistencia

Estado: implementado (pendiente de aplicar la migración `0049` en Supabase).

## 1. Contexto actual

- `rutinas` guarda una rutina activa por alumno, con `contenido` jsonb (lista de ejercicios), `plantilla_id` y `activa`.
- `planes.dias_por_semana` define cuántos días entrena el alumno según lo contratado.
- `registros_rutina` guarda un registro por alumno + rutina + fecha + ejercicio (con `detalle_series`, Spec 86).
- La asistencia hoy existe solo en `reservas.asistencia` (presente, ausente, justificado), dentro de Turnos.
- El alumno puede registrar solo "hoy" si tiene `puede_registrar_bitacora` (política RLS).

## 2. Decisiones acordadas

| Tema | Decisión |
|---|---|
| Modelo | Cada día de entrenamiento tiene su propia rutina (de plantilla) y/o ejercicios sueltos. La misma rutina o ejercicio puede repetirse en varios días. |
| Identificación de días | Día 1..N, donde N = `dias_por_semana` del plan contratado. No se fija día de la semana. |
| Detección en bitácora | Al elegir fecha, se propone el primer día de esa semana que aún no tiene registro. Siempre se puede corregir a mano. |
| Asistencia | Guardar la bitácora de una fecha marca asistencia "presente" ese día. Hay un botón manual para marcar asistencia sin ejercicios. Convive con la asistencia de reservas de Turnos. |

Supuestos tomados sin confirmar (se pueden cambiar):
- Migración: la rutina activa actual de cada alumno pasa a ser su **Día 1**. Los registros históricos no se tocan. Los demás días se arman a mano.


## 3. Módulo Alumnos, pestaña Membresía

### 3.1 Requisitos
1. La membresía muestra tantos bloques "Día 1 … Día N" como `dias_por_semana` del plan del alumno.
2. En cada día se puede:
   - asignar una rutina de plantilla (o ninguna),
   - agregar, quitar y editar ejercicios sueltos del catálogo (series, reps, peso, igual que hoy),
   - copiar el contenido de otro día (para repetir rutina o ejercicios en más de un día).
3. Una rutina o ejercicio puede estar en varios días a la vez. Cada día es independiente: editar el Día 2 no cambia el Día 1.
4. Los días se ajustan al plan:
   - Si el plan sube de N a M días, aparecen los días nuevos vacíos.
   - Si baja, los días sobrantes dejan de mostrarse (no se borran). Si el plan vuelve a subir se recuperan.
   - Un alumno sin plan asignado no puede configurar días (mensaje indicándolo).
5. Un día sin rutina ni ejercicios se muestra como "Sin rutina asignada".

### 3.2 Modelo de datos (migración `0049`)
- Nueva tabla `rutina_dias`:
  - `id`, `gimnasio_id`, `alumno_id`, `numero_dia smallint >= 1`,
  - `plantilla_id` (nullable, referencia `rutina_plantillas`),
  - `nombre text`, `contenido jsonb` (lista de ejercicios, mismo formato que `rutinas.contenido`),
  - `created_at`, `updated_at`,
  - única por (`alumno_id`, `numero_dia`).
  - No hay columna de archivo: los días mayores al `dias_por_semana` actual simplemente no se muestran y se recuperan si el plan vuelve a subir.
- RLS: igual que `rutinas` (acceso por gimnasio, el alumno solo lee lo suyo).
- Migración de datos: por cada alumno con rutina activa se crea `rutina_dias` con `numero_dia = 1` copiando `plantilla_id`, `nombre` y `contenido`. `rutinas` se mantiene sin cambios para no romper el historial de `registros_rutina.rutina_id`.
- `registros_rutina` recibe `numero_dia smallint` (nullable, histórico queda nulo) y `rutina_dia_id uuid` (nullable).

## 4. Módulo Bitácora

### 4.1 Requisitos
1. Para registrar ejercicios, la dueña (o el alumno habilitado) **primero selecciona la fecha de la clase**.
2. El sistema detecta el número de día:
   - Calcula la semana (lunes a viernes; sábado y domingo van con la semana del lunes anterior) de la fecha elegida.
   - Toma los días Día 1..N del alumno y propone el menor que **no tenga registro** en esa semana.
   - Si ya hay registros de esa fecha, propone el día con el que se registró.
   - Si todos los días de la semana ya tienen registro, propone el último y lo indica.
3. El día detectado se muestra con un selector. Si el sistema se equivoca, se puede elegir otro día (Día 1..N). Al cambiarlo se cargan los ejercicios de ese día.
4. El registro queda guardado con la **fecha de la clase** elegida (`registros_rutina.fecha`) y el `numero_dia`.
5. Se mantienen las reglas actuales:
   - no se aceptan fechas futuras,
   - el alumno solo puede registrar el día actual (política RLS existente),
   - la validación de series (Spec 86) y el límite de sesiones por semana.
6. El historial (portal y panel) muestra "Día N" junto a la fecha. Los registros antiguos sin día no muestran etiqueta.

### 4.2 Cambios en `guardarRegistroEjercicio`
- Recibe `numeroDia` y lee los ejercicios de `rutina_dias` en lugar de `rutinas`.
- La clave de unicidad pasa a ser alumno + fecha + `numero_dia` + ejercicio.
- Si el alumno no tiene `rutina_dias` configurados, usa la rutina activa actual como respaldo (Día 1).

## 5. Asistencia

### 5.1 Requisitos
1. Nueva tabla `asistencias` (`id`, `gimnasio_id`, `alumno_id`, `fecha`, `numero_dia` nullable, `origen` = `bitacora` o `manual`, `registrado_por`, `created_at`), única por (`alumno_id`, `fecha`).
2. Al guardar el primer ejercicio de una fecha en la bitácora, se crea la asistencia "presente" de ese día (origen `bitacora`) si no existe.
3. Botón "Marcar asistencia" en Bitácora para registrar asistencia sin ejercicios (origen `manual`).
4. La asistencia se puede eliminar por la dueña si se marcó por error (solo si no hay ejercicios registrados esa fecha).
5. Se muestra el historial de asistencias con fecha en la ficha del alumno y en Bitácora.
6. Convivencia con Turnos: `reservas.asistencia` y el consumo de paquetes **no cambian**. La tabla `asistencias` solo registra qué días fue a entrenar. No descuenta clases del paquete.
7. RLS: la dueña gestiona por gimnasio. El alumno lee las suyas y, si está habilitado, inserta la de hoy.

## 6. Fuera de alcance
- Fijar día de la semana a cada día de rutina.
- Cambiar la lógica de paquetes, reservas o cobranza.
- Reportes de asistencia (porcentaje, ausentismo). Se pueden hacer en otra spec.

## 7. Plan de implementación
1. Migración `0049`: `rutina_dias`, columnas nuevas en `registros_rutina`, `asistencias`, RLS y migración de datos.
2. `lib/types.ts` y `lib/rutina-dias.ts` (lectura de días por alumno, detección de día).
3. Membresía: editor por día (rutina, ejercicios, copiar de otro día) y manejo de cambio de plan.
4. Bitácora (panel y portal): selector de fecha, detección, selector de día, guardado con día.
5. Asistencia: creación automática, botón manual, historial.
6. Verificación: pruebas manuales con alumno de plan de 2 y 3 días, cambio de plan, fecha pasada, corrección manual del día, alumno con RLS. Actualizar `scripts/seguridad` para las tablas nuevas.

## 8. Criterios de aceptación
- Un alumno con plan de 3 días/semana ve exactamente Día 1, 2 y 3 en Membresía.
- Se puede asignar la misma rutina a dos días y editar uno sin afectar el otro.
- En Bitácora, elegir una fecha propone el día correcto. Cambiarlo manualmente carga los ejercicios del día elegido.
- El registro queda con la fecha de clase elegida y el número de día.
- Cada fecha registrada genera una asistencia "presente". Se puede marcar asistencia sin ejercicios.
- Los registros y rutinas anteriores siguen visibles sin errores.
