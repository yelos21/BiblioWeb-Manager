"use server";

import { revalidatePath } from "next/cache";
import { registrarAuditoria } from "@/lib/Auditoria";
import { diasEntre, fechaCalendario } from "@/lib/fechas";
import { prisma, opcionesTransaccion } from "@/lib/prisma";
import { requirePermiso } from "@/lib/session";
import type { TipoReporte } from "@/models/Enums";
import { reporteRepository } from "@/repositories/Reporte.repository";
import { crearReporteVacio, diaISO, MAX_DIAS_PERIODO, parseDia } from "@/services/reporte.service";

export type DatosReporte = { tipo: string; desde: string; hasta: string };
export type CampoReporte = keyof DatosReporte;

export type GenerarReporteResult =
  | { ok: true; id: number }
  | { ok: false; error: string; campo?: CampoReporte };

const TIPOS: TipoReporte[] = ["OPERACION", "SISTEMA"];

/**
 * Registra un reporte nuevo para el periodo pedido. Requiere `reportes.ver`.
 * Solo se guardan tipo, periodo y autor (+ auditoría, en una transacción);
 * los números se calculan al abrir el reporte (/reportes/[id]).
 */
export async function generarReporte(input: DatosReporte): Promise<GenerarReporteResult> {
  const { usuario } = await requirePermiso("reportes.ver");

  const tipo = TIPOS.find((t) => t === input?.tipo);
  if (!tipo) return { ok: false, campo: "tipo", error: "Selecciona el tipo de reporte." };

  const inicio = parseDia(input?.desde);
  if (!inicio) return { ok: false, campo: "desde", error: "Ingresa una fecha inicial válida." };
  const fin = parseDia(input?.hasta);
  if (!fin) return { ok: false, campo: "hasta", error: "Ingresa una fecha final válida." };

  if (fin < inicio) return { ok: false, campo: "hasta", error: "La fecha final no puede ser anterior a la inicial." };
  if (fin > fechaCalendario(new Date())) return { ok: false, campo: "hasta", error: "La fecha final no puede ser futura." };
  if (diasEntre(inicio, fin) + 1 > MAX_DIAS_PERIODO) {
    return { ok: false, campo: "hasta", error: `El periodo no puede pasar de ${MAX_DIAS_PERIODO} días.` };
  }

  try {
    const registro = await prisma.$transaction(async (tx) => {
      const guardado = await reporteRepository.guardar(crearReporteVacio(tipo, usuario.id, inicio, fin), tx);
      await registrarAuditoria(
        {
          idUsuario: usuario.id,
          accion: "GENERAR",
          entidad: "reporte",
          idRegistro: guardado.id,
          detalle: `Reporte de ${tipo === "OPERACION" ? "operación" : "sistema"} del ${diaISO(inicio)} al ${diaISO(fin)}`,
        },
        tx,
      );
      return guardado;
    }, opcionesTransaccion);

    revalidatePath("/reportes");
    return { ok: true, id: registro.id };
  } catch (error) {
    console.error("Error al generar el reporte:", error);
    return { ok: false, error: "No se pudo generar el reporte. Inténtalo de nuevo." };
  }
}
