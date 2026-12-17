-- Saldo de la cuenta: inicial + P&L de los trades + ajuste manual.
-- El ajuste cubre comisiones u otras diferencias con la plataforma; los trades nuevos se suman encima.
alter table public.accounts
  add column if not exists balance_adjustment numeric(12, 2) not null default 0;
