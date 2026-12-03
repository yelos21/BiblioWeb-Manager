import "server-only"
import {prisma} from "@/lib/prisma"
import type {Prisma, Prestamo as FilaPrestamo} from "@/generated/prisma/client"
import { Prestamo } from "@/models/prestamo"
import type { EstadoPrestamo } from "@/models/Enums"
import { fechaCalendario } from "@/lib/fechas"

type Db = Prisma.TransactionClient;

export type FiltrosPrestamo = {
    estado?: EstadoPrestamo;
    idCliente?: number;
    idEjemplar?: number;
    desde?: Date;
    hasta?: Date;
    pagina?: number;
    porPagina?: number;
};

class PrestamoRepository {
    async buscarPorId(id: number, db:Db = prisma):   Promise<Prestamo | null >{
        const fila =  await db.prestamo.findFirst({where: {id}});
        return fila ? this.aDominio(fila): null;
    }

    async buscarAbiertoPorEjemplar(idEjemplar: number, db: Db = prisma):  Promise<Prestamo | null >{
        const fila = await db.prestamo.findFirst({where: {idEjemplar, fechaDevolucion: null} });
         return fila ? this.aDominio(fila): null;
    }

    /**
     * Busca préstamos abiertos por código del ejemplar, título del libro o datos del lector
     * (nombre, apellido, documento o credencial). Los más próximos a vencer salen primero.
     */
    async buscarAbiertos(texto: string, limite: number = 8, db: Db = prisma): Promise<Prestamo[]> {
        const q = texto.trim();
        if (!q) return [];

        const credencial = /^\d{1,9}$/.test(q) ? Number(q) : null;
        const palabras = q.split(/\s+/).filter(Boolean);

        const filas = await db.prestamo.findMany({
            where: {
                fechaDevolucion: null,
                OR: [
                    { ejemplar: { codigoInventario: { contains: q, mode: "insensitive" } } },
                    { ejemplar: { libro: { titulo: { contains: q, mode: "insensitive" } } } },
                    {
                        cliente: {
                            OR: [
                                // Cada palabra debe aparecer en nombres, apellidos o documento: "Lucía Torres" funciona.
                                {
                                    AND: palabras.map((p) => ({
                                        OR: [
                                            { nombres: { contains: p, mode: "insensitive" as const } },
                                            { apellidos: { contains: p, mode: "insensitive" as const } },
                                            { identificacion: { contains: p, mode: "insensitive" as const } },
                                        ],
                                    })),
                                },
                                ...(credencial !== null ? [{ credencial }] : []),
                            ],
                        },
                    },
                ],
            },
            orderBy: [{ fechaVencimiento: "asc" }, { id: "asc" }],
            take: Math.min(Math.max(limite, 1), 20),
        });
        return filas.map((f) => this.aDominio(f));
    }

    async contarAbiertos(db: Db = prisma): Promise<number> {
        return db.prestamo.count({ where: { fechaDevolucion: null } });
    }

    /** Préstamos abiertos cuya fecha de vencimiento ya pasó. */
    async contarVencidos(hoy: Date = new Date(), db: Db = prisma): Promise<number> {
        return db.prestamo.count({
            where: { fechaDevolucion: null, fechaVencimiento: { lt: fechaCalendario(hoy) } },
        });
    }

    /** Préstamos abiertos que vencen justo hoy. */
    async contarQueVencenHoy(hoy: Date = new Date(), db: Db = prisma): Promise<number> {
        return db.prestamo.count({
            where: { fechaDevolucion: null, fechaVencimiento: fechaCalendario(hoy) },
        });
    }

    /** Préstamos abiertos, los de vencimiento más cercano primero (incluye los ya vencidos). */
    async listarAbiertosPorVencimiento(limite: number = 5, db: Db = prisma): Promise<Prestamo[]> {
        const filas = await db.prestamo.findMany({
            where: { fechaDevolucion: null },
            orderBy: [{ fechaVencimiento: "asc" }, { id: "asc" }],
            take: Math.min(Math.max(limite, 1), 50),
        });
        return filas.map((f) => this.aDominio(f));
    }

    /** Últimos préstamos cerrados, por fecha de devolución. */
    async listarDevueltosRecientes(limite: number = 5, db: Db = prisma): Promise<Prestamo[]> {
        const filas = await db.prestamo.findMany({
            where: { fechaDevolucion: { not: null } },
            orderBy: [{ fechaDevolucion: "desc" }, { id: "desc" }],
            take: Math.min(Math.max(limite, 1), 50),
        });
        return filas.map((f) => this.aDominio(f));
    }

