import { redirect } from "next/navigation";

// Spec 89: no hay autorregistro. El acceso al portal lo crea el administrador al dar
// de alta al alumno.
export default function Page() {
  redirect("/auth/login");
}
