"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import { generarReporte, type CampoReporte, type DatosReporte } from "./actions";

const TIPOS = [
  { valor: "OPERACION", etiqueta: "Operación (préstamos, devoluciones y multas)" },
  { valor: "SISTEMA", etiqueta: "Sistema (catálogo, inventario y personal)" },
];

type Props = { desdeInicial: string; hastaInicial: string; hoy: string };

type ErrorForm = { mensaje: string; campo?: CampoReporte };

export default function FormularioReporte({ desdeInicial, hastaInicial, hoy }: Props) {
  const router = useRouter();
  const [datos, setDatos] = useState<DatosReporte>({ tipo: "OPERACION", desde: desdeInicial, hasta: hastaInicial });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorForm | null>(null);

  function cambiar(campo: CampoReporte) {
    return (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setDatos((d) => ({ ...d, [campo]: e.target.value }));
    };
  }

  function errorDe(campo: CampoReporte): string | undefined {
    return error?.campo === campo ? error.mensaje : undefined;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const r = await generarReporte(datos);
      if (!r.ok) {
        setError({ mensaje: r.error, campo: r.campo });
        return;
      }
      router.push(`/reportes/${r.id}`);
    } catch {
      setError({ mensaje: "Ocurrió un error inesperado al generar el reporte." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-2xl border border-[#DDE4E0] bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="mb-6 border-b border-[#DDE4E0] pb-5">
        <h2 className="font-display text-xl font-normal text-[#1B2D27]">Generar reporte</h2>
        <p className="mt-1 text-sm text-[#7A8B85]">Elige el tipo y el periodo que quieres consultar.</p>
      </div>

      {error && !error.campo && (
        <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error.mensaje}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Select
            id="tipo"
            label="Tipo de reporte"
            required
            opciones={TIPOS}
            value={datos.tipo}
            onChange={cambiar("tipo")}
            error={errorDe("tipo")}
            hint={
              datos.tipo === "SISTEMA"
                ? "El reporte de sistema muestra el estado actual; el periodo solo identifica el reporte."
                : undefined
            }
          />
        </div>
        <Input
          id="desde"
          label="Desde"
          type="date"
          max={hoy}
          required
          value={datos.desde}
          onChange={cambiar("desde")}
          error={errorDe("desde")}
        />
        <Input
          id="hasta"
          label="Hasta"
          type="date"
          max={hoy}
          required
          value={datos.hasta}
          onChange={cambiar("hasta")}
          error={errorDe("hasta")}
        />
      </div>

      <div className="mt-8 flex justify-end border-t border-[#DDE4E0] pt-5">
        <Button type="submit" variant="primary" loading={loading} leftIcon={<FileText size={16} />}>
          Generar reporte
        </Button>
      </div>
    </form>
  );
}