    async listarVencidos(hoy: Date = new Date(), db: Db = prisma): Promise<Prestamo[]> {
        const filas = await db.prestamo.findMany({
        where: { fechaDevolucion: null, fechaVencimiento: { lt: fechaCalendario(hoy) } },
        orderBy: { fechaVencimiento: "asc" },
        });
        return filas.map((f) => this.aDominio(f));
    }

    async listarQueVencenEl(dia: Date, db: Db = prisma): Promise<Prestamo[]> {
        const filas = await db.prestamo.findMany({
            where: { fechaDevolucion: null, fechaVencimiento: fechaCalendario(dia) },
            orderBy: { id: "asc" },
        });
        return filas.map((f) => this.aDominio(f));
    }

    async listarPorCliente(
        idCliente: number,
        opciones: { soloAbiertos?: boolean } = {},
        db: Db = prisma,
    ): Promise<Prestamo[]> {
        const filas = await db.prestamo.findMany({
            where: { idCliente, fechaDevolucion: opciones.soloAbiertos ? null : undefined },
            orderBy: [{ fechaPrestamo: "desc" }, { id: "desc" }],
        });
        return filas.map((f) => this.aDominio(f));
    }

    async contarAbiertosPorCliente(idCliente: number, db: Db = prisma): Promise<number> {
        return db.prestamo.count({ where: { idCliente, fechaDevolucion: null } });
    }


    async listarPorEjemplar(idEjemplar: number, db: Db = prisma): Promise<Prestamo[]> {
        const filas = await db.prestamo.findMany({
            where: { idEjemplar },
            orderBy: [{ fechaPrestamo: "desc" }, { id: "desc" }],
        });
        return filas.map((f) => this.aDominio(f));
    }

    async listar(
        filtros: FiltrosPrestamo = {},
        db: Db = prisma,
    ): Promise<{ prestamos: Prestamo[]; total: number }> {
        const hoy = fechaCalendario(new Date());
        const porEstado: Prisma.PrestamoWhereInput =
            filtros.estado === "ACTIVO" ? { fechaDevolucion: null, fechaVencimiento: { gte: hoy } }
            : filtros.estado === "VENCIDO" ? { fechaDevolucion: null, fechaVencimiento: { lt: hoy } }
            : filtros.estado === "DEVUELTO" ? { fechaDevolucion: { not: null } }
            : {};

        const where: Prisma.PrestamoWhereInput = {
            ...porEstado,
            idCliente: filtros.idCliente,
            idEjemplar: filtros.idEjemplar,
            fechaPrestamo: filtros.desde || filtros.hasta
                ? { gte: filtros.desde, lte: filtros.hasta }
                : undefined,
        };

        const porPagina = Math.min(Math.max(filtros.porPagina ?? 20, 1), 100);
        const pagina = Math.max(filtros.pagina ?? 1, 1);

        const filas = await db.prestamo.findMany({
            where,
            orderBy: [{ fechaPrestamo: "desc" }, { id: "desc" }],
            skip: (pagina - 1) * porPagina,
            take: porPagina,
        });
        const total = await db.prestamo.count({ where });
        return { prestamos: filas.map((f) => this.aDominio(f)), total };
    }

    async guardar(prestamo: Prestamo, db: Db = prisma): Promise<Prestamo | null>{
        if(prestamo.id !== null){
            throw Error("Un prestamo existente se cierra guardando su Devolucion");
        }

        const fila = await db.prestamo.create({data:{
            idCliente: prestamo.idCliente,
            idEjemplar: prestamo.idEjemplar,
            idUsuarioRegistra: prestamo.idUsuarioRegistra,
            idRegla: prestamo.idRegla,
            diasPrestamo: prestamo.diasPrestamo,
            observaciones: prestamo.observaciones,
            fechaPrestamo: prestamo.fechaPrestamo,
            fechaVencimiento: prestamo.fechaVencimiento,
        },
        });
        return this.aDominio(fila);
    }

    aDominio(fila: FilaPrestamo): Prestamo {
        return Prestamo.reconstruir({
            id: fila.id,
            idCliente: fila.idCliente,
            idEjemplar: fila.idEjemplar,
            idUsuarioRegistra: fila.idUsuarioRegistra,
            idRegla: fila.idRegla,
            diasPrestamo: fila.diasPrestamo,
            observaciones: fila.observaciones,
            fechaPrestamo: fila.fechaPrestamo,
            fechaVencimiento: fila.fechaVencimiento,
            fechaDevolucion: fila.fechaDevolucion,
        });
    }


}

export const prestamoRepository = new PrestamoRepository();