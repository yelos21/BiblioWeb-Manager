// Ruta: /personal/nuevo — carpeta: src/app/(app)/personal/nuevo/page.tsx
import { UserCog } from "lucide-react";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import { nombreDeRol } from "@/components/layout/navegacion";
import TarjetaInfo from "@/components/ui/TarjetaInfo";
import { requirePermiso } from "@/lib/session";
import { usuarioRepository } from "@/repositories/Usuario.repository";
import FormularioPersonal from "./FormularioPersonal";

export const instant = false;

export default async function NuevoPersonalPage() {
  // Sin personal.gestionar, requirePermiso lanza y el usuario no ve el formulario.
  await requirePermiso("personal.gestionar");

  const roles = await usuarioRepository.listarRoles();

  return (
    <>
      <EncabezadoPagina seccion="Administración" titulo="Registrar personal bibliotecario" />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <FormularioPersonal roles={roles.map((r) => ({ valor: r.nombre, etiqueta: nombreDeRol[r.nombre] }))} />

        <TarjetaInfo icono={<UserCog size={18} aria-hidden="true" />} titulo="Información importante">
          El nuevo miembro recibirá sus credenciales por correo y deberá cambiar la contraseña temporal al iniciar
          sesión por primera vez.
        </TarjetaInfo>
      </div>
    </>
  );
}
