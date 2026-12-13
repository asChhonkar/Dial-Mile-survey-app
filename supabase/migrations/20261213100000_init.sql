-- =========================================================
-- Watch survey schema (local Supabase; same file can be pushed to cloud later).
-- Source: SURVEY-SETUP-GUIDE.md Phase 2 schema.sql, plus (LOCAL-BUILD-PLAN.md §7.1):
--   * is_demo on responses + progress_events (seeded demo rows, removable)
--   * is_demo exposed by every view
--   * ai_summaries table
--   * delete grants to service_role (needed by `npm run unseed` and test cleanup)
-- =========================================================

-- ---------- 1. Tables ----------
create table if not exists public.responses (
  -- payload contract (SURVEY-SPEC.md section 6)
  id                  uuid primary key,
  survey_version      text not null,
  design              text not null,
  src                 text not null default 'direct',
  started_at          timestamptz,
  submitted_at        timestamptz,
  completed           boolean not null default false,
  last_step           text,
  device              text,
  sell_pct            int,
  buy_pct             int,
  city                text,
  age                 text,
  owned_count         text,
  brand               text,
  paid                int,             -- rupees
  bought_when         text,
  box_papers          text,
  sold_before         text,
  sell_offer          int,             -- rupees
  sell_answer         text check (sell_answer in ('yes', 'low', 'never')),
  sell_min_pct        int,
  trade_in            text,
  sell_mode           text,
  bought_used_before  text,
  budget              text,
  brands_wanted       text[] not null default '{}',
  buy_test            jsonb  not null default '[]'::jsonb, -- [{watch_id,new_price,used_price,answer}]
  barriers            text[] not null default '{}',
  convince            text[] not null default '{}',
  channel             text,
  interest            text,
  whatsapp            text,
  consent             boolean not null default false,
  consent_at          timestamptz,
  user_agent          text,
  hp                  text,
  -- added by the server, never by the browser
  received_at         timestamptz not null default now(),
  ip_hash             text,
  country             text,
  -- seeded demo data only; the public API always forces false
  is_demo             boolean not null default false
);

create index if not exists responses_received_at_idx on public.responses (received_at);
create index if not exists responses_src_design_idx  on public.responses (src, design);
create index if not exists responses_ip_hash_idx     on public.responses (ip_hash);
create index if not exists responses_consent_idx     on public.responses (consent) where consent;
create index if not exists responses_is_demo_idx     on public.responses (is_demo);

create table if not exists public.progress_events (
  id           uuid primary key default gen_random_uuid(),
  response_id  uuid not null,          -- = responses.id (session id)
  design       text not null,
  src          text not null,
  step         text not null,
  at           timestamptz not null,   -- browser clock
  received_at  timestamptz not null default now(),
  is_demo      boolean not null default false,
  constraint progress_events_once unique (response_id, step)
);

create index if not exists progress_events_received_at_idx on public.progress_events (received_at);
create index if not exists progress_events_src_design_idx  on public.progress_events (src, design);
create index if not exists progress_events_is_demo_idx     on public.progress_events (is_demo);

create table if not exists public.rate_limits (
  key           text not null,
  window_start  timestamptz not null,
  hits          int not null default 1,
  primary key (key, window_start)
);

-- AI summaries generated from dashboard aggregates (never personal data).
create table if not exists public.ai_summaries (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  filters        jsonb not null default '{}'::jsonb,
  model          text,
  input          jsonb,            -- the aggregate snapshot sent to the model
  output         jsonb,            -- structured summary
  input_tokens   int,
  output_tokens  int,
  status         text not null check (status in ('ok', 'error', 'mock')),
  error          text
);

create index if not exists ai_summaries_created_at_idx on public.ai_summaries (created_at desc);

