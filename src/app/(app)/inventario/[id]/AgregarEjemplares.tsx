"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import { ubicaciones } from "@/lib/ubicaciones";
import { agregarEjemplares, type CampoNuevasCopias } from "./actions";

type Props = { idLibro: number };

type ErrorForm = { mensaje: string; campo?: CampoNuevasCopias };

export default function AgregarEjemplares({ idLibro }: Props) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [copias, setCopias] = useState("1");
  const [ubicacion, setUbicacion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorForm | null>(null);

  function abrir() {
    setError(null);
    setCopias("1");
    setUbicacion("");
    setAbierto(true);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const resultado = await agregarEjemplares(idLibro, { copias, ubicacion });
      if (!resultado.ok) {
        setError({ mensaje: resultado.error, campo: resultado.campo });
        return;
      }
      setAbierto(false);
      router.refresh();
    } catch {
      setError({ mensaje: "Ocurrió un error inesperado al agregar los ejemplares." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1D5C4B] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#174a3c]"
      >
        <Plus size={16} aria-hidden="true" />
        Agregar ejemplares
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Agregar ejemplares"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
        >
          <form
            onSubmit={handleSubmit}
            noValidate
            className="w-full max-w-md rounded-2xl border border-[#DDE4E0] bg-white p-6 shadow-xl"
          >
            <h3 className="font-display text-lg font-normal text-[#1B2D27]">Agregar ejemplares</h3>
            <p className="mt-1 text-sm text-[#7A8B85]">
              Las copias nuevas se registran como disponibles y en estado físico nuevo.
            </p>

            {error && !error.campo && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {error.mensaje}
              </div>
            )}

            <div className="mt-5 grid gap-5">
              <Input
                id="nuevas-copias"
                label="Número de ejemplares"
                placeholder="1"
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                required
                value={copias}
                onChange={(e) => setCopias(e.target.value)}
                error={error?.campo === "copias" ? error.mensaje : undefined}
              />
              <Select
                id="nuevas-ubicacion"
                label="Ubicación"
                placeholder="Seleccionar"
                required
                opciones={ubicaciones.map((u) => ({ valor: u.valor, etiqueta: u.etiqueta }))}
                value={ubicacion}
                onChange={(e) => setUbicacion(e.target.value)}
                error={error?.campo === "ubicacion" ? error.mensaje : undefined}
              />
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-[#DDE4E0] pt-5">
              <button
                type="button"
                disabled={loading}
                onClick={() => setAbierto(false)}
                className="h-11 rounded-xl border border-[#DDE4E0] px-5 text-sm font-semibold text-[#1B2D27] transition hover:bg-[#F3F7F5] disabled:opacity-50"
              >
                Cancelar
              </button>
              <Button type="submit" variant="primary" loading={loading}>
                Agregar
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}