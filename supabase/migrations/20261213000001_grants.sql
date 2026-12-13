-- Table and function privileges for the API roles.
-- Newer Supabase projects no longer grant these automatically on tables made in `public`;
-- row-level security (in the init migration) still decides which rows each user can touch.

grant usage on schema public to anon, authenticated, service_role;

-- Name data is public, signed in or not.
grant select on public.geos, public.names, public.name_stats to anon;

-- Signed-in users: RLS policies limit what each can read and write.
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Service role (ingest script, account deletion) bypasses RLS.
grant all on all tables in schema public to service_role;

grant execute on all functions in schema public to authenticated, service_role;
grant execute on function public.invite_preview(text), public.name_popularity(text[]) to anon;

-- Keep the internal helpers off-limits to users, as the init migration intended.
revoke execute on function public.rebuild_matches(uuid) from public, anon, authenticated;
revoke execute on function public.refresh_name_summary() from public, anon, authenticated;
