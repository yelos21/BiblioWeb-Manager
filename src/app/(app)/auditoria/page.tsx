// Ruta: /auditoria — carpeta: src/app/(app)/auditoria/page.tsx
import Link from "next/link";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import Chip, { type TonoChip } from "@/components/ui/Chip";
import { fechaHora } from "@/lib/formato";
import { requirePermiso } from "@/lib/session";
import { auditoriaRepository } from "@/repositories/Auditoria.repository";
import { usuarioRepository } from "@/repositories/Usuario.repository";

export const instant = false;

const POR_PAGINA = 20;

type Props = {
  searchParams: Promise<{
    usuario?: string;
    entidad?: string;
    accion?: string;
    desde?: string;
    hasta?: string;
    pagina?: string;
  }>;
};

// Valores que el sistema registra hoy. Si mañana se audita algo nuevo y no está aquí,
// se sigue mostrando en la tabla (con el texto tal cual); solo faltaría añadirlo al filtro.
const ACCIONES: Record<string, { etiqueta: string; tono: TonoChip }> = {
  CREAR: { etiqueta: "Crear", tono: "verde" },
  EDITAR: { etiqueta: "Editar", tono: "gris" },
  BAJA: { etiqueta: "Dar de baja", tono: "rojo" },
  PAGAR: { etiqueta: "Pagar multa", tono: "verde" },
  CONDONAR: { etiqueta: "Condonar multa", tono: "ambar" },
  LEVANTAR: { etiqueta: "Levantar sanción", tono: "ambar" },
  CAMBIAR_ROL: { etiqueta: "Cambio de rol", tono: "ambar" },
  CAMBIAR_PERMISOS: { etiqueta: "Cambio de permisos", tono: "ambar" },
  GENERAR: { etiqueta: "Generar reporte", tono: "gris" },
};

const ENTIDADES: Record<string, { etiqueta: string; ruta?: string }> = {
  cliente: { etiqueta: "Lector", ruta: "/lectores" },
  usuario: { etiqueta: "Personal", ruta: "/personal" },
  libro: { etiqueta: "Libro", ruta: "/inventario" },
  ejemplar: { etiqueta: "Ejemplar" },
  prestamo: { etiqueta: "Préstamo" },
  devolucion: { etiqueta: "Devolución" },
  multa: { etiqueta: "Multa" },
  sancion: { etiqueta: "Sanción" },
  reporte: { etiqueta: "Reporte", ruta: "/reportes" },
};

