-- Muro o suelo de gamma cerca de la entrada, marcado a mano en el journal.
-- wall_context: none = no había; favor = el nivel quedaba a la espalda; contra = quedaba enfrente.
-- Null = sin marcar. Reimportar trades no toca estas columnas.
alter table public.trades
  add column if not exists wall_context text check (wall_context in ('none', 'favor', 'contra')),
  add column if not exists wall_reacted boolean;

notify pgrst, 'reload schema';
