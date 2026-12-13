-- Namesake schema: profiles, pairs (couples), invites, names + popularity stats,
-- per-pair swipes / ratings / matches. Row-level security on everything.

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id            uuid primary key references auth.users on delete cascade,
  email         text,
  display_name  text,
  avatar_url    text,
  voice         text not null default '',
  active_pair_id uuid,
  onboarded_at  timestamptz,
  created_at    timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- names
create table public.geos (
  code        text primary key,           -- e.g. 'ew', 'ie', 'us'
  label       text not null,              -- 'England & Wales'
  flag        text,                       -- emoji flag for chips
  sort        int not null default 100,
  source      text,                       -- human description of the source
  source_url  text,
  first_year  int,
  last_year   int,
  updated_at  timestamptz
);

create table public.names (
  id          text primary key,           -- lower-case spelling, e.g. 'saoirse'
  name        text not null,              -- display spelling, e.g. 'Saoirse'
  gender      char(1) not null check (gender in ('f','m','u')),
  origin      text,                       -- curated origin (English, Irish…) or null
  pron        text,
  meaning     text,
  say         text,                       -- speech-synthesis override
  curated     boolean not null default false,
  retired     boolean not null default false,
  best_rank   int,                        -- best rank in any geo, last 30 years
  geos        text[] not null default '{}'
);
create index names_curated_idx on public.names (curated) where curated;
create index names_geos_idx on public.names using gin (geos);

create table public.name_stats (
  name_id  text not null references public.names on delete cascade,
  geo      text not null references public.geos on delete cascade,
  sex      char(1) not null check (sex in ('f','m')),
  year     smallint not null,
  rank     int,
  count    int,
  primary key (name_id, geo, sex, year)
);
create index name_stats_geo_rank_idx on public.name_stats (geo, year, rank);

-- ---------------------------------------------------------------- pairs
create table public.pairs (
  id          uuid primary key default gen_random_uuid(),
  name        text,
  created_by  uuid references public.profiles on delete set null,
  created_at  timestamptz not null default now()
);

create table public.pair_members (
  pair_id   uuid not null references public.pairs on delete cascade,
  user_id   uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (pair_id, user_id)
);
create index pair_members_user_idx on public.pair_members (user_id);

alter table public.profiles
  add constraint profiles_active_pair_fk foreign key (active_pair_id) references public.pairs on delete set null;

create table public.invites (
  id            uuid primary key default gen_random_uuid(),
  token         text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  pair_id       uuid not null references public.pairs on delete cascade,
  inviter_id    uuid not null references public.profiles on delete cascade,
  invitee_email text,
  invitee_name  text,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '30 days',
  accepted_at   timestamptz,
  accepted_by   uuid references public.profiles on delete set null,
  declined_at   timestamptz
);
create index invites_email_idx on public.invites (lower(invitee_email)) where accepted_at is null;

-- Each member's deck filters for a pair.
create table public.member_prefs (
  pair_id         uuid not null references public.pairs on delete cascade,
  user_id         uuid not null references public.profiles on delete cascade,
  genders         text[] not null default '{f,m,u}',
  include_curated boolean not null default true,
  origins         text[],                 -- null = all curated origins
  geos            text[],                 -- null = every geo
  max_rank        int not null default 500,
  year_from       int not null default 1995,
  final_min       int not null default 4 check (final_min between 3 and 5),
  primary key (pair_id, user_id)
);

create table public.swipes (
  pair_id    uuid not null references public.pairs on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  name_id    text not null references public.names on delete cascade,
  liked      boolean not null,
  created_at timestamptz not null default now(),
  primary key (pair_id, user_id, name_id)
);
create index swipes_pair_name_idx on public.swipes (pair_id, name_id) where liked;

create table public.matches (
  pair_id    uuid not null references public.pairs on delete cascade,
  name_id    text not null references public.names on delete cascade,
  matched_at timestamptz not null default now(),
  primary key (pair_id, name_id)
);

