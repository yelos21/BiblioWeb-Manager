"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Check, Search } from "lucide-react";
import Button from "@/components/ui/button";
import Chip, { type TonoChip } from "@/components/ui/Chip";
import Input from "@/components/ui/input";
import Select from "@/components/ui/select";
import { buscarPrestamos, crearDevolucion, type CrearDevolucionResult, type PrestamoBuscado } from "./actions";

type CampoForm = "prestamo" | "fecha" | "estadoFisico" | "observaciones";
type ErrorForm = { mensaje: string; campo?: CampoForm };
type Exito = Extract<CrearDevolucionResult, { ok: true }>;

const ESTADOS_FISICOS = [
  { valor: "BUENO", etiqueta: "Bueno" },
  { valor: "REGULAR", etiqueta: "Regular" },
  { valor: "DETERIORADO", etiqueta: "Deteriorado (pasa a reparación)" },
];


function estadoChip(p: PrestamoBuscado): { tono: TonoChip; etiqueta: string } {
  if (p.diasRetraso > 0) {
    return { tono: "rojo", etiqueta: `Vencido hace ${p.diasRetraso} ${p.diasRetraso === 1 ? "día" : "días"}` };
  }
  if (p.diasRestantes === 0) return { tono: "ambar", etiqueta: "Vence hoy" };
  return { tono: "verde", etiqueta: "A tiempo" };
}

function diasEntreISO(desde: string, hasta: string): number {
  return Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000);
}

