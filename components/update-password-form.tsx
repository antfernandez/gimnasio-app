"use client";

import { errorContrasena, PASSWORD_MIN } from "@/lib/password";
import { cn } from "@/lib/utils";
import { marcarClaveCambiada } from "@/app/auth/update-password/actions";
import { createClient } from "@/lib/supabase/client";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";

export function UpdatePasswordForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  /** Ruta a la que seguir una vez cambiada la clave; nulo mientras no se cambie. */
  const [destino, setDestino] = useState<string | null>(null);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    const errorPassword = errorContrasena(password);
    if (errorPassword) {
      setError(errorPassword);
      return;
    }
    setIsLoading(true);
    setError(null);

    try {
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error) {
        if (error.code === "same_password") {
          throw new Error("La nueva contraseña debe ser distinta de la actual.");
        }
        if (error.code === "weak_password") {
          throw new Error("La contraseña no cumple el estándar: es muy débil o conocida.");
        }
        throw new Error("No se pudo cambiar la contraseña. Intenta de nuevo.");
      }
      if (!(await marcarClaveCambiada())) {
        throw new Error("La contraseña cambió, pero no se pudo completar el proceso. Contacta a soporte.");
      }
      const userId = data.user?.id;
      // No confiar solo en `user_metadata.rol` (Sprint 12): confirmar contra las
      // tablas reales, igual que hace `login-form.tsx`, para que el superadmin
      // también caiga en su propio destino en vez de en `/protected`.
      const [{ data: superadmin }, { data: alumno }] = userId
        ? await Promise.all([
            supabase.from("superadmins").select("id").eq("id", userId).maybeSingle(),
            supabase.from("alumnos").select("id").eq("user_id", userId).maybeSingle(),
          ])
        : [{ data: null }, { data: null }];
      setDestino(superadmin ? "/superadmin" : alumno ? "/portal" : "/protected");
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "Ocurrió un error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <BrandMark className="mx-auto" />
      {destino ? (
        <Card>
          <CardHeader>
            <CardTitle>Contraseña cambiada con éxito</CardTitle>
            <CardDescription>Usa tu nueva contraseña la próxima vez que ingreses.</CardDescription>
          </CardHeader>
          <CardContent>
            {/* Carga completa: el router guarda la redirección hacia este formulario. */}
            <Button size="lg" className="w-full" onClick={() => window.location.assign(destino)}>
              Continuar
            </Button>
          </CardContent>
        </Card>
      ) : (
      <Card>
        <CardHeader>
          <CardTitle>Nueva contraseña</CardTitle>
          <CardDescription>
            Mínimo {PASSWORD_MIN} caracteres, con letras y números.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpdatePassword}>
            <div className="flex flex-col gap-5">
              <div className="grid gap-2">
                <Label htmlFor="password">Nueva contraseña</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
                {isLoading ? "Guardando…" : "Guardar contraseña"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      )}
    </div>
  );
}
