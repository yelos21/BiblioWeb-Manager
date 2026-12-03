// Ruta: /reportes/[id] — carpeta: src/app/(app)/reportes/[id]/page.tsx
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import Button from "@/components/ui/button";
import Chip from "@/components/ui/Chip";
import { dinero, fechaDia, fechaHora } from "@/lib/formato";
import { requirePermiso } from "@/lib/session";
import { reporteRepository } from "@/repositories/Reporte.repository";
import { cargarReporte, resumenLegible, type FilaResumen } from "@/services/reporte.service";

export const instant = false;

type Props = { params: Promise<{ id: string }> };

function formatear(f: FilaResumen): string {
  return f.tipo === "dinero" ? dinero(f.valor) : f.valor.toLocaleString("es-MX");
}

export default async function ReporteDetallePage({ params }: Props) {
  await requirePermiso("reportes.ver");

  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id < 1) notFound();

  const registro = await reporteRepository.buscarPorId(id);
  if (!registro) notFound();

  // Los números se calculan ahora, con los datos actuales, y se etiquetan para mostrarlos.
  const resumen = await resumenLegible(await cargarReporte(registro));

  return (
    <>
      <EncabezadoPagina
        seccion="Reportes"
        titulo={resumen.titulo}
        acciones={
          <div className="flex flex-wrap gap-3">
            <Button href="/reportes" variant="secondary">
              Volver
            </Button>
            {/* <a> y no <Link>: es una descarga de archivo, no una navegación de la app. */}
            <a
              href={`/reportes/${registro.id}/csv`}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1D5C4B] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#174a3c]"
            >
              <Download size={16} aria-hidden="true" />
              Descargar CSV
            </a>
          </div>
        }
      />

      <div className="space-y-6">
        <section className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-[#DDE4E0] bg-white px-5 py-4 text-sm shadow-sm">
          <Chip tono={registro.tipo === "OPERACION" ? "verde" : "gris"}>
            {registro.tipo === "OPERACION" ? "Operación" : "Sistema"}
          </Chip>
          <span className="text-[#1B2D27]">
            <span className="text-[#7A8B85]">Periodo:</span> {fechaDia(registro.periodoInicio)} –{" "}
            {fechaDia(registro.periodoFin)}
          </span>
          <span className="text-[#1B2D27]">
            <span className="text-[#7A8B85]">Generado por:</span> {registro.nombreUsuario}
          </span>
          <span className="text-[#1B2D27]">
            <span className="text-[#7A8B85]">el</span> {fechaHora(registro.fechaGeneracion)}
          </span>
        </section>

        {resumen.nota && (
          <p className="rounded-lg border border-[#BFD9D1] bg-[#E8F1EC] px-3.5 py-2.5 text-sm text-[#1D5C4B]">
            {resumen.nota}
          </p>
        )}

        {resumen.secciones.map((s) => (
          <section key={s.titulo} className="rounded-2xl border border-[#DDE4E0] bg-white shadow-sm">
            <header className="border-b border-[#DDE4E0] px-5 py-4">
              <h2 className="font-display text-lg font-normal text-[#1B2D27]">{s.titulo}</h2>
            </header>
            {s.filas.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-[#7A8B85]">Sin datos en este periodo.</p>
            ) : (
              <dl className="divide-y divide-[#EEF2F0]">
                {s.filas.map((f) => (
                  <div key={f.concepto} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
                    <dt className="text-[#5E6E68]">{f.concepto}</dt>
                    <dd className="font-semibold text-[#1B2D27]">{formatear(f)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
