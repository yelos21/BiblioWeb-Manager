
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import Button from "@/components/ui/button";
import Chip, { type TonoChip } from "@/components/ui/Chip";
import { fechaDia } from "@/lib/formato";
import { codigosDePermisos } from "@/lib/permisos";
import { requirePermiso } from "@/lib/session";
import type { EstadoEjemplar, EstadoFisico } from "@/models/Enums";
import { categoriaRepository } from "@/repositories/Categoria.repository";
import { editorialRepository } from "@/repositories/Editorial.repository";
import { libroRepository } from "@/repositories/Libro.repository";
import AccionesEjemplar from "./AccionesEjemplar";
import AgregarEjemplares from "./AgregarEjemplares";

export const instant = false;

type Props = { params: Promise<{ id: string }> };

const tonoEstado: Record<EstadoEjemplar, { tono: TonoChip; etiqueta: string }> = {
  DISPONIBLE: { tono: "verde", etiqueta: "Disponible" },
  PRESTADO: { tono: "ambar", etiqueta: "Prestado" },
  EN_REPARACION: { tono: "gris", etiqueta: "En reparación" },
  BAJA: { tono: "rojo", etiqueta: "Baja" },
};

const etiquetaFisico: Record<EstadoFisico, string> = {
  NUEVO: "Nuevo",
  BUENO: "Bueno",
  REGULAR: "Regular",
  DETERIORADO: "Deteriorado",
};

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

function Contador({ etiqueta, valor }: { etiqueta: string; valor: number }) {
  return (
    <div className="rounded-2xl border border-[#DDE4E0] bg-white p-5 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">{etiqueta}</p>
      <p className="font-display mt-1 text-3xl text-[#1B2D27]">{valor}</p>
    </div>
  );
}

const th = "px-5 py-3";
const td = "px-5 py-3.5";

export default async function DetalleLibroPage({ params }: Props) {
  const { usuario } = await requirePermiso("catalogo.ver");
  const puedeGestionar = codigosDePermisos(usuario).includes("catalogo.gestionar");

  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id < 1) notFound();

  const libro = await libroRepository.buscarPorId(id);
  if (!libro) notFound();

  const [autoresPorLibro, categoria, editorial] = await Promise.all([
    libroRepository.autoresDeLibros([id]),
    categoriaRepository.buscarPorId(libro.idCategoria),
    editorialRepository.buscarPorId(libro.idEditorial),
  ]);
  const autores = (autoresPorLibro.get(id) ?? []).map((a) => a.nombre);

  const ejemplares = libro.listaEjemplares;
  const cuenta = (estado: EstadoEjemplar) => ejemplares.filter((e) => e.estado === estado).length;

  return (
    <>
      <EncabezadoPagina
        seccion={`ISBN ${libro.isbn}`}
        titulo={libro.titulo}
        acciones={
          <div className="flex gap-3">
            {puedeGestionar && <AgregarEjemplares idLibro={id} />}
            <Button href="/inventario" variant="secondary">
              Volver
            </Button>
          </div>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <Tarjeta titulo="Datos del libro">
            <dl className="grid gap-5 p-5 sm:grid-cols-2">
              <Dato etiqueta="Autor(es)">{autores.join(", ") || "—"}</Dato>
              <Dato etiqueta="Editorial">{editorial?.nombre ?? "—"}</Dato>
              <Dato etiqueta="Categoría">{categoria?.nombre ?? "—"}</Dato>
              <Dato etiqueta="Año de publicación">{libro.anioPublicacion ?? "—"}</Dato>
              {libro.descripcion && (
                <div className="sm:col-span-2">
                  <Dato etiqueta="Descripción">{libro.descripcion}</Dato>
                </div>
              )}
            </dl>
          </Tarjeta>

          <Tarjeta titulo="Ejemplares" subtitulo={`${ejemplares.length} registrados`}>
            {ejemplares.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-[#7A8B85]">Este libro todavía no tiene ejemplares.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead>
                    <tr className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">
                      <th className={th}>Código</th>
                      <th className={th}>Ubicación</th>
                      <th className={th}>Estado físico</th>
                      <th className={th}>Adquirido</th>
                      <th className={th}>Estado</th>
                      {puedeGestionar && <th className={`${th} text-right`}>Acciones</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F0]">
                    {ejemplares.map((e) => {
                      const estado = tonoEstado[e.estado];
                      return (
                        <tr key={e.codigoInventario}>
                          <td className={`${td} font-semibold text-[#1B2D27]`}>{e.codigoInventario}</td>
                          <td className={td}>{e.ubicacion ?? "—"}</td>
                          <td className={td}>{etiquetaFisico[e.estadoFisico]}</td>
                          <td className={td}>{fechaDia(e.fechaAdquisicion)}</td>
                          <td className={td}>
                            <Chip tono={estado.tono}>{estado.etiqueta}</Chip>
                            {e.estado === "BAJA" && e.motivoBaja && (
                              <p className="mt-1 text-xs text-[#7A8B85]">{e.motivoBaja}</p>
                            )}
                          </td>
                          {puedeGestionar && (
                            <td className={`${td} text-right`}>
                              {e.id !== null && (
                                <AccionesEjemplar
                                  id={e.id}
                                  codigo={e.codigoInventario}
                                  ubicacion={e.ubicacion}
                                  estadoFisico={e.estadoFisico}
                                  estado={e.estado}
                                />
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
        </div>

        <aside className="space-y-4">
          <Contador etiqueta="Disponibles" valor={libro.contarEjemplaresDisponibles()} />
          <Contador etiqueta="Prestados" valor={cuenta("PRESTADO")} />
          <Contador etiqueta="En reparación" valor={cuenta("EN_REPARACION")} />
          <Contador etiqueta="Dados de baja" valor={cuenta("BAJA")} />
        </aside>
      </div>
    </>
  );
}
