// Ruta: /personal — carpeta: src/app/(app)/personal/page.tsx
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import { iniciales, nombreDeRol } from "@/components/layout/navegacion";
import Avatar from "@/components/ui/Avatar";
import Chip, { type TonoChip } from "@/components/ui/Chip";
import { fechaHora } from "@/lib/formato";
import { codigosDePermisos } from "@/lib/permisos";
import { requirePermiso } from "@/lib/session";
import type { NombreRol } from "@/models/Enums";
import { usuarioRepository } from "@/repositories/Usuario.repository";

export const instant = false;

type Props = { searchParams: Promise<{ q?: string; rol?: string; creado?: string; correo?: string }> };

const tonoRol: Record<NombreRol, TonoChip> = {
  ADMINISTRADOR: "verde",
  MOSTRADOR: "ambar",
  INVENTARIO: "gris",
};

export default async function PersonalPage({ searchParams }: Props) {
  const { usuario } = await requirePermiso("personal.ver");
  const puedeGestionar = codigosDePermisos(usuario).includes("personal.gestionar");

  const { q, rol: rolParam, creado, correo } = await searchParams;
  const texto = q?.trim() ?? "";

  const roles = await usuarioRepository.listarRoles();
  const rolFiltrado = roles.find((r) => r.nombre === rolParam);
  const personal = await usuarioRepository.listar({ texto, idRol: rolFiltrado?.id });

  // Los filtros se conservan entre sí (buscar dentro de un rol, cambiar de rol sin perder la búsqueda).
  function href(rol: NombreRol | null): string {
    const params = new URLSearchParams();
    if (texto) params.set("q", texto);
    if (rol) params.set("rol", rol);
    const qs = params.toString();
    return qs ? `/personal?${qs}` : "/personal";
  }

  return (
    <>
      <EncabezadoPagina
        seccion="Administración"
        titulo="Personal bibliotecario"
        acciones={
          puedeGestionar && (
            <Link
              href="/personal/nuevo"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1D5C4B] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#174a3c]"
            >
              <Plus size={16} aria-hidden="true" />
              Registrar personal
            </Link>
          )
        }
      />

      {creado === "1" && (
        <div
          role="status"
          className={
            correo === "0"
              ? "mb-5 rounded-lg border border-[#F0D9A8] bg-[#FDF3E0] px-3.5 py-2.5 text-sm text-[#B54708]"
              : "mb-5 rounded-lg border border-[#BFD9D1] bg-[#E8F1EC] px-3.5 py-2.5 text-sm text-[#1D5C4B]"
          }
        >
          {correo === "0"
            ? "Personal registrado, pero no se pudo enviar el correo de bienvenida. Comparte la contraseña temporal directamente."
            : "Personal registrado correctamente. Se envió un correo con sus credenciales."}
        </div>
      )}

      <section className="rounded-2xl border border-[#DDE4E0] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE4E0] p-4 sm:p-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por rol">
            {[{ valor: null, etiqueta: "Todos" }, ...roles.map((r) => ({ valor: r.nombre, etiqueta: nombreDeRol[r.nombre] }))].map((f) => {
              const activo = (rolFiltrado?.nombre ?? null) === f.valor;
              return (
                <Link
                  key={f.etiqueta}
                  href={href(f.valor)}
                  aria-current={activo ? "true" : undefined}
                  className={
                    activo
                      ? "rounded-full bg-[#1D5C4B] px-3.5 py-1.5 text-xs font-semibold text-white"
                      : "rounded-full border border-[#DDE4E0] px-3.5 py-1.5 text-xs font-semibold text-[#1B2D27] hover:bg-[#F3F7F5]"
                  }
                >
                  {f.etiqueta}
                </Link>
              );
            })}
          </div>

          <form action="/personal" method="get" role="search" className="relative w-full sm:w-72">
            {rolFiltrado && <input type="hidden" name="rol" value={rolFiltrado.nombre} />}
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9AA8A2]"
            />
            <input
              type="search"
              name="q"
              defaultValue={texto}
              placeholder="Nombre, documento o correo"
              aria-label="Buscar personal"
              className="h-10 w-full rounded-xl border border-[#DDE4E0] bg-[#F6F4EF] pl-10 pr-3 text-sm text-[#1B2D27] placeholder:text-[#9AA8A2] focus:border-[#1D5C4B] focus:outline-none focus:ring-2 focus:ring-[#1D5C4B]/15"
            />
          </form>
        </div>

        <p className="border-b border-[#EEF2F0] px-5 py-3 text-sm text-[#7A8B85]">
          {personal.length} {personal.length === 1 ? "persona" : "personas"}
          {texto && <> para “{texto}”</>}
        </p>

        {personal.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-[#7A8B85]">
            {texto || rolFiltrado ? "No se encontró personal con ese filtro." : "Todavía no hay personal registrado."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">
                  <th className="px-5 py-3">Persona</th>
                  <th className="px-5 py-3">Documento</th>
                  <th className="px-5 py-3">Rol</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3">Alta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {personal.map((p) => (
                  <tr key={p.idPersistido} className="hover:bg-[#F8FAF9]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar iniciales={iniciales(p.nombres, p.apellidos)} />
                        <div className="min-w-0">
                          <Link
                            href={`/personal/${p.idPersistido}`}
                            className="font-semibold text-[#1B2D27] hover:text-[#1D5C4B] hover:underline"
                          >
                            {p.nombre}
                          </Link>
                          <p className="truncate text-xs text-[#7A8B85]">{p.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-[#1B2D27]">
                      <span className="text-xs text-[#7A8B85]">{p.tipoDocumento}</span> {p.numeroDocumento}
                    </td>
                    <td className="px-5 py-3.5">
                      <Chip tono={tonoRol[p.rolActual.nombre]}>{nombreDeRol[p.rolActual.nombre]}</Chip>
                    </td>
                    <td className="px-5 py-3.5">
                      {!p.activo ? (
                        <Chip tono="rojo">Inactivo</Chip>
                      ) : p.debeCambiarPassword ? (
                        <Chip tono="ambar">Contraseña pendiente</Chip>
                      ) : (
                        <Chip tono="verde">Activo</Chip>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-[#1B2D27]">{fechaHora(p.fechaCreacion)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
