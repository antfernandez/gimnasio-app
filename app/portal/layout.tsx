import { redirect } from "next/navigation";

import { BrandMark } from "@/components/brand-mark";

// Mismo shell bloqueante que /protected/layout.tsx: contenido 100% dinámico
// por usuario, sin valor en un shell estático. Ver nota ahí y la guía de
// Cache Components en node_modules/next/dist/docs/01-app/02-guides/migrating-to-cache-components.md.
export const instant = false;
import { LogoutButton } from "@/components/logout-button";
import { SidebarMobileToggle } from "@/components/protected/sidebar-mobile-toggle";
import { PortalNav } from "@/components/portal/portal-nav";
import { getAlumnoActual } from "@/lib/alumno-portal";
import { createClient } from "@/lib/supabase/server";
import { gimnasioBloqueado } from "@/lib/suscripcion-acceso";
import { hoyIso } from "@/lib/turnos";
import type { Gimnasio } from "@/lib/types";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const alumno = await getAlumnoActual();
  if (!alumno) {
    redirect("/auth/login");
  }

  const supabase = await createClient();
  // Spec 89: la clave inicial (derivada del RUT) debe cambiarse antes de usar el portal.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.app_metadata?.debe_cambiar_clave === true) {
    redirect("/auth/update-password");
  }
  const { data: gimnasio } = await supabase
    .from("gimnasios")
    .select("*")
    .eq("id", alumno.gimnasio_id)
    .maybeSingle();

  // Spec 49: gimnasio cancelado o congelado por mora, los alumnos tampoco ingresan.
  if (gimnasio && gimnasioBloqueado(gimnasio as Gimnasio, hoyIso())) {
    await supabase.auth.signOut();
    redirect("/auth/login/alumno?congelado=1");
  }

  const inicial = alumno.nombres.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="min-h-svh md:grid md:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 z-40 border-b border-border bg-[hsl(33_50%_86%)] px-5 md:static md:flex md:flex-col md:border-b-0 md:border-r md:py-7">
        <SidebarMobileToggle brand={<BrandMark fijo className="px-1" />}>
          <div className="mb-6 border-b border-border pb-6 text-center">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-primary font-display text-xl text-primary-foreground">
              {inicial}
            </div>
            <h4 className="font-sans text-sm font-semibold text-foreground">
              {alumno.nombres} {alumno.apellidos}
            </h4>
            <span className="text-xs text-muted-foreground">
              {(gimnasio as Gimnasio | null)?.nombre ?? "Tu gimnasio"}
            </span>
            <div className="mt-3 flex justify-center">
              <LogoutButton />
            </div>
          </div>
          <PortalNav nutricion={alumno.plan_nutricional_habilitado} />
        </SidebarMobileToggle>
      </aside>

      <main className="px-6 py-8 md:px-10 md:py-10">
        <div className="max-w-[1600px]">{children}</div>
      </main>
    </div>
  );
}
