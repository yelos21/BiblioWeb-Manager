"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/Auditoria";
import { tiposDocumento } from "@/lib/documentos";
import { enviarCorreo } from "@/lib/email";
import { correoBienvenida } from "@/lib/email-templates";
import { prisma, opcionesTransaccion } from "@/lib/prisma";
import { requirePermiso } from "@/lib/session";
import type { NombreRol, TipoDocumento } from "@/models/Enums";
import { Usuario } from "@/models/Usuario";
import { usuarioRepository } from "@/repositories/Usuario.repository";

// ---------------------------------------------------------------------------
// Tipos compartidos con los formularios (los componentes cliente los importan)
// ---------------------------------------------------------------------------

export type DatosPersonal = {
  nombres: string;
  apellidos: string;
  tipoDocumento: string;
  numeroDocumento: string;
  rol: string;
  email: string;
  password: string;
};

export type CampoPersonal = keyof DatosPersonal;

export type CrearPersonalResult =
  | { ok: true; id: number; correoEnviado: boolean }
  | { ok: false; error: string; campo?: CampoPersonal };

export type ResultadoAccion = { ok: true; cambios: number } | { ok: false; error: string };

const ROLES_VALIDOS: NombreRol[] = ["ADMINISTRADOR", "MOSTRADOR", "INVENTARIO"];
const FORMATO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function esIdValido(id: unknown): id is number {
  return typeof id === "number" && Number.isInteger(id) && id >= 1;
}

type Validado =
  | {
      ok: true;
      datos: {
        nombres: string;
        apellidos: string;
        tipoDocumento: TipoDocumento;
        numeroDocumento: string;
        rol: NombreRol;
        email: string;
        password: string;
      };
    }
  | { ok: false; error: string; campo: CampoPersonal };

// Los límites coinciden con las columnas VarChar de la tabla usuario.
// La contraseña NO se recorta (los espacios podrían ser parte de ella).
function validar(input: DatosPersonal): Validado {
  const nombres = texto(input?.nombres);
  const apellidos = texto(input?.apellidos);
  const numeroDocumento = texto(input?.numeroDocumento);
  const email = texto(input?.email).toLowerCase();
  const password = typeof input?.password === "string" ? input.password : "";
  const tipo = tiposDocumento.find((t) => t.valor === texto(input?.tipoDocumento))?.valor;
  const rol = ROLES_VALIDOS.find((r) => r === texto(input?.rol));

  if (!nombres) return { ok: false, campo: "nombres", error: "Ingresa los nombres." };
  if (nombres.length > 80) return { ok: false, campo: "nombres", error: "Máximo 80 caracteres." };
  if (!apellidos) return { ok: false, campo: "apellidos", error: "Ingresa los apellidos." };
  if (apellidos.length > 80) return { ok: false, campo: "apellidos", error: "Máximo 80 caracteres." };
  if (!tipo) return { ok: false, campo: "tipoDocumento", error: "Selecciona el tipo de documento." };
  if (!numeroDocumento) return { ok: false, campo: "numeroDocumento", error: "Ingresa el número de documento." };
  if (numeroDocumento.length > 30) return { ok: false, campo: "numeroDocumento", error: "Máximo 30 caracteres." };
  if (!rol) return { ok: false, campo: "rol", error: "Selecciona el rol." };
  if (!FORMATO_EMAIL.test(email)) return { ok: false, campo: "email", error: "Ingresa un correo válido." };
  if (email.length > 120) return { ok: false, campo: "email", error: "Máximo 120 caracteres." };
  if (password.length < 8) return { ok: false, campo: "password", error: "Mínimo 8 caracteres." };
  if (password.length > 128) return { ok: false, campo: "password", error: "Máximo 128 caracteres." };

  return { ok: true, datos: { nombres, apellidos, tipoDocumento: tipo, numeroDocumento, rol, email, password } };
}

// ---------------------------------------------------------------------------
// Alta de personal
// ---------------------------------------------------------------------------

/**
 * Registra a un nuevo miembro del personal. Requiere `personal.gestionar`.
 *
 * Pasos:
 *  1. Valida los datos y que el documento y el correo no existan.
 *  2. Crea la cuenta de acceso en Better Auth (User + Account con la contraseña cifrada).
 *  3. En UNA transacción, guarda el perfil `Usuario` (con `debeCambiarPassword = true`)
 *     y la auditoría. Si esto falla, se borra la cuenta de Better Auth para no dejarla huérfana.
 *  4. Envía el correo de bienvenida. Si falla NO se revierte el alta: solo se avisa.
 */
