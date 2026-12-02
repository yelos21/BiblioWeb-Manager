
import Link from "next/link";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import Chip, { type TonoChip } from "@/components/ui/Chip";
import { dinero, fechaHora } from "@/lib/formato";
import { codigosDePermisos } from "@/lib/permisos";
import { requirePermiso } from "@/lib/session";
import type { EstadoMulta } from "@/models/Enums";
import { clienteRepository } from "@/repositories/Cliente.repository";
import { multaRepository } from "@/repositories/Multa.repository";
import AccionesMulta from "./AccionesMulta";

export const instant = false;

const POR_PAGINA = 15;

type Props = { searchParams: Promise<{ estado?: string; cliente?: string; pagina?: string }> };

const ESTADOS_VALIDOS: EstadoMulta[] = ["PENDIENTE", "PAGADA", "CONDONADA"];

const FILTROS: { valor: EstadoMulta | null; etiqueta: string }[] = [
  { valor: null, etiqueta: "Todas" },
  { valor: "PENDIENTE", etiqueta: "Pendientes" },
  { valor: "PAGADA", etiqueta: "Pagadas" },
  { valor: "CONDONADA", etiqueta: "Condonadas" },
];

const tonoMulta: Record<EstadoMulta, { tono: TonoChip; etiqueta: string }> = {
  PENDIENTE: { tono: "ambar", etiqueta: "Pendiente" },
  PAGADA: { tono: "verde", etiqueta: "Pagada" },
  CONDONADA: { tono: "gris", etiqueta: "Condonada" },
};

export default async function MultasPage({ searchParams }: Props) {
  const { usuario } = await requirePermiso("multas.ver");
  const puedeGestionar = codigosDePermisos(usuario).includes("multas.gestionar");

  const { estado: estadoParam, cliente: clienteParam, pagina: paginaParam } = await searchParams;
  const estado = ESTADOS_VALIDOS.find((e) => e === estadoParam);
  const idClienteNum = Number(clienteParam);
  const idCliente = Number.isInteger(idClienteNum) && idClienteNum >= 1 ? idClienteNum : undefined;
  const pagina = Math.max(Number.parseInt(paginaParam ?? "1", 10) || 1, 1);

  const { multas, total } = await multaRepository.listar({ estado, idCliente, pagina, porPagina: POR_PAGINA });
  const totalPaginas = Math.max(Math.ceil(total / POR_PAGINA), 1);


  const idsLectores = [...new Set([...multas.map((m) => m.idCliente), ...(idCliente ? [idCliente] : [])])];
  const lectores = new Map(
    (await Promise.all(idsLectores.map((id) => clienteRepository.buscarPorId(id)))).flatMap((c) =>
      c && c.id !== null ? [[c.id, c] as const] : [],
    ),
  );
  const lectorFiltrado = idCliente ? lectores.get(idCliente) : undefined;

  function href(cambios: { estado?: EstadoMulta | null; pagina?: number }): string {
    const params = new URLSearchParams();
    const e = cambios.estado === undefined ? estado : cambios.estado;
    if (e) params.set("estado", e);
    if (idCliente) params.set("cliente", String(idCliente));
    if (cambios.pagina && cambios.pagina > 1) params.set("pagina", String(cambios.pagina));
    const qs = params.toString();
    return qs ? `/multas?${qs}` : "/multas";
  }


  function hrefSinLector(): string {
    return estado ? `/multas?estado=${estado}` : "/multas";
  }

  return (
    <>
      <EncabezadoPagina seccion="Circulación" titulo="Multas" />

      <section className="rounded-2xl border border-[#DDE4E0] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE4E0] p-4 sm:p-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
            {FILTROS.map((f) => {
              const activo = (estado ?? null) === f.valor;
              return (
                <Link
                  key={f.etiqueta}
                  href={href({ estado: f.valor })}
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

          <p className="text-sm text-[#7A8B85]">
            {total} {total === 1 ? "multa" : "multas"}
            {lectorFiltrado && (
              <>
                {" "}
                de {lectorFiltrado.nombre} ·{" "}
                <Link href={hrefSinLector()} className="font-semibold text-[#1D5C4B] hover:underline">
                  Quitar filtro
                </Link>
              </>
            )}
          </p>
        </div>

        {multas.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-[#7A8B85]">
            {estado || idCliente ? "No hay multas con ese filtro." : "Todavía no hay multas registradas."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">
                  <th className="px-5 py-3">Generada</th>
                  <th className="px-5 py-3">Lector</th>
                  <th className="px-5 py-3">Concepto</th>
                  <th className="px-5 py-3">Monto</th>
                  <th className="px-5 py-3">Estado</th>
                  {puedeGestionar && <th className="px-5 py-3 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {multas.map((m) => {
                  const lector = lectores.get(m.idCliente);
                  const e = tonoMulta[m.estado];
                  return (
                    <tr key={m.id ?? m.idDevolucion} className="hover:bg-[#F8FAF9]">
                      <td className="px-5 py-3.5 text-[#1B2D27]">{fechaHora(m.fechaGeneracion)}</td>
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/lectores/${m.idCliente}`}
                          className="font-semibold text-[#1B2D27] hover:text-[#1D5C4B] hover:underline"
                        >
                          {lector?.nombre ?? `Lector ${m.idCliente}`}
                        </Link>
                        {lector?.credencial != null && (
                          <p className="text-xs text-[#7A8B85]">Credencial n.º {lector.credencial}</p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-[#1B2D27]">
                        {m.concepto === "RETRASO"
                          ? `Retraso de ${m.diasRetraso} ${m.diasRetraso === 1 ? "día" : "días"}`
                          : "Daño"}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#1B2D27]">{dinero(m.monto)}</td>
                      <td className="px-5 py-3.5">
                        <Chip tono={e.tono}>{e.etiqueta}</Chip>
                        {m.estado === "PAGADA" && m.fechaPago && (
                          <p className="mt-1 text-xs text-[#7A8B85]">{fechaHora(m.fechaPago)}</p>
                        )}
                      </td>
                      {puedeGestionar && (
                        <td className="px-5 py-3.5 text-right">
                          {m.estado === "PENDIENTE" && m.id !== null && (
                            <AccionesMulta
                              id={m.id}
                              monto={dinero(m.monto)}
                              lector={lector?.nombre ?? `Lector ${m.idCliente}`}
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

        {totalPaginas > 1 && (
          <nav
            aria-label="Paginación"
            className="flex items-center justify-between border-t border-[#DDE4E0] px-5 py-3 text-sm"
          >
            <span className="text-[#7A8B85]">
              Página {pagina} de {totalPaginas}
            </span>
            <div className="flex gap-2">
              {pagina > 1 && (
                <Link
                  href={href({ pagina: pagina - 1 })}
                  className="rounded-lg border border-[#DDE4E0] px-3 py-1.5 font-semibold text-[#1B2D27] hover:bg-[#F3F7F5]"
                >
                  Anterior
                </Link>
              )}
              {pagina < totalPaginas && (
                <Link
                  href={href({ pagina: pagina + 1 })}
                  className="rounded-lg border border-[#DDE4E0] px-3 py-1.5 font-semibold text-[#1B2D27] hover:bg-[#F3F7F5]"
                >
                  Siguiente
                </Link>
              )}
            </div>
          </nav>
        )}
      </section>
    </>
  );
}
