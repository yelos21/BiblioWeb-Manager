import "server-only";

import { prisma } from "@/lib/prisma";
import { registrarAuditoria } from "@/lib/Auditoria";
import { multaRepository } from "@/repositories/Multa.repository";
import { sancionRepository } from "@/repositories/Sancion.repository";

export type ResultadoMulta = { ok: true; idCliente: number } | { ok: false; error: string };


class ErrorNegocio extends Error {}

function fallo(error: unknown, contexto: string): { ok: false; error: string } {
  if (error instanceof ErrorNegocio) return { ok: false, error: error.message };
  console.error(`Error al ${contexto}:`, error);
  return { ok: false, error: `No se pudo ${contexto}. Inténtalo de nuevo.` };
}


export async function pagarMulta(entrada: { idMulta: number; idUsuario: number }): Promise<ResultadoMulta> {
  try {
    return await prisma.$transaction(async (tx) => {

        await tx.$queryRaw`SELECT id_multa FROM multa WHERE id_multa = ${entrada.idMulta} FOR UPDATE`;

      const multa = await multaRepository.buscarPorId(entrada.idMulta, tx);
      if (!multa) throw new ErrorNegocio("La multa no existe.");
      if (multa.estado !== "PENDIENTE") throw new ErrorNegocio("Esta multa ya no está pendiente.");

      multa.marcarPagada();
      await multaRepository.guardar(multa, tx);

      await registrarAuditoria(
        {
          idUsuario: entrada.idUsuario,
          accion: "PAGAR",
          entidad: "multa",
          idRegistro: entrada.idMulta,
          detalle: `Multa n.º ${entrada.idMulta} pagada (monto ${multa.monto})`,
        },
        tx,
      );
      return { ok: true as const, idCliente: multa.idCliente };
    });
  } catch (error) {
    return fallo(error, "registrar el pago");
  }
}

/** Condona una multa pendiente. El motivo queda en la auditoría. */
export async function condonarMulta(entrada: {
  idMulta: number;
  idUsuario: number;
  motivo: string;
}): Promise<ResultadoMulta> {
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id_multa FROM multa WHERE id_multa = ${entrada.idMulta} FOR UPDATE`;

      const multa = await multaRepository.buscarPorId(entrada.idMulta, tx);
      if (!multa) throw new ErrorNegocio("La multa no existe.");
      if (multa.estado !== "PENDIENTE") throw new ErrorNegocio("Esta multa ya no está pendiente.");

      multa.condonar();
      await multaRepository.guardar(multa, tx);

      await registrarAuditoria(
        {
          idUsuario: entrada.idUsuario,
          accion: "CONDONAR",
          entidad: "multa",
          idRegistro: entrada.idMulta,
          detalle: `Multa n.º ${entrada.idMulta} condonada (monto ${multa.monto}): ${entrada.motivo}`,
        },
        tx,
      );
      return { ok: true as const, idCliente: multa.idCliente };
    });
  } catch (error) {
    return fallo(error, "condonar la multa");
  }
}


export async function levantarSancion(entrada: { idSancion: number; idUsuario: number }): Promise<ResultadoMulta> {
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id_sancion FROM sancion WHERE id_sancion = ${entrada.idSancion} FOR UPDATE`;

      const sancion = await sancionRepository.buscarPorId(entrada.idSancion, tx);
      if (!sancion) throw new ErrorNegocio("La sanción no existe.");
      if (!sancion.estaVigente()) throw new ErrorNegocio("Esta sanción ya no está vigente.");

      const pendientes = await multaRepository.contarPendientesPorCliente(sancion.idCliente, tx);
      if (pendientes > 0) {
        throw new ErrorNegocio(
          `El lector tiene ${pendientes} ${pendientes === 1 ? "multa pendiente" : "multas pendientes"}. ` +
            "Págala o condónala antes de levantar la sanción.",
        );
      }

      sancion.levantar();
      await sancionRepository.guardar(sancion, tx);

      await registrarAuditoria(
        {
          idUsuario: entrada.idUsuario,
          accion: "LEVANTAR",
          entidad: "sancion",
          idRegistro: entrada.idSancion,
          detalle: `Sanción n.º ${entrada.idSancion} levantada (lector ${sancion.idCliente})`,
        },
        tx,
      );
      return { ok: true as const, idCliente: sancion.idCliente };
    });
  } catch (error) {
    return fallo(error, "levantar la sanción");
  }
}