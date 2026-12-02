"use server";

import { revalidatePath } from "next/cache";
import { requirePermiso } from "@/lib/session";
import * as multaService from "@/services/multa.service";

export type ResultadoAccion = { ok: true } | { ok: false; error: string };


export async function levantarSancion(idSancion: number): Promise<ResultadoAccion> {
  // Fuera de try/catch: si falta la sesión, requireUsuario redirige lanzando una excepción de Next.
  const { usuario } = await requirePermiso("multas.gestionar");

  if (!Number.isInteger(idSancion) || idSancion < 1) return { ok: false, error: "Sanción no válida." };

  const resultado = await multaService.levantarSancion({ idSancion, idUsuario: usuario.id });
  if (!resultado.ok) return resultado;

  revalidatePath("/sanciones");
  revalidatePath("/multas");
  revalidatePath(`/lectores/${resultado.idCliente}`);
  return { ok: true };
}