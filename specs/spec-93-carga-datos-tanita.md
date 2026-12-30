# Spec 93: registro de mediciones TANITA (composición corporal)

Estado: implementado en el código (pendiente aplicar la migración `0052`, correr `npm run test:isolation` y probar en el navegador).
Origen: campos impresos de la planilla "TANITA · Lectura de la Composición Corporal". No se considera nada de lo escrito a mano.

## 1. Contexto actual

- `avances` guarda por fecha `peso_kg`, `medidas` (cintas, en cm) y `notas`.
- No hay dónde guardar las lecturas de la báscula TANITA (% grasa, % agua, masa muscular, etc.).
- La medición corporal se habilita por alumno con `medicion_corporal_habilitada`.
- El alumno solo lee sus avances (`0030`).

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Dónde se guarda | Columna nueva `avances.tanita` (`jsonb`). Una fecha de control reúne peso, cintas y TANITA, y reutiliza las políticas y triggers de `avances`. |
| Peso | El `peso_kg` existente. No se duplica dentro de `tanita`. |
| Quién registra | El panel del gimnasio. El alumno solo lee. |
| Campos obligatorios | Ninguno de la TANITA; se guarda lo que se haya medido. |

## 3. Estructura de datos

| Campo de la planilla | Se guarda en | Formato |
|---|---|---|
| Modelo # | `tanita.modelo` | texto |
| Fecha | `avances.fecha` | fecha válida, obligatoria |
| Tiempo | `tanita.hora` | hora `HH:MM` |
| Peso | `avances.peso_kg` | decimal |
| % Grasa corporal | `tanita.grasa_pct` | decimal |
| % Agua corporal | `tanita.agua_pct` | decimal |
| Masa músculo | `tanita.masa_muscular_kg` | decimal |
| Valoración física | `tanita.valoracion_fisica` | entero |
| Masa ósea | `tanita.masa_osea_kg` | decimal |
| DCI / BMR | `tanita.dci_bmr_kcal` | entero |
| Edad metabólica | `tanita.edad_metabolica` | entero |
| Grasa visceral | `tanita.grasa_visceral` | decimal |

El nombre del encabezado se toma del alumno seleccionado. La planilla indica que DCI corresponde a los modelos InnerScan y BMR a los Ironman. Solo se valida el formato de cada dato, sin mínimos ni máximos.

### Migración `0052`

```sql
alter table avances
  add column tanita jsonb not null default '{}'::jsonb
  check (jsonb_typeof(tanita) = 'object');
```

La misma migración agrega un `check` que rechaza claves desconocidas, y valores cuyo formato no corresponde al de la tabla.

## 4. Valores de referencia (solo para mostrar)

| Indicador | Referencia |
|---|---|
| % Agua | Mujeres 45–60 % · Hombres 50–65 % |
| Grasa visceral | 1–12 saludable · 13–59 exceso |
| Masa ósea media, mujeres | menos de 50 kg: 1,95 · 50–75 kg: 2,40 · más de 75 kg: 2,95 |
| Masa ósea media, hombres | menos de 65 kg: 2,66 · 65–95 kg: 3,29 · más de 95 kg: 3,69 |
| Valoración física | Matriz 3×3: filas por % de grasa, columnas por masa muscular |

Sin `sexo` registrado en el alumno no se muestran las referencias que dependen de él. La tabla de rangos de % grasa por edad no se incluye: el escaneo no permite leer sus límites.

## 5. Requisitos

### 5.1 Panel
1. El formulario de avance tiene una sección plegable "TANITA" con los campos de §3.
2. Aceptar coma o punto decimal.
3. Un avance es válido si tiene al menos peso, una medida, un dato TANITA o una nota.
4. Si ya existe un avance en la fecha, se ofrece completarlo en vez de crear otro.
5. El historial del alumno muestra una tabla TANITA ordenada por fecha, con las columnas en el orden de la ficha.

### 5.2 Portal del alumno
1. Progreso → Medición corporal muestra los datos TANITA en la grilla y en el detalle, solo lectura.
2. Solo si tiene `medicion_corporal_habilitada`.

### 5.3 Exportación
El PDF de progreso incluye la tabla TANITA cuando hay datos.

## 6. Seguridad

1. La acción del servidor valida perfil y formato; la base repite la validación de formato.
2. Sin políticas RLS nuevas. Se verifica que el alumno no pueda escribir `tanita` y que otro gimnasio no pueda leerla.
3. Son datos de salud: no van en URLs ni en registros del servidor.

## 7. Fuera de alcance

- Cargar o transcribir las mediciones anotadas a mano.
- Conexión directa con la báscula.
- Carga masiva por Excel.
- Gráficos de evolución.

## 8. Plan de implementación

1. Migración `0052` y tipo `TanitaAvance` en `lib/types.ts`.
2. `lib/tanita.ts`: campos, etiquetas, formatos y referencias.
3. `components/avances/avance-form.tsx` y `createAvance` en `app/protected/alumnos/actions.ts`.
4. Historial en el panel, `app/portal/progreso` y `lib/export/progreso-pdf.ts`.
5. Pruebas de acceso en `scripts/seguridad`.

## 9. Criterios de aceptación

- El dueño registra una medición solo con datos TANITA y la ve en el historial.
- Completar una fecha que ya tiene cintas conserva esas medidas.
- Un valor con formato incorrecto (texto en un número, decimal en un entero, hora inválida) se rechaza, también si se manipula la petición.
- El alumno ve sus datos y no puede modificarlos.
- Los avances anteriores se siguen viendo igual.