-- ---------- 2. Rate-limit function (called by the API with the secret key) ----------
create or replace function public.hit_rate_limit(p_key text, p_window_seconds int, p_max int)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_window timestamptz :=
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into public.rate_limits as rl (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = rl.hits + 1
  returning rl.hits into v_hits;

  -- occasional cleanup of old windows
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  return v_hits <= p_max;
end;
$$;

-- ---------- 3. Lock everything down ----------
-- RLS on, and NO policies: the public anon/publishable key can read or write nothing.
alter table public.responses       enable row level security;
alter table public.progress_events enable row level security;
alter table public.rate_limits     enable row level security;
alter table public.ai_summaries    enable row level security;

revoke all on table public.responses, public.progress_events, public.rate_limits, public.ai_summaries
  from anon, authenticated;
-- Explicit grants so this works whether or not the project auto-grants new tables.
grant select, insert, update, delete on table public.responses       to service_role;
grant select, insert, delete         on table public.progress_events to service_role;
grant select, insert, update, delete on table public.rate_limits     to service_role;
grant select, insert, update, delete on table public.ai_summaries    to service_role;

revoke all on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;

-- ---------- 4. Dashboard views ----------
-- Every view keeps day / src / design / is_demo so the dashboard can filter on them.
-- security_invoker = true: the view obeys the caller's permissions (Postgres 15+).

create or replace view public.v_responses with (security_invoker = true) as
select r.*,
       (r.received_at at time zone 'Asia/Kolkata')::date             as day,
       extract(epoch from (r.submitted_at - r.started_at))::int      as duration_sec
from public.responses r
where r.completed and coalesce(r.hp, '') = '';

-- counts by src / design / day
create or replace view public.v_daily with (security_invoker = true) as
select day, src, design, is_demo,
       count(*)::int                                                     as responses,
       count(*) filter (where consent)::int                              as optins,
       count(*) filter (where owned_count is not null
                          and owned_count <> 'None')::int                as owners,
       count(*) filter (where device = 'mobile')::int                    as mobile
from public.v_responses
group by day, src, design, is_demo;

-- drop-off: distinct sessions that reached each step
create or replace view public.v_funnel with (security_invoker = true) as
select (pe.received_at at time zone 'Asia/Kolkata')::date as day,
       pe.src, pe.design, pe.is_demo, pe.step,
       case pe.step when 'you' then 1 when 'own' then 2 when 'sell' then 3
                    when 'buy' then 4 when 'trust' then 5 when 'contact' then 6
                    else 99 end                              as step_order,
       count(distinct pe.response_id)::int                   as sessions
from public.progress_events pe
group by 1, 2, 3, 4, 5, 6;

-- sell yes-rate by offer arm (sell_pct)
create or replace view public.v_sell_by_arm with (security_invoker = true) as
select day, src, design, is_demo, sell_pct,
       count(*)::int                                          as offered,
       count(*) filter (where sell_answer = 'yes')::int       as yes,
       count(*) filter (where sell_answer = 'low')::int       as low,
       count(*) filter (where sell_answer = 'never')::int     as never
from public.v_responses
where sell_answer is not null
group by day, src, design, is_demo, sell_pct;

-- buy test: yes / maybe / no by watch and price arm (buy_pct)
create or replace view public.v_buy_by_watch with (security_invoker = true) as
select r.day, r.src, r.design, r.is_demo, r.buy_pct,
       bt->>'watch_id'                                        as watch_id,
       count(*)::int                                          as answered,
       count(*) filter (where bt->>'answer' = 'yes')::int     as yes,
       count(*) filter (where bt->>'answer' = 'maybe')::int   as maybe,
       count(*) filter (where bt->>'answer' = 'no')::int      as no
from public.v_responses r
cross join lateral jsonb_array_elements(r.buy_test) as bt
where bt->>'answer' is not null
group by 1, 2, 3, 4, 5, 6;

-- budget distribution
create or replace view public.v_budget with (security_invoker = true) as
select day, src, design, is_demo, budget, count(*)::int as n
from public.v_responses
where budget is not null
group by day, src, design, is_demo, budget;

-- top barriers (multi-select, unnested)
create or replace view public.v_barriers with (security_invoker = true) as
select r.day, r.src, r.design, r.is_demo, b.item, count(*)::int as n
from public.v_responses r
cross join lateral unnest(r.barriers) as b(item)
group by 1, 2, 3, 4, 5;

-- top convincers / trust builders
create or replace view public.v_convince with (security_invoker = true) as
select r.day, r.src, r.design, r.is_demo, c.item, count(*)::int as n
from public.v_responses r
cross join lateral unnest(r.convince) as c(item)
group by 1, 2, 3, 4, 5;

-- brands people would consider
create or replace view public.v_brands_wanted with (security_invoker = true) as
select r.day, r.src, r.design, r.is_demo, b.item, count(*)::int as n
from public.v_responses r
cross join lateral unnest(r.brands_wanted) as b(item)
group by 1, 2, 3, 4, 5;

revoke all on public.v_responses, public.v_daily, public.v_funnel, public.v_sell_by_arm,
              public.v_buy_by_watch, public.v_budget, public.v_barriers, public.v_convince,
              public.v_brands_wanted
  from anon, authenticated;
grant select on public.v_responses, public.v_daily, public.v_funnel, public.v_sell_by_arm,
                public.v_buy_by_watch, public.v_budget, public.v_barriers, public.v_convince,
                public.v_brands_wanted
  to service_role;
