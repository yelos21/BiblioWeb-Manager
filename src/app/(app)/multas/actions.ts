"use server";

import { revalidatePath } from "next/cache";
import { requirePermiso } from "@/lib/session";
import * as multaService from "@/services/multa.service";

export type ResultadoAccion = { ok: true } | { ok: false; error: string };

const MAX_MOTIVO = 200;

function refrescar(idCliente: number) {
  revalidatePath("/multas");
  revalidatePath("/sanciones");
  revalidatePath(`/lectores/${idCliente}`);
}


export async function pagarMulta(idMulta: number): Promise<ResultadoAccion> {

    const { usuario } = await requirePermiso("multas.gestionar");

  if (!Number.isInteger(idMulta) || idMulta < 1) return { ok: false, error: "Multa no válida." };

  const resultado = await multaService.pagarMulta({ idMulta, idUsuario: usuario.id });
  if (!resultado.ok) return resultado;

  refrescar(resultado.idCliente);
  return { ok: true };
}


export async function condonarMulta(idMulta: number, motivo: string): Promise<ResultadoAccion> {
  const { usuario } = await requirePermiso("multas.gestionar");

  if (!Number.isInteger(idMulta) || idMulta < 1) return { ok: false, error: "Multa no válida." };

  const motivoLimpio = typeof motivo === "string" ? motivo.trim() : "";
  if (!motivoLimpio) return { ok: false, error: "Indica el motivo de la condonación." };
  if (motivoLimpio.length > MAX_MOTIVO) {
    return { ok: false, error: `El motivo admite máximo ${MAX_MOTIVO} caracteres.` };
  }

  const resultado = await multaService.condonarMulta({ idMulta, idUsuario: usuario.id, motivo: motivoLimpio });
  if (!resultado.ok) return resultado;

  refrescar(resultado.idCliente);
  return { ok: true };
}