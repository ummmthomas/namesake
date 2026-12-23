-- Personal recommendations: a member adds a name to their pair's deck, with a note.
-- Names we don't already have are private: only the owner, and pairs they were added to, can see them.
-- Adds tables, columns and functions. Nothing here deletes or rewrites swipes, matches or ratings.
begin;

alter table public.names
  add column if not exists bespoke boolean not null default false,
  add column if not exists owner uuid references public.profiles on delete set null;
create index if not exists names_owner_idx on public.names (owner) where bespoke;

-- Every name a member has recommended, kept so it can be reused in their other pairs.
create table if not exists public.picks (
  user_id    uuid not null references public.profiles on delete cascade,
  name_id    text not null references public.names on delete cascade,
  gender     char(1) not null check (gender in ('f','m','u')),
  origin     text check (length(origin) <= 40),
  pron       text check (length(pron) <= 60),
  meaning    text check (length(meaning) <= 160),
  note       text check (length(note) <= 200),
  created_at timestamptz not null default now(),
  primary key (user_id, name_id)
);

-- A recommendation in one pair's deck. Details are copied from the pick, so the pair keeps
-- them even if the member who added the name leaves.
create table if not exists public.suggestions (
  pair_id    uuid not null references public.pairs on delete cascade,
  name_id    text not null references public.names on delete cascade,
  added_by   uuid references public.profiles on delete set null,
  gender     char(1) not null check (gender in ('f','m','u')),
  origin     text,
  pron       text,
  meaning    text,
  note       text,
  created_at timestamptz not null default now(),
  primary key (pair_id, name_id)
);

alter table public.picks enable row level security;
alter table public.suggestions enable row level security;
drop policy if exists "own picks read" on public.picks;
create policy "own picks read" on public.picks for select using (user_id = auth.uid());
drop policy if exists "own picks delete" on public.picks;
create policy "own picks delete" on public.picks for delete using (user_id = auth.uid());
drop policy if exists "members read suggestions" on public.suggestions;
create policy "members read suggestions" on public.suggestions for select using (is_pair_member(pair_id));

revoke all on public.picks, public.suggestions from anon, authenticated;
grant select, delete on public.picks to authenticated;
grant select on public.suggestions to authenticated;   -- written only through the functions below
grant all on public.picks, public.suggestions to service_role;

-- Private names are visible to their owner and to pairs that have been dealt them.
create or replace function public.can_see_name(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from names where id = p_name and owner = auth.uid())
    or exists (select 1 from suggestions where name_id = p_name and is_pair_member(pair_id))
    or exists (select 1 from swipes where name_id = p_name and user_id = auth.uid())
    or exists (select 1 from matches where name_id = p_name and is_pair_member(pair_id))
  );
$$;
grant execute on function public.can_see_name(text) to anon, authenticated, service_role;
drop policy if exists "names are public" on public.names;
create policy "names are public" on public.names for select using (not bespoke or can_see_name(id));
-- names are only written by the ingest script and the functions below
revoke insert, update, delete on public.names from authenticated;

-- When a swipe is changed, remember when, so a pass made before a recommendation can be told from one made after.
create or replace function public.touch_swipe()
returns trigger language plpgsql as $$ begin new.created_at := now(); return new; end $$;
drop trigger if exists swipes_touch on public.swipes;
create trigger swipes_touch before update on public.swipes for each row execute function public.touch_swipe();

