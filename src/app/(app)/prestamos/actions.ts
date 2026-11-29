"use server";

import { revalidatePath } from "next/cache";
import { fechaDia } from "@/lib/formato";
import { requirePermiso } from "@/lib/session";
import { clienteRepository } from "@/repositories/Cliente.repository";
import { reglaRepository } from "@/repositories/Regla.repository";
import { motivoNoPuedePrestar, registrarPrestamo } from "@/services/prestamo.service";

export type LectorBuscado = {
  id: number;
  nombre: string;
  documento: string;
  credencial: number | null;
  motivoBloqueo: string | null;
};

export type DatosPrestamo = {
  idCliente: number | null;
  codigoEjemplar: string;
  observaciones: string;
};

export type CrearPrestamoResult =
  | { ok: true; idPrestamo: number; codigo: string; titulo: string; lector: string; vence: string }
  | { ok: false; error: string; campo?: "lector" | "codigoEjemplar" | "observaciones" };

const MAX_OBSERVACIONES = 500;
const MAX_CODIGO = 30;


export async function buscarLectores(texto: string): Promise<LectorBuscado[]> {
  await requirePermiso("prestamos.registrar");

  const q = typeof texto === "string" ? texto.trim() : "";
  if (q.length < 2) return [];

  const { clientes } = await clienteRepository.listar({ texto: q, porPagina: 6 });
  const regla = await reglaRepository.obtenerVigente();

  const encontrados: LectorBuscado[] = [];
  for (const c of clientes) {
    if (c.id === null) continue;
    encontrados.push({
      id: c.id,
      nombre: c.nombre,
      documento: `${c.tipoDocumento} ${c.identificacion}`,
      credencial: c.credencial,
      motivoBloqueo: await motivoNoPuedePrestar(c, regla),
    });
  }
  return encontrados;
}


export async function crearPrestamo(input: DatosPrestamo): Promise<CrearPrestamoResult> {

    const { usuario } = await requirePermiso("prestamos.registrar");

  const idCliente = input?.idCliente;
  if (!Number.isInteger(idCliente) || (idCliente as number) < 1) {
    return { ok: false, campo: "lector", error: "Selecciona el lector." };
  }

  const codigo = typeof input?.codigoEjemplar === "string" ? input.codigoEjemplar.trim().toUpperCase() : "";
  if (!codigo) return { ok: false, campo: "codigoEjemplar", error: "Ingresa el código del ejemplar." };
  if (codigo.length > MAX_CODIGO) {
    return { ok: false, campo: "codigoEjemplar", error: `Máximo ${MAX_CODIGO} caracteres.` };
  }

  const observaciones = typeof input?.observaciones === "string" ? input.observaciones.trim() : "";
  if (observaciones.length > MAX_OBSERVACIONES) {
    return { ok: false, campo: "observaciones", error: `Máximo ${MAX_OBSERVACIONES} caracteres.` };
  }

  const resultado = await registrarPrestamo({
    idCliente: idCliente as number,
    codigoEjemplar: codigo,
    observaciones: observaciones || null,
    idUsuario: usuario.id,
  });
  if (!resultado.ok) return resultado;

  revalidatePath("/prestamos");
  revalidatePath("/inventario");
  revalidatePath(`/lectores/${idCliente}`);
  return {
    ok: true,
    idPrestamo: resultado.idPrestamo,
    codigo: resultado.codigo,
    titulo: resultado.titulo,
    lector: resultado.lector,
    vence: fechaDia(resultado.fechaVencimiento),
  };
}