import { Undo2 } from "lucide-react";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import TarjetaInfo from "@/components/ui/TarjetaInfo";
import { requirePermiso } from "@/lib/session";
import FormularioDevolucion from "./FormularioDevolucion";

export const instant = false;

export default async function RegistrarDevolucionPage() {
  await requirePermiso("devoluciones.registrar");

  return (
    <>
      <EncabezadoPagina seccion="Circulación" titulo="Registrar devolución" />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <FormularioDevolucion />

        <TarjetaInfo icono={<Undo2 size={18} aria-hidden="true" />} titulo="Revisión del ejemplar">
          Registra cualquier daño visible antes de finalizar la devolución. Si hubo retraso, se genera la multa y se
          aplica la sanción; un ejemplar deteriorado pasa a reparación.
        </TarjetaInfo>
      </div>
    </>
  );
}
