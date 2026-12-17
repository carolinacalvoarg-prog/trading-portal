"use client";

import { useActionState } from "react";

export type FormState = { ok?: boolean; error?: string };
type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** Formulario con estado de envío, error y confirmación. */
export function ActionForm({
  action,
  children,
  submitLabel = "Guardar",
  className = "flex flex-col gap-4",
  resetOnSuccess = false,
}: {
  action: Action;
  children: React.ReactNode;
  submitLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      className={className}
      // Con resetOnSuccess el form se vacía (comportamiento por defecto de React);
      // si no, se conservan los valores cargados.
      onReset={resetOnSuccess ? undefined : (e) => e.preventDefault()}
    >
      {children}
      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
        >
          {pending ? "Guardando…" : submitLabel}
        </button>
        {state.ok && !pending && <span className="text-sm text-emerald-400">Guardado.</span>}
        {state.error && !pending && (
          <span role="alert" className="text-sm text-red-400">
            {state.error}
          </span>
        )}
      </div>
    </form>
  );
}

/** Botón de borrar con confirmación del navegador. */
export function DeleteButton({
  action,
  label = "Borrar",
  confirmText,
  doneText = "Listo.",
}: {
  action: Action;
  label?: string;
  confirmText: string;
  doneText?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!confirm(confirmText)) e.preventDefault();
      }}
      className="flex items-center gap-3"
    >
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-red-900 px-3 py-1.5 text-sm text-red-400 hover:bg-red-950 disabled:opacity-50"
      >
        {pending ? "Borrando…" : label}
      </button>
      {state.ok && !pending && <span className="text-sm text-emerald-400">{doneText}</span>}
      {state.error && (
        <span role="alert" className="text-sm text-red-400">
          {state.error}
        </span>
      )}
    </form>
  );
}
