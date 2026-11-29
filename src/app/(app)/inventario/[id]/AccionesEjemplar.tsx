"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Select, { type SelectOpcion } from "@/components/ui/select";
import { ubicaciones } from "@/lib/ubicaciones";
import type { EstadoEjemplar, EstadoFisico } from "@/models/Enums";
import {
  darDeBajaEjemplar,
  editarEjemplar,
  enviarAReparacion,
  volverADisponible,
  type ResultadoAccion,
} from "./actions";

type Props = {
  id: number;
  codigo: string;
  ubicacion: string | null;
  estadoFisico: EstadoFisico;
  estado: EstadoEjemplar;
};

type Modo = "editar" | "baja" | null;

const ESTADOS_FISICOS: { valor: EstadoFisico; etiqueta: string }[] = [
  { valor: "NUEVO", etiqueta: "Nuevo" },
  { valor: "BUENO", etiqueta: "Bueno" },
  { valor: "REGULAR", etiqueta: "Regular" },
  { valor: "DETERIORADO", etiqueta: "Deteriorado" },
];

const boton =
  "rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1D5C4B] transition hover:bg-[#F3F7F5] disabled:opacity-50";
const botonPeligro =
  "rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50";

export default function AccionesEjemplar({ id, codigo, ubicacion, estadoFisico, estado }: Props) {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ubicacionForm, setUbicacionForm] = useState(ubicacion ?? "");
  const [fisicoForm, setFisicoForm] = useState<string>(estadoFisico);
  const [motivo, setMotivo] = useState("");

  // Si el ejemplar tiene una ubicación antigua que ya no está en la lista, se conserva como opción.
  const opcionesUbicacion: SelectOpcion[] = ubicaciones.map((u) => ({ valor: u.valor, etiqueta: u.etiqueta }));
  if (ubicacion && !opcionesUbicacion.some((o) => o.valor === ubicacion)) {
    opcionesUbicacion.push({ valor: ubicacion, etiqueta: ubicacion });
  }

  function abrir(m: Exclude<Modo, null>) {
    setError(null);
    setUbicacionForm(ubicacion ?? "");
    setFisicoForm(estadoFisico);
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

  function enviarEdicion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void ejecutar(() => editarEjemplar(id, { ubicacion: ubicacionForm, estadoFisico: fisicoForm }));
  }

  function enviarBaja(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void ejecutar(() => darDeBajaEjemplar(id, motivo));
  }

  if (estado === "BAJA") return <span className="text-xs text-[#A3B0AB]">—</span>;

  return (
    <>
      <div className="flex flex-wrap justify-end gap-1">
        <button type="button" className={boton} disabled={loading} onClick={() => abrir("editar")}>
          Editar
        </button>
        {estado === "DISPONIBLE" && (
          <button
            type="button"
            className={boton}
            disabled={loading}
            onClick={() => void ejecutar(() => enviarAReparacion(id))}
          >
            Reparación
          </button>
        )}
        {estado === "EN_REPARACION" && (
          <button
            type="button"
            className={boton}
            disabled={loading}
            onClick={() => void ejecutar(() => volverADisponible(id))}
          >
            Disponible
          </button>
        )}
        {estado !== "PRESTADO" && (
          <button type="button" className={botonPeligro} disabled={loading} onClick={() => abrir("baja")}>
            Baja
          </button>
        )}
      </div>

      {error && modo === null && (
        <p role="alert" className="mt-1 text-right text-xs text-red-700">
          {error}
        </p>
      )}

      {modo !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={modo === "editar" ? `Editar ejemplar ${codigo}` : `Dar de baja ${codigo}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 text-left"
        >
          <form
            onSubmit={modo === "editar" ? enviarEdicion : enviarBaja}
            noValidate
            className="w-full max-w-md rounded-2xl border border-[#DDE4E0] bg-white p-6 shadow-xl"
          >
            <h3 className="font-display text-lg font-normal text-[#1B2D27]">
              {modo === "editar" ? "Editar ejemplar" : "Dar de baja el ejemplar"}
            </h3>
            <p className="mt-1 text-sm text-[#7A8B85]">{codigo}</p>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <div className="mt-5 grid gap-5">
              {modo === "editar" ? (
                <>
                  <Select
                    id={`ubicacion-${id}`}
                    label="Ubicación"
                    placeholder="Seleccionar"
                    required
                    opciones={opcionesUbicacion}
                    value={ubicacionForm}
                    onChange={(e) => setUbicacionForm(e.target.value)}
                  />
                  <Select
                    id={`fisico-${id}`}
                    label="Estado físico"
                    required
                    opciones={ESTADOS_FISICOS}
                    value={fisicoForm}
                    onChange={(e) => setFisicoForm(e.target.value)}
                  />
                </>
              ) : (
                <>
                  <Input
                    id={`motivo-${id}`}
                    label="Motivo de la baja"
                    placeholder="Ej. Páginas dañadas por humedad"
                    autoComplete="off"
                    maxLength={200}
                    required
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                  />
                  <p className="text-sm text-[#7A8B85]">
                    Un ejemplar dado de baja no vuelve a estar disponible ni se puede editar.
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
                {modo === "editar" ? "Guardar cambios" : "Confirmar baja"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}