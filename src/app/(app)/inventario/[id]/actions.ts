"use server";

import { revalidatePath } from "next/cache";
import { prisma, opcionesTransaccion } from "@/lib/prisma";
import { requirePermiso } from "@/lib/session";
import { registrarAuditoria } from "@/lib/Auditoria";
import { ubicaciones } from "@/lib/ubicaciones";
import type { Ejemplar } from "@/models/Ejemplar";
import type { EstadoFisico } from "@/models/Enums";
import { ejemplarRepository } from "@/repositories/Ejemplar.repository";
import { libroRepository } from "@/repositories/Libro.repository";

export type ResultadoAccion = { ok: true } | { ok: false; error: string };

export type DatosEdicionEjemplar = {
  ubicacion: string;
  estadoFisico: string;
};

export type DatosNuevasCopias = {
  copias: string;
  ubicacion: string;
};

export type CampoNuevasCopias = keyof DatosNuevasCopias;

export type ResultadoAgregar =
  | { ok: true; agregados: number }
  | { ok: false; error: string; campo?: CampoNuevasCopias };

const ESTADOS_FISICOS: EstadoFisico[] = ["NUEVO", "BUENO", "REGULAR", "DETERIORADO"];
const MAX_COPIAS = 50;
const MAX_MOTIVO = 200;

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

async function cargar(id: number): Promise<Ejemplar | null> {
  if (!Number.isInteger(id) || id < 1) return null;
  return ejemplarRepository.buscarPorId(id);
}

/** Aplica un cambio de dominio; si la regla no se cumple, devuelve su mensaje. */
function aplicar(cambio: () => void): string | null {
  try {
    cambio();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Ese cambio no está permitido.";
  }
}

/** Guarda el ejemplar y su auditoría en una sola transacción. */
async function persistir(
  ejemplar: Ejemplar,
  idUsuario: number,
  accion: string,
  detalle: string,
): Promise<ResultadoAccion> {
  try {
    await prisma.$transaction(async (tx) => {
      await ejemplarRepository.guardar(ejemplar, tx);
      await registrarAuditoria(
        {
          idUsuario,
          accion,
          entidad: "ejemplar",
          idRegistro: ejemplar.id ?? undefined,
          detalle,
        },
        tx,
      );
    }, opcionesTransaccion);
    revalidatePath(`/inventario/${ejemplar.idLibro}`);
    revalidatePath("/inventario");
    return { ok: true };
  } catch (error) {
    console.error("Error al actualizar el ejemplar:", error);
    return { ok: false, error: "No se pudo guardar el cambio. Inténtalo de nuevo." };
  }
}


export async function enviarAReparacion(idEjemplar: number): Promise<ResultadoAccion> {
  const { usuario } = await requirePermiso("catalogo.gestionar");

  const ejemplar = await cargar(idEjemplar);
  if (!ejemplar) return { ok: false, error: "El ejemplar no existe." };

  const error = aplicar(() => ejemplar.enviarAReparacion());
  if (error) return { ok: false, error };

  return persistir(ejemplar, usuario.id, "EDITAR", `Ejemplar ${ejemplar.codigoInventario} enviado a reparación`);
}


export async function volverADisponible(idEjemplar: number): Promise<ResultadoAccion> {
  const { usuario } = await requirePermiso("catalogo.gestionar");

  const ejemplar = await cargar(idEjemplar);
  if (!ejemplar) return { ok: false, error: "El ejemplar no existe." };

  if (ejemplar.estado !== "EN_REPARACION") {
    return { ok: false, error: "Solo un ejemplar en reparación puede volver a estar disponible." };
  }

  const error = aplicar(() => ejemplar.marcarDisponible());
  if (error) return { ok: false, error };

  return persistir(ejemplar, usuario.id, "EDITAR", `Ejemplar ${ejemplar.codigoInventario} disponible de nuevo`);
}


export async function darDeBajaEjemplar(idEjemplar: number, motivo: string): Promise<ResultadoAccion> {
  const { usuario } = await requirePermiso("catalogo.gestionar");

  const motivoLimpio = texto(motivo);
  if (!motivoLimpio) return { ok: false, error: "Indica el motivo de la baja." };
  if (motivoLimpio.length > MAX_MOTIVO) {
    return { ok: false, error: `El motivo admite máximo ${MAX_MOTIVO} caracteres.` };
  }

  const ejemplar = await cargar(idEjemplar);
  if (!ejemplar) return { ok: false, error: "El ejemplar no existe." };

  const error = aplicar(() => ejemplar.darDeBaja(motivoLimpio));
  if (error) return { ok: false, error };

  return persistir(
    ejemplar,
    usuario.id,
    "BAJA",
    `Ejemplar ${ejemplar.codigoInventario} dado de baja: ${motivoLimpio}`,
  );
}