-- Puts one of the caller's picks into a pair's deck, and likes it for them.
create or replace function public.deal_pick(p_pair uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into suggestions (pair_id, name_id, added_by, gender, origin, pron, meaning, note)
  select p_pair, k.name_id, k.user_id, k.gender, k.origin, k.pron, k.meaning, k.note
  from picks k where k.user_id = auth.uid() and k.name_id = p_name;
  insert into swipes (pair_id, user_id, name_id, liked) values (p_pair, auth.uid(), p_name, true)
  on conflict (pair_id, user_id, name_id) do update set liked = true;
end $$;
revoke execute on function public.deal_pick(uuid, text) from public, anon, authenticated;

create or replace function public.recommend_name(
  p_pair uuid, p_name text, p_gender text,
  p_origin text default null, p_pron text default null, p_meaning text default null, p_note text default null
)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_name text := normalize(regexp_replace(trim(p_name), '\s+', ' ', 'g'), NFC);
  v_id text;
begin
  if not is_pair_member(p_pair) then raise exception 'not a member of this pair'; end if;
  if v_name is null or v_name !~ '^[[:alpha:]]' or v_name ~ '[<>0-9]' or length(v_name) > 30 then
    raise exception 'That doesn''t look like a name';
  end if;
  if p_gender is null or p_gender not in ('f','m','u') then raise exception 'Pick girl, boy or unisex'; end if;
  if exists (select 1 from suggestions g join names n on n.id = g.name_id where g.pair_id = p_pair and lower(n.name) = lower(v_name)) then
    raise exception '% is already a recommendation in this deck', v_name;
  end if;
  if (select count(*) from picks where user_id = auth.uid()) >= 500 then
    raise exception 'You''ve reached 500 saved names. Remove some first.';
  end if;

  -- a name everyone has, else one of mine, else a new private one
  select id into v_id from names where id = lower(v_name) and not bespoke;
  if v_id is null then
    select id into v_id from names where bespoke and owner = auth.uid() and lower(name) = lower(v_name) limit 1;
  end if;
  if v_id is null then
    v_id := 'own:' || gen_random_uuid();
    insert into names (id, name, gender, bespoke, owner) values (v_id, v_name, p_gender, true, auth.uid());
  end if;

  insert into picks (user_id, name_id, gender, origin, pron, meaning, note)
  values (auth.uid(), v_id, p_gender, nullif(trim(p_origin), ''), nullif(trim(p_pron), ''), nullif(trim(p_meaning), ''), nullif(trim(p_note), ''))
  on conflict (user_id, name_id) do update
    set gender = excluded.gender, origin = excluded.origin, pron = excluded.pron, meaning = excluded.meaning, note = excluded.note;
  perform deal_pick(p_pair, v_id);
  return v_id;
end $$;

-- Reuses saved names in another of the caller's pairs. Skips any already there; returns how many were added.
create or replace function public.reuse_picks(p_pair uuid, p_names text[])
returns int language plpgsql security definer set search_path = public as $$
declare v_id text; v_n int := 0;
begin
  if not is_pair_member(p_pair) then raise exception 'not a member of this pair'; end if;
  for v_id in
    select k.name_id from picks k join names n on n.id = k.name_id
    where k.user_id = auth.uid() and k.name_id = any(p_names)
      and not exists (select 1 from suggestions g join names m on m.id = g.name_id where g.pair_id = p_pair and lower(m.name) = lower(n.name))
  loop
    perform deal_pick(p_pair, v_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Takes the caller's own recommendation back out of a deck, with their like. Their partner's swipe is kept.
create or replace function public.withdraw_pick(p_pair uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from suggestions where pair_id = p_pair and name_id = p_name and added_by = auth.uid();
  if not found then raise exception 'not your recommendation'; end if;
  delete from swipes where pair_id = p_pair and user_id = auth.uid() and name_id = p_name;
end $$;

revoke execute on function public.recommend_name(uuid, text, text, text, text, text, text), public.reuse_picks(uuid, text[]), public.withdraw_pick(uuid, text) from public, anon;
grant execute on function public.recommend_name(uuid, text, text, text, text, text, text), public.reuse_picks(uuid, text[]), public.withdraw_pick(uuid, text) to authenticated;

-- The ingest clean-up must leave recommended names alone.
create or replace function public.refresh_name_summary()
returns void language sql security definer set search_path = public as $$
  update names n set best_rank = s.best, geos = s.geos
  from (
    select name_id, min(rank) as best, array_agg(distinct geo order by geo) as geos
    from name_stats group by name_id
  ) s
  where s.name_id = n.id;
  update names n set best_rank = null, geos = '{}'
  where not exists (select 1 from name_stats s where s.name_id = n.id) and (n.best_rank is not null or n.geos <> '{}');
  -- drop uncurated names that no longer chart anywhere and that nobody has swiped
  delete from names n
  where not n.curated and not n.bespoke
    and not exists (select 1 from suggestions g where g.name_id = n.id)
    and not exists (select 1 from picks k where k.name_id = n.id)
    and not exists (select 1 from name_stats s where s.name_id = n.id)
    and not exists (select 1 from swipes w where w.name_id = n.id);
  -- private names whose owner has gone and that no pair uses any more
  delete from names n
  where n.bespoke and n.owner is null
    and not exists (select 1 from suggestions g where g.name_id = n.id)
    and not exists (select 1 from swipes w where w.name_id = n.id);
$$;
revoke execute on function public.refresh_name_summary() from public, anon, authenticated;

-- The deck: recommendations first, whatever the filters say. The return type changes, so drop first.
drop function if exists public.get_deck(uuid, int, text[]);
create or replace function public.get_deck(p_pair uuid, p_limit int default 30, p_exclude text[] default '{}')
returns table (
  id text, name text, gender char(1), origin text, pron text, meaning text, say text,
  curated boolean, best_rank int, geos text[], short_forms text[], popularity jsonb, remaining bigint, rec jsonb
)
language plpgsql volatile security definer set search_path = public as $$
#variable_conflict use_column
declare pr member_prefs%rowtype;
begin
  if not is_pair_member(p_pair) then raise exception 'not a member of this pair'; end if;
  select * into pr from member_prefs where pair_id = p_pair and user_id = auth.uid();
  if not found then
    insert into member_prefs (pair_id, user_id) values (p_pair, auth.uid()) returning * into pr;
  end if;

  return query
  with cand as (
    select n.*,
      exists (select 1 from swipes o where o.pair_id = p_pair and o.user_id <> auth.uid()
              and o.name_id = n.id and o.liked) as partner_liked,
      g.gender as rec_gender, g.origin as rec_origin, g.pron as rec_pron, g.meaning as rec_meaning,
      case when g.name_id is not null then jsonb_build_object('by', g.added_by, 'note', g.note) end as rec
    from names n
    left join suggestions g on g.pair_id = p_pair and g.name_id = n.id
    where not (n.id = any(p_exclude))
      -- a recommendation is dealt again if you had passed on the name before it was recommended
      and not exists (
        select 1 from swipes s
        where s.pair_id = p_pair and s.user_id = auth.uid() and s.name_id = n.id
          and (g.name_id is null or s.liked or s.created_at >= g.created_at)
      )
      -- recommendations skip the filters; private names only ever arrive as recommendations
      and (g.name_id is not null or (
      not n.retired and not n.bespoke
      and n.gender = any(pr.genders)
      and (pr.shortens is null or n.shortens = pr.shortens)
      and (
        (pr.include_curated and n.curated and (pr.origins is null or n.origin = any(pr.origins)))
        or exists (
          select 1 from name_stats st
          where st.name_id = n.id
            and (pr.geos is null or st.geo = any(pr.geos))
            and st.year >= pr.year_from
            and st.rank <= pr.max_rank
        )
      )))
  ),
  picked as (
    select c.*, count(*) over () as total
    from cand c
    order by (c.rec is not null) desc, random() * (case when c.partner_liked then 0.35 else 1 end)
    limit p_limit
  )
  select p.id, p.name, coalesce(p.rec_gender, p.gender), coalesce(p.rec_origin, p.origin), coalesce(p.rec_pron, p.pron),
    coalesce(p.rec_meaning, p.meaning), p.say, p.curated, p.best_rank, p.geos, p.short_forms,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'geo', g.geo, 'best', g.best, 'best_year', g.best_year, 'latest', g.latest, 'latest_year', g.latest_year,
        'trend', g.trend) order by g.best)
      from (
        select st.geo,
          min(st.rank) as best,
          (array_agg(st.year order by st.rank, st.year desc))[1] as best_year,
          (array_agg(st.rank order by st.year desc))[1] as latest,
          max(st.year) as latest_year,
          jsonb_agg(jsonb_build_array(st.year, st.rank) order by st.year) as trend
        from (
          select s2.geo, s2.year, min(s2.rank) as rank
          from name_stats s2
          where s2.name_id = p.id and s2.year >= pr.year_from and s2.rank is not null
            and (pr.geos is null or s2.geo = any(pr.geos))
          group by s2.geo, s2.year
        ) st
        group by st.geo
      ) g
    ), '[]'::jsonb),
    p.total, p.rec
  from picked p
  order by (p.rec is not null) desc;
end $$;
grant execute on function public.get_deck(uuid, int, text[]) to authenticated, service_role;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'suggestions') then
    alter publication supabase_realtime add table public.suggestions;
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
