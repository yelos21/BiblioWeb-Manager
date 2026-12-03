import { NextResponse } from "next/server";
import { DIAS_AVISO_VENCIMIENTO, enviarRecordatoriosVencimiento } from "@/services/notificacion.service";


export const maxDuration = 60;

export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) {
    return NextResponse.json({ error: "Falta CRON_SECRET en el entorno." }, { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  // `?dias=N` permite probar con otro margen (0 = vencen hoy). Por defecto, el de DIAS_AVISO_VENCIMIENTO.
  const parametro = new URL(request.url).searchParams.get("dias");
  const dias = parametro !== null && /^\d{1,2}$/.test(parametro) ? Number(parametro) : DIAS_AVISO_VENCIMIENTO;

  try {
    return NextResponse.json(await enviarRecordatoriosVencimiento(dias));
  } catch (error) {
    console.error("Error al enviar los recordatorios de vencimiento:", error);
    return NextResponse.json({ error: "No se pudieron enviar los recordatorios." }, { status: 500 });
  }
}