"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import Button from "@/components/ui/button";
import Select, { type SelectOpcion } from "@/components/ui/select";
import { cambiarRolPersonal } from "../actions";

type Props = {
  idUsuario: number;
  rolActual: string;
  roles: SelectOpcion[];
  /** false = solo lectura (sin permiso `personal.gestionar` o es la propia cuenta). */
  editable: boolean;
  motivoBloqueo?: string;
};

export default function CambiarRol({ idUsuario, rolActual, roles, editable, motivoBloqueo }: Props) {
  const router = useRouter();
  const [rol, setRol] = useState(rolActual);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    setLoading(true);
    try {
      const r = await cambiarRolPersonal(idUsuario, rol);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setAviso(r.cambios === 0 ? "El rol ya era ese." : "Rol actualizado.");
      router.refresh(); // vuelve a leer la ficha: cambian los permisos base mostrados abajo
    } catch {
      setError("Ocurrió un error inesperado. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={guardar} noValidate className="flex flex-wrap items-end gap-4">
      <div className="w-full sm:w-72">
        <Select
          id="rol-personal"
          label="Rol de la persona"
          opciones={roles}
          value={rol}
          onChange={(e) => setRol(e.target.value)}
          disabled={!editable || loading}
          hint={!editable ? motivoBloqueo : undefined}
        />
      </div>
      {editable && (
        <Button type="submit" variant="primary" loading={loading} disabled={rol === rolActual} leftIcon={<Check size={16} />}>
          Guardar rol
        </Button>
      )}

      {error && (
        <p role="alert" className="w-full rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      {aviso && (
        <p role="status" className="w-full rounded-lg border border-[#BFD9D1] bg-[#E8F1EC] px-3.5 py-2.5 text-sm text-[#1D5C4B]">
          {aviso}
        </p>
      )}
    </form>
  );
}
