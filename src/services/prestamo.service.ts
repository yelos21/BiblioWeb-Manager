import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma, opcionesTransaccion } from "@/lib/prisma";
import { registrarAuditoria } from "@/lib/Auditoria";
import type { Cliente } from "@/models/Cliente";
import type { EstadoEjemplar } from "@/models/Enums";
import { Prestamo } from "@/models/prestamo";
import type { ReglaPrestamo } from "@/models/ReglaPrestamo";
import { clienteRepository } from "@/repositories/Cliente.repository";
import { ejemplarRepository } from "@/repositories/Ejemplar.repository";
import { libroRepository } from "@/repositories/Libro.repository";
import { prestamoRepository } from "@/repositories/prestamo.repository";
import { reglaRepository } from "@/repositories/Regla.repository";

type Db = Prisma.TransactionClient;

export type CampoPrestamo = "lector" | "codigoEjemplar" | "observaciones";

export type EntradaPrestamo = {
  idCliente: number;
  codigoEjemplar: string;
  observaciones: string | null;
  idUsuario: number;
};

export type ResultadoPrestamo =
  | {
      ok: true;
      idPrestamo: number;
      codigo: string;
      titulo: string;
      lector: string;
      fechaVencimiento: Date;
    }
  | { ok: false; error: string; campo?: CampoPrestamo };


  class ErrorNegocio extends Error {
  constructor(
    message: string,
    readonly campo?: CampoPrestamo,
  ) {
    super(message);
  }
}

/**
 * Devuelve por qué un lector no puede pedir prestado, o null si puede.
 * Reglas: no sancionado, sin multas pendientes, sin préstamos vencidos y dentro del máximo de la regla.
 */
export async function motivoNoPuedePrestar(
  cliente: Cliente,
  regla: ReglaPrestamo,
  db?: Db,
): Promise<string | null> {
  if (cliente.estado === "SANCIONADO") return "El lector está sancionado.";
  if (cliente.tieneMultasPendientes()) return "El lector tiene multas pendientes.";

  if (cliente.id !== null) {
    const abiertos = await prestamoRepository.listarPorCliente(cliente.id, { soloAbiertos: true }, db);
    if (abiertos.some((p) => p.estaVencido())) return "El lector tiene préstamos vencidos.";
  }

  if (cliente.contarPrestamosActivos() >= regla.maxPrestamosPorCliente) {
    return `El lector ya tiene el máximo de ${regla.maxPrestamosPorCliente} préstamos activos.`;
  }
  return null;
}

function mensajeNoDisponible(estado: EstadoEjemplar): string {
  switch (estado) {
    case "PRESTADO":
      return "El ejemplar ya está prestado.";
    case "EN_REPARACION":
      return "El ejemplar está en reparación.";
    case "BAJA":
      return "El ejemplar fue dado de baja.";
    default:
      return "El ejemplar no está disponible.";
  }
}




export async function registrarPrestamo(entrada: EntradaPrestamo): Promise<ResultadoPrestamo> {
  try {
    const resultado = await prisma.$transaction(async (tx) => {
      // Bloquea la fila del lector hasta el final de la transacción. Sin esto, dos préstamos
      // simultáneos del mismo lector podrían superar el máximo (el índice único solo cubre al ejemplar).
      await tx.$queryRaw`SELECT id_cliente FROM cliente WHERE id_cliente = ${entrada.idCliente} FOR UPDATE`;

      const cliente = await clienteRepository.buscarPorId(entrada.idCliente, tx);
      if (!cliente || cliente.id === null) throw new ErrorNegocio("El lector no existe.", "lector");

      const regla = await reglaRepository.obtenerVigente(tx).catch(() => {
        throw new ErrorNegocio("No hay una regla de préstamo vigente. Avisa al administrador.");
      });

      const motivo = await motivoNoPuedePrestar(cliente, regla, tx);
      if (motivo) throw new ErrorNegocio(motivo, "lector");

      const ejemplar = await ejemplarRepository.buscarPorCodigo(entrada.codigoEjemplar, tx);
      if (!ejemplar || ejemplar.id === null) {
        throw new ErrorNegocio("No existe un ejemplar con ese código.", "codigoEjemplar");
      }
      if (!ejemplar.estaDisponible()) {
        throw new ErrorNegocio(mensajeNoDisponible(ejemplar.estado), "codigoEjemplar");
      }

      const nuevo = Prestamo.registrar(cliente.id, ejemplar.id, entrada.idUsuario, regla, entrada.observaciones);
      const prestamo = await prestamoRepository.guardar(nuevo, tx);
      if (!prestamo || prestamo.id === null) throw new Error("El préstamo no quedó guardado correctamente");


      ejemplar.marcarPrestado();
      await ejemplarRepository.guardar(ejemplar, tx);

      await registrarAuditoria(
        {
          idUsuario: entrada.idUsuario,
          accion: "CREAR",
          entidad: "prestamo",
          idRegistro: prestamo.id,
          detalle: `Ejemplar ${ejemplar.codigoInventario} a la credencial ${cliente.credencial ?? "—"}`,
        },
        tx,
      );

      const libro = await libroRepository.buscarPorId(ejemplar.idLibro, tx);
      return {
        idPrestamo: prestamo.id,
        codigo: ejemplar.codigoInventario,
        titulo: libro?.titulo ?? "—",
        lector: cliente.nombre,
        fechaVencimiento: prestamo.fechaVencimiento,
      };
    }, opcionesTransaccion);

    return { ok: true, ...resultado };
  } catch (error) {
    if (error instanceof ErrorNegocio) return { ok: false, error: error.message, campo: error.campo };

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, campo: "codigoEjemplar", error: "Ese ejemplar acaba de ser prestado a otra persona." };
    }
    console.error("Error al registrar el préstamo:", error);
    return { ok: false, error: "No se pudo registrar el préstamo. Inténtalo de nuevo." };
  }
}