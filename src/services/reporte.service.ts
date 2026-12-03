import "server-only";
import { fechaCalendario, SumarDias } from "@/lib/fechas";
import { fechaHora } from "@/lib/formato";
import { prisma } from "@/lib/prisma";
import { Devolucion } from "@/models/Devolucion";
import type { TipoReporte } from "@/models/Enums";
import { Libro } from "@/models/Libro";
import type { Reporte } from "@/models/Reporte";
import { ReporteOperacion } from "@/models/ReporteOperacion";
import { ReporteSistema } from "@/models/ReporteSistema";
import { ejemplarRepository } from "@/repositories/Ejemplar.repository";
import { multaRepository } from "@/repositories/Multa.repository";
import { prestamoRepository } from "@/repositories/prestamo.repository";
import type { RegistroReporte } from "@/repositories/Reporte.repository";
import { usuarioRepository } from "@/repositories/Usuario.repository";

// ---------------------------------------------------------------------------
// Periodos (fechas de calendario, sin hora)
// ---------------------------------------------------------------------------

/** Para no cargar toda la base en memoria con un periodo gigante. */
export const MAX_DIAS_PERIODO = 366;

/** "2026-11-01" → Date a medianoche UTC (igual que las columnas @db.Date). null si no es una fecha real. */
export function parseDia(valor: unknown): Date | null {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const d = new Date(`${valor}T00:00:00.000Z`);
  // El ida-y-vuelta rechaza fechas imposibles como 2026-02-31 (JS las "corrige" sin avisar).
  return Number.isNaN(d.getTime()) || diaISO(d) !== valor ? null : d;
}

export function diaISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Construcción del reporte (modelos de dominio)
// ---------------------------------------------------------------------------

/**
 * Reporte sin datos, solo para PERSISTIR el registro (tipo, periodo y quién lo generó).
 * Los números no se guardan: se recalculan cada vez que se abre el reporte (ver cargarReporte).
 */
export function crearReporteVacio(tipo: TipoReporte, idUsuario: number, inicio: Date, fin: Date): Reporte {
  return tipo === "OPERACION"
    ? new ReporteOperacion(idUsuario, inicio, fin, {
        prestamos: [],
        devoluciones: [],
        multas: [],
        idLibroPorEjemplar: new Map(),
      })
    : new ReporteSistema(idUsuario, inicio, fin, { usuarios: [], libros: [], ejemplares: [] });
}

/** Reconstruye un reporte guardado, cargando los datos reales que necesita para calcular. */
export async function cargarReporte(registro: RegistroReporte): Promise<Reporte> {
  const { id, idUsuario, periodoInicio: inicio, periodoFin: fin, fechaGeneracion } = registro;
  return registro.tipo === "OPERACION"
    ? new ReporteOperacion(idUsuario, inicio, fin, await datosOperacion(inicio, fin), id, fechaGeneracion)
    : new ReporteSistema(idUsuario, inicio, fin, await datosSistema(), id, fechaGeneracion);
}

async function datosOperacion(inicio: Date, fin: Date) {
  // Se trae un margen de días a cada lado; el filtro exacto por día (en hora de la biblioteca)
  // lo hace ReporteOperacion.enPeriodo. Así un préstamo de las 11 pm no se pierde por la zona horaria.
  const rango = { gte: SumarDias(inicio, -1), lte: SumarDias(fin, 2) };

  const [filasPrestamo, filasDevolucion, filasMulta] = await Promise.all([
    prisma.prestamo.findMany({ where: { fechaPrestamo: rango } }),
    prisma.devolucion.findMany({ where: { fecha: rango }, include: { prestamo: true } }),
    prisma.multa.findMany({ where: { estado: "PAGADA", fechaPago: rango } }),
  ]);

  const prestamos = filasPrestamo.map((f) => prestamoRepository.aDominio(f));
  const devoluciones = filasDevolucion.map((f) =>
    Devolucion.reconstruir(
      {
        id: f.id,
        idPrestamo: f.idPrestamo,
        idUsuarioRecibe: f.idUsuarioRecibe,
        fecha: f.fecha,
        estadoFisicoAlRecibir: f.estadoFisicoAlRecibir,
        estadoEjemplarResultante: f.estadoEjemplarResultante,
        observaciones: f.observaciones,
      },
      prestamoRepository.aDominio(f.prestamo),
    ),
  );
  const multas = filasMulta.map((f) => multaRepository.aDominio(f));

  // "Libros más prestados" agrupa por libro, pero el préstamo solo conoce su ejemplar.
  const idsEjemplar = [...new Set(prestamos.map((p) => p.idEjemplar))];
  const ejemplares = idsEjemplar.length
    ? await prisma.ejemplar.findMany({ where: { id: { in: idsEjemplar } }, select: { id: true, idLibro: true } })
    : [];
  const idLibroPorEjemplar = new Map<number, number>(ejemplares.map((e): [number, number] => [e.id, e.idLibro]));

  return { prestamos, devoluciones, multas, idLibroPorEjemplar };
}

async function datosSistema() {
  const [usuarios, filasEjemplar, filasLibro] = await Promise.all([
    usuarioRepository.listar(),
    prisma.ejemplar.findMany(),
    prisma.libro.findMany({ include: { autores: { select: { idAutor: true } } } }),
  ]);
  return {
    usuarios,
    ejemplares: filasEjemplar.map((f) => ejemplarRepository.aDominio(f)),
    libros: filasLibro.map((f) =>
      Libro.reconstruir({
        id: f.id,
        isbn: f.isbn,
        titulo: f.titulo,
        anioPublicacion: f.anioPublicacion,
        descripcion: f.descripcion,
        idEditorial: f.idEditorial,
        idCategoria: f.idCategoria,
        idsAutores: f.autores.map((a) => a.idAutor),
      }),
    ),
  };
}

