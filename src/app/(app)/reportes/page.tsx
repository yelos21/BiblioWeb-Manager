// Ruta: /reportes — carpeta: src/app/(app)/reportes/page.tsx
import Link from "next/link";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import Chip from "@/components/ui/Chip";
import { fechaDia, fechaHora } from "@/lib/formato";
import { requirePermiso } from "@/lib/session";
import { reporteRepository } from "@/repositories/Reporte.repository";
import { hoyISO } from "@/services/reporte.service";
import FormularioReporte from "./FormularioReporte";

export const instant = false;

const POR_PAGINA = 10;

type Props = { searchParams: Promise<{ pagina?: string }> };

export default async function ReportesPage({ searchParams }: Props) {
  await requirePermiso("reportes.ver");

  const { pagina: paginaParam } = await searchParams;
  const pagina = Math.max(Number.parseInt(paginaParam ?? "1", 10) || 1, 1);

  const { reportes, total } = await reporteRepository.listar({ pagina, porPagina: POR_PAGINA });
  const totalPaginas = Math.max(Math.ceil(total / POR_PAGINA), 1);

  // Valores por defecto del formulario: del día 1 del mes actual a hoy (calendario de la biblioteca).
  const hasta = hoyISO();
  const desde = `${hasta.slice(0, 8)}01`;

  return (
    <>
      <EncabezadoPagina seccion="Administración" titulo="Reportes" />

      <div className="space-y-6">
        <FormularioReporte desdeInicial={desde} hastaInicial={hasta} hoy={hasta} />

        <section className="rounded-2xl border border-[#DDE4E0] bg-white shadow-sm">
          <header className="border-b border-[#DDE4E0] px-5 py-4">
            <h2 className="font-display text-lg font-normal text-[#1B2D27]">Reportes generados</h2>
            <p className="mt-0.5 text-xs text-[#7A8B85]">
              {total} {total === 1 ? "reporte" : "reportes"}
            </p>
          </header>

          {reportes.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-[#7A8B85]">Todavía no se ha generado ningún reporte.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">
                    <th className="px-5 py-3">Generado</th>
                    <th className="px-5 py-3">Tipo</th>
                    <th className="px-5 py-3">Periodo</th>
                    <th className="px-5 py-3">Por</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0]">
                  {reportes.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8FAF9]">
                      <td className="whitespace-nowrap px-5 py-3.5 text-[#1B2D27]">{fechaHora(r.fechaGeneracion)}</td>
                      <td className="px-5 py-3.5">
                        <Chip tono={r.tipo === "OPERACION" ? "verde" : "gris"}>
                          {r.tipo === "OPERACION" ? "Operación" : "Sistema"}
                        </Chip>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-[#1B2D27]">
                        {fechaDia(r.periodoInicio)} – {fechaDia(r.periodoFin)}
                      </td>
                      <td className="px-5 py-3.5 text-[#1B2D27]">{r.nombreUsuario}</td>
                      <td className="px-5 py-3.5 text-right">
                        <Link href={`/reportes/${r.id}`} className="font-semibold text-[#1D5C4B] hover:underline">
                          Ver
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPaginas > 1 && (
            <nav aria-label="Paginación" className="flex items-center justify-between border-t border-[#DDE4E0] px-5 py-3 text-sm">
              <span className="text-[#7A8B85]">
                Página {pagina} de {totalPaginas}
              </span>
              <div className="flex gap-2">
                {pagina > 1 && (
                  <Link
                    href={pagina - 1 === 1 ? "/reportes" : `/reportes?pagina=${pagina - 1}`}
                    className="rounded-lg border border-[#DDE4E0] px-3 py-1.5 font-semibold text-[#1B2D27] hover:bg-[#F3F7F5]"
                  >
                    Anterior
                  </Link>
                )}
                {pagina < totalPaginas && (
                  <Link
                    href={`/reportes?pagina=${pagina + 1}`}
                    className="rounded-lg border border-[#DDE4E0] px-3 py-1.5 font-semibold text-[#1B2D27] hover:bg-[#F3F7F5]"
                  >
                    Siguiente
                  </Link>
                )}
              </div>
            </nav>
          )}
        </section>
      </div>
    </>
  );
}
