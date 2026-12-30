# Spec 94: mejoras en Progreso y en la rutina por día del alumno

Estado: implementado en el código (pendiente de prueba en el navegador).
Alcance: panel del gimnasio, módulo Alumnos → ficha → Progreso (`?vista=progreso`) y Membresía → Rutina por día (`?vista=membresia`). El selector de ejercicio también se corrige en Rutinas.

## 1. Contexto actual

- **Ejercicios**: muestra tres bloques: "Asistencias" (píldoras con las últimas 60), "Progreso" (filtros, PDF y grilla de sesiones sin paginar) y "Progreso por ejercicio".
- **Ver detalle** (modal de sesión): cada ejercicio apila nombre, "Rutina:", "Registro:" y notas en texto corrido, difícil de comparar.
- **Medidas corporales**: botón "Nuevo avance", gráfico de peso siempre visible, grilla de avances y tabla TANITA.
- La grilla de avances **ya tiene** el paginador estándar (10 por página, visible desde el registro 11). La tabla TANITA **no** está paginada.
- **Ver medidas** (modal): lista en dos columnas que mezcla izquierda y derecha.
- **Rutina por día**: el campo de ejercicio cambia de ancho según el largo del nombre elegido. Cada fila es una grilla independiente con la columna `1fr`, que crece con el texto, así que Series, Reps, Peso y Notas quedan desalineados entre filas (ver foto del 30-12-2026).

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Paginación | Estándar de la spec 37: 10 filas, "Mostrando X–Y de N", Anterior / Siguiente. |
| Gráfico | Sale de la página y pasa a un modal. Sigue siendo de barras y de peso. |
| Períodos | 6 meses, 12 meses y 2 años, contados hacia atrás desde hoy. Por defecto, 6 meses. |
| Modales | Información en grilla, alineada a la izquierda. |
| Selector de ejercicio | Ancho fijo por columna; el nombre largo se corta con "…". |
| Base de datos | Sin cambios ni migraciones. |

## 3. Requisitos

### 3.1 Ejercicios

1. Se elimina el bloque "Asistencias" y su consulta. El módulo Asistencias no cambia.
2. El bloque "Progreso" pierde el título. Quedan los filtros Año y Período, Filtrar, Limpiar, Descargar PDF y la grilla.
3. La grilla de sesiones se pagina. La página viaja en la URL (`pagina`) junto con `vista`, `tab`, `anio` y `mes`.
4. Al filtrar o limpiar se vuelve a la página 1.
5. El PDF sigue incluyendo todo el período elegido, no solo la página visible.
6. "Progreso por ejercicio" no cambia.

### 3.2 Modal "Ver detalle"

1. Encabezado: nombre de la rutina y fecha.
2. Grilla de tres columnas alineadas a la izquierda, con encabezado fijo al desplazar:

```
Ejercicio            Rutina              Registro
──────────────────────────────────────────────────────
Sentadilla           4 × 10 · 40 kg      4 × 10 · 42 kg
  Nota: subió peso
Press banca          3 × 12              Sin registro
```

3. Las notas van bajo su ejercicio, ocupando todo el ancho.
4. En pantallas angostas cada ejercicio se apila: nombre, "Rutina" y "Registro" en filas propias, con etiqueta a la izquierda.

El componente también se usa en el historial de bitácora del portal del alumno, que recibe la misma mejora.

### 3.3 Medidas corporales

1. A la izquierda de "Nuevo avance", en la misma fila, hay un botón **"Ver gráfico"**.
2. El gráfico de peso deja de mostrarse en la página.
3. "Ver gráfico" abre un modal con:
   - selector de período: 6 meses, 12 meses, 2 años;
   - gráfico de peso del período elegido, que cambia sin recargar la página;
   - mensaje de estado vacío si no hay pesos en el período.
4. Si el período tiene más de 24 pesos, se muestra el último de cada mes, con un aviso, para que las barras sigan siendo legibles.
5. La grilla de avances conserva su paginación.
6. La tabla TANITA se pagina con el mismo estándar, con su propia página para no mover la grilla de avances. Sus referencias quedan visibles en todas las páginas.

