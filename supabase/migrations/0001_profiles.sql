-- Preferencias del usuario. Una fila por usuario de Supabase Auth.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  country text not null default 'AR',
  timezone text not null default 'America/Argentina/Buenos_Aires',
  instruments text[] not null default array['NQ', 'YM', 'ES', 'GC'],
  min_impact text not null default 'Medium'
    check (min_impact in ('Low', 'Medium', 'High')),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Cada usuario lee su perfil"
  on public.profiles for select
  using ((select auth.uid()) = id);

create policy "Cada usuario crea su perfil"
  on public.profiles for insert
  with check ((select auth.uid()) = id);

create policy "Cada usuario edita su perfil"
  on public.profiles for update
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Crea el perfil automáticamente cuando se da de alta un usuario.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
