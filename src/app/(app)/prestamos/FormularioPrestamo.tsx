"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Search } from "lucide-react";
import Button from "@/components/ui/button";
import Chip from "@/components/ui/Chip";
import Input from "@/components/ui/input";
import { buscarLectores, crearPrestamo, type LectorBuscado } from "./actions";

type CampoForm = "lector" | "codigoEjemplar" | "observaciones";
type ErrorForm = { mensaje: string; campo?: CampoForm };
type Exito = { idPrestamo: number; codigo: string; titulo: string; lector: string; vence: string };

type Props = {
  diasPrestamo: number;
};

function iniciales(nombre: string): string {
  return nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

export default function FormularioPrestamo({ diasPrestamo }: Props) {
  const router = useRouter();
  const [consulta, setConsulta] = useState("");
  const [resultados, setResultados] = useState<LectorBuscado[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [lector, setLector] = useState<LectorBuscado | null>(null);
  const [codigo, setCodigo] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorForm | null>(null);
  const [exito, setExito] = useState<Exito | null>(null);


  useEffect(() => {
    const q = consulta.trim();
    if (lector || q.length < 2) return;
    let cancelado = false;
    const temporizador = setTimeout(async () => {
      try {
        const encontrados = await buscarLectores(q);
        if (!cancelado) setResultados(encontrados);
      } catch {
        if (!cancelado) {
          setResultados([]);
          setError({ mensaje: "No se pudo buscar lectores. Inténtalo de nuevo." });
        }
      } finally {
        if (!cancelado) setBuscando(false);
      }
    }, 300);
    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [consulta, lector]);

  function errorDe(campo: CampoForm): string | undefined {
    return error?.campo === campo ? error.mensaje : undefined;
  }

  function cambiarConsulta(valor: string) {
    setConsulta(valor);
    if (valor.trim().length < 2) {
      setResultados([]);
      setBuscando(false);
    } else {
      setBuscando(true);
    }
  }

  function elegir(l: LectorBuscado) {
    setLector(l);
    setConsulta("");
    setResultados([]);
    setBuscando(false);
    setError(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setExito(null);
    setLoading(true);

    try {
      const result = await crearPrestamo({
        idCliente: lector?.id ?? null,
        codigoEjemplar: codigo,
        observaciones,
      });
      if (!result.ok) {
        setError({ mensaje: result.error, campo: result.campo });
        return;
      }
      setExito(result);
      setLector(null);
      setCodigo("");
      setObservaciones("");
      router.refresh();
    } catch {
      setError({ mensaje: "Ocurrió un error inesperado al registrar el préstamo." });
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
        <h2 className="font-display text-xl font-normal text-[#1B2D27]">Información requerida</h2>
        <p className="mt-1 text-sm text-[#7A8B85]">Asigna un ejemplar disponible a un lector registrado.</p>
      </div>

      {exito && (
        <div
          role="status"
          className="mb-5 rounded-lg border border-[#BFD9D1] bg-[#E8F1EC] px-3.5 py-2.5 text-sm text-[#1D5C4B]"
        >
          Préstamo n.º {exito.idPrestamo} registrado: «{exito.titulo}» ({exito.codigo}) para {exito.lector}. Vence el{" "}
          {exito.vence}.
        </div>
      )}

      {error && !error.campo && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {error.mensaje}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="buscar-lector" className="mb-1.5 block text-sm font-semibold text-[#1B2D27]">
            Lector
          </label>

          {lector ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#DDE4E0] bg-[#F6F4EF] p-3.5">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F1EC] text-sm font-semibold text-[#1D5C4B]"
                >
                  {iniciales(lector.nombre)}
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#1B2D27]">{lector.nombre}</p>
                  <p className="text-xs text-[#7A8B85]">
                    {lector.documento} · Credencial n.º {lector.credencial ?? "—"}
                  </p>
                  {lector.motivoBloqueo && <p className="mt-0.5 text-xs text-red-700">{lector.motivoBloqueo}</p>}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Chip tono={lector.motivoBloqueo ? "rojo" : "verde"}>
                  {lector.motivoBloqueo ? "No habilitado" : "Habilitado"}
                </Chip>
                <button
                  type="button"
                  onClick={() => setLector(null)}
                  className="text-xs font-semibold text-[#1D5C4B] hover:underline"
                >
                  Cambiar
                </button>
              </div>
            </div>
          ) : (
            <div className="relative">
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9AA8A2]"
              />
              <input
                id="buscar-lector"
                type="search"
                autoComplete="off"
                value={consulta}
                onChange={(e) => cambiarConsulta(e.target.value)}
                placeholder="Buscar lector por nombre o documento…"
                className="h-11 w-full rounded-xl border border-[#DDE4E0] bg-white pl-10 pr-3 text-sm text-[#1B2D27] placeholder:text-[#9AA8A2] focus:border-[#1D5C4B] focus:outline-none focus:ring-2 focus:ring-[#1D5C4B]/15"
              />

              {consulta.trim().length >= 2 && (
                <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-[#DDE4E0] bg-white py-1 shadow-lg">
                  {buscando && <li className="px-3.5 py-2.5 text-sm text-[#7A8B85]">Buscando…</li>}
                  {!buscando && resultados.length === 0 && (
                    <li className="px-3.5 py-2.5 text-sm text-[#7A8B85]">No se encontraron lectores.</li>
                  )}
                  {resultados.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => elegir(r)}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#F3F7F5]"
                      >
                        <span>
                          <span className="block text-sm font-semibold text-[#1B2D27]">{r.nombre}</span>
                          <span className="block text-xs text-[#7A8B85]">
                            {r.documento} · Credencial n.º {r.credencial ?? "—"}
                          </span>
                        </span>
                        {r.motivoBloqueo && <Chip tono="rojo">No habilitado</Chip>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {errorDe("lector") && <p className="mt-1.5 text-xs text-red-700">{errorDe("lector")}</p>}
        </div>

        <Input
          id="codigoEjemplar"
          label="Código del ejemplar"
          placeholder="Ej. BWM-00012-01"
          autoComplete="off"
          maxLength={30}
          required
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          error={errorDe("codigoEjemplar")}
        />
        <Input
          id="plazo"
          label="Plazo del préstamo"
          readOnly
          value={`${diasPrestamo} ${diasPrestamo === 1 ? "día" : "días"}`}
        />

        <div className="sm:col-span-2">
          <Input
            id="observaciones"
            label="Observaciones"
            placeholder="Añadir una nota opcional…"
            autoComplete="off"
            maxLength={500}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            error={errorDe("observaciones")}
          />
        </div>
      </div>

      <div className="mt-8 flex flex-wrap justify-end gap-3 border-t border-[#DDE4E0] pt-5">
        <Button href="/" variant="secondary" disabled={loading}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={loading}
          disabled={!lector || lector.motivoBloqueo !== null}
          leftIcon={<Check size={16} />}
        >
          Confirmar préstamo
        </Button>
      </div>
    </form>
  );
}