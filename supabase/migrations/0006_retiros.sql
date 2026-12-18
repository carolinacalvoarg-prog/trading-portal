-- Retiros (payouts) y ajustes de saldo de una cuenta.
-- kind = 'payout': retiro, monto positivo, resta del saldo.
-- kind = 'adjustment': ajuste de la prop firm (ej. ganancia quitada por una violación), monto con signo, se suma al saldo.
-- Ninguno cuenta en el P&L del journal; se muestran como informativos.
create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  kind text not null default 'payout' check (kind in ('payout', 'adjustment')),
  paid_on date not null,
  amount numeric(12, 2) not null check (amount <> 0 and (kind = 'adjustment' or amount > 0)),
  notes text,
  created_at timestamptz not null default now(),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);

create index if not exists payouts_account_date_idx on public.payouts (account_id, paid_on);

alter table public.payouts enable row level security;
drop policy if exists "Solo quien lo creó" on public.payouts;
create policy "Solo quien lo creó" on public.payouts for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
