-- ============================================================
-- Pilcha al Ritmo – base de datos (Supabase)
-- Pegar completo en: Supabase > SQL Editor > New query > Run
-- ============================================================

create table if not exists public.products (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  description  text default '',
  price        integer not null check (price > 0),
  category     text default '',
  images       jsonb not null default '[]'::jsonb,
  sizes        jsonb not null default '{}'::jsonb,   -- {"M": 2, "L": 1}
  unique_piece boolean not null default false,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

create table if not exists public.settings (
  id   integer primary key check (id = 1),
  data jsonb not null default '{}'::jsonb
);

-- Permisos de tabla (los proyectos nuevos de Supabase ya no los dan solos).
-- La seguridad real la ponen las políticas RLS de más abajo.
grant usage on schema public to anon, authenticated;
grant select on public.products, public.settings to anon;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update on public.settings to authenticated;

alter table public.products enable row level security;
alter table public.settings enable row level security;

-- Público: puede VER prendas activas y los ajustes (el WhatsApp es público igual).
create policy "ver prendas activas" on public.products
  for select to anon using (active = true);
create policy "ver ajustes" on public.settings
  for select to anon, authenticated using (true);

-- Solo el administrador (usuario logueado) puede ver todo y modificar.
create policy "admin ve todo" on public.products
  for select to authenticated using (true);
create policy "admin inserta" on public.products
  for insert to authenticated with check (true);
create policy "admin edita" on public.products
  for update to authenticated using (true) with check (true);
create policy "admin borra" on public.products
  for delete to authenticated using (true);

create policy "admin inserta ajustes" on public.settings
  for insert to authenticated with check (true);
create policy "admin edita ajustes" on public.settings
  for update to authenticated using (true) with check (true);

-- Fotos: bucket público de lectura, solo el admin sube/borra.
insert into storage.buckets (id, name, public)
values ('products', 'products', true)
on conflict (id) do nothing;

create policy "fotos publicas" on storage.objects
  for select to anon, authenticated using (bucket_id = 'products');
create policy "admin sube fotos" on storage.objects
  for insert to authenticated with check (bucket_id = 'products');
create policy "admin borra fotos" on storage.objects
  for delete to authenticated using (bucket_id = 'products');
