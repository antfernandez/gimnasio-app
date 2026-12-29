import { passwordInicialDesdeRut } from "@/lib/rut";
import { createAdminClient } from "@/lib/supabase/admin";

export type ResetClaveState = { error?: string; ok?: boolean };

/** Spec 91: vuelve la clave a la regla inicial (RUT) y obliga a cambiarla. Quien llama
 * debe haber verificado antes que puede resetear a `userId`. */
export async function resetearClave(userId: string, rut: number): Promise<ResetClaveState> {
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, {
    password: passwordInicialDesdeRut(rut),
    app_metadata: { debe_cambiar_clave: true },
  });
  if (error) {
    console.error("Reseteo de clave fallido", userId, error.code, error.message);
    return { error: "No se pudo resetear la clave. Intenta de nuevo." };
  }
  console.info("Clave reseteada", userId);
  return { ok: true };
}
