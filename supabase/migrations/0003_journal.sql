-- Journal: ejecuciones (fills) importadas de Tradovate y trades armados a partir de ellas.

-- Cada orden ejecutada del CSV "Orders" de Tradovate. La clave (account_id, order_id)
-- evita duplicados si se importa dos veces el mismo período.
create table if not exists public.fills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  order_id text not null,
  side text not null check (side in ('buy', 'sell')),
  contract text not null,          -- ej. MNQH7
  product text not null,           -- ej. MNQ
  qty integer not null check (qty > 0),
  price numeric(14, 6) not null,
  filled_at timestamptz not null,
  order_type text,
  created_at timestamptz not null default now(),
  unique (account_id, order_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);

-- Un trade va desde que la posición sale de 0 hasta que vuelve a 0.
-- Se recalcula en cada import; las notas y el setup se conservan.
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  trade_key text not null,         -- order_id + hora de la primera ejecución
  contract text not null,
  product text not null,
  direction text not null check (direction in ('long', 'short')),
  qty integer not null,            -- contratos máximos en la posición
  entry_price numeric(14, 6) not null,
  exit_price numeric(14, 6) not null,
  opened_at timestamptz not null,
  closed_at timestamptz not null,
  points numeric(14, 6) not null,  -- puntos ganados por contrato (promedio)
  pnl numeric(12, 2) not null,     -- P&L bruto en USD (sin comisiones)
  fills_count integer not null,
  setup text,
  notes text,
  rating smallint check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  unique (account_id, trade_key),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);

create index if not exists fills_account_time_idx on public.fills (account_id, filled_at);
create index if not exists trades_account_time_idx on public.trades (account_id, closed_at);
create index if not exists trades_user_time_idx on public.trades (user_id, closed_at desc);

do $$
declare t text;
begin
  foreach t in array array['fills', 'trades'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Solo quien lo creó" on public.%I', t);
    execute format(
      'create policy "Solo quien lo creó" on public.%I for all
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
