import Link from "next/link";
import type { ReactNode } from "react";
import { BookOpen, BookPlus, ChevronRight, Plus, Table, Undo2, UserPlus, Users, type LucideIcon } from "lucide-react";
import EncabezadoPagina from "@/components/layout/EncabezadoPagina";
import Chip, { type TonoChip } from "@/components/ui/Chip";
import { fechaDia } from "@/lib/formato";
import { codigosDePermisos } from "@/lib/permisos";
import { requireUsuario } from "@/lib/session";
import { cargarDashboard } from "@/services/dashboard.service";

export const instant = false;

const ZONA = "America/Mexico_City";

function fechaLarga(d: Date): string {
  return new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" }).format(d);
}

function saludo(d: Date): string {
  const hora = Number(new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, hour: "numeric", hourCycle: "h23" }).format(d));
  if (hora < 12) return "Buenos días";
  if (hora < 19) return "Buenas tardes";
  return "Buenas noches";
}

function hace(fecha: Date, ahora: Date): string {
  const seg = Math.max(0, Math.round((ahora.getTime() - fecha.getTime()) / 1000));
  if (seg < 60) return "Hace un momento";
  const min = Math.floor(seg / 60);
  if (min < 60) return `Hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `Hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return `Hace ${dias} ${dias === 1 ? "día" : "días"}`;
}

function inicialesDe(nombre: string): string {
  return (
    nombre
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase() || "?"
  );
}

function estadoVencimiento(dias: number): { tono: TonoChip; etiqueta: string } {
  if (dias < 0) return { tono: "rojo", etiqueta: `Vencido hace ${-dias} ${dias === -1 ? "día" : "días"}` };
  if (dias === 0) return { tono: "ambar", etiqueta: "Vence hoy" };
  if (dias === 1) return { tono: "gris", etiqueta: "Mañana" };
  return { tono: "verde", etiqueta: "A tiempo" };
}

function numero(n: number): string {
  return n.toLocaleString("es-MX");
}

function Estadistica({
  etiqueta,
  valor,
  nota,
  icono: Icono,
}: {
  etiqueta: string;
  valor: number;
  nota: string;
  icono: LucideIcon;
}) {
  return (
    <div className="rounded-2xl border border-[#DDE4E0] bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-[#7A8B85]">{etiqueta}</p>
        <span
          aria-hidden="true"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F1EC] text-[#1D5C4B]"
        >
          <Icono size={18} />
        </span>
      </div>
      <p className="font-display mt-2 text-3xl text-[#1B2D27]">{numero(valor)}</p>
      <p className="mt-1 text-xs text-[#7A8B85]">{nota}</p>
    </div>
  );
}

function Tarjeta({
  titulo,
  subtitulo,
  accion,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  accion?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#DDE4E0] bg-white shadow-sm">
      <header className="flex items-start justify-between gap-3 border-b border-[#DDE4E0] px-5 py-4">
        <div>
          <h2 className="font-display text-lg font-normal text-[#1B2D27]">{titulo}</h2>
          {subtitulo && <p className="mt-0.5 text-xs text-[#7A8B85]">{subtitulo}</p>}
        </div>
        {accion}
      </header>
      {children}
    </section>
  );
}

const ACCESOS: { href: string; titulo: string; detalle: string; icono: LucideIcon; permiso: string }[] = [
  { href: "/prestamos", titulo: "Registrar préstamo", detalle: "Asignar un libro a un lector", icono: BookPlus, permiso: "prestamos.registrar" },
  { href: "/lectores/nuevo", titulo: "Nuevo lector", detalle: "Crear una cuenta de usuario", icono: UserPlus, permiso: "lectores.gestionar" },
  { href: "/devoluciones", titulo: "Registrar devolución", detalle: "Recibir y revisar un libro", icono: Undo2, permiso: "devoluciones.registrar" },
  { href: "/inventario/nuevo", titulo: "Añadir ejemplar", detalle: "Actualizar el catálogo", icono: Table, permiso: "catalogo.gestionar" },
];

export default async function DashboardPage() {
  const { usuario } = await requireUsuario();
  const permisos = codigosDePermisos(usuario);
  const ahora = new Date();
  const primerNombre = usuario.nombres.split(" ")[0];

  const resumen = await cargarDashboard(permisos);
  const accesos = ACCESOS.filter((a) => permisos.includes(a.permiso));
  const hayCifras = resumen.ejemplares || resumen.prestamos || resumen.lectores || resumen.devoluciones;

  return (
    <>
      <EncabezadoPagina
        seccion={fechaLarga(ahora)}
        titulo={`${saludo(ahora)}, ${primerNombre}`}
        acciones={
          permisos.includes("prestamos.registrar") ? (
            <Link
              href="/prestamos"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1D5C4B] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#174a3c]"
            >
              <Plus size={16} aria-hidden="true" />
              Nuevo préstamo
            </Link>
          ) : undefined
        }
      />

      {hayCifras && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {resumen.ejemplares && (
            <Estadistica
              etiqueta="Ejemplares disponibles"
              valor={resumen.ejemplares.disponibles}
              nota={
                `de ${numero(resumen.ejemplares.total)} en el catálogo` +
                (resumen.ejemplares.enReparacion > 0 ? ` · ${resumen.ejemplares.enReparacion} en reparación` : "")
              }
              icono={BookOpen}
            />
          )}
          {resumen.prestamos && (
            <Estadistica
              etiqueta="Préstamos activos"
              valor={resumen.prestamos.activos}
              nota={
                resumen.prestamos.vencenHoy === 0
                  ? "Ninguno vence hoy"
                  : `${resumen.prestamos.vencenHoy} ${resumen.prestamos.vencenHoy === 1 ? "vence hoy" : "vencen hoy"}`
              }
              icono={BookPlus}
            />
          )}
          {resumen.lectores && (
            <Estadistica
              etiqueta="Lectores registrados"
              valor={resumen.lectores.total}
              nota={
                resumen.lectores.sancionados === 0
                  ? "Ninguno sancionado"
                  : `${resumen.lectores.sancionados} con sanción vigente`
              }
              icono={Users}
            />
          )}
          {resumen.devoluciones && (
            <Estadistica
              etiqueta="Devoluciones pendientes"
              valor={resumen.devoluciones.pendientes}
              nota={
                resumen.devoluciones.conRetraso === 0
                  ? "Ninguna con retraso"
                  : `${resumen.devoluciones.conRetraso} con retraso`
              }
              icono={Undo2}
            />
          )}
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {resumen.actividad && (
            <Tarjeta titulo="Actividad reciente" subtitulo="Últimos movimientos de circulación">
              {resumen.actividad.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-[#7A8B85]">Todavía no hay movimientos.</p>
              ) : (
                <ul className="divide-y divide-[#EEF2F0]">
                  {resumen.actividad.map((e, i) => (
                    <li key={`${e.tipo}-${e.codigo}-${e.fecha.getTime()}-${i}`} className="flex items-center gap-3 px-5 py-3.5">
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-xs font-semibold text-[#1D5C4B]"
                      >
                        {inicialesDe(e.lector)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#1B2D27]">{e.lector}</p>
                        <p className="truncate text-xs text-[#7A8B85]">
                          {e.tipo === "PRESTAMO" ? "Préstamo" : "Devolución"} · {e.titulo}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-[#7A8B85]">{hace(e.fecha, ahora)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Tarjeta>
          )}
        </div>

        <aside>
          {accesos.length > 0 && (
            <Tarjeta titulo="Accesos rápidos" subtitulo="Operaciones frecuentes">
              <ul className="divide-y divide-[#EEF2F0]">
                {accesos.map((a) => (
                  <li key={a.href}>
                    <Link href={a.href} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-[#F8FAF9]">
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F1EC] text-[#1D5C4B]"
                      >
                        <a.icono size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-[#1B2D27]">{a.titulo}</span>
                        <span className="block text-xs text-[#7A8B85]">{a.detalle}</span>
                      </span>
                      <ChevronRight size={16} aria-hidden="true" className="text-[#A3B0AB]" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}
        </aside>
      </div>

      {resumen.vencimientos && (
        <div className="mt-6">
          <Tarjeta
            titulo="Próximos vencimientos"
            subtitulo="Préstamos que requieren seguimiento"
            accion={
              <Link href="/devoluciones" className="text-xs font-semibold text-[#1D5C4B] hover:underline">
                Gestionar devoluciones
              </Link>
            }
          >
            {resumen.vencimientos.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-[#7A8B85]">No hay préstamos abiertos.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A3B0AB]">
                      <th className="px-5 py-3">Lector</th>
                      <th className="px-5 py-3">Libro</th>
                      <th className="px-5 py-3">Fecha límite</th>
                      <th className="px-5 py-3">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F0]">
                    {resumen.vencimientos.map((v) => {
                      const estado = estadoVencimiento(v.diasRestantes);
                      return (
                        <tr key={v.idPrestamo} className="hover:bg-[#F8FAF9]">
                          <td className="px-5 py-3.5 font-semibold text-[#1B2D27]">{v.lector}</td>
                          <td className="px-5 py-3.5 text-[#1B2D27]">
                            {v.titulo}
                            <p className="text-xs text-[#7A8B85]">{v.codigo}</p>
                          </td>
                          <td className="px-5 py-3.5 text-[#1B2D27]">{fechaDia(v.fechaVencimiento)}</td>
                          <td className="px-5 py-3.5">
                            <Chip tono={estado.tono}>{estado.etiqueta}</Chip>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
        </div>
      )}
    </>
  );
}