"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import { condonarMulta, pagarMulta, type ResultadoAccion } from "./actions";

type Props = {
  id: number;
  monto: string;
  lector: string;
};

type Modo = "pagar" | "condonar" | null;

const boton =
  "rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1D5C4B] transition hover:bg-[#F3F7F5] disabled:opacity-50";

export default function AccionesMulta({ id, monto, lector }: Props) {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>(null);
  const [motivo, setMotivo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function abrir(m: Exclude<Modo, null>) {
    setError(null);
    setMotivo("");
    setModo(m);
  }

  async function ejecutar(accion: () => Promise<ResultadoAccion>) {
    setError(null);
    setLoading(true);
    try {
      const resultado = await accion();
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setModo(null);
      router.refresh();
    } catch {
      setError("Ocurrió un error inesperado. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void ejecutar(() => (modo === "pagar" ? pagarMulta(id) : condonarMulta(id, motivo)));
  }

  return (
    <>
      <div className="flex justify-end gap-1">
        <button type="button" className={boton} onClick={() => abrir("pagar")}>
          Pagar
        </button>
        <button type="button" className={boton} onClick={() => abrir("condonar")}>
          Condonar
        </button>
      </div>

      {modo !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={modo === "pagar" ? "Registrar pago" : "Condonar multa"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 text-left"
        >
          <form
            onSubmit={enviar}
            noValidate
            className="w-full max-w-md rounded-2xl border border-[#DDE4E0] bg-white p-6 shadow-xl"
          >
            <h3 className="font-display text-lg font-normal text-[#1B2D27]">
              {modo === "pagar" ? "Registrar pago" : "Condonar multa"}
            </h3>
            <p className="mt-1 text-sm text-[#7A8B85]">
              {lector} · {monto}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <div className="mt-5 grid gap-4">
              {modo === "pagar" ? (
                <p className="text-sm text-[#1B2D27]">
                  Confirma que recibiste el pago de {monto}. La multa quedará como pagada y no se podrá deshacer.
                </p>
              ) : (
                <>
                  <Input
                    id={`motivo-condonar-${id}`}
                    label="Motivo de la condonación"
                    placeholder="Ej. Autorizado por la coordinación"
                    autoComplete="off"
                    maxLength={200}
                    required
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                  />
                  <p className="text-sm text-[#7A8B85]">
                    La multa quedará condonada y no se podrá deshacer. El motivo se guarda en la auditoría.
                  </p>
                </>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-3 border-t border-[#DDE4E0] pt-5">
              <button
                type="button"
                disabled={loading}
                onClick={() => setModo(null)}
                className="h-11 rounded-xl border border-[#DDE4E0] px-5 text-sm font-semibold text-[#1B2D27] transition hover:bg-[#F3F7F5] disabled:opacity-50"
              >
                Cancelar
              </button>
              <Button type="submit" variant="primary" loading={loading}>
                {modo === "pagar" ? "Confirmar pago" : "Confirmar condonación"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}