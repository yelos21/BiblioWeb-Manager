import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { prisma, opcionesTransaccion } from "@/lib/prisma";
import { registrarAuditoria } from "@/lib/Auditoria";
import { diasEntre, fechaCalendario } from "@/lib/fechas";
import { Devolucion } from "@/models/Devolucion";
import type { EstadoEjemplar, EstadoFisico } from "@/models/Enums";
import { Sancion } from "@/models/sancion";
import { clienteRepository } from "@/repositories/Cliente.repository";
import { devolucionRepository } from "@/repositories/Devolucion.repository";
import { ejemplarRepository } from "@/repositories/Ejemplar.repository";
import { libroRepository } from "@/repositories/Libro.repository";
import { multaRepository } from "@/repositories/Multa.repository";
import { prestamoRepository } from "@/repositories/prestamo.repository";
import { reglaRepository } from "@/repositories/Regla.repository";
import { sancionRepository } from "@/repositories/Sancion.repository";

export type CampoDevolucion = "prestamo" | "fecha" | "estadoFisico" | "observaciones";

export type EntradaDevolucion = {
  idPrestamo: number;
  fecha: Date | null;
  estadoFisico: EstadoFisico;
  observaciones: string | null;
  idUsuario: number;
};

export type ResultadoDevolucion =
  | {
      ok: true;
      idDevolucion: number;
      codigo: string;
      titulo: string;
      lector: string;
      emailLector: string | null;
      fechaDevolucion: Date;
      diasRetraso: number;
      multa: number | null;
      sancionHasta: Date | null;
      aReparacion: boolean;
    }
  | { ok: false; error: string; campo?: CampoDevolucion };

export type PrestamoAbierto = {
  id: number;
  codigo: string;
  titulo: string;
  lector: string;
  credencial: number | null;
  fechaPrestamo: Date;
  fechaVencimiento: Date;
  diasRetraso: number;
  diasRestantes: number;
};


class ErrorNegocio extends Error {
  constructor(
    message: string,
    readonly campo?: CampoDevolucion,
  ) {
    super(message);
  }
}


export async function buscarPrestamosAbiertos(texto: string): Promise<PrestamoAbierto[]> {
  const prestamos = await prestamoRepository.buscarAbiertos(texto, 8);
  const hoy = fechaCalendario(new Date());

  const lista: PrestamoAbierto[] = [];
  for (const p of prestamos) {
    if (p.id === null) continue;
    const [ejemplar, cliente] = await Promise.all([
      ejemplarRepository.buscarPorId(p.idEjemplar),
      clienteRepository.buscarPorId(p.idCliente),
    ]);
    const libro = ejemplar ? await libroRepository.buscarPorId(ejemplar.idLibro) : null;
    lista.push({
      id: p.id,
      codigo: ejemplar?.codigoInventario ?? "—",
      titulo: libro?.titulo ?? "—",
      lector: cliente?.nombre ?? "—",
      credencial: cliente?.credencial ?? null,
      fechaPrestamo: p.fechaPrestamo,
      fechaVencimiento: p.fechaVencimiento,
      diasRetraso: p.calcularDiasRetraso(),
      diasRestantes: diasEntre(hoy, p.fechaVencimiento),
    });
  }
  return lista;
}





export async function registrarDevolucion(entrada: EntradaDevolucion): Promise<ResultadoDevolucion> {
  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const prestamo = await prestamoRepository.buscarPorId(entrada.idPrestamo, tx);
      if (!prestamo || prestamo.id === null) throw new ErrorNegocio("El préstamo no existe.", "prestamo");
      if (prestamo.fechaDevolucion !== null) throw new ErrorNegocio("Ese préstamo ya fue devuelto.", "prestamo");

      const fecha = entrada.fecha ?? new Date();
      if (fechaCalendario(fecha) < fechaCalendario(prestamo.fechaPrestamo)) {
        throw new ErrorNegocio("La fecha no puede ser anterior a la del préstamo.", "fecha");
      }

      const fechaDevolucion = fecha < prestamo.fechaPrestamo ? prestamo.fechaPrestamo : fecha;

      const regla = await reglaRepository.obtenerVigente(tx).catch(() => {
        throw new ErrorNegocio("No hay una regla de préstamo vigente. Avisa al administrador.");
      });


      const estadoResultante: EstadoEjemplar = entrada.estadoFisico === "DETERIORADO" ? "EN_REPARACION" : "DISPONIBLE";

      const devolucion = Devolucion.registrar(
        prestamo,
        entrada.idUsuario,
        entrada.estadoFisico,
        estadoResultante,
        entrada.observaciones,
        fechaDevolucion,
      );
      const guardada = await devolucionRepository.guardar(devolucion, prestamo, tx);


      
      const ejemplar = await ejemplarRepository.buscarPorId(prestamo.idEjemplar, tx);
      if (!ejemplar) throw new Error("No se encontró el ejemplar del préstamo");
      let cambiado = false;
      if (ejemplar.estadoFisico !== entrada.estadoFisico) {
        ejemplar.actualizarDatos({ estadoFisico: entrada.estadoFisico });
        cambiado = true;
      }
      if (estadoResultante === "EN_REPARACION" && ejemplar.estado === "DISPONIBLE") {
        ejemplar.enviarAReparacion();
        cambiado = true;
      }
      if (cambiado) await ejemplarRepository.guardar(ejemplar, tx);


      let multaMonto: number | null = null;
      let sancionHasta: Date | null = null;
      const multa = guardada.generarMulta(regla, entrada.idUsuario);
      if (multa) {
        const multaGuardada = await multaRepository.guardar(multa, tx);
        multaMonto = multaGuardada.monto;

        const sancion = Sancion.aplicar(
          prestamo.idCliente,
          entrada.idUsuario,
          `Devolución con ${guardada.diasRetraso} día(s) de retraso`,
          regla,
          multaGuardada.id,
        );
        await sancionRepository.guardar(sancion, tx);
        sancionHasta = sancion.fechaFin;
      }

      await registrarAuditoria(
        {
          idUsuario: entrada.idUsuario,
          accion: "CREAR",
          entidad: "devolucion",
          idRegistro: guardada.idPersistido,
          detalle:
            `Ejemplar ${ejemplar.codigoInventario}` +
            (multa ? `, ${guardada.diasRetraso} día(s) de retraso, multa ${multaMonto}` : ", sin retraso"),
        },
        tx,
      );

      const [libro, cliente] = await Promise.all([
        libroRepository.buscarPorId(ejemplar.idLibro, tx),
        clienteRepository.buscarPorId(prestamo.idCliente, tx),
      ]);

      return {
        idDevolucion: guardada.idPersistido,
        codigo: ejemplar.codigoInventario,
        titulo: libro?.titulo ?? "—",
        lector: cliente?.nombre ?? "—",
        emailLector: cliente?.email ?? null,
        fechaDevolucion,
        diasRetraso: guardada.diasRetraso,
        multa: multaMonto,
        sancionHasta,
        aReparacion: estadoResultante === "EN_REPARACION",
      };
    }, opcionesTransaccion);

    return { ok: true, ...resultado };
  } catch (error) {
    if (error instanceof ErrorNegocio) return { ok: false, error: error.message, campo: error.campo };

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, campo: "prestamo", error: "Ese préstamo ya fue devuelto." };
    }
    console.error("Error al registrar la devolución:", error);
    return { ok: false, error: "No se pudo registrar la devolución. Inténtalo de nuevo." };
  }
}