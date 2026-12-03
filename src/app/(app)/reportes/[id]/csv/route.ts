// Ruta: GET /reportes/[id]/csv — carpeta: src/app/(app)/reportes/[id]/csv/route.ts
import { codigosDePermisos } from "@/lib/permisos";
import { getUsuarioActual } from "@/lib/session";
import { reporteRepository } from "@/repositories/Reporte.repository";
import { aCsv, cargarReporte, nombreArchivoCsv, resumenLegible } from "@/services/reporte.service";

type Contexto = { params: Promise<{ id: string }> };

/**
 * Descarga el reporte como CSV. Los Route Handlers NO pasan por el layout de la app,
 * así que aquí se repite la comprobación de sesión y de permiso a mano
 * (y se responde con códigos HTTP en lugar de redirigir).
 */
export async function GET(_req: Request, { params }: Contexto) {
  const ctx = await getUsuarioActual();
  if (!ctx) return new Response("No autenticado", { status: 401 });
  if (ctx.usuario.debeCambiarPassword) return new Response("Cambia tu contraseña primero", { status: 403 });
  if (!codigosDePermisos(ctx.usuario).includes("reportes.ver")) {
    return new Response("No autorizado", { status: 403 });
  }

  const { id: idParam } = await params;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id < 1) return new Response("Reporte no válido", { status: 400 });

  const registro = await reporteRepository.buscarPorId(id);
  if (!registro) return new Response("Reporte no encontrado", { status: 404 });

  const csv = aCsv(registro, await resumenLegible(await cargarReporte(registro)));

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombreArchivoCsv(registro)}"`,
      "Cache-Control": "no-store",
    },
  });
}
