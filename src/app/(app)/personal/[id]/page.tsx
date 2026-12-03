// Ruta: /personal/[id] — carpeta: src/app/(app)/personal/[id]/page.tsx
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import { nombreDeRol } from "@/components/layout/navegacion";
import Button from "@/components/ui/button";
import Chip from "@/components/ui/Chip";
import { fechaHora } from "@/lib/formato";
import { codigosDePermisos } from "@/lib/permisos";
import { requirePermiso } from "@/lib/session";
import { usuarioRepository } from "@/repositories/Usuario.repository";
import CambiarRol from "./CambiarRol";
import PermisosAdicionales from "./PermisosAdicionales";

export const instant = false;

type Props = { params: Promise<{ id: string }> };

function Tarjeta({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#DDE4E0] bg-white shadow-sm">
      <header className="border-b border-[#DDE4E0] px-5 py-4">
        <h2 className="font-display text-lg font-normal text-[#1B2D27]">{titulo}</h2>
        {subtitulo && <p className="mt-0.5 text-xs text-[#7A8B85]">{subtitulo}</p>}
      </header>
      {children}
    </section>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">{etiqueta}</dt>
      <dd className="mt-1 text-sm text-[#1B2D27]">{children}</dd>
    </div>
  );
}

export default async function FichaPersonalPage({ params }: Props) {
  const { usuario: actual } = await requirePermiso("personal.ver");

  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id < 1) notFound();

  const persona = await usuarioRepository.buscarPorId(id);
  if (!persona) notFound();

  const puedeGestionar = codigosDePermisos(actual).includes("personal.gestionar");
  const esPropio = persona.idPersistido === actual.id;

  const [roles, catalogo] = await Promise.all([
    usuarioRepository.listarRoles(),
    usuarioRepository.listarPermisos(),
  ]);

  const adicionales = new Set(persona.permisosAdicionales.map((p) => p.codigo));
  const permisos = catalogo.map((p) => ({
    codigo: p.codigo,
    descripcion: p.descripcion,
    delRol: persona.rolActual.tienePermiso(p.codigo),
    adicional: adicionales.has(p.codigo),
  }));

  // Si cambia el rol o los permisos guardados, se remontan los formularios con el estado nuevo.
  const clave = `${persona.rolActual.nombre}|${[...adicionales].sort().join(",")}`;

  return (
    <>
      <EncabezadoPagina
        seccion="Administración"
        titulo={persona.nombre}
        acciones={
          <Button href="/personal" variant="secondary">
            Volver
          </Button>
        }
      />

      <div className="space-y-6">
        <Tarjeta titulo="Datos de la persona">
          <dl className="grid gap-5 p-5 sm:grid-cols-2">
            <Dato etiqueta="Correo">{persona.email}</Dato>
            <Dato etiqueta="Documento">
              <span className="text-xs text-[#7A8B85]">{persona.tipoDocumento}</span> {persona.numeroDocumento}
            </Dato>
            <Dato etiqueta="Rol">
              <Chip tono="verde">{nombreDeRol[persona.rolActual.nombre]}</Chip>
            </Dato>
            <Dato etiqueta="Estado">
              {!persona.activo ? (
                <Chip tono="rojo">Inactivo</Chip>
              ) : persona.debeCambiarPassword ? (
                <Chip tono="ambar">Contraseña pendiente</Chip>
              ) : (
                <Chip tono="verde">Activo</Chip>
              )}
            </Dato>
            <Dato etiqueta="Alta">{fechaHora(persona.fechaCreacion)}</Dato>
          </dl>
        </Tarjeta>

        <Tarjeta
          titulo="Rol"
          subtitulo="El rol define los permisos base de la persona."
        >
          <div className="p-5">
            <CambiarRol
              key={`rol-${clave}`}
              idUsuario={id}
              rolActual={persona.rolActual.nombre}
              roles={roles.map((r) => ({ valor: r.nombre, etiqueta: nombreDeRol[r.nombre] }))}
              editable={puedeGestionar && !esPropio}
              motivoBloqueo={esPropio ? "No puedes cambiar tu propio rol." : undefined}
            />
          </div>
        </Tarjeta>

        <Tarjeta
          titulo="Permisos"
          subtitulo="Los permisos del rol no se pueden quitar aquí; marca los adicionales que necesite esta persona."
        >
          <div className="p-5">
            <PermisosAdicionales
              key={`permisos-${clave}`}
              idUsuario={id}
              permisos={permisos}
              editable={puedeGestionar}
            />
          </div>
        </Tarjeta>
      </div>
    </>
  );
}
