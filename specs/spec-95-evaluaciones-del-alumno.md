# Spec 95: evaluaciones en la ficha del alumno

Estado: implementado y probado en la base de prueba (pendiente aplicar `0052` y `0053` en producción y publicar).
Origen: estructura y preguntas de la ficha en papel del estudio (`.claude/docs generales/`). No se copia ningún dato ni respuesta.
Alcance: panel del gimnasio, ficha del alumno.

## 1. Contexto actual

- La ficha tiene las pestañas Datos Personales, Membresía y Progreso.
- `alumnos` ya guarda RUT, fecha de nacimiento, sexo, alergias, enfermedades, lesiones y objetivos.
- La biompedancia ya se registra como TANITA (spec 93, `avances.tanita`) y se ve en Progreso → Medidas corporales.
- No hay dónde guardar la evaluación de salud, la cardiovascular ni la priorización.

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Ubicación | Pestaña nueva **Evaluación**, con subpestañas Salud, Cardiovascular, Biompedancia y Priorización. |
| Historial | Cada evaluación tiene fecha; se pueden guardar varias y ver las anteriores. |
| Biompedancia | Se reutiliza TANITA. No se duplican datos ni se crean campos nuevos. |
| Estilo de vida | Va dentro de Salud, como bloque aparte. |
| Campos obligatorios | Solo la fecha. |
| Quién accede | Los perfiles del gimnasio que hoy ven la ficha. El alumno no las ve. |

## 3. Salud

### 3.1 Evaluación de salud (Sí / No / sin responder)

1. ¿Le ha dicho su médico alguna vez que padece de una enfermedad cardíaca y que sólo debe hacer aquella actividad física que le recomiende su médico?
2. ¿Tiene dolor en el pecho cuando realiza alguna actividad física?
3. ¿Le ha dolido el pecho durante el mes pasado, aunque no hiciese actividad física?
4. ¿Pierde usted el equilibrio a causa de mareos o se ha desmayado alguna vez?
5. ¿Tiene problemas óseos o articulares que puedan empeorar si aumenta su actividad física?
6. ¿Le receta su médico normalmente algún medicamento para la tensión arterial o para alguna enfermedad cardíaca?
7. ¿Conoce cualquier otra razón por la cual no debería practicar una actividad física?

Cierre:
- Clasificación, elegida por el profesor: Aparentemente sano / De riesgo / Enfermo.
- RUT: se muestra el de la ficha.
- Firma: casilla "Firmado en papel".
- Si hay algún "Sí" y se marca "Aparentemente sano", se avisa, sin bloquear.

### 3.2 Estilo de vida: resumen

| Ítem | Opciones |
|---|---|
| Fumar | No · A veces · A menudo · Siempre |
| Alcohol | No · A veces · A menudo · Siempre |
| Hábitos alimenticios | Malos · Regulares · Buenos · Excelentes |
| Actividad física | No · A veces · A menudo · Siempre |
| Realiza otras actividades | No · A veces · A menudo · Siempre |
| ¿Cuál (es)? ¿Dónde? | Texto |

### 3.3 Estilo de vida: cuestionario

**Hábito de fumar**
1. ¿Ha fumado alguna vez cigarrillos, puros o pipa? (Sí/No)
2. ¿Fuma actualmente? (Sí/No)
3. ¿Cuántos al día? (número)
4. ¿A qué edad comenzó a fumar? (número)

**Hábito de beber alcohol**
1. En promedio, ¿cuántos vasos de cerveza, vino o licor consume a la semana? (número)
2. ¿Podría restringir esta ingesta sin problemas? (Sí/No)
3. ¿Con qué frecuencia se "pasa de copas"? (texto)

**Hábitos en relación con el ejercicio**
1. ¿Se ejercita físicamente de forma regular? (Sí/No)
2. ¿Dónde? (texto)
3. ¿En qué actividades participa de forma regular? (texto)
4. ¿Cuántos minutos dura cada sesión? (número)
5. ¿Cuántas sesiones realiza a la semana como promedio? (número)

