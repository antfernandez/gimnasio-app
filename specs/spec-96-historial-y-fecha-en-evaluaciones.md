# Spec 96: historial y fecha en las evaluaciones

Estado: pantalla reemplazada por la spec 97.
Alcance: ficha del alumno, pestaña Evaluación (Salud, Cardiovascular y Priorización).

## 1. Problema

La lista "Evaluación" y el campo "Fecha" muestran la misma fecha y no se entiende la diferencia.
La pestaña abre con la evaluación más reciente seleccionada: si se cambia solo la fecha y se
guarda, se sobrescribe ese registro en vez de crear uno nuevo, y se pierde historial.

## 2. Cambios

1. La lista pasa a llamarse **Historial** y solo contiene evaluaciones guardadas.
2. El campo de fecha pasa a llamarse **Fecha de la evaluación**.
3. Botón **Nueva evaluación** junto a la lista: abre el formulario vacío con la fecha de hoy.
4. Al editar un registro guardado se avisa: "Estás editando la evaluación del dd/mm/aaaa.
   Para registrar otra, usa Nueva evaluación."

## 3. Reglas

- Sin evaluaciones guardadas no se muestran la lista ni el botón.
- Con el formulario nuevo abierto, el botón queda deshabilitado y la lista muestra "—".
- La pestaña sigue abriendo con la evaluación más reciente.

## 4. Fuera de alcance

- Base de datos, acciones del servidor y validaciones: no cambian.
- Biompedancia: no usa estos controles.

## 5. Criterios de aceptación

- En las tres subpestañas se ven los nombres nuevos.
- "Nueva evaluación" y guardar crea un registro sin modificar los anteriores.
- El aviso aparece solo al editar y muestra la fecha guardada del registro.

## 6. Plan

Solo `components/evaluaciones/evaluacion-panel.tsx`.
