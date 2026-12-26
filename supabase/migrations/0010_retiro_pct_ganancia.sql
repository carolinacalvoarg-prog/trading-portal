-- Tope del retiro como % de la ganancia (ej. 50 = hasta la mitad). Null = sin tope por porcentaje.
alter table public.plan_rules
  add column if not exists payout_profit_pct numeric(5, 2)
  check (payout_profit_pct > 0 and payout_profit_pct <= 100);

notify pgrst, 'reload schema';