export async function crearPersonal(input: DatosPersonal): Promise<CrearPersonalResult> {
  // Fuera de try/catch: si falta sesión, requireUsuario redirige lanzando una excepción de Next.
  const { usuario: actor } = await requirePermiso("personal.gestionar");

  const validado = validar(input);
  if (!validado.ok) return validado;
  const d = validado.datos;

  const rol = await usuarioRepository.buscarRol(d.rol);
  if (!rol) {
    return { ok: false, campo: "rol", error: "El rol no existe. Ejecuta `pnpm db:extras`." };
  }
  if (await usuarioRepository.buscarPorDocumento(d.tipoDocumento, d.numeroDocumento)) {
    return { ok: false, campo: "numeroDocumento", error: "Ya existe personal con ese documento." };
  }
  if (await prisma.user.findUnique({ where: { email: d.email } })) {
    return { ok: false, campo: "email", error: "Ya existe una cuenta con ese correo." };
  }

  // Paso 2: cuenta de acceso. Sin `headers`, Better Auth ejecuta createUser como llamada de
  // servidor de confianza (igual que scripts/seed-admin.ts). La autorización real ya se
  // comprobó arriba con requirePermiso; esta acción nunca debe exponerse sin ese guard.
  let idAuth: string;
  try {
    const { user } = await auth.api.createUser({
      body: { email: d.email, password: d.password, name: `${d.nombres} ${d.apellidos}`, role: d.rol },
    });
    idAuth = user.id;
  } catch (error) {
    console.error("Error al crear la cuenta de acceso:", error);
    return { ok: false, error: "No se pudo crear la cuenta de acceso. Revisa el correo y la contraseña." };
  }

  // Paso 3: perfil + auditoría atómicos.
  let idUsuario: number;
  try {
    idUsuario = await prisma.$transaction(async (tx) => {
      const nuevo = Usuario.crear(idAuth, d.nombres, d.apellidos, d.tipoDocumento, d.numeroDocumento, d.email, rol);
      const guardado = await usuarioRepository.guardar(nuevo, tx);
      await registrarAuditoria(
        {
          idUsuario: actor.id,
          accion: "CREAR",
          entidad: "usuario",
          idRegistro: guardado.idPersistido,
          detalle: `Personal ${guardado.nombre} (${rol.nombre}), ${d.email}`,
        },
        tx,
      );
      return guardado.idPersistido;
    }, opcionesTransaccion);
  } catch (error) {
    console.error("Error al registrar el personal:", error);
    // Compensación: la cuenta de Better Auth ya existe pero no tiene perfil. Se borra (Account cae en cascada).
    await prisma.user.delete({ where: { id: idAuth } }).catch(() => undefined);
    return { ok: false, error: "No se pudo registrar al personal. Inténtalo de nuevo." };
  }

  // Paso 4: correo de bienvenida (no bloquea el alta).
  let correoEnviado = true;
  try {
    await enviarCorreo({
      to: d.email,
      subject: "Tu acceso a BiblioWeb Manager",
      html: correoBienvenida({
        nombre: `${d.nombres} ${d.apellidos}`,
        email: d.email,
        passwordTemporal: d.password,
        rol: rol.nombre,
        urlLogin: `${process.env.BETTER_AUTH_URL ?? "http://localhost:3000"}/login`,
      }),
    });
  } catch (error) {
    correoEnviado = false;
    console.error("No se pudo enviar el correo de bienvenida:", error);
  }

  revalidatePath("/personal");
  return { ok: true, id: idUsuario, correoEnviado };
}

// ---------------------------------------------------------------------------
// Cambio de rol
// ---------------------------------------------------------------------------

/**
 * Cambia el rol de un miembro del personal. Requiere `personal.gestionar`.
 * Reglas: no puedes cambiar tu propio rol y siempre debe quedar al menos un administrador activo.
 * Además de `usuario.id_rol`, se sincroniza `user.role` de Better Auth (lo usa su plugin admin).
 */
