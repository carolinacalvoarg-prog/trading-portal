-- Simulador de challenges: compras simuladas, operaciones y retiros.
-- Separado de accounts/trades para no mezclarse con el journal ni con las cuentas reales.
-- La etapa y el estado de cada cuenta NO se guardan: se calculan desde sus movimientos
-- y las reglas del plan (src/lib/simulator.ts).

create table if not exists public.simulations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Cada fila es un challenge comprado dentro de una simulación.
create table if not exists public.sim_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  simulation_id uuid not null,
  plan_id uuid not null,
  label text not null check (length(trim(label)) > 0),  -- ej. "Lucid 1"
  cost numeric(10, 2) not null default 0 check (cost >= 0),
  starting_balance numeric(12, 2) not null check (starting_balance > 0),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (simulation_id, label),
  foreign key (simulation_id, user_id) references public.simulations (id, user_id) on delete cascade,
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete restrict
);

-- Movimientos de la cuenta. El orden dentro de un mismo día es el de carga (created_at).
create table if not exists public.sim_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  day date not null,
  kind text not null check (kind in ('tp', 'sl', 'be', 'payout')),
  -- P&L con signo en las operaciones; monto retirado (positivo) en los retiros.
  amount numeric(12, 2) not null,
  created_at timestamptz not null default now(),
  check (
    (kind = 'tp' and amount > 0) or (kind = 'sl' and amount < 0)
    or kind = 'be' or (kind = 'payout' and amount > 0)
  ),
  foreign key (account_id, user_id) references public.sim_accounts (id, user_id) on delete cascade
);

create index if not exists sim_accounts_plan_idx on public.sim_accounts (plan_id);
create index if not exists sim_entries_account_day_idx on public.sim_entries (account_id, day, created_at);

do $$
declare t text;
begin
  foreach t in array array['simulations', 'sim_accounts', 'sim_entries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Solo quien lo creó" on public.%I', t);
    execute format(
      'create policy "Solo quien lo creó" on public.%I for all
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

notify pgrst, 'reload schema';
