-- Short forms: whether a name can be shortened (Olivia -> Liv), and a deck filter for it.
-- Fill the columns afterwards with `npm run ingest -- --short-forms-only`.
begin;

alter table public.names
  add column if not exists shortens boolean,       -- null until the ingest script has judged it
  add column if not exists short_forms text[];     -- known short forms, most usual first

alter table public.member_prefs
  add column if not exists shortens boolean;       -- null = either

-- The return type changes, so the function has to be dropped first.
-- Also returns `geos`, which decides the accent a name is read in.
drop function if exists public.get_deck(uuid, int, text[]);
create or replace function public.get_deck(p_pair uuid, p_limit int default 30, p_exclude text[] default '{}')
returns table (
  id text, name text, gender char(1), origin text, pron text, meaning text, say text,
  curated boolean, best_rank int, geos text[], short_forms text[], popularity jsonb, remaining bigint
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
      and (pr.shortens is null or n.shortens = pr.shortens)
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
  select p.id, p.name, p.gender, p.origin, p.pron, p.meaning, p.say, p.curated, p.best_rank, p.geos, p.short_forms,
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
grant execute on function public.get_deck(uuid, int, text[]) to authenticated, service_role;

commit;
notify pgrst, 'reload schema';
