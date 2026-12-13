-- The last step of the form now asks for a name and an email as well as the
-- WhatsApp number (all optional, all under the same consent box).
-- Both columns are personal data: the same rules as `whatsapp` apply
-- (masked on the dashboard, only in the leads CSV, never sent to the AI summary).
alter table public.responses
  add column if not exists contact_name  text,
  add column if not exists contact_email text;

-- v_responses was created as `select r.*`, and Postgres fixed that column list
-- when the view was made, so new table columns do not appear in it by themselves.
-- "create or replace view" may only ADD columns at the END, so the old columns
-- are listed in their old order and the two new ones come last.
create or replace view public.v_responses with (security_invoker = true) as
select r.id, r.survey_version, r.design, r.src, r.started_at, r.submitted_at, r.completed,
       r.last_step, r.device, r.sell_pct, r.buy_pct, r.city, r.age, r.owned_count, r.brand,
       r.paid, r.bought_when, r.box_papers, r.sold_before, r.sell_offer, r.sell_answer,
       r.sell_min_pct, r.trade_in, r.sell_mode, r.bought_used_before, r.budget,
       r.brands_wanted, r.buy_test, r.barriers, r.convince, r.channel, r.interest,
       r.whatsapp, r.consent, r.consent_at, r.user_agent, r.hp, r.received_at, r.ip_hash,
       r.country, r.is_demo,
       (r.received_at at time zone 'Asia/Kolkata')::date             as day,
       case when abs(extract(epoch from (r.submitted_at - r.started_at))) <= 2147483647
            then extract(epoch from (r.submitted_at - r.started_at))::int
       end                                                            as duration_sec,
       r.contact_name, r.contact_email
from public.responses r
where r.completed and coalesce(r.hp, '') = '';

-- Demo rows only: give seeded leads obviously fake contact details so the Leads
-- page shows the new columns. Same rule as scripts/seed-lib.ts (derived from the
-- fake 99999xxxxx number). Rows from real people (is_demo = false) are not touched.
update public.responses
set contact_name  = 'Demo Lead ' || right(whatsapp, 5),
    contact_email = case when right(whatsapp, 5)::int % 3 = 0 then null
                         else 'demo.lead' || right(whatsapp, 5) || '@example.com' end
where is_demo
  and consent
  and whatsapp ~ '^99999[0-9]{5}$'
  and contact_name is null;
