-- Survey 2026-12-v3.
-- 1. "Sell" and "trade in" are now one question, so sell_answer has two new values:
--    yes = sell outright, trade = trade in, either = both fine,
--    low = not at this price, never = keep it. (trade_in stays for older rows.)
-- 2. The consent box is compulsory and is stored even without contact details, so
--    "opted in" in v_daily now means consent AND at least one contact detail.
-- Safe to run before the new app version is deployed: the old app keeps working.
alter table public.responses drop constraint if exists responses_sell_answer_check;
alter table public.responses add constraint responses_sell_answer_check
  check (sell_answer in ('yes', 'trade', 'either', 'low', 'never'));

-- "create or replace view" may only add columns at the end.
create or replace view public.v_sell_by_arm with (security_invoker = true) as
select day, src, design, is_demo, sell_pct,
       count(*)::int                                          as offered,
       count(*) filter (where sell_answer = 'yes')::int       as yes,
       count(*) filter (where sell_answer = 'low')::int       as low,
       count(*) filter (where sell_answer = 'never')::int     as never,
       count(*) filter (where sell_answer = 'trade')::int     as trade,
       count(*) filter (where sell_answer = 'either')::int    as either
from public.v_responses
where sell_answer is not null
group by day, src, design, is_demo, sell_pct;

create or replace view public.v_daily with (security_invoker = true) as
select day, src, design, is_demo,
       count(*)::int                                                     as responses,
       count(*) filter (where consent and coalesce(whatsapp, contact_email, contact_name) is not null)::int
                                                                         as optins,
       count(*) filter (where owned_count is not null
                          and owned_count <> 'None')::int                as owners,
       count(*) filter (where device = 'mobile')::int                    as mobile,
       count(*) filter (where consent)::int                              as consented
from public.v_responses
group by day, src, design, is_demo;