**Hábitos dietéticos**
1. ¿Cuál es su peso actual? ¿Su estatura? (dos números)
2. ¿Cuánto le gustaría pesar? (número)
3. ¿Cuál es el peso máximo que ha alcanzado? (número)
4. ¿Cuál es el peso mínimo que ha tenido? (número)
5. ¿Qué métodos para perder peso ha utilizado? (texto) ¿Ha recuperado ese peso posteriormente, en cuánto tiempo? (texto)
6. ¿Cuáles son sus comidas regulares? (varias: Desayuno, Almuerzo, Once, Comida; Otras: texto)
7. ¿Cuál es el tamaño de las raciones que toma normalmente? (Pequeño, Moderado, Grande, Muy grande, Incierto)
8. ¿Con cuánta frecuencia repite los platos? (Siempre, Normalmente, Algunas veces, Nunca)
9. ¿Cuánto tiempo invierte normalmente para tomar una comida? (minutos)
10. ¿Come golosinas? ¿Cuántas y cuándo? (texto)
11. ¿Come comida rápida? ¿Cuántas veces por semana? (texto)
12. ¿Toma café? ¿Cuántas tazas al día? (texto)

## 4. Cardiovascular (en reposo)

| Campo | Formato |
|---|---|
| Frecuencia cardíaca de reposo | entero (lpm) |
| Presión arterial | sistólica / diastólica (mmHg) |
| Frecuencia cardíaca máxima | entero; se sugiere 220 − edad y se puede cambiar |
| Frecuencia cardíaca de trabajo (Karvonen) | calculada al 90, 80, 70 y 60 % |

Cálculo: `(FC máxima − FC reposo) × porcentaje + FC reposo`, con un decimal. No se guarda: se calcula al mostrar. Si falta la FC máxima o la de reposo, se muestra "—".

## 5. Biompedancia

Muestra el historial TANITA existente: % agua, edad metabólica, masa ósea, valoración física, % grasa, masa muscular, grasa visceral y los demás campos de la spec 93, con sus referencias y paginación.

- Incluye "Nuevo avance" para registrar una medición.
- El bloque TANITA deja de repetirse en Progreso → Medidas corporales.
- La subpestaña solo aparece con `medicion_corporal_habilitada`.

## 6. Priorización

Dos columnas, **Alumno** y **Profesor**. En cada una se ordenan los grupos según prioridad (1 = más importante), sin repetir.

| Músculos principales | Accesorios |
|---|---|
| Brazos (bíceps, tríceps) | Abdominales |
| Pecho (pectorales) | Pantorrillas |
| Espalda (dorsales) | Antebrazos |
| Hombros (deltoides, trapecio) | |
| Piernas (muslos, glúteos) | |

La prioridad se elige con un número por grupo.

## 7. Datos y seguridad

1. Migración `0053`: tabla `evaluaciones_alumno` (`id`, `gimnasio_id`, `alumno_id`, `tipo` = salud | cardio | priorizacion, `fecha`, `datos jsonb`, `created_at`, `updated_at`), única por alumno, tipo y fecha.
2. RLS: acceso solo para perfiles del mismo gimnasio. Sin políticas para el alumno.
3. El alumno debe pertenecer al gimnasio del registro; se valida en la base.
4. La acción del servidor valida claves y formatos de `datos`.
5. Son datos de salud: no van en URLs ni en registros del servidor.

## 8. Fuera de alcance

- Cargar los datos ya escritos en las fichas en papel.
- Acceso del alumno desde su portal y exportación a PDF.
- Otras secciones de la ficha en papel: composición y medidas (ya existen), evaluaciones funcionales, clasificación del alumno, planificación, organización, distribución de rutinas y resumen nutricional.
- Firma digital.

## 9. Plan de implementación

1. Migración `0053` y tipos en `lib/types.ts`.
2. `lib/evaluaciones.ts`: preguntas, opciones, validación y cálculo de Karvonen.
3. Acciones del servidor y formularios en `components/evaluaciones/`.
4. Pestaña Evaluación en `app/protected/alumnos/[id]/page.tsx`; mover TANITA.
5. Pruebas de acceso en `scripts/seguridad`.

## 10. Criterios de aceptación

- Se guardan y consultan evaluaciones de salud, cardiovascular y priorización con fecha.
- Las preguntas aparecen sin respuestas precargadas.
- Los porcentajes de Karvonen se calculan al ingresar ambas frecuencias.
- No se puede repetir una prioridad dentro de una columna.
- Biompedancia muestra las mismas mediciones TANITA que ya existían.
- Otro gimnasio y el alumno no pueden leer ni escribir evaluaciones.