export async function editarEjemplar(idEjemplar: number, input: DatosEdicionEjemplar): Promise<ResultadoAccion> {
  const { usuario } = await requirePermiso("catalogo.gestionar");

  const ejemplar = await cargar(idEjemplar);
  if (!ejemplar) return { ok: false, error: "El ejemplar no existe." };


  const ubicacionTxt = texto(input?.ubicacion);
  const ubicacion =
    ubicaciones.find((u) => u.valor === ubicacionTxt)?.valor ??
    (ubicacionTxt && ubicacionTxt === ejemplar.ubicacion ? ubicacionTxt : undefined);
  if (!ubicacion) return { ok: false, error: "Selecciona la ubicación." };

  const estadoFisico = ESTADOS_FISICOS.find((e) => e === texto(input?.estadoFisico));
  if (!estadoFisico) return { ok: false, error: "Selecciona el estado físico." };

  const cambios: string[] = [];
  if (ubicacion !== ejemplar.ubicacion) cambios.push("ubicación");
  if (estadoFisico !== ejemplar.estadoFisico) cambios.push("estado físico");
  if (cambios.length === 0) return { ok: true };

  const error = aplicar(() => ejemplar.actualizarDatos({ ubicacion, estadoFisico }));
  if (error) return { ok: false, error };

  return persistir(
    ejemplar,
    usuario.id,
    "EDITAR",
    `Ejemplar ${ejemplar.codigoInventario}: campos modificados: ${cambios.join(", ")}`,
  );
}

/** Agrega copias nuevas a un libro que ya existe. Requiere `catalogo.gestionar`. */
export async function agregarEjemplares(idLibro: number, input: DatosNuevasCopias): Promise<ResultadoAgregar> {
  const { usuario } = await requirePermiso("catalogo.gestionar");

  const copiasTxt = texto(input?.copias);
  if (!/^\d+$/.test(copiasTxt) || Number(copiasTxt) < 1 || Number(copiasTxt) > MAX_COPIAS) {
    return { ok: false, campo: "copias", error: `Ingresa un número entre 1 y ${MAX_COPIAS}.` };
  }
  const ubicacion = ubicaciones.find((u) => u.valor === texto(input?.ubicacion))?.valor;
  if (!ubicacion) return { ok: false, campo: "ubicacion", error: "Selecciona la ubicación." };
  const copias = Number(copiasTxt);

  if (!Number.isInteger(idLibro) || idLibro < 1) return { ok: false, error: "El libro no existe." };
  const libro = await libroRepository.buscarPorId(idLibro);
  if (!libro) return { ok: false, error: "El libro no existe." };

  try {
    const nuevos = await prisma.$transaction(async (tx) => {
      const actual = await libroRepository.buscarPorId(idLibro, tx);
      if (!actual) throw new Error("El libro no existe.");

      const creados = actual.crearEjemplares(copias, `BWM-${String(idLibro).padStart(5, "0")}`, ubicacion);
      // Solo se insertan las copias nuevas; no hace falta volver a guardar el
      // libro ni reescribir sus autores dentro de la transacción.
      await ejemplarRepository.crearVarios(creados, tx);
      await registrarAuditoria(
        {
          idUsuario: usuario.id,
          accion: "EDITAR",
          entidad: "libro",
          idRegistro: idLibro,
          detalle: `Se agregaron ${creados.length} ejemplar(es): ${creados.map((e) => e.codigoInventario).join(", ")}`,
        },
        tx,
      );
      return creados.length;
    }, opcionesTransaccion);

    revalidatePath(`/inventario/${idLibro}`);
    revalidatePath("/inventario");
    return { ok: true, agregados: nuevos };
  } catch (error) {

    if (error instanceof Error && error.message.startsWith("Ya existe")) {
      return { ok: false, error: "Otra persona agregó copias a este libro al mismo tiempo. Inténtalo de nuevo." };
    }
    console.error("Error al agregar ejemplares:", error);
    return { ok: false, error: "No se pudieron agregar los ejemplares. Inténtalo de nuevo." };
  }
}