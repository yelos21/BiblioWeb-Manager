"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { dinero, fechaDia } from "@/lib/formato";
import { notificarDevolucion } from "@/services/notificacion.service";
import { requirePermiso } from "@/lib/session";
import type { EstadoFisico } from "@/models/Enums";
import { buscarPrestamosAbiertos, registrarDevolucion } from "@/services/devolucion.service";

export type PrestamoBuscado = {
  id: number;
  codigo: string;
  titulo: string;
  lector: string;
  credencial: number | null;
  prestado: string;
  vence: string;
  venceISO: string;
  diasRetraso: number;
  diasRestantes: number;
};

export type DatosDevolucion = {
  idPrestamo: number | null;
  fecha: string;
  estadoFisico: string;
  observaciones: string;
};

export type CrearDevolucionResult =
  | {
      ok: true;
      idDevolucion: number;
      codigo: string;
      titulo: string;
      lector: string;
      diasRetraso: number;
      multa: string | null;
      sancionHasta: string | null;
      aReparacion: boolean;
    }
  | { ok: false; error: string; campo?: "prestamo" | "fecha" | "estadoFisico" | "observaciones" };


  const ESTADOS_FISICOS: EstadoFisico[] = ["BUENO", "REGULAR", "DETERIORADO"];
const MAX_OBSERVACIONES = 500;


export async function buscarPrestamos(texto: string): Promise<PrestamoBuscado[]> {
  await requirePermiso("devoluciones.registrar");

  const q = typeof texto === "string" ? texto.trim() : "";
  if (q.length < 2) return [];

  const abiertos = await buscarPrestamosAbiertos(q);
  return abiertos.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    titulo: p.titulo,
    lector: p.lector,
    credencial: p.credencial,
    prestado: fechaDia(p.fechaPrestamo),
    vence: fechaDia(p.fechaVencimiento),
    venceISO: p.fechaVencimiento.toISOString().slice(0, 10),
    diasRetraso: p.diasRetraso,
    diasRestantes: p.diasRestantes,
  }));
}


export async function crearDevolucion(input: DatosDevolucion): Promise<CrearDevolucionResult> {

    const { usuario } = await requirePermiso("devoluciones.registrar");

  const idPrestamo = input?.idPrestamo;
  if (!Number.isInteger(idPrestamo) || (idPrestamo as number) < 1) {
    return { ok: false, campo: "prestamo", error: "Selecciona el préstamo." };
  }


  let fecha: Date | null = null;
  const fechaTxt = typeof input?.fecha === "string" ? input.fecha.trim() : "";
  if (fechaTxt) {
    const elegida = /^\d{4}-\d{2}-\d{2}$/.test(fechaTxt) ? new Date(`${fechaTxt}T12:00:00`) : null;
    if (!elegida || Number.isNaN(elegida.getTime())) {
      return { ok: false, campo: "fecha", error: "Ingresa una fecha válida." };
    }
    if (elegida.getTime() > Date.now()) {
      return { ok: false, campo: "fecha", error: "La fecha no puede ser futura." };
    }
    fecha = elegida;
  }

  const estadoFisico = ESTADOS_FISICOS.find((e) => e === (typeof input?.estadoFisico === "string" ? input.estadoFisico.trim() : ""));
  if (!estadoFisico) return { ok: false, campo: "estadoFisico", error: "Selecciona el estado del ejemplar." };

  const observaciones = typeof input?.observaciones === "string" ? input.observaciones.trim() : "";
  if (observaciones.length > MAX_OBSERVACIONES) {
    return { ok: false, campo: "observaciones", error: `Máximo ${MAX_OBSERVACIONES} caracteres.` };
  }

  const resultado = await registrarDevolucion({
    idPrestamo: idPrestamo as number,
    fecha,
    estadoFisico,
    observaciones: observaciones || null,
    idUsuario: usuario.id,
  });
  if (!resultado.ok) return resultado;

  // El correo sale después de responder: si Resend falla, la devolución ya está guardada.
  after(() =>
    notificarDevolucion({
      email: resultado.emailLector,
      lector: resultado.lector,
      titulo: resultado.titulo,
      codigo: resultado.codigo,
      fecha: resultado.fechaDevolucion,
      diasRetraso: resultado.diasRetraso,
      multa: resultado.multa,
      sancionHasta: resultado.sancionHasta,
    }),
  );

  revalidatePath("/devoluciones");
  revalidatePath("/prestamos");
  revalidatePath("/inventario");
  revalidatePath("/lectores");
  return {
    ok: true,
    idDevolucion: resultado.idDevolucion,
    codigo: resultado.codigo,
    titulo: resultado.titulo,
    lector: resultado.lector,
    diasRetraso: resultado.diasRetraso,
    multa: resultado.multa === null ? null : dinero(resultado.multa),
    sancionHasta: resultado.sancionHasta ? fechaDia(resultado.sancionHasta) : null,
    aReparacion: resultado.aReparacion,
  };
}