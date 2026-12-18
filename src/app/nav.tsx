import { Suspense } from "react";
import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { logout } from "./login/actions";

async function UserEmail() {
  const { user } = await getUser();
  return <span className="text-zinc-500">{user?.email}</span>;
}

export function Nav() {
  return (
    <header className="flex items-center justify-between border-b border-zinc-800 px-6 py-3">
      <nav className="flex gap-4 text-sm">
        <Link href="/" className="font-semibold">
          Trading Portal
        </Link>
        <Link href="/hoy" className="text-zinc-400 hover:text-zinc-100">
          Hoy
        </Link>
        <Link href="/journal" className="text-zinc-400 hover:text-zinc-100">
          Journal
        </Link>
        <Link href="/cuentas" className="text-zinc-400 hover:text-zinc-100">
          Cuentas
        </Link>
        <Link href="/propfirms" className="text-zinc-400 hover:text-zinc-100">
          Prop firms
        </Link>
        <Link href="/preferencias" className="text-zinc-400 hover:text-zinc-100">
          Preferencias
        </Link>
      </nav>
      <form action={logout} className="flex items-center gap-3 text-sm">
        <Suspense>
          <UserEmail />
        </Suspense>
        <button className="text-zinc-400 hover:text-zinc-100">Salir</button>
      </form>
    </header>
  );
}
