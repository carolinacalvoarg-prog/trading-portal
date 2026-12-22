-- Agrega kind a payouts cuando la tabla ya existía antes de 0006
-- (el "create table if not exists" de 0006 no la agregaba).
-- Aplicada en Supabase el 22/12.

alter table public.payouts
  add column if not exists kind text not null default 'payout'
  check (kind in ('payout', 'adjustment'));

alter table public.payouts drop constraint if exists payouts_amount_check;
alter table public.payouts add constraint payouts_amount_check
  check (amount <> 0 and (kind = 'adjustment' or amount > 0));

notify pgrst, 'reload schema';
