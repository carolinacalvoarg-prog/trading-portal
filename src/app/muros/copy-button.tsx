"use client";

import { useState } from "react";

export function CopyButton({
  text,
  label,
  primary = false,
}: {
  text: string;
  label: string;
  primary?: boolean;
}) {
  const [state, setState] = useState<"idle" | "ok" | "error">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("ok");
    } catch {
      setState("error");
    }
    setTimeout(() => setState("idle"), 2500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={`rounded-md px-4 py-2 text-sm font-medium ${
        primary ? "bg-emerald-600 hover:bg-emerald-500" : "border border-zinc-700 hover:bg-zinc-900"
      }`}
    >
      <span aria-live="polite">
        {state === "ok" ? "Copiado" : state === "error" ? "No se pudo copiar" : label}
      </span>
    </button>
  );
}
