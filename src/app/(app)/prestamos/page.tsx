import { BookPlus } from "lucide-react";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import TarjetaInfo from "@/components/ui/TarjetaInfo";
import { requirePermiso } from "@/lib/session";
import { reglaRepository } from "@/repositories/Regla.repository";
import FormularioPrestamo from "./FormularioPrestamo";

export const instant = false;

export default async function RegistrarPrestamoPage() {
  await requirePermiso("prestamos.registrar");

  const regla = await reglaRepository.obtenerVigente().catch(() => null);

  return (
    <>
      <EncabezadoPagina seccion="Circulación" titulo="Registrar nuevo préstamo" />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {regla ? (
          <FormularioPrestamo diasPrestamo={regla.diasPrestamo} />
        ) : (
          <section className="rounded-2xl border border-[#DDE4E0] bg-white p-6 shadow-sm sm:p-8">
            <h2 className="font-display text-xl font-normal text-[#1B2D27]">Falta la regla de préstamo</h2>
            <p className="mt-2 text-sm text-[#7A8B85]">
              No hay una regla de préstamo vigente, así que por ahora no se pueden registrar préstamos. Avisa al
              administrador.
            </p>
          </section>
        )}

        <TarjetaInfo icono={<BookPlus size={18} aria-hidden="true" />} titulo="Antes de prestar">
          El lector debe estar habilitado y no tener multas pendientes ni préstamos vencidos.
          {regla && (
            <>
              {" "}
              Cada lector puede tener hasta {regla.maxPrestamosPorCliente} préstamos activos.
            </>
          )}
        </TarjetaInfo>
      </div>
    </>
  );
}