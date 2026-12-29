# Spec 91: reseteo de claves por el superadmin (dueños) y por el dueño (alumnos)

Estado: implementado (migración `0050` aplicada; pendiente probar en el navegador y agregar las pruebas en `scripts/seguridad`).

## 1. Contexto actual

- La clave inicial del alumno es `passwordInicialDesdeRut(rut)` (`lib/rut.ts`): 6 primeros dígitos del RUT, con ceros a la izquierda si es más corto, más `Vl`. Se crea con `debe_cambiar_clave: true` (Spec 89).
- `alumnos` guarda `rut` y `dig_ver`. `perfiles` (dueños) **no guarda RUT**.
- El superadmin escribe a mano la clave del dueño al crearlo (`crearAdmin`) y puede cambiarla en `editarGimnasio`.
- El cambio obligatorio de clave solo se exige en el portal (`app/portal/layout.tsx`), no en el panel.
- No existe un botón para resetear claves.

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Quién resetea | El superadmin solo a dueños. El dueño solo a alumnos de su gimnasio. |
| Clave resultante | La misma regla para ambos: 6 primeros dígitos del RUT + `Vl`. |
| Después del reseteo | Cambio obligatorio en el siguiente ingreso, también para el dueño. |
| RUT del dueño | Se agrega a `perfiles` y lo mantiene el superadmin. |

## 3. Requisitos

### 3.1 Dueño resetea a un alumno
1. En la ficha del alumno (Datos Personales) hay un botón "Resetear clave".
2. Pide confirmación e informa la regla: "6 primeros dígitos del RUT + Vl".
3. Al terminar muestra "Clave reseteada. El alumno deberá cambiarla al ingresar".
4. Si el alumno no tiene acceso al portal (`user_id` nulo), el botón aparece deshabilitado con el motivo. Crear el acceso queda fuera de alcance.

### 3.2 Superadmin resetea a un dueño
1. En el detalle del gimnasio hay un botón "Resetear clave" junto a los datos del dueño, con la misma confirmación y aviso.
2. El formulario de crear cuenta y el de editar gimnasio piden el RUT del dueño, validado con `parseRut`.
3. Los dueños que ya existen no tienen RUT: el botón queda deshabilitado con el aviso "Ingresa y guarda el RUT del dueño/a".
4. El RUT es obligatorio al crear una cuenta nueva y opcional al editar una existente.

### 3.3 Cambio obligatorio en el panel
1. `app/protected/layout.tsx` redirige a `/auth/update-password` si `app_metadata.debe_cambiar_clave === true`, igual que el portal.
2. Tras cambiarla, el dueño llega a `/protected` (comportamiento actual).

## 4. Modelo de datos (migración `0050`)

- `perfiles.rut integer` y `perfiles.dig_ver text`, ambos nulos para no romper las filas actuales.
- El trigger `perfiles_proteger_columnas` impide que el propio usuario cambie `rut` y `dig_ver`; solo `service_role`.

## 5. Seguridad

1. Las acciones corren en el servidor con el cliente `service_role` y verifican el rol del llamante en cada ejecución.
2. El formulario envía solo el id del alumno o del gimnasio. El RUT y el `user_id` se leen de la base.
3. Antes de resetear a un alumno se comprueba que:
   - el alumno pertenece al gimnasio del dueño que llama,
   - la cuenta a resetear no está en `perfiles` ni en `superadmins`,
   - el correo de la cuenta coincide con el de la ficha,
   - si la cuenta tiene `app_metadata.gimnasio_id`, es el mismo gimnasio.
   Esto evita que una ficha mal vinculada permita tomar la cuenta de otra persona.
4. Para el dueño se comprueba que el perfil es de ese gimnasio y tiene rol `dueño`.
5. Se registra el evento `clave_reseteada` (agregar a `TIPOS_EVENTO`), sin clave ni RUT en el detalle.
6. Riesgo aceptado: la clave reseteada se puede deducir conociendo el RUT. Hasta que la persona la cambie, quien sepa su correo y RUT puede entrar.

## 6. Fuera de alcance

- Cambiar la clave con la que se crea un dueño nuevo (la sigue escribiendo el superadmin).
- Quitar el campo de clave manual de "editar gimnasio". Sí se corrige su validación (hoy acepta 6 caracteres) para usar `errorContrasena`.
- Reseteo masivo y reseteo de claves de superadmin.
- Cerrar las sesiones ya abiertas de la persona reseteada.
- Envío de correo de aviso.

## 7. Plan de implementación

1. Migración `0050` y tipo `Perfil`.
2. Función común de reseteo en `lib/alumno-acceso.ts` (o `lib/reset-clave.ts`): fija la clave y `debe_cambiar_clave: true`.
3. RUT del dueño en `crearAdmin` y `editarGimnasio`, con sus formularios.
4. Acciones y botones de reseteo (ficha del alumno y detalle del gimnasio).
5. Redirección en `app/protected/layout.tsx`.
6. Evento de seguridad y pruebas en `scripts/seguridad`.

## 8. Criterios de aceptación

- El dueño resetea a un alumno con RUT 12.345.678-9 y este entra con `123456Vl`, y el portal le exige cambiarla.
- El superadmin resetea a un dueño con RUT guardado y ocurre lo mismo en el panel.
- Un dueño no puede resetear alumnos de otro gimnasio, ni cuentas de dueño o superadmin, aunque manipule la petición.
- Un alumno no puede ejecutar ninguna de las dos acciones.
- Sin RUT o sin acceso, el botón está deshabilitado y la acción del servidor también lo rechaza.
- El dueño no puede modificar su propio RUT.
