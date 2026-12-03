"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import Button from "@/components/ui/button";
import { guardarPermisosAdicionales } from "../actions";

export type PermisoFila = {
  codigo: string;
  descripcion: string;
  /** El rol actual ya lo incluye: se muestra marcado y bloqueado. */
  delRol: boolean;
  /** Está guardado como permiso adicional. */
  adicional: boolean;
};

type Props = { idUsuario: number; permisos: PermisoFila[]; editable: boolean };

export default function PermisosAdicionales({ idUsuario, permisos, editable }: Props) {
  const router = useRouter();
  // Solo se guardan los extras: el estado arranca con los adicionales ya otorgados.
  const [marcados, setMarcados] = useState<Set<string>>(
    () => new Set(permisos.filter((p) => p.adicional).map((p) => p.codigo)),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const original = permisos.filter((p) => p.adicional).map((p) => p.codigo);
  const hayCambios = marcados.size !== original.length || original.some((c) => !marcados.has(c));

  function alternar(codigo: string) {
    setAviso(null);
    setMarcados((previo) => {
      const siguiente = new Set(previo);
      if (siguiente.has(codigo)) siguiente.delete(codigo);
      else siguiente.add(codigo);
      return siguiente;
    });
  }

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    setLoading(true);
    try {
      const r = await guardarPermisosAdicionales(idUsuario, [...marcados]);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setAviso(r.cambios === 0 ? "No había cambios que guardar." : "Permisos actualizados.");
      router.refresh();
    } catch {
      setError("Ocurrió un error inesperado. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={guardar} noValidate>
      <ul className="grid gap-2 sm:grid-cols-2">
        {permisos.map((p) => {
          const marcado = p.delRol || marcados.has(p.codigo);
          return (
            <li key={p.codigo}>
              <label
                className={
                  "flex items-start gap-3 rounded-xl border border-[#DDE4E0] px-3.5 py-3 text-sm " +
                  (p.delRol || !editable ? "bg-[#F8FAF9]" : "cursor-pointer hover:bg-[#F3F7F5]")
                }
              >
                <input
                  type="checkbox"
                  checked={marcado}
                  disabled={p.delRol || !editable || loading}
                  onChange={() => alternar(p.codigo)}
                  className="mt-0.5 h-4 w-4 accent-[#1D5C4B]"
                />
                <span className="min-w-0">
                  <span className="block font-semibold text-[#1B2D27]">{p.descripcion}</span>
                  <span className="block text-xs text-[#7A8B85]">
                    {p.codigo}
                    {p.delRol && " · incluido en el rol"}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      {aviso && (
        <p role="status" className="mt-4 rounded-lg border border-[#BFD9D1] bg-[#E8F1EC] px-3.5 py-2.5 text-sm text-[#1D5C4B]">
          {aviso}
        </p>
      )}

      {editable && (
        <div className="mt-5 flex justify-end border-t border-[#DDE4E0] pt-5">
          <Button type="submit" variant="primary" loading={loading} disabled={!hayCambios} leftIcon={<Check size={16} />}>
            Guardar permisos
          </Button>
        </div>
      )}
    </form>
  );
}
