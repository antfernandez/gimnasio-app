# Spec 97: un solo campo de fecha en las evaluaciones

Estado: implementado; tipos y lint sin errores (pendiente probar en pantalla).
Alcance: ficha del alumno, pestaña Evaluación (Salud, Cardiovascular y Priorización).
Reemplaza los cambios de pantalla de la spec 96.

## 1. Cambios

1. Se quita el campo **Historial** y el campo de fecha editable.
2. Queda un solo campo, **Fecha de la evaluación**: una lista con las evaluaciones realizadas.
3. Botón **Nueva evaluación** a la derecha, con el formato de los botones "nuevo" del sistema.
4. La fecha de una evaluación nueva la pone el sistema (hoy, hora de Chile). Se muestra y no se edita.
5. Se quita el aviso "Estás editando la evaluación del…".

6. Subpestañas en este orden: Biompedancia, Salud, Cardiovascular y Priorización. La pestaña
   Evaluación abre en la primera (Salud si el alumno no tiene Medición corporal habilitada).

## 2. Comportamiento

- Con evaluaciones: la pestaña abre la más reciente.
- Sin evaluaciones: se muestra un mensaje y el botón; el formulario se abre al pulsarlo.
- Al pulsar el botón, la lista muestra la fecha de hoy marcada como "(nueva)".
  Elegir otra fecha de la lista descarta lo no guardado.
- Solo hay una evaluación por día y tipo: si ya existe la de hoy, el botón queda deshabilitado.
- Solo se puede modificar la evaluación con fecha de hoy. Las anteriores se abren en solo
  lectura, con un aviso y sin botón de guardar.

## 3. Servidor

- Al crear, `guardarEvaluacion` asigna `hoyChileIso()`; no lee la fecha del formulario.
- Al editar, solo actualiza si `fecha` es hoy (hora de Chile); no modifica `fecha`.
- Sin cambios en la base de datos.

## 4. Fuera de alcance

- Contenido de Biompedancia.
- Registrar evaluaciones con fecha anterior (por ejemplo, las fichas en papel).

## 5. Criterios de aceptación

- No aparece "Historial" ni un selector de calendario.
- Crear una evaluación la guarda con la fecha de hoy y no modifica las anteriores.
- Una evaluación anterior no se puede modificar, ni en pantalla ni mediante la acción.
