-- O marcador opaco já é usado pelo seletor de agentes das campanhas.
-- As fichas criadas online não participam deste índice.
create unique index characters_owner_local_import
  on public.characters (owner_id, (data ->> 'localImport'))
  where jsonb_typeof(data -> 'localImport') = 'string'
    and length(data ->> 'localImport') = 36;

-- Um mestre pode ler uma ficha vinculada, mas somente o dono pode apagá-la.
create policy delete_own_character on public.characters
  for delete to authenticated using (owner_id = (select auth.uid()));
grant delete on public.characters to authenticated;
