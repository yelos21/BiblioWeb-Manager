"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/button";
import { levantarSancion } from "./actions";

type Props = {
  id: number;
  lector: string;
  multasPendientes: number;
};

export default function AccionLevantar({ id, lector, multasPendientes }: Props) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bloqueada = multasPendientes > 0;

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const resultado = await levantarSancion(id);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setAbierto(false);
      router.refresh();
    } catch {
      setError("Ocurrió un error inesperado. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={bloqueada}
        title={bloqueada ? "Paga o condona primero las multas pendientes del lector." : undefined}
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1D5C4B] transition hover:bg-[#F3F7F5] disabled:cursor-not-allowed disabled:text-[#A3B0AB] disabled:hover:bg-transparent"
      >
        Levantar
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Levantar sanción"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 text-left"
        >
          <form
            onSubmit={enviar}
            noValidate
            className="w-full max-w-md rounded-2xl border border-[#DDE4E0] bg-white p-6 shadow-xl"
          >
            <h3 className="font-display text-lg font-normal text-[#1B2D27]">Levantar sanción</h3>
            <p className="mt-1 text-sm text-[#7A8B85]">{lector}</p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <p className="mt-5 text-sm text-[#1B2D27]">
              El lector podrá volver a pedir libros prestados. Esta acción queda registrada en la auditoría y no se
              puede deshacer.
            </p>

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
                Confirmar
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}