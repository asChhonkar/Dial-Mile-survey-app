-- Phase 6 review fix: started_at / submitted_at come from the phone's clock and
-- are only checked to be ISO datetimes. Two timestamps ~68+ years apart made
-- `::int` overflow, and then every query on v_responses failed (the whole
-- dashboard went to its error state). Out-of-range durations are now NULL
-- ("unknown"); every value that fitted before is unchanged.
create or replace view public.v_responses with (security_invoker = true) as
select r.*,
       (r.received_at at time zone 'Asia/Kolkata')::date             as day,
       case when abs(extract(epoch from (r.submitted_at - r.started_at))) <= 2147483647
            then extract(epoch from (r.submitted_at - r.started_at))::int
       end                                                            as duration_sec
from public.responses r
where r.completed and coalesce(r.hp, '') = '';
