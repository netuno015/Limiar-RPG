-- A biblioteca é privada, inclusive para o mestre de uma campanha vinculada.
create table public.appearance_libraries (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  version integer not null default 1 check (version > 0),
  library jsonb not null check (
    jsonb_typeof(library) = 'object' and
    library ?& array['default', 'characters', 'saved'] and
    jsonb_typeof(library->'characters') = 'object' and
    jsonb_typeof(library->'saved') = 'array' and
    jsonb_array_length(library->'saved') <= 32 and
    octet_length(library::text) <= 3800000
  )
);
alter table public.appearance_libraries enable row level security;
revoke all on public.appearance_libraries from public, anon, authenticated;
grant select, insert (owner_id, library), update (library, version) on public.appearance_libraries to authenticated;
create policy appearance_read on public.appearance_libraries
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy appearance_create on public.appearance_libraries
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy appearance_change on public.appearance_libraries
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