export async function cambiarRolPersonal(idUsuario: number, nombreRol: string): Promise<ResultadoAccion> {
  const { usuario: actor } = await requirePermiso("personal.gestionar");

  if (!esIdValido(idUsuario)) return { ok: false, error: "Usuario no válido." };
  const rolElegido = ROLES_VALIDOS.find((r) => r === texto(nombreRol));
  if (!rolElegido) return { ok: false, error: "Rol no válido." };

  const objetivo = await usuarioRepository.buscarPorId(idUsuario);
  if (!objetivo) return { ok: false, error: "El usuario no existe." };

  const anterior = objetivo.rolActual.nombre;
  if (anterior === rolElegido) return { ok: true, cambios: 0 };

  if (objetivo.idPersistido === actor.id) {
    return { ok: false, error: "No puedes cambiar tu propio rol." };
  }
  if (anterior === "ADMINISTRADOR") {
    const rolAdmin = await usuarioRepository.buscarRol("ADMINISTRADOR");
    const admins = rolAdmin ? await usuarioRepository.listar({ idRol: rolAdmin.id, soloActivos: true }) : [];
    if (admins.length <= 1) {
      return { ok: false, error: "Debe quedar al menos un administrador activo." };
    }
  }

  const rolNuevo = await usuarioRepository.buscarRol(rolElegido);
  if (!rolNuevo) return { ok: false, error: "El rol no existe. Ejecuta `pnpm db:extras`." };

  try {
    await prisma.$transaction(async (tx) => {
      objetivo.cambiarRol(rolNuevo);
      await usuarioRepository.guardar(objetivo, tx);
      await tx.user.update({ where: { id: objetivo.idAuth }, data: { role: rolNuevo.nombre } });
      await registrarAuditoria(
        {
          idUsuario: actor.id,
          accion: "CAMBIAR_ROL",
          entidad: "usuario",
          idRegistro: idUsuario,
          detalle: `${objetivo.nombre}: ${anterior} → ${rolNuevo.nombre}`,
        },
        tx,
      );
    }, opcionesTransaccion);
  } catch (error) {
    console.error("Error al cambiar el rol:", error);
    return { ok: false, error: "No se pudo cambiar el rol. Inténtalo de nuevo." };
  }

  revalidatePath("/personal");
  revalidatePath(`/personal/${idUsuario}`);
  return { ok: true, cambios: 1 };
}

// ---------------------------------------------------------------------------
// Permisos adicionales
// ---------------------------------------------------------------------------

/**
 * Deja los permisos adicionales de un usuario exactamente en `codigos`. Requiere `personal.gestionar`.
 * "Adicional" = permiso extra que se suma a los del rol. Los que el rol ya incluye se ignoran
 * (no se guardan duplicados). Se audita qué se otorgó y qué se revocó.
 */
export async function guardarPermisosAdicionales(idUsuario: number, codigos: string[]): Promise<ResultadoAccion> {
  const { usuario: actor } = await requirePermiso("personal.gestionar");

  if (!esIdValido(idUsuario)) return { ok: false, error: "Usuario no válido." };
  if (!Array.isArray(codigos)) return { ok: false, error: "Permisos no válidos." };

  const objetivo = await usuarioRepository.buscarPorId(idUsuario);
  if (!objetivo) return { ok: false, error: "El usuario no existe." };

  const catalogo = await usuarioRepository.listarPermisos();
  const porCodigo = new Map(catalogo.map((p) => [p.codigo, p]));

  const pedidos = new Set<string>();
  for (const c of codigos) {
    if (typeof c !== "string" || !porCodigo.has(c)) return { ok: false, error: `Permiso desconocido: ${String(c)}` };
    if (!objetivo.rolActual.tienePermiso(c)) pedidos.add(c);
  }

  const actuales = new Set(objetivo.permisosAdicionales.map((p) => p.codigo));
  const otorgar = [...pedidos].filter((c) => !actuales.has(c));
  const revocar = [...actuales].filter((c) => !pedidos.has(c));
  if (otorgar.length === 0 && revocar.length === 0) return { ok: true, cambios: 0 };

  try {
    await prisma.$transaction(async (tx) => {
      for (const c of revocar) objetivo.revocarPermiso(c);
      for (const c of otorgar) objetivo.otorgarPermiso(porCodigo.get(c)!);
      await usuarioRepository.guardar(objetivo, tx);

      const partes: string[] = [];
      if (otorgar.length) partes.push(`Otorgados: ${otorgar.join(", ")}`);
      if (revocar.length) partes.push(`Revocados: ${revocar.join(", ")}`);
      await registrarAuditoria(
        {
          idUsuario: actor.id,
          accion: "CAMBIAR_PERMISOS",
          entidad: "usuario",
          idRegistro: idUsuario,
          detalle: `${objetivo.nombre}. ${partes.join(". ")}`,
        },
        tx,
      );
    }, opcionesTransaccion);
  } catch (error) {
    console.error("Error al guardar los permisos:", error);
    return { ok: false, error: "No se pudieron guardar los permisos. Inténtalo de nuevo." };
  }

  revalidatePath(`/personal/${idUsuario}`);
  return { ok: true, cambios: otorgar.length + revocar.length };
}
