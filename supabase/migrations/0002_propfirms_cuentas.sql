-- Prop firms, planes (challenges) con sus reglas y cuentas.
-- Jerarquía: prop_firms → plans → plan_rules (challenge / fondeada) → accounts.
-- Cada tabla lleva user_id y las FKs compuestas (id, user_id) garantizan que
-- nadie pueda colgar un registro de un padre de otro usuario.

create table if not exists public.prop_firms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  website text,
  notes text,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Un plan es un producto de la firm, ej. "Rapid 50K" o "Stellar 100K".
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  firm_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  account_size numeric(12, 2) not null check (account_size > 0),
  price numeric(10, 2),
  notes text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (firm_id, user_id) references public.prop_firms (id, user_id) on delete cascade
);

-- Reglas de cada etapa del plan. Una fila para el challenge y otra para la fondeada.
-- Montos en USD. Campos vacíos (null) = la regla no aplica.
create table if not exists public.plan_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null,
  stage text not null check (stage in ('challenge', 'funded')),
  -- Riesgo
  profit_target numeric(12, 2),          -- ganancia para aprobar (challenge)
  daily_loss_limit numeric(12, 2),       -- pérdida diaria máxima
  max_drawdown numeric(12, 2),           -- drawdown máximo
  drawdown_type text check (drawdown_type in ('eod_trailing', 'intraday_trailing', 'static')),
  drawdown_lock numeric(12, 2),          -- el trailing se congela al llegar a este saldo
  max_contracts integer,                 -- contratos (minis) máximos
  consistency_pct numeric(5, 2),         -- el mejor día no puede superar este % de la ganancia total
  -- Días
  min_trading_days integer,              -- días mínimos para aprobar / para pedir retiro
  min_day_profit numeric(12, 2),         -- ganancia mínima para que un día cuente como "día ganador"
  min_profitable_days integer,           -- días ganadores necesarios (fondeada)
  -- Retiros (fondeada)
  payout_buffer numeric(12, 2),          -- colchón sobre el saldo inicial antes de poder retirar
  payout_min_amount numeric(12, 2),
  payout_max_amount numeric(12, 2),
  payout_frequency_days integer,         -- días entre retiros
  profit_split_pct numeric(5, 2),        -- % de la ganancia para la trader
  notes text,
  unique (plan_id, stage),
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete cascade
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null,
  stage text not null default 'challenge' check (stage in ('challenge', 'funded')),
  status text not null default 'active' check (status in ('active', 'passed', 'failed', 'closed')),
  account_number text not null check (length(trim(account_number)) > 0),
  nickname text,
  start_date date not null default current_date,
  starting_balance numeric(12, 2) not null,
  notes text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, account_number),
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete restrict
);

create index if not exists plans_firm_idx on public.plans (firm_id);
create index if not exists accounts_plan_idx on public.accounts (plan_id);

-- Row Level Security: cada usuario ve y toca solo lo suyo.
do $$
declare t text;
begin
  foreach t in array array['prop_firms', 'plans', 'plan_rules', 'accounts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Solo quien lo creó" on public.%I', t);
    execute format(
      'create policy "Solo quien lo creó" on public.%I for all
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
