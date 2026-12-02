
import Link from "next/link";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import Chip from "@/components/ui/Chip";
import { fechaDia } from "@/lib/formato";
import { codigosDePermisos } from "@/lib/permisos";
import { requirePermiso } from "@/lib/session";
import { clienteRepository } from "@/repositories/Cliente.repository";
import { multaRepository } from "@/repositories/Multa.repository";
import { sancionRepository } from "@/repositories/Sancion.repository";
import AccionLevantar from "./AccionLevantar";

export const instant = false;

type Props = { searchParams: Promise<{ cliente?: string }> };

export default async function SancionesPage({ searchParams }: Props) {
  const { usuario } = await requirePermiso("multas.ver");
  const puedeGestionar = codigosDePermisos(usuario).includes("multas.gestionar");

  const { cliente: clienteParam } = await searchParams;
  const idClienteNum = Number(clienteParam);
  const idCliente = Number.isInteger(idClienteNum) && idClienteNum >= 1 ? idClienteNum : undefined;

  const sanciones = idCliente
    ? await sancionRepository.listarVigentesPorCliente(idCliente)
    : await sancionRepository.listarVigentes();

  // Un solo lookup por lector, aunque tenga varias sanciones vigentes.
  const idsLectores = [...new Set(sanciones.map((s) => s.idCliente))];
  const datosLector = new Map(
    await Promise.all(
      idsLectores.map(async (id) => {
        const [cliente, multasPendientes] = await Promise.all([
          clienteRepository.buscarPorId(id),
          multaRepository.contarPendientesPorCliente(id),
        ]);
        return [id, { cliente, multasPendientes }] as const;
      }),
    ),
  );

  return (
    <>
      <EncabezadoPagina seccion="Circulación" titulo="Sanciones vigentes" />

      <section className="rounded-2xl border border-[#DDE4E0] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE4E0] p-4 sm:p-5">
          <p className="text-sm text-[#7A8B85]">
            {sanciones.length} {sanciones.length === 1 ? "sanción vigente" : "sanciones vigentes"}
            {idCliente && (
              <>
                {" "}
                de este lector ·{" "}
                <Link href="/sanciones" className="font-semibold text-[#1D5C4B] hover:underline">
                  Ver todas
                </Link>
              </>
            )}
          </p>
          <p className="text-xs text-[#7A8B85]">
            Para levantar una sanción, el lector no debe tener multas pendientes.
          </p>
        </div>

        {sanciones.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-[#7A8B85]">No hay sanciones vigentes.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">
                  <th className="px-5 py-3">Lector</th>
                  <th className="px-5 py-3">Motivo</th>
                  <th className="px-5 py-3">Desde</th>
                  <th className="px-5 py-3">Hasta</th>
                  <th className="px-5 py-3">Multas pendientes</th>
                  {puedeGestionar && <th className="px-5 py-3 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {sanciones.map((s) => {
                  const datos = datosLector.get(s.idCliente);
                  const nombre = datos?.cliente?.nombre ?? `Lector ${s.idCliente}`;
                  const pendientes = datos?.multasPendientes ?? 0;
                  return (
                    <tr key={s.id ?? `${s.idCliente}-${s.fechaInicio.getTime()}`} className="hover:bg-[#F8FAF9]">
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/lectores/${s.idCliente}`}
                          className="font-semibold text-[#1B2D27] hover:text-[#1D5C4B] hover:underline"
                        >
                          {nombre}
                        </Link>
                        {datos?.cliente?.credencial != null && (
                          <p className="text-xs text-[#7A8B85]">Credencial n.º {datos.cliente.credencial}</p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-[#1B2D27]">{s.motivo}</td>
                      <td className="px-5 py-3.5 text-[#1B2D27]">{fechaDia(s.fechaInicio)}</td>
                      <td className="px-5 py-3.5 text-[#1B2D27]">{fechaDia(s.fechaFin)}</td>
                      <td className="px-5 py-3.5">
                        {pendientes > 0 ? (
                          <Link href={`/multas?estado=PENDIENTE&cliente=${s.idCliente}`}>
                            <Chip tono="ambar">
                              {pendientes} {pendientes === 1 ? "pendiente" : "pendientes"}
                            </Chip>
                          </Link>
                        ) : (
                          <Chip tono="verde">Ninguna</Chip>
                        )}
                      </td>
                      {puedeGestionar && (
                        <td className="px-5 py-3.5 text-right">
                          {s.id !== null && <AccionLevantar id={s.id} lector={nombre} multasPendientes={pendientes} />}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