function hoyLocalISO(): string {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

const suscribirHoy = () => () => {};
const hoyDelServidor = () => "";

function useHoyLocal(): string {
  return useSyncExternalStore(suscribirHoy, hoyLocalISO, hoyDelServidor);
}

export default function FormularioDevolucion() {
  const router = useRouter();
  const [consulta, setConsulta] = useState("");
  const [resultados, setResultados] = useState<PrestamoBuscado[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [prestamo, setPrestamo] = useState<PrestamoBuscado | null>(null);
  const hoy = useHoyLocal();
  const [fecha, setFecha] = useState("");
  const [estadoFisico, setEstadoFisico] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorForm | null>(null);
  const [exito, setExito] = useState<Exito | null>(null);


  useEffect(() => {
    const q = consulta.trim();
    if (prestamo || q.length < 2) return;
    let cancelado = false;
    const temporizador = setTimeout(async () => {
      try {
        const encontrados = await buscarPrestamos(q);
        if (!cancelado) setResultados(encontrados);
      } catch {
        if (!cancelado) {
          setResultados([]);
          setError({ mensaje: "No se pudo buscar préstamos. Inténtalo de nuevo." });
        }
      } finally {
        if (!cancelado) setBuscando(false);
      }
    }, 300);
    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [consulta, prestamo]);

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

  function elegir(p: PrestamoBuscado) {
    setPrestamo(p);
    setConsulta("");
    setResultados([]);
    setBuscando(false);
    setError(null);
  }

  const fechaEfectiva = fecha || hoy;
  const retrasoPrevisto = prestamo && fechaEfectiva ? Math.max(0, diasEntreISO(prestamo.venceISO, fechaEfectiva)) : 0;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setExito(null);
    setLoading(true);

    try {
      const result = await crearDevolucion({
        idPrestamo: prestamo?.id ?? null,
        fecha: !fecha || fecha === hoy ? "" : fecha,
        estadoFisico,
        observaciones,
      });
      if (!result.ok) {
        setError({ mensaje: result.error, campo: result.campo });
        return;
      }
      setExito(result);
      setPrestamo(null);
      setFecha("");
      setEstadoFisico("");
      setObservaciones("");
      router.refresh();
    } catch {
      setError({ mensaje: "Ocurrió un error inesperado al registrar la devolución." });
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
        <p className="mt-1 text-sm text-[#7A8B85]">Localiza el préstamo, revisa el ejemplar y finaliza el proceso.</p>
      </div>

      {exito && (
        <div
          role="status"
          className="mb-5 rounded-lg border border-[#BFD9D1] bg-[#E8F1EC] px-3.5 py-2.5 text-sm text-[#1D5C4B]"
        >
          Devolución n.º {exito.idDevolucion} registrada: «{exito.titulo}» ({exito.codigo}) de {exito.lector}.{" "}
          {exito.multa
            ? `Retraso de ${exito.diasRetraso} ${exito.diasRetraso === 1 ? "día" : "días"}: multa de ${exito.multa}` +
              (exito.sancionHasta ? ` y sanción hasta el ${exito.sancionHasta}.` : ".")
            : "Sin retraso."}
          {exito.aReparacion && " El ejemplar pasó a reparación."}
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
          <label htmlFor="buscar-prestamo" className="mb-1.5 block text-sm font-semibold text-[#1B2D27]">
            Préstamo
          </label>

          {prestamo ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#DDE4E0] bg-[#F6F4EF] p-3.5">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F1EC] text-[#1D5C4B]"
                >
                  <BookOpen size={18} />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">
                    Préstamo n.º {prestamo.id}
                  </p>
                  <p className="text-sm font-semibold text-[#1B2D27]">{prestamo.titulo}</p>
                  <p className="text-xs text-[#7A8B85]">
                    {prestamo.lector} · Ejemplar {prestamo.codigo}
                  </p>
                  <p className="text-xs text-[#7A8B85]">
                    Prestado el {prestamo.prestado} · Vence el {prestamo.vence}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Chip tono={estadoChip(prestamo).tono}>{estadoChip(prestamo).etiqueta}</Chip>
                <button
                  type="button"
                  onClick={() => setPrestamo(null)}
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
                id="buscar-prestamo"
                type="search"
                autoComplete="off"
                value={consulta}
                onChange={(e) => cambiarConsulta(e.target.value)}
                placeholder="Buscar por código, lector o título…"
                className="h-11 w-full rounded-xl border border-[#DDE4E0] bg-white pl-10 pr-3 text-sm text-[#1B2D27] placeholder:text-[#9AA8A2] focus:border-[#1D5C4B] focus:outline-none focus:ring-2 focus:ring-[#1D5C4B]/15"
              />

              {consulta.trim().length >= 2 && (
                <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-[#DDE4E0] bg-white py-1 shadow-lg">
                  {buscando && <li className="px-3.5 py-2.5 text-sm text-[#7A8B85]">Buscando…</li>}
                  {!buscando && resultados.length === 0 && (
                    <li className="px-3.5 py-2.5 text-sm text-[#7A8B85]">No hay préstamos abiertos con esa búsqueda.</li>
                  )}
                  {resultados.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => elegir(r)}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#F3F7F5]"
                      >
                        <span>
                          <span className="block text-sm font-semibold text-[#1B2D27]">{r.titulo}</span>
                          <span className="block text-xs text-[#7A8B85]">
                            {r.lector} · {r.codigo} · Vence el {r.vence}
                          </span>
                        </span>
                        <Chip tono={estadoChip(r).tono}>{estadoChip(r).etiqueta}</Chip>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {errorDe("prestamo") && <p className="mt-1.5 text-xs text-red-700">{errorDe("prestamo")}</p>}
        </div>

        <Input
          id="fecha"
          label="Fecha de devolución"
          type="date"
          max={hoy || undefined}
          required
          value={fechaEfectiva}
          onChange={(e) => setFecha(e.target.value)}
          error={errorDe("fecha")}
        />
        <Select
          id="estadoFisico"
          label="Estado del ejemplar"
          placeholder="Seleccionar"
          required
          opciones={ESTADOS_FISICOS}
          value={estadoFisico}
          onChange={(e) => setEstadoFisico(e.target.value)}
          error={errorDe("estadoFisico")}
        />

        <div className="sm:col-span-2">
          <Input
            id="observaciones"
            label="Observaciones de recepción"
            placeholder="Describe novedades del ejemplar…"
            autoComplete="off"
            maxLength={500}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            error={errorDe("observaciones")}
          />
        </div>

        {prestamo && retrasoPrevisto > 0 && (
          <p
            role="note"
            className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 sm:col-span-2"
          >
            Esta devolución tiene {retrasoPrevisto} {retrasoPrevisto === 1 ? "día" : "días"} de retraso: se generará una
            multa y se sancionará al lector.
          </p>
        )}
      </div>

      <div className="mt-8 flex flex-wrap justify-end gap-3 border-t border-[#DDE4E0] pt-5">
        <Button href="/" variant="secondary" disabled={loading}>
          Cancelar
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={loading}
          disabled={!prestamo}
          leftIcon={<Check size={16} />}
        >
          Confirmar devolución
        </Button>
      </div>
    </form>
  );
}