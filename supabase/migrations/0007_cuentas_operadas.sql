-- Marcas manuales de "ya operé esta cuenta hoy" (pantalla Hoy).
-- Una fila por cuenta y día (día calendario en la zona horaria de la trader).
create table if not exists public.account_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (account_id, day),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete cascade
);

create index if not exists account_days_user_day_idx on public.account_days (user_id, day);

alter table public.account_days enable row level security;
drop policy if exists "Solo quien lo creó" on public.account_days;
create policy "Solo quien lo creó" on public.account_days for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
