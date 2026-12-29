"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Spec 89: tras cambiar la clave inicial se apaga la marca `debe_cambiar_clave`. Vive en
 * `app_metadata`, que solo el servidor puede modificar (el usuario no puede saltarse el cambio). */
export async function marcarClaveCambiada(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  if (user.app_metadata?.debe_cambiar_clave !== true) return true;
  const { error } = await createAdminClient().auth.admin.updateUserById(user.id, {
    app_metadata: { debe_cambiar_clave: false },
  });
  return !error;
}