create table public.ratings (
  pair_id    uuid not null references public.pairs on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  name_id    text not null references public.names on delete cascade,
  stars      smallint not null check (stars between 1 and 5),
  updated_at timestamptz not null default now(),
  primary key (pair_id, user_id, name_id)
);

-- ---------------------------------------------------------------- helpers
create or replace function public.is_pair_member(p_pair uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pair_members where pair_id = p_pair and user_id = auth.uid());
$$;

create or replace function public.shares_pair_with(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from pair_members a join pair_members b on a.pair_id = b.pair_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

-- Keep `matches` in step with swipes: a match exists while every member liked the name
-- and the pair has two members.
create or replace function public.sync_match()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_pair uuid := coalesce(new.pair_id, old.pair_id);
  v_name text := coalesce(new.name_id, old.name_id);
  v_members int;
  v_likes int;
begin
  select count(*) into v_members from pair_members where pair_id = v_pair;
  select count(*) into v_likes from swipes where pair_id = v_pair and name_id = v_name and liked;
  if v_members >= 2 and v_likes >= v_members then
    insert into matches (pair_id, name_id) values (v_pair, v_name) on conflict do nothing;
  else
    delete from matches where pair_id = v_pair and name_id = v_name;
    -- a name that is no longer a match can't stay rated
    delete from ratings where pair_id = v_pair and name_id = v_name;
  end if;
  return null;
end $$;

create trigger swipes_sync_match
  after insert or update or delete on public.swipes
  for each row execute function public.sync_match();

-- When someone joins a pair, names both already liked become matches.
create or replace function public.rebuild_matches(p_pair uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from matches where pair_id = p_pair;
  insert into matches (pair_id, name_id)
  select s.pair_id, s.name_id from swipes s
  where s.pair_id = p_pair and s.liked
  group by s.pair_id, s.name_id
  having count(*) >= (select count(*) from pair_members where pair_id = p_pair)
     and (select count(*) from pair_members where pair_id = p_pair) >= 2;
end $$;
revoke execute on function public.rebuild_matches(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- RPCs
create or replace function public.create_pair(p_name text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_pair uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into pairs (name, created_by) values (p_name, auth.uid()) returning id into v_pair;
  insert into pair_members (pair_id, user_id) values (v_pair, auth.uid());
  insert into member_prefs (pair_id, user_id) values (v_pair, auth.uid());
  update profiles set active_pair_id = v_pair, onboarded_at = coalesce(onboarded_at, now()) where id = auth.uid();
  return v_pair;
end $$;

create or replace function public.create_invite(p_pair uuid, p_email text default null, p_name text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_token text;
begin
  if not is_pair_member(p_pair) then raise exception 'not a member of this pair'; end if;
  if (select count(*) from pair_members where pair_id = p_pair) >= 2 then
    raise exception 'this pair is already complete';
  end if;
  -- one open invite per pair: replace any older one
  delete from invites where pair_id = p_pair and accepted_at is null;
  insert into invites (pair_id, inviter_id, invitee_email, invitee_name)
  values (p_pair, auth.uid(), nullif(lower(trim(p_email)), ''), nullif(trim(p_name), ''))
  returning token into v_token;
  return v_token;
end $$;

-- Public preview of an invite (works signed out, by token only).
create or replace function public.invite_preview(p_token text)
returns table (inviter_name text, inviter_avatar text, invitee_name text, status text)
language sql stable security definer set search_path = public as $$
  select p.display_name, p.avatar_url, i.invitee_name,
    case
      when i.accepted_at is not null then 'accepted'
      when i.declined_at is not null then 'declined'
      when i.expires_at < now() then 'expired'
      else 'open'
    end
  from invites i join profiles p on p.id = i.inviter_id
  where i.token = p_token;
$$;
grant execute on function public.invite_preview(text) to anon, authenticated;

create or replace function public.accept_invite(p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_inv invites%rowtype;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into v_inv from invites where token = p_token for update;
  if not found then raise exception 'invite not found'; end if;
  if v_inv.inviter_id = auth.uid() then raise exception 'you cannot accept your own invite'; end if;
  if exists (select 1 from pair_members where pair_id = v_inv.pair_id and user_id = auth.uid()) then
    update profiles set active_pair_id = v_inv.pair_id, onboarded_at = coalesce(onboarded_at, now()) where id = auth.uid();
    return v_inv.pair_id;
  end if;
  if v_inv.accepted_at is not null then raise exception 'invite already used'; end if;
  if v_inv.expires_at < now() then raise exception 'invite expired'; end if;
  if (select count(*) from pair_members where pair_id = v_inv.pair_id) >= 2 then
    raise exception 'this pair is already complete';
  end if;

  insert into pair_members (pair_id, user_id) values (v_inv.pair_id, auth.uid());
  insert into member_prefs (pair_id, user_id) values (v_inv.pair_id, auth.uid()) on conflict do nothing;
  update invites set accepted_at = now(), accepted_by = auth.uid() where id = v_inv.id;
  update profiles set active_pair_id = v_inv.pair_id, onboarded_at = coalesce(onboarded_at, now()) where id = auth.uid();
  perform rebuild_matches(v_inv.pair_id);
  return v_inv.pair_id;
end $$;

create or replace function public.decline_invite(p_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update invites set declined_at = now()
  where token = p_token and accepted_at is null
    and lower(invitee_email) = lower(auth.jwt() ->> 'email');
end $$;

-- Invites addressed to the signed-in user's email.
create or replace function public.my_pending_invites()
returns table (token text, inviter_name text, inviter_avatar text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.token, p.display_name, p.avatar_url, i.created_at
  from invites i join profiles p on p.id = i.inviter_id
  where lower(i.invitee_email) = lower(auth.jwt() ->> 'email')
    and i.accepted_at is null and i.declined_at is null and i.expires_at > now()
    and i.inviter_id <> auth.uid()
  order by i.created_at desc;
$$;

-- Danger zone: reset my swipes in one pair.
create or replace function public.reset_my_swipes(p_pair uuid, p_keep_likes boolean default true)
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if not is_pair_member(p_pair) then raise exception 'not a member of this pair'; end if;
  delete from swipes where pair_id = p_pair and user_id = auth.uid()
    and (not p_keep_likes or not liked);
  get diagnostics v_n = row_count;
  if not p_keep_likes then
    delete from ratings where pair_id = p_pair and user_id = auth.uid();
  end if;
  return v_n;
end $$;

create or replace function public.reset_my_ratings(p_pair uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_pair_member(p_pair) then raise exception 'not a member of this pair'; end if;
  delete from ratings where pair_id = p_pair and user_id = auth.uid();
end $$;

create or replace function public.leave_pair(p_pair uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_pair_member(p_pair) then raise exception 'not a member of this pair'; end if;
  delete from swipes where pair_id = p_pair and user_id = auth.uid();
  delete from ratings where pair_id = p_pair and user_id = auth.uid();
  delete from member_prefs where pair_id = p_pair and user_id = auth.uid();
  delete from pair_members where pair_id = p_pair and user_id = auth.uid();
  delete from matches where pair_id = p_pair;
  if not exists (select 1 from pair_members where pair_id = p_pair) then
    delete from pairs where id = p_pair;
  end if;
  update profiles set active_pair_id = (
    select pair_id from pair_members where user_id = auth.uid() order by joined_at limit 1
  ) where id = auth.uid() and (active_pair_id = p_pair or active_pair_id is null);
end $$;

-- The swipe deck: names this member hasn't swiped in this pair, matching their filters.
-- Names the partner liked are dealt a little sooner (without saying so), so matches happen.
create or replace function public.get_deck(p_pair uuid, p_limit int default 30, p_exclude text[] default '{}')
returns table (
  id text, name text, gender char(1), origin text, pron text, meaning text, say text,
  curated boolean, best_rank int, popularity jsonb, remaining bigint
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
              and o.name_id = n.id and o.liked) as partner_liked
    from names n
    where not n.retired
      and n.gender = any(pr.genders)
      and not (n.id = any(p_exclude))
      and not exists (select 1 from swipes s where s.pair_id = p_pair and s.user_id = auth.uid() and s.name_id = n.id)
      and (
        (pr.include_curated and n.curated and (pr.origins is null or n.origin = any(pr.origins)))
        or exists (
          select 1 from name_stats st
          where st.name_id = n.id
            and (pr.geos is null or st.geo = any(pr.geos))
            and st.year >= pr.year_from
            and st.rank <= pr.max_rank
        )
      )
  ),
  picked as (
    select c.*, count(*) over () as total
    from cand c
    order by random() * (case when c.partner_liked then 0.35 else 1 end)
    limit p_limit
  )
  select p.id, p.name, p.gender, p.origin, p.pron, p.meaning, p.say, p.curated, p.best_rank,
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
    p.total
  from picked p;
end $$;

-- Popularity summary for a list of names (shortlist / matches views).
create or replace function public.name_popularity(p_ids text[])
returns table (name_id text, geo text, best int, best_year smallint, latest int, latest_year smallint)
language sql stable set search_path = public as $$
  select st.name_id, st.geo, min(st.rank),
    (array_agg(st.year order by st.rank, st.year desc))[1],
    (array_agg(st.rank order by st.year desc))[1],
    max(st.year)
  from name_stats st
  where st.name_id = any(p_ids) and st.rank is not null
  group by st.name_id, st.geo;
$$;

-- Called by the ingest script (service role) after loading stats.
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
  where not n.curated
    and not exists (select 1 from name_stats s where s.name_id = n.id)
    and not exists (select 1 from swipes w where w.name_id = n.id);
$$;
revoke execute on function public.refresh_name_summary() from public, anon, authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.profiles     enable row level security;
alter table public.geos         enable row level security;
alter table public.names        enable row level security;
alter table public.name_stats   enable row level security;
alter table public.pairs        enable row level security;
alter table public.pair_members enable row level security;
alter table public.invites      enable row level security;
alter table public.member_prefs enable row level security;
alter table public.swipes       enable row level security;
alter table public.matches      enable row level security;
alter table public.ratings      enable row level security;

create policy "read own or partner profile" on public.profiles for select
  using (id = auth.uid() or shares_pair_with(id));
create policy "update own profile" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid() and (active_pair_id is null or is_pair_member(active_pair_id)));

create policy "names are public" on public.names for select using (true);
create policy "stats are public" on public.name_stats for select using (true);
create policy "geos are public" on public.geos for select using (true);

create policy "members read pair" on public.pairs for select using (is_pair_member(id));
create policy "members rename pair" on public.pairs for update using (is_pair_member(id)) with check (is_pair_member(id));

create policy "members read membership" on public.pair_members for select using (is_pair_member(pair_id));

create policy "members read invites" on public.invites for select using (is_pair_member(pair_id));
create policy "members cancel invites" on public.invites for delete using (is_pair_member(pair_id));

create policy "own prefs read" on public.member_prefs for select using (user_id = auth.uid());
create policy "own prefs write" on public.member_prefs for insert with check (user_id = auth.uid() and is_pair_member(pair_id));
create policy "own prefs update" on public.member_prefs for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Swipes are private: you only ever see your own. Partners learn about shared likes via matches.
create policy "own swipes read" on public.swipes for select using (user_id = auth.uid());
create policy "own swipes insert" on public.swipes for insert with check (user_id = auth.uid() and is_pair_member(pair_id));
create policy "own swipes update" on public.swipes for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own swipes delete" on public.swipes for delete using (user_id = auth.uid());

create policy "members read matches" on public.matches for select using (is_pair_member(pair_id));

-- Ratings are only on matches, so both partners may see each other's stars.
create policy "members read ratings" on public.ratings for select using (is_pair_member(pair_id));
create policy "own ratings insert" on public.ratings for insert
  with check (user_id = auth.uid() and exists (select 1 from matches m where m.pair_id = ratings.pair_id and m.name_id = ratings.name_id));
create policy "own ratings update" on public.ratings for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own ratings delete" on public.ratings for delete using (user_id = auth.uid());

-- Realtime: matches and ratings stream to both partners; pair_members so "partner joined" shows live.
alter publication supabase_realtime add table public.matches, public.ratings, public.pair_members;
