import { dinero, fechaDia } from "@/lib/formato";



const ZONA = "America/Mexico_City";
const COLOR = "#1D5C4B";

export type DatosCorreoDevolucion = {
  lector: string;
  titulo: string;
  codigo: string;
  fecha: Date;
  diasRetraso: number;
  multa: number | null;
  sancionHasta: Date | null;
};

export type DatosCorreoRecordatorio = {
  lector: string;
  titulo: string;
  codigo: string;
  fechaVencimiento: Date;
  diasRestantes: number;
  multaPorDia: number | null;
};

export type CorreoListo = { subject: string; html: string };

function escapar(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}


function diaLargo(d: Date): string {
  return new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, day: "numeric", month: "long", year: "numeric" }).format(d);
}

function parrafo(html: string): string {
  return `<p style="margin:0 0 14px;font-size:15px;line-height:1.5;">${html}</p>`;
}


function aviso(html: string): string {
  return (
    `<div style="margin:0 0 14px;padding:12px 14px;border:1px solid #F0D9A8;background:#FFF8E6;` +
    `border-radius:10px;font-size:14px;line-height:1.5;color:#7A5200;">${html}</div>`
  );
}

function envolver(titulo: string, cuerpo: string): string {
  return `<!doctype html>
<html lang="es">
<body style="margin:0;background:#F6F4EF;font-family:Arial,Helvetica,sans-serif;color:#1B2D27;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #DDE4E0;border-radius:16px;overflow:hidden;">
        <tr><td style="background:${COLOR};padding:18px 24px;color:#FFFFFF;font-size:16px;font-weight:bold;">BiblioWeb Manager</td></tr>
        <tr><td style="padding:24px;">
          <h1 style="margin:0 0 14px;font-size:20px;font-weight:normal;">${escapar(titulo)}</h1>
          ${cuerpo}
        </td></tr>
        <tr><td style="padding:16px 24px;background:#F8FAF9;color:#7A8B85;font-size:12px;">Mensaje automático de la biblioteca. Por favor no respondas a este correo.</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}


export function correoDevolucion(d: DatosCorreoDevolucion): CorreoListo {
  const libro = `«${escapar(d.titulo)}» (${escapar(d.codigo)})`;

  let cuerpo =
    parrafo(`Hola, ${escapar(d.lector)}.`) +
    parrafo(`Registramos la devolución de ${libro} el ${escapar(diaLargo(d.fecha))}.`);

  if (d.diasRetraso > 0 && d.multa !== null) {
    const dias = `${d.diasRetraso} ${d.diasRetraso === 1 ? "día" : "días"}`;
    let detalle = `La devolución tuvo <b>${dias} de retraso</b>, por lo que se generó una multa de <b>${escapar(dinero(d.multa))}</b>.`;
    if (d.sancionHasta) {
      detalle += ` Además, tu cuenta queda sancionada hasta el ${escapar(fechaDia(d.sancionHasta))}: mientras tanto no podrás pedir libros prestados.`;
    }
    cuerpo += aviso(detalle);
    cuerpo += parrafo("Puedes pagar la multa en el mostrador de la biblioteca.");
  } else {
    cuerpo += parrafo("Gracias por devolverlo a tiempo.");
  }

  return { subject: `Devolución registrada: «${d.titulo}»`, html: envolver("Devolución registrada", cuerpo) };
}


export function correoRecordatorio(d: DatosCorreoRecordatorio): CorreoListo {
  const cuando =
    d.diasRestantes === 0 ? "hoy" : d.diasRestantes === 1 ? "mañana" : `el ${fechaDia(d.fechaVencimiento)}`;
  const libro = `«${escapar(d.titulo)}» (${escapar(d.codigo)})`;

  let cuerpo =
    parrafo(`Hola, ${escapar(d.lector)}.`) +
    parrafo(`Te recordamos que tu préstamo de ${libro} vence <b>${escapar(cuando)}</b>.`);

  if (d.multaPorDia !== null && d.multaPorDia > 0) {
    cuerpo += aviso(
      `Si lo devuelves después de la fecha límite se genera una multa de ${escapar(dinero(d.multaPorDia))} por cada día de retraso, y tu cuenta puede ser sancionada.`,
    );
  }
  cuerpo += parrafo("Puedes devolverlo en el mostrador de la biblioteca. ¡Gracias!");

  return { subject: `Tu préstamo vence ${cuando}: «${d.titulo}»`, html: envolver("Tu préstamo está por vencer", cuerpo) };
}