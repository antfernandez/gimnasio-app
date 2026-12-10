import { passwordInicialDesdeRut } from "@/lib/rut";
import { createAdminClient } from "@/lib/supabase/admin";

/** Spec 89: el acceso al portal solo lo crea el administrador al dar de alta al alumno.
 * `rol` va en `user_metadata` (lo usa el login para distinguir al alumno); `gimnasio_id`
 * y `debe_cambiar_clave` van en `app_metadata`, que el propio usuario no puede modificar. */
export async function crearAccesoAlumno(
  email: string,
  rut: number,
  gimnasioId: string,
): Promise<{ userId: string } | { error: string }> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: passwordInicialDesdeRut(rut),
    email_confirm: true,
    user_metadata: { rol: "alumno" },
    app_metadata: { gimnasio_id: gimnasioId, debe_cambiar_clave: true },
  });
  if (error || !data.user) {
    const duplicado =
      error?.code === "email_exists" || /already|registrad/i.test(error?.message ?? "");
    return {
      error: duplicado
        ? "Ese email ya tiene una cuenta en el sistema."
        : "No se pudo crear el acceso al portal del alumno.",
    };
  }
  return { userId: data.user.id };
}

export async function eliminarAccesoAlumno(userId: string): Promise<void> {
  await createAdminClient().auth.admin.deleteUser(userId);
}

/** Spec 89: mantiene el usuario de acceso en sintonía con el email del alumno. */
export async function cambiarEmailAcceso(
  userId: string,
  email: string,
): Promise<{ ok: true } | { error: string }> {
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, {
    email,
    email_confirm: true,
  });
  if (!error) return { ok: true };
  const duplicado =
    error.code === "email_exists" || /already|registrad/i.test(error.message ?? "");
  return {
    error: duplicado
      ? "Ese email ya tiene una cuenta en el sistema."
      : "No se pudo actualizar el email de acceso al portal.",
  };
}
