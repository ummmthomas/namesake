-- Partners can see each other's deck filters, live, so they can line them up and match more.
-- Read only: each member still changes only their own. Swipes stay private.
begin;

drop policy if exists "members read pair prefs" on public.member_prefs;
create policy "members read pair prefs" on public.member_prefs for select using (is_pair_member(pair_id));

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'member_prefs') then
    alter publication supabase_realtime add table public.member_prefs;
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