// El formulario manda fechas AAAA-MM-DD. La biblioteca opera en hora de Ciudad de México
// (UTC−6 fijo desde que México eliminó el horario de verano), así que "desde" empieza a las
// 00:00 y "hasta" termina a las 23:59:59.999 de ese día en esa zona.
function aFecha(valor: string | undefined, finDeDia: boolean): Date | undefined {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined;
  const d = new Date(`${valor}T${finDeDia ? "23:59:59.999" : "00:00:00.000"}-06:00`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

const campo =
  "h-10 w-full rounded-xl border border-[#DDE4E0] bg-white px-3 text-sm text-[#1B2D27] focus:border-[#1D5C4B] focus:outline-none focus:ring-2 focus:ring-[#1D5C4B]/15";
const etiquetaCampo = "mb-1.5 block text-xs font-semibold text-[#3F4F49]";

export default async function AuditoriaPage({ searchParams }: Props) {
  await requirePermiso("auditoria.ver");

  const params = await searchParams;
  const pagina = Math.max(Number.parseInt(params.pagina ?? "1", 10) || 1, 1);

  const idUsuarioNum = Number(params.usuario);
  const idUsuario = Number.isInteger(idUsuarioNum) && idUsuarioNum >= 1 ? idUsuarioNum : undefined;
  const entidad = params.entidad && params.entidad in ENTIDADES ? params.entidad : undefined;
  const accion = params.accion && params.accion in ACCIONES ? params.accion : undefined;
  const desdeTxt = aFecha(params.desde, false) ? params.desde : undefined;
  const hastaTxt = aFecha(params.hasta, true) ? params.hasta : undefined;

  const [{ registros, total }, personal] = await Promise.all([
    auditoriaRepository.listar({
      idUsuario,
      entidad,
      accion,
      desde: aFecha(desdeTxt, false),
      hasta: aFecha(hastaTxt, true),
      pagina,
      porPagina: POR_PAGINA,
    }),
    usuarioRepository.listar(),
  ]);
  const totalPaginas = Math.max(Math.ceil(total / POR_PAGINA), 1);
  const hayFiltros = Boolean(idUsuario || entidad || accion || desdeTxt || hastaTxt);

  function hrefPagina(p: number): string {
    const qs = new URLSearchParams();
    if (idUsuario) qs.set("usuario", String(idUsuario));
    if (entidad) qs.set("entidad", entidad);
    if (accion) qs.set("accion", accion);
    if (desdeTxt) qs.set("desde", desdeTxt);
    if (hastaTxt) qs.set("hasta", hastaTxt);
    if (p > 1) qs.set("pagina", String(p));
    const s = qs.toString();
    return s ? `/auditoria?${s}` : "/auditoria";
  }

  return (
    <>
      <EncabezadoPagina seccion="Administración" titulo="Auditoría" />

      <form
        action="/auditoria"
        method="get"
        role="search"
        className="mb-6 rounded-2xl border border-[#DDE4E0] bg-white p-4 shadow-sm sm:p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="f-usuario" className={etiquetaCampo}>Usuario</label>
            <select id="f-usuario" name="usuario" defaultValue={idUsuario ?? ""} className={campo}>
              <option value="">Todos</option>
              {personal.map((p) => (
                <option key={p.idPersistido} value={p.idPersistido}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-entidad" className={etiquetaCampo}>Entidad</label>
            <select id="f-entidad" name="entidad" defaultValue={entidad ?? ""} className={campo}>
              <option value="">Todas</option>
              {Object.entries(ENTIDADES).map(([valor, e]) => (
                <option key={valor} value={valor}>{e.etiqueta}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-accion" className={etiquetaCampo}>Acción</label>
            <select id="f-accion" name="accion" defaultValue={accion ?? ""} className={campo}>
              <option value="">Todas</option>
              {Object.entries(ACCIONES).map(([valor, a]) => (
                <option key={valor} value={valor}>{a.etiqueta}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="f-desde" className={etiquetaCampo}>Desde</label>
            <input id="f-desde" type="date" name="desde" defaultValue={desdeTxt ?? ""} className={campo} />
          </div>
          <div>
            <label htmlFor="f-hasta" className={etiquetaCampo}>Hasta</label>
            <input id="f-hasta" type="date" name="hasta" defaultValue={hastaTxt ?? ""} className={campo} />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-3">
          {hayFiltros && (
            <Link
              href="/auditoria"
              className="inline-flex h-10 items-center rounded-xl border border-[#DDE4E0] px-4 text-sm font-semibold text-[#1B2D27] hover:bg-[#F3F7F5]"
            >
              Limpiar
            </Link>
          )}
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-xl bg-[#1D5C4B] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#174a3c]"
          >
            Filtrar
          </button>
        </div>
      </form>

      <section className="rounded-2xl border border-[#DDE4E0] bg-white shadow-sm">
        <p className="border-b border-[#DDE4E0] px-5 py-3 text-sm text-[#7A8B85]">
          {total} {total === 1 ? "registro" : "registros"}
          {hayFiltros && " con esos filtros"}
        </p>

        {registros.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-[#7A8B85]">
            {hayFiltros ? "No hay registros con esos filtros." : "Todavía no hay acciones registradas."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Usuario</th>
                  <th className="px-5 py-3">Acción</th>
                  <th className="px-5 py-3">Registro</th>
                  <th className="px-5 py-3">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {registros.map(({ auditoria: a, nombreUsuario }) => {
                  const acc = ACCIONES[a.accion];
                  const ent = ENTIDADES[a.entidad];
                  const etiquetaRegistro = `${ent?.etiqueta ?? a.entidad}${a.idRegistro !== null ? ` #${a.idRegistro}` : ""}`;
                  return (
                    <tr key={a.id ?? `${a.fechaHora.getTime()}-${a.accion}`} className="align-top hover:bg-[#F8FAF9]">
                      <td className="whitespace-nowrap px-5 py-3.5 text-[#1B2D27]">{fechaHora(a.fechaHora)}</td>
                      <td className="px-5 py-3.5 font-semibold text-[#1B2D27]">{nombreUsuario}</td>
                      <td className="px-5 py-3.5">
                        <Chip tono={acc?.tono ?? "gris"}>{acc?.etiqueta ?? a.accion}</Chip>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-[#1B2D27]">
                        {ent?.ruta && a.idRegistro !== null ? (
                          <Link
                            href={`${ent.ruta}/${a.idRegistro}`}
                            className="font-semibold text-[#1D5C4B] hover:underline"
                          >
                            {etiquetaRegistro}
                          </Link>
                        ) : (
                          etiquetaRegistro
                        )}
                      </td>
                      <td className="max-w-md break-words px-5 py-3.5 text-[#5E6E68]">{a.detalle ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPaginas > 1 && (
          <nav
            aria-label="Paginación"
            className="flex items-center justify-between border-t border-[#DDE4E0] px-5 py-3 text-sm"
          >
            <span className="text-[#7A8B85]">
              Página {pagina} de {totalPaginas}
            </span>
            <div className="flex gap-2">
              {pagina > 1 && (
                <Link
                  href={hrefPagina(pagina - 1)}
                  className="rounded-lg border border-[#DDE4E0] px-3 py-1.5 font-semibold text-[#1B2D27] hover:bg-[#F3F7F5]"
                >
                  Anterior
                </Link>
              )}
              {pagina < totalPaginas && (
                <Link
                  href={hrefPagina(pagina + 1)}
                  className="rounded-lg border border-[#DDE4E0] px-3 py-1.5 font-semibold text-[#1B2D27] hover:bg-[#F3F7F5]"
                >
                  Siguiente
                </Link>
              )}
            </div>
          </nav>
        )}
      </section>
    </>
  );
}
