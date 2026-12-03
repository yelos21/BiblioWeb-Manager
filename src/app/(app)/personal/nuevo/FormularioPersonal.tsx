"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, ShieldCheck } from "lucide-react";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Select, { type SelectOpcion } from "@/components/ui/select";
import { tiposDocumento } from "@/lib/documentos";
import { crearPersonal, type CampoPersonal, type DatosPersonal } from "../actions";

const VACIO: DatosPersonal = {
  nombres: "",
  apellidos: "",
  tipoDocumento: "",
  numeroDocumento: "",
  rol: "",
  email: "",
  password: "",
};

type ErrorForm = { mensaje: string; campo?: CampoPersonal };

/** `roles` llega ya armado desde el servidor (valor = nombre del rol, etiqueta = texto visible). */
export default function FormularioPersonal({ roles }: { roles: SelectOpcion[] }) {
  const router = useRouter();
  const [datos, setDatos] = useState<DatosPersonal>(VACIO);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorForm | null>(null);

  // Devuelve el onChange de un campo concreto: actualiza solo esa propiedad del estado.
  function cambiar(campo: CampoPersonal) {
    return (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setDatos((d) => ({ ...d, [campo]: e.target.value }));
    };
  }

  // Un error con `campo` aparece bajo ese campo; los demás, en el aviso superior.
  function errorDe(campo: CampoPersonal): string | undefined {
    return error?.campo === campo ? error.mensaje : undefined;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await crearPersonal(datos);
      if (!result.ok) {
        setError({ mensaje: result.error, campo: result.campo });
        return;
      }
      // `correo=0` hace que el listado avise que el correo de bienvenida no salió.
      router.push(`/personal?creado=1&correo=${result.correoEnviado ? 1 : 0}`);
      router.refresh();
    } catch {
      setError({ mensaje: "Ocurrió un error inesperado al registrar al personal." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-2xl border border-[#DDE4E0] bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="mb-6 border-b border-[#DDE4E0] pb-5">
        <h2 className="font-display text-xl font-normal text-[#1B2D27]">Información requerida</h2>
        <p className="mt-1 text-sm text-[#7A8B85]">Crea un acceso para un nuevo miembro del equipo.</p>
      </div>

      <div className="mb-5 flex items-start gap-3 rounded-xl bg-[#EEF3F1] px-4 py-3">
        <ShieldCheck size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-[#1D5C4B]" />
        <div>
          <p className="text-xs font-semibold text-[#1D5C4B]">Acceso restringido</p>
          <p className="text-xs text-[#5E6E68]">Solo un administrador puede registrar nuevo personal bibliotecario.</p>
        </div>
      </div>

      {error && !error.campo && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {error.mensaje}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          id="nombres"
          label="Nombres"
          placeholder="Nombres"
          autoComplete="off"
          maxLength={80}
          required
          value={datos.nombres}
          onChange={cambiar("nombres")}
          error={errorDe("nombres")}
        />
        <Input
          id="apellidos"
          label="Apellidos"
          placeholder="Apellidos"
          autoComplete="off"
          maxLength={80}
          required
          value={datos.apellidos}
          onChange={cambiar("apellidos")}
          error={errorDe("apellidos")}
        />

        <Select
          id="tipoDocumento"
          label="Tipo de documento"
          required
          opciones={tiposDocumento.map((t) => ({ valor: t.valor, etiqueta: t.etiqueta }))}
          value={datos.tipoDocumento}
          onChange={cambiar("tipoDocumento")}
          error={errorDe("tipoDocumento")}
        />
        <Input
          id="numeroDocumento"
          label="Documento"
          placeholder="Número de identificación"
          autoComplete="off"
          maxLength={30}
          required
          value={datos.numeroDocumento}
          onChange={cambiar("numeroDocumento")}
          error={errorDe("numeroDocumento")}
        />

        <Select
          id="rol"
          label="Rol"
          required
          opciones={roles}
          value={datos.rol}
          onChange={cambiar("rol")}
          error={errorDe("rol")}
        />
        <Input
          id="email"
          label="Correo institucional"
          type="email"
          placeholder="nombre@biblioweb.co"
          autoComplete="off"
          maxLength={120}
          required
          value={datos.email}
          onChange={cambiar("email")}
          error={errorDe("email")}
        />

        <div className="sm:col-span-2">
          <Input
            id="password"
            label="Contraseña temporal"
            type="password"
            placeholder="Mínimo 8 caracteres"
            autoComplete="new-password"
            maxLength={128}
            required
            value={datos.password}
            onChange={cambiar("password")}
            error={errorDe("password")}
            hint="La persona deberá cambiarla al iniciar sesión por primera vez."
          />
        </div>
      </div>

      <div className="mt-8 flex flex-wrap justify-end gap-3 border-t border-[#DDE4E0] pt-5">
        <Button href="/personal" variant="secondary" disabled={loading}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={loading} leftIcon={<Check size={16} />}>
          Registrar personal
        </Button>
      </div>
    </form>
  );
}
