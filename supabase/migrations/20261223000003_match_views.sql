-- Which matches each member has been shown, so the ones made while they were away can be gone through when they're back.
-- A view goes with its match: if a name stops being a match and becomes one again, it's new again.
begin;

do $$ begin
  if to_regclass('public.match_views') is null then
    create table public.match_views (
      pair_id   uuid not null,
      user_id   uuid not null references public.profiles on delete cascade,
      name_id   text not null,
      viewed_at timestamptz not null default now(),
      primary key (pair_id, user_id, name_id),
      foreign key (pair_id, name_id) references public.matches on delete cascade
    );
    create index match_views_match_idx on public.match_views (pair_id, name_id);
    -- everything matched before this existed counts as seen
    insert into public.match_views (pair_id, user_id, name_id)
    select m.pair_id, p.user_id, m.name_id from public.matches m join public.pair_members p on p.pair_id = m.pair_id;
  end if;
end $$;

alter table public.match_views enable row level security;
drop policy if exists "own match views read" on public.match_views;
create policy "own match views read" on public.match_views for select using (user_id = auth.uid());
drop policy if exists "own match views insert" on public.match_views;
create policy "own match views insert" on public.match_views for insert with check (user_id = auth.uid() and is_pair_member(pair_id));

revoke all on public.match_views from anon, authenticated;
grant select, insert on public.match_views to authenticated;
grant all on public.match_views to service_role;

commit;
notify pgrst, 'reload schema';
