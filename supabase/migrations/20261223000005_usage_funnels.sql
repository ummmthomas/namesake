-- Funnels and account names for the owner's analytics page. Replaces usage_report (20261223000004); changes no data.
-- Still read-only and only for the server's service role. Everything it returned before is still there, so the page
-- keeps working whichever is updated first. New: `accounts` (names and joining dates), `names_flow`, and how far accepted
-- invites got. `journey` is now a true funnel: each step counts only people who also did every step before it.
-- Accounts carry no activity: swipes are private, so nothing here says who did what.
begin;

create or replace function public.usage_report(p_days int default 30, p_tz text default 'Europe/London')
returns jsonb language plpgsql stable set search_path = public as $$
declare
  c_min_people constant int := 5;
  v_today  date := (now() at time zone p_tz)::date;
  v_from   date;   -- first day shown
  v_prev   date;   -- first day of the period before, null for all time
  v_bucket text := 'day';
  v_out    jsonb;
begin
  if p_days is null then
    select coalesce(min(created_at at time zone p_tz)::date, v_today) into v_from from profiles;
    if v_today - v_from > 120 then
      v_bucket := 'week';
      v_from := date_trunc('week', v_from)::date;
    end if;
  else
    v_from := v_today - greatest(p_days, 1) + 1;
    v_prev := v_from - greatest(p_days, 1);
  end if;

  with
  -- everything that leaves a time behind; `who` is null once an account is gone
  ev as materialized (
    select user_id as who, created_at at time zone p_tz as t, 'swipes' as kind from swipes
    union all select user_id, updated_at at time zone p_tz, 'ratings' from ratings
    union all select added_by, created_at at time zone p_tz, 'recommendations' from suggestions
    union all select inviter_id, created_at at time zone p_tz, 'invites' from invites
    union all select id, created_at at time zone p_tz, 'joined' from profiles
    union all select null, matched_at at time zone p_tz, 'matches' from matches
  ),
  now_ev as materialized (select * from ev where t >= v_from),
  metrics(m) as (values ('active'), ('joined'), ('swipes'), ('matches'), ('ratings'), ('recommendations')),
  sum_now as (
    select kind as m, count(*) as n from now_ev group by kind
    union all select 'active', count(distinct who) from now_ev where kind <> 'joined'
  ),
  sum_prev as (
    select kind as m, count(*) as n from ev where t >= v_prev and t < v_from group by kind
    union all select 'active', count(distinct who) from ev where t >= v_prev and t < v_from and kind <> 'joined'
  ),
  buckets as (
    select g::date as d from generate_series(v_from::timestamp, v_today::timestamp, ('1 ' || v_bucket)::interval) g
  ),
  per as (
    select date_trunc(v_bucket, t)::date as d, kind as m, count(*) as n from now_ev group by 1, 2
    union all select date_trunc(v_bucket, t)::date, 'active', count(distinct who) from now_ev where kind <> 'joined' group by 1
  ),
  full_pairs as (select pair_id from pair_members group by pair_id having count(*) >= 2),

  -- how far the people who joined in this period have got
  crowd as (
    select p.id, p.onboarded_at is not null as set_up,
      exists (select 1 from swipes s where s.user_id = p.id) as swiped,
      exists (select 1 from pair_members pm join full_pairs f using (pair_id) where pm.user_id = p.id) as paired,
      exists (select 1 from pair_members pm join matches m using (pair_id) where pm.user_id = p.id) as matched,
      exists (select 1 from ratings r where r.user_id = p.id) as rated
    from profiles p where (p.created_at at time zone p_tz) >= v_from
  ),
  -- pairs with a match that both of them have rated
  agreed as (
    select distinct pair_id from (
      select r.pair_id, r.name_id from ratings r join matches m using (pair_id, name_id) group by 1, 2 having count(*) >= 2) b
  ),
  sent as (
    select i.*, i.accepted_at is not null and exists (select 1 from matches m where m.pair_id = i.pair_id) as matched,
      i.accepted_at is not null and exists (select 1 from agreed a where a.pair_id = i.pair_id) as rated
    from invites i where (i.created_at at time zone p_tz) >= v_from
  ),
  -- each name a pair swiped in this period, and how far it got with them
  dealt as (
    select s.pair_id, s.name_id, bool_or(s.liked) as liked
    from swipes s where (s.created_at at time zone p_tz) >= v_from group by 1, 2
  ),
  dealt_on as (
    select d.liked, d.liked and m.name_id is not null as matched,
      d.liked and m.name_id is not null and (select count(*) from ratings r where r.pair_id = d.pair_id and r.name_id = d.name_id) >= 2 as rated
    from dealt d left join matches m using (pair_id, name_id)
  ),

  -- one vote per person per name, however many pairs they swiped it in
  votes as (
    select s.name_id, s.user_id, bool_or(s.liked) as liked
    from swipes s where (s.created_at at time zone p_tz) >= v_from group by 1, 2
  ),
  names_seen as (
    select n.name, n.gender, count(*) as people, count(*) filter (where v.liked) as likes
    from votes v join names n on n.id = v.name_id
    where not n.bespoke group by n.id, n.name, n.gender having count(*) >= c_min_people
  ),

  -- of the people who joined in a given week, how many were back 1 to 4 weeks after their own first day
  cohort as (
    select id, (created_at at time zone p_tz)::date as day0, date_trunc('week', created_at at time zone p_tz)::date as wk
    from profiles where (created_at at time zone p_tz) >= date_trunc('week', v_today::timestamp) - interval '7 weeks'
  ),
  returned as (
    select c.wk, (e.t::date - c.day0) / 7 as k, count(distinct c.id) as n
    from cohort c join ev e on e.who = c.id and e.kind <> 'joined'
    where e.t::date >= c.day0 group by 1, 2
  ),
  cohort_rows as (
    select c.wk, count(*) as size,
      (select jsonb_agg(
          -- null until everyone in the week has had time to come back
          case when v_today >= c.wk + 6 + 7 * (k + 1)
            then coalesce((select r.n from returned r where r.wk = c.wk and r.k = g.k), 0) end order by k)
        from generate_series(1, 4) g(k)) as back
    from cohort c group by c.wk
  )
  select jsonb_build_object(
    'from', v_from, 'to', v_today, 'bucket', v_bucket, 'min_people', c_min_people,
    'totals', jsonb_build_object(
      'members', (select count(*) from profiles),
      'pairs', (select count(*) from full_pairs)),
    'metrics', (
      select jsonb_object_agg(k.m, jsonb_build_object(
        'now', coalesce((select n from sum_now where m = k.m), 0),
        'before', case when v_prev is not null then coalesce((select n from sum_prev where m = k.m), 0) end,
        'series', (select jsonb_agg(coalesce(p.n, 0) order by b.d) from buckets b left join per p on p.d = b.d and p.m = k.m)))
      from metrics k),
    'days', (select jsonb_agg(d order by d) from buckets),
    'journey', (select jsonb_build_object(
      'joined', count(*),
      'set_up', count(*) filter (where set_up),
      'swiped', count(*) filter (where set_up and swiped),
      'paired', count(*) filter (where set_up and swiped and paired),
      'matched', count(*) filter (where set_up and swiped and paired and matched),
      'rated', count(*) filter (where set_up and swiped and paired and matched and rated)) from crowd),
    'names_flow', (select jsonb_build_object(
      'swiped', count(*), 'liked', count(*) filter (where liked), 'matched', count(*) filter (where matched),
      'rated', count(*) filter (where rated)) from dealt_on),
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'joined', joined) order by created_at desc) from (
      select nullif(trim(display_name), '') as name, (created_at at time zone p_tz)::date as joined, created_at
      from profiles order by created_at desc limit 500) a), '[]'::jsonb),
    'invites', (select jsonb_build_object(
      'sent', count(*),
      'accepted', count(*) filter (where accepted_at is not null),
      'matched', count(*) filter (where matched),
      'rated', count(*) filter (where rated),
      'declined', count(*) filter (where accepted_at is null and declined_at is not null),
      'expired', count(*) filter (where accepted_at is null and declined_at is null and expires_at <= now()),
      'waiting', count(*) filter (where accepted_at is null and declined_at is null and expires_at > now()),
      'median_hours', percentile_cont(0.5) within group (order by extract(epoch from accepted_at - created_at) / 3600)
        filter (where accepted_at is not null)) from sent),
    'loved', coalesce((select jsonb_agg(x) from (
      select name, gender, people, likes from names_seen where likes * 2 >= people
      order by likes::numeric / people desc, people desc, name limit 6) x), '[]'::jsonb),
    'passed', coalesce((select jsonb_agg(x) from (
      select name, gender, people, likes from names_seen where likes * 2 < people
      order by likes::numeric / people, people desc, name limit 6) x), '[]'::jsonb),
    'clock', coalesce((select jsonb_agg(jsonb_build_array(dow, hr, n)) from (
      select extract(isodow from t)::int as dow, extract(hour from t)::int as hr, count(*) as n
      from now_ev where kind = 'swipes' group by 1, 2) c), '[]'::jsonb),
    'cohorts', coalesce((select jsonb_agg(jsonb_build_object('week', wk, 'size', size, 'back', back) order by wk desc) from cohort_rows), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;

revoke execute on function public.usage_report(int, text) from public, anon, authenticated;
grant execute on function public.usage_report(int, text) to service_role;

commit;
notify pgrst, 'reload schema';
