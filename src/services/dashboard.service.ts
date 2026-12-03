import "server-only";

import { diasEntre, fechaCalendario } from "@/lib/fechas";
import type { Prestamo } from "@/models/prestamo";
import { clienteRepository } from "@/repositories/Cliente.repository";
import { ejemplarRepository } from "@/repositories/Ejemplar.repository";
import { libroRepository } from "@/repositories/Libro.repository";
import { prestamoRepository } from "@/repositories/prestamo.repository";
import { sancionRepository } from "@/repositories/Sancion.repository";

const ACTIVIDAD = 5;
const VENCIMIENTOS = 5;

export type EventoActividad = {
  tipo: "PRESTAMO" | "DEVOLUCION";
  fecha: Date;
  lector: string;
  titulo: string;
  codigo: string;
};

export type Vencimiento = {
  idPrestamo: number;
  lector: string;
  titulo: string;
  codigo: string;
  fechaVencimiento: Date;
  /** Días que faltan para vencer; negativo si ya venció. */
  diasRestantes: number;
};

/** Cada bloque es null si el usuario no tiene permiso para verlo. */
export type ResumenDashboard = {
  ejemplares: { disponibles: number; total: number; enReparacion: number } | null;
  prestamos: { activos: number; vencenHoy: number } | null;
  devoluciones: { pendientes: number; conRetraso: number } | null;
  lectores: { total: number; sancionados: number } | null;
  actividad: EventoActividad[] | null;
  vencimientos: Vencimiento[] | null;
};

type Descripcion = { lector: string; titulo: string; codigo: string };

/**
 * Reúne las cifras del panel principal. Solo consulta lo que el usuario puede ver:
 * catálogo, préstamos, devoluciones y lectores dependen de su permiso.
 */
export async function cargarDashboard(permisos: string[]): Promise<ResumenDashboard> {
  const puede = (codigo: string) => permisos.includes(codigo);
  const hoy = fechaCalendario(new Date());

  // Un mismo préstamo puede salir en la actividad y en los vencimientos: se describe una sola vez.
  const descripciones = new Map<number, Promise<Descripcion>>();
  function describir(p: Prestamo): Promise<Descripcion> {
    const id = p.idPersistido;
    let d = descripciones.get(id);
    if (!d) {
      d = (async () => {
        const [ejemplar, cliente] = await Promise.all([
          ejemplarRepository.buscarPorId(p.idEjemplar),
          clienteRepository.buscarPorId(p.idCliente),
        ]);
        const libro = ejemplar ? await libroRepository.buscarPorId(ejemplar.idLibro) : null;
        return {
          lector: cliente?.nombre ?? "—",
          titulo: libro?.titulo ?? "—",
          codigo: ejemplar?.codigoInventario ?? "—",
        };
      })();
      descripciones.set(id, d);
    }
    return d;
  }

  async function ejemplares(): Promise<ResumenDashboard["ejemplares"]> {
    const c = await ejemplarRepository.contarPorEstado();
    return {
      disponibles: c.DISPONIBLE,
      // Los ejemplares dados de baja ya no forman parte del catálogo.
      total: c.DISPONIBLE + c.PRESTADO + c.EN_REPARACION,
      enReparacion: c.EN_REPARACION,
    };
  }

  async function prestamos(): Promise<ResumenDashboard["prestamos"]> {
    const [activos, vencenHoy] = await Promise.all([
      prestamoRepository.contarAbiertos(),
      prestamoRepository.contarQueVencenHoy(),
    ]);
    return { activos, vencenHoy };
  }

  // "Pendientes" son los préstamos que ya hay que cobrar: los que vencen hoy y los vencidos.
  async function devoluciones(): Promise<ResumenDashboard["devoluciones"]> {
    const [conRetraso, vencenHoy] = await Promise.all([
      prestamoRepository.contarVencidos(),
      prestamoRepository.contarQueVencenHoy(),
    ]);
    return { pendientes: conRetraso + vencenHoy, conRetraso };
  }

  async function lectores(): Promise<ResumenDashboard["lectores"]> {
    const [total, vigentes] = await Promise.all([clienteRepository.contar(), sancionRepository.listarVigentes()]);
    return { total, sancionados: new Set(vigentes.map((s) => s.idCliente)).size };
  }

  async function actividad(): Promise<EventoActividad[]> {
    const [recientes, devueltos] = await Promise.all([
      prestamoRepository.listar({ porPagina: ACTIVIDAD }),
      prestamoRepository.listarDevueltosRecientes(ACTIVIDAD),
    ]);

    const eventos: { tipo: EventoActividad["tipo"]; fecha: Date; prestamo: Prestamo }[] = [
      ...recientes.prestamos.map((p) => ({ tipo: "PRESTAMO" as const, fecha: p.fechaPrestamo, prestamo: p })),
      ...devueltos.flatMap((p) =>
        p.fechaDevolucion ? [{ tipo: "DEVOLUCION" as const, fecha: p.fechaDevolucion, prestamo: p }] : [],
      ),
    ];
    eventos.sort((a, b) => b.fecha.getTime() - a.fecha.getTime());

    return Promise.all(
      eventos.slice(0, ACTIVIDAD).map(async (e) => ({
        tipo: e.tipo,
        fecha: e.fecha,
        ...(await describir(e.prestamo)),
      })),
    );
  }

  async function vencimientos(): Promise<Vencimiento[]> {
    const abiertos = await prestamoRepository.listarAbiertosPorVencimiento(VENCIMIENTOS);
    return Promise.all(
      abiertos.map(async (p) => ({
        idPrestamo: p.idPersistido,
        ...(await describir(p)),
        fechaVencimiento: p.fechaVencimiento,
        diasRestantes: diasEntre(hoy, p.fechaVencimiento),
      })),
    );
  }

  const [e, p, d, l, a, v] = await Promise.all([
    puede("catalogo.ver") ? ejemplares() : null,
    puede("prestamos.registrar") ? prestamos() : null,
    puede("devoluciones.registrar") ? devoluciones() : null,
    puede("lectores.ver") ? lectores() : null,
    puede("prestamos.registrar") || puede("devoluciones.registrar") ? actividad() : null,
    puede("devoluciones.registrar") ? vencimientos() : null,
  ]);

  return { ejemplares: e, prestamos: p, devoluciones: d, lectores: l, actividad: a, vencimientos: v };
}