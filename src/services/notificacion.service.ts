import "server-only";

import { enviarCorreo } from "@/lib/email";
import { fechaCalendario, SumarDias } from "@/lib/fechas";
import {
  correoDevolucion,
  correoRecordatorio,
  type DatosCorreoDevolucion,
} from "@/lib/correos/circulacion";
import { clienteRepository } from "@/repositories/Cliente.repository";
import { ejemplarRepository } from "@/repositories/Ejemplar.repository";
import { libroRepository } from "@/repositories/Libro.repository";
import { prestamoRepository } from "@/repositories/prestamo.repository";
import { reglaRepository } from "@/repositories/Regla.repository";


export const DIAS_AVISO_VENCIMIENTO = 1;


const PAUSA_ENTRE_CORREOS_MS = 600;

const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type EntradaNotificacionDevolucion = DatosCorreoDevolucion & {
  email: string | null;
};




export async function notificarDevolucion(datos: EntradaNotificacionDevolucion): Promise<void> {
  if (!datos.email) return;
  try {
    const { subject, html } = correoDevolucion(datos);
    await enviarCorreo({ to: datos.email, subject, html });
  } catch (error) {
    console.error("No se pudo enviar el correo de devolución:", error);
  }
}

export type ResumenRecordatorios = {
  vencimiento: string;
  revisados: number;
  enviados: number;
  sinCorreo: number;
  fallidos: number;
};




export async function enviarRecordatoriosVencimiento(
  dias: number = DIAS_AVISO_VENCIMIENTO,
): Promise<ResumenRecordatorios> {
  const objetivo = SumarDias(fechaCalendario(new Date()), dias);
  const prestamos = await prestamoRepository.listarQueVencenEl(objetivo);


  const multaPorDia = await reglaRepository
    .obtenerVigente()
    .then((r) => r.multaPorDia)
    .catch(() => null);

  const resumen: ResumenRecordatorios = {
    vencimiento: objetivo.toISOString().slice(0, 10),
    revisados: prestamos.length,
    enviados: 0,
    sinCorreo: 0,
    fallidos: 0,
  };

  let primero = true;
  for (const p of prestamos) {
    try {
      const [cliente, ejemplar] = await Promise.all([
        clienteRepository.buscarPorId(p.idCliente),
        ejemplarRepository.buscarPorId(p.idEjemplar),
      ]);
      if (!cliente?.email) {
        resumen.sinCorreo++;
        continue;
      }
      const libro = ejemplar ? await libroRepository.buscarPorId(ejemplar.idLibro) : null;

      const { subject, html } = correoRecordatorio({
        lector: cliente.nombre,
        titulo: libro?.titulo ?? "tu libro",
        codigo: ejemplar?.codigoInventario ?? "—",
        fechaVencimiento: p.fechaVencimiento,
        diasRestantes: dias,
        multaPorDia,
      });

      if (!primero) await esperar(PAUSA_ENTRE_CORREOS_MS);
      primero = false;

      await enviarCorreo({ to: cliente.email, subject, html });
      resumen.enviados++;
    } catch (error) {
      resumen.fallidos++;
      console.error(`No se pudo enviar el recordatorio del préstamo ${p.id}:`, error);
    }
  }

  return resumen;
}