# Spec 92: bloqueo de días del calendario por el dueño

Estado: implementado en el código (pendiente aplicar la migración `0051`, correr `npm run test:isolation` y probar en el navegador).

## 1. Contexto actual

- No se puede cerrar una fecha específica. Solo existe `horarios_disponibles`, una plantilla semanal: desactivar un horario lo cierra en todas las semanas.
- Las reservas nuevas y las reprogramaciones pasan por un `insert` en `reservas`, validado por `reservas_check_cupo` (`0006`, redefinida en `0018`).
- Cuando cancela el dueño, la reserva queda `cancelada` sin importar la regla de las 24 h (`reservas_before_update`, redefinida en `0020`). No consume clase de paquete ni cuenta para el límite semanal.
- El calendario (`components/turnos/calendario-turnos.tsx`) lo comparten el panel y el portal del alumno.

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Qué se bloquea | Días completos, uno o un rango. No horas sueltas. |
| Quién bloquea | Cualquier perfil del panel del gimnasio (`dueño` o `entrenador`), igual que los horarios. |
| Reservas existentes | Se avisa cuántas hay y, al confirmar, se cancelan sin penalidad ni descuento de clases. |
| Sobrecupo | No permite reservar en un día bloqueado. |
| Desbloquear | Reabre el día. Las reservas canceladas no se restauran. |

## 3. Requisitos

### 3.1 Panel del dueño
1. En Turnos → Horario hay un recuadro "Días bloqueados": fecha desde, fecha hasta (opcional) y motivo (opcional, máximo 120 caracteres).
2. Solo se aceptan fechas de hoy en adelante (`America/Santiago`) y rangos de hasta 60 días.
3. Antes de bloquear, si hay reservas que se van a cancelar, se muestra cuántas son y los alumnos afectados con fecha y hora. El dueño confirma o desiste.
4. Se listan los bloqueos vigentes y futuros, cada uno con "Desbloquear".

### 3.2 Calendario (panel y portal)
1. Un día bloqueado se muestra como "Cerrado" en las vistas Mes, Semana y Día, con el motivo en la vista Día.
2. No se puede reservar ni reprogramar hacia ese día. Las reservas `realizada` que ya existan se siguen viendo.
3. El motivo lo ven los alumnos; el formulario lo advierte.

### 3.3 Alumno con reserva cancelada
1. En el portal, el día aparece como "Cerrado" con el motivo, así entiende por qué ya no tiene la reserva.
2. No se envía correo ni WhatsApp.

### 3.4 Dashboard
Los días bloqueados no suman cupos en "Clases de hoy" ni en la ocupación semanal o por bloque horario.

## 4. Modelo de datos (migración `0051`)

1. Tabla `dias_bloqueados`: `id`, `gimnasio_id` (FK con `on delete cascade`), `fecha date`, `motivo text`, `created_at`. Única por `(gimnasio_id, fecha)`. Un rango se guarda como una fila por día.
2. RLS: los perfiles del gimnasio leen, insertan, actualizan y eliminan; los alumnos del gimnasio solo leen.
3. RPC `bloquear_dias(p_desde, p_hasta, p_motivo)`, `security invoker`, en una sola transacción:
   - toma el gimnasio desde `perfiles` con `auth.uid()`, no desde un parámetro,
   - valida las fechas (§3.1),
   - inserta los días (si uno ya está bloqueado, actualiza el motivo),
   - cancela las reservas del rango con `estado = 'reservada'`, `asistencia` nula y cuyo inicio es posterior a `now()`,
   - devuelve cuántas canceló.
4. `reservas_check_cupo` rechaza el `insert` si la fecha está bloqueada, **antes** de evaluar cupos y sobrecupo. El error es `dia_bloqueado`, sin las palabras "cupos" ni "clases", que las acciones actuales usan para elegir el mensaje.
5. `reservas_check_cupo` y `bloquear_dias` toman `pg_advisory_xact_lock` por gimnasio y fecha, para que no entre una reserva mientras se bloquea el día.
6. `turnos_disponibilidad` omite las fechas bloqueadas.

## 5. Seguridad

1. El bloqueo se valida en la base de datos; ocultar botones es solo apoyo visual.
2. Las acciones del servidor verifican el perfil en cada llamada.
3. Un alumno no puede crear, editar ni borrar bloqueos, ni ejecutar `bloquear_dias` con efecto.
4. Un gimnasio no puede ver ni tocar los bloqueos de otro.

## 6. Fuera de alcance

- Bloquear horas sueltas de un día.
- Feriados automáticos o bloqueos que se repiten cada año.
- Notificar a los alumnos por correo o WhatsApp.
- Extender la vigencia de paquetes o mensualidades por los días cerrados.
- Restaurar reservas al desbloquear.

## 7. Plan de implementación

1. Migración `0051` (tabla, RLS, RPC y cambios a las dos funciones) y tipo `DiaBloqueado` en `lib/types.ts`.
2. Acciones en `app/protected/turnos/actions.ts`: consultar afectados, bloquear y desbloquear.
3. Recuadro "Días bloqueados" en `app/protected/turnos/horario/page.tsx`.
4. Estado "Cerrado" en `calendario-turnos.tsx` y carga de bloqueos en `app/protected/turnos/page.tsx` y `app/portal/turnos/page.tsx`.
5. Mensaje para `dia_bloqueado` en las acciones de reservar y reprogramar de ambos lados.
6. Exclusión de días bloqueados en `app/protected/page.tsx`.
7. Pruebas de acceso en `scripts/seguridad`.

## 8. Criterios de aceptación

- El dueño bloquea un día sin reservas y el alumno lo ve "Cerrado" y no puede reservar.
- Al bloquear un día con 3 reservas futuras, se avisa el número; al confirmar quedan `cancelada`, sin descontar clases del paquete ni contar para el límite semanal, aunque falten menos de 24 h.
- Si el dueño desiste en la confirmación, no cambia nada.
- Ni el dueño (tampoco con sobrecupo) ni el alumno pueden reservar o reprogramar hacia un día bloqueado, aunque manipulen la petición.
- Si una reprogramación falla por día bloqueado, la reserva original sigue vigente.
- Bloquear un lunes no afecta a los demás lunes.
- Al desbloquear, el día vuelve a mostrar sus horarios.
- Un alumno o el dueño de otro gimnasio no pueden crear ni borrar el bloqueo.