### 3.4 Modal "Ver medidas"

1. Encabezado: fecha y peso.
2. Primera grilla, medidas sin lado, en orden de arriba hacia abajo:

```
Medida        Valor
Cuello        35 cm
Pecho         100 cm
Cintura       80 cm
Cadera        95 cm
```

3. Segunda grilla, izquierda y derecha juntas en la misma fila:

```
Zona          Izquierda    Derecha
Brazo         32 cm        32.5 cm
Muslo         55 cm        55 cm
Pantorrilla   36 cm        36 cm
```

4. Si solo se midió un lado, el otro muestra "—". Las filas sin ningún dato no aparecen.
5. Los registros antiguos sin lado muestran su valor ocupando ambas columnas, con la indicación "sin lado".

### 3.5 Selector de ejercicio en la rutina

1. El ancho del campo no depende del texto elegido: es el mismo en todas las filas, con nombre corto, largo o sin elegir.
2. El nombre se muestra en una sola línea y lo que no cabe se corta con "…". El icono de desplegar queda siempre a la derecha.
3. Series, Reps, Peso, Notas y el botón de quitar quedan alineados en columnas entre filas.
4. La lista desplegada sigue mostrando los nombres completos.
5. En celular el campo ocupa el ancho de la fila, sin desbordarla.
6. Se aplica en Rutina por día (ficha del alumno) y en el formulario de rutinas del catálogo, que tiene la misma grilla.
7. Un ejercicio guardado solo con su nombre (sin enlace al catálogo) muestra ese nombre; "Elige un ejercicio" aparece únicamente en filas vacías.

```
Ejercicio                        Series   Reps   Peso      Notas
[Peso muerto rumano (pierna… ⇕]  [ 3 ]    [10]   [20KG ]   [        ]
[Cruce de poleas             ⇕]  [ 3 ]    [12]   [5KG  ]   [        ]
```

## 4. Fuera de alcance

- Otras pantallas del portal del alumno (su página de medición y su gráfico de peso).
- Gráficos de cintas o de datos TANITA.
- Cambios en el formulario de avance o en el PDF.

## 5. Plan de implementación

1. `app/protected/alumnos/[id]/page.tsx`: quitar Asistencias y el gráfico, título opcional en `Seccion`, paginar sesiones con `Paginador`.
2. `components/bitacora/sesion-detalle-dialog.tsx`: grilla de tres columnas.
3. Nuevo `components/avances/grafico-peso-dialog.tsx`: modal con selector de período; recibe los pesos y la fecha de hoy desde el servidor.
4. `components/avances/nuevo-avance.tsx`: admitir el botón "Ver gráfico" en su fila.
5. `components/avances/tabla-tanita.tsx`: paginación opcional con `PaginadorLocal`, activada solo en el panel.
6. `components/avances/medidas-dialog.tsx` y `lib/medidas.ts`: agrupar en medidas sin lado y pares izquierda / derecha.
7. `components/rutinas/personalizar-rutina-form.tsx` y `components/rutinas/rutina-form.tsx`: columnas `minmax(0,1fr)` en lugar de `1fr` y `min-w-0` en la celda del ejercicio.

## 6. Criterios de aceptación

- En Ejercicios no aparece el bloque de asistencias ni el título "Progreso".
- Con 11 o más sesiones aparece el paginador, y los filtros se conservan al cambiar de página.
- "Ver detalle" permite comparar rutina y registro en columnas, también en celular.
- El gráfico solo se ve al presionar "Ver gráfico", y cada período muestra solo sus registros.
- Con 11 o más avances o mediciones TANITA, cada tabla se pagina por separado.
- En "Ver medidas", brazo, muslo y pantorrilla muestran izquierda y derecha en la misma fila.
- El portal del alumno sigue mostrando su tabla TANITA como antes.
- Al elegir un ejercicio de nombre largo, el campo mantiene su ancho y las columnas no se mueven.