// ---------------------------------------------------------------------------
// Resumen legible (lo que se muestra en pantalla y se exporta a CSV)
// ---------------------------------------------------------------------------

export type FilaResumen = { concepto: string; valor: number; tipo: "entero" | "dinero" };
export type SeccionResumen = { titulo: string; filas: FilaResumen[] };
export type ResumenLegible = { titulo: string; nota?: string; secciones: SeccionResumen[] };

const ESTADOS_EJEMPLAR: Record<string, string> = {
  DISPONIBLE: "Disponibles",
  PRESTADO: "Prestados",
  EN_REPARACION: "En reparación",
  BAJA: "De baja",
};
const ROLES: Record<string, string> = {
  ADMINISTRADOR: "Administradores",
  MOSTRADOR: "Mostrador",
  INVENTARIO: "Inventario",
};

/**
 * Convierte `reporte.generar()` (claves técnicas como "libro_12") en filas con nombres
 * entendibles ("Cien años de soledad"). Los números salen SIEMPRE de `generar()`:
 * aquí solo se les pone etiqueta, no se vuelven a calcular.
 */
export async function resumenLegible(reporte: Reporte): Promise<ResumenLegible> {
  const r = reporte.generar();

  if (reporte.tipo === "OPERACION") {
    const idsLibro = Object.keys(r)
      .filter((k) => k.startsWith("libro_"))
      .map((k) => Number(k.slice("libro_".length)));
    const libros = idsLibro.length
      ? await prisma.libro.findMany({ where: { id: { in: idsLibro } }, select: { id: true, titulo: true } })
      : [];
    const titulo = new Map<number, string>(libros.map((l): [number, string] => [l.id, l.titulo]));

    return {
      titulo: "Reporte de operación",
      secciones: [
        {
          titulo: "Resumen del periodo",
          filas: [
            { concepto: "Préstamos registrados", valor: r.prestamosPorPeriodo, tipo: "entero" },
            { concepto: "Devoluciones con retraso", valor: r.devolucionesTardias, tipo: "entero" },
            { concepto: "Multas recaudadas", valor: r.multasRecaudadas, tipo: "dinero" },
          ],
        },
        {
          titulo: "Libros más prestados",
          filas: idsLibro.map((id) => ({
            concepto: titulo.get(id) ?? `Libro n.º ${id}`,
            valor: r[`libro_${id}`],
            tipo: "entero" as const,
          })),
        },
      ],
    };
  }

  const por = (prefijo: string, nombres: Record<string, string>): FilaResumen[] =>
    Object.entries(r)
      .filter(([k]) => k.startsWith(prefijo))
      .map(([k, v]) => ({ concepto: nombres[k.slice(prefijo.length)] ?? k.slice(prefijo.length), valor: v, tipo: "entero" as const }));

  return {
    titulo: "Reporte de sistema",
    nota: "Muestra el estado del sistema al momento de consultarlo; el periodo solo identifica el reporte.",
    secciones: [
      {
        titulo: "Catálogo",
        filas: [
          { concepto: "Títulos", valor: r.titulos, tipo: "entero" },
          { concepto: "Ejemplares en total", valor: r.ejemplaresTotales, tipo: "entero" },
        ],
      },
      { titulo: "Ejemplares por estado", filas: por("ejemplares_", ESTADOS_EJEMPLAR) },
      { titulo: "Personal por rol", filas: por("usuarios_", ROLES) },
    ],
  };
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/**
 * Una celda CSV segura: entrecomilla si hace falta y neutraliza las "fórmulas"
 * (un título que empiece con "=" o "@" se abriría como fórmula en Excel).
 */
function celda(valor: string): string {
  let t = valor;
  if (/^[=+\-@\t\r]/.test(t) && Number.isNaN(Number(t))) t = `'${t}`;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** CSV con BOM UTF-8 para que Excel muestre bien los acentos. */
export function aCsv(registro: RegistroReporte, resumen: ResumenLegible): string {
  const filas: string[][] = [
    ["Reporte", resumen.titulo],
    ["Periodo", `${diaISO(registro.periodoInicio)} a ${diaISO(registro.periodoFin)}`],
    ["Generado por", registro.nombreUsuario],
    ["Generado el", fechaHora(registro.fechaGeneracion)],
    [],
    ["Sección", "Concepto", "Valor"],
  ];
  for (const s of resumen.secciones) {
    for (const f of s.filas) {
      filas.push([s.titulo, f.concepto, f.tipo === "dinero" ? f.valor.toFixed(2) : String(f.valor)]);
    }
  }
  return "\uFEFF" + filas.map((f) => f.map(celda).join(",")).join("\r\n") + "\r\n";
}

export function nombreArchivoCsv(registro: RegistroReporte): string {
  return `reporte-${registro.tipo.toLowerCase()}-${diaISO(registro.periodoInicio)}_${diaISO(registro.periodoFin)}.csv`;
}

/** Fecha de hoy (calendario de la biblioteca) como AAAA-MM-DD; útil para valores por defecto. */
export function hoyISO(): string {
  return diaISO(fechaCalendario(new Date()));
}
