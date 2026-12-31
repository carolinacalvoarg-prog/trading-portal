import { Suspense } from "react";
import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { logout } from "./login/actions";

async function UserEmail() {
  const { user } = await getUser();
  return <span className="hidden text-zinc-500 md:inline">{user?.email}</span>;
}

const LINKS = [
  { href: "/", label: "Calendario" },
  { href: "/hoy", label: "Hoy" },
  { href: "/estrategia", label: "Estrategia" },
  { href: "/muros", label: "Muros" },
  { href: "/riesgo", label: "Riesgo" },
  { href: "/simulador", label: "Simulador" },
  { href: "/journal", label: "Journal" },
  { href: "/cuentas", label: "Cuentas" },
  { href: "/propfirms", label: "Prop firms" },
  { href: "/preferencias", label: "Preferencias" },
];

export function Nav() {
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 pt-2 sm:flex-nowrap sm:px-6 sm:py-2">
        <Link href="/" className="shrink-0 text-sm font-semibold">
          Trading Portal
        </Link>
        {/* En el celular los links bajan a una fila propia que se desliza de costado. */}
        <nav className="order-last -mx-2 flex w-[calc(100%+1rem)] gap-1 overflow-x-auto py-2 text-sm [scrollbar-width:none] sm:order-none sm:mx-0 sm:w-auto sm:flex-1 sm:py-0">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="shrink-0 rounded-md px-3 py-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <form action={logout} className="flex items-center gap-3 text-sm">
          <Suspense>
            <UserEmail />
          </Suspense>
          <button className="text-zinc-400 hover:text-zinc-100">Salir</button>
        </form>
      </div>
    </header>
  );
}
