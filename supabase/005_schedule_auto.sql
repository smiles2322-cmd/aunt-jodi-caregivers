-- Automatic clock in / clock out from the Work schedule.
-- Runs every minute from pg_cron (so shifts are recorded even when nobody has the app open),
-- and again whenever an unlocked caregiver loads the app (GET /api/state) or POSTs /api/schedule-sync.
create table if not exists public.schedule_runs (
  slot_id uuid not null references public.schedule(id) on delete cascade,
  occ_date date not null,
  clock_id uuid references public.clock(id) on delete set null,
  auto_in boolean not null default false,
  out_done boolean not null default false,
  auto_out boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (slot_id, occ_date)
);
alter table public.schedule_runs enable row level security;
alter table public.schedule_runs force row level security;
revoke all on public.schedule_runs from anon, authenticated, public;

create or replace function public._ajc_schedule_sync(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  today date := (p_now at time zone 'America/Chicago')::date;
  s record; d date; st timestamptz; en timestamptz; run public.schedule_runs; open_id uuid; cid uuid;
  n_in int := 0; n_out int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('ajc_schedule_sync'));
  for s in select * from schedule loop
    foreach d in array array[today - 1, today] loop
      continue when extract(dow from d) <> s.weekday;
      st := (d + s.start_time) at time zone 'America/Chicago';
      en := ((d + s.end_time) + case when s.end_time > s.start_time then interval '0' else interval '1 day' end) at time zone 'America/Chicago';
      select * into run from schedule_runs where slot_id = s.id and occ_date = d;
      select id into open_id from clock where caregiver = s.caregiver and out_at is null order by in_at desc limit 1;
      if p_now >= st and p_now < en and run.slot_id is null then
        if open_id is not null then
          -- already clocked in (manually, early or on time): link it so the shift end clocks them out
          insert into schedule_runs(slot_id, occ_date, clock_id) values (s.id, d, open_id);
        elsif p_now < st + interval '15 minutes'
          -- skip if they already clocked out during this shift (left early on purpose)
          and not exists (select 1 from clock where caregiver = s.caregiver and out_at >= st) then
          insert into clock(caregiver, in_at, in_pos, via) values (s.caregiver, p_now, 'Scheduled shift start', 'schedule') returning id into cid;
          insert into schedule_runs(slot_id, occ_date, clock_id, auto_in) values (s.id, d, cid, true);
          n_in := n_in + 1;
        end if;
      elsif p_now >= en and p_now < en + interval '12 hours' and run.slot_id is not null and not run.out_done then
        if run.clock_id is not null and exists (select 1 from clock where id = run.clock_id and out_at is null) then
          update clock set out_at = en, out_pos = 'Scheduled shift end' where id = run.clock_id;
          update schedule_runs set out_done = true, auto_out = true where slot_id = s.id and occ_date = d;
          n_out := n_out + 1;
        else
          update schedule_runs set out_done = true where slot_id = s.id and occ_date = d;
        end if;
      end if;
    end loop;
  end loop;
  delete from schedule_runs where occ_date < today - 14;
  return jsonb_build_object('clocked_in', n_in, 'clocked_out', n_out);
end $$;
revoke execute on function public._ajc_schedule_sync(timestamptz) from public, anon, authenticated;

-- Any unlocked session may trigger the (idempotent) sync; it returns only counts.
create or replace function public.ajc_schedule_sync(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  return _ajc_schedule_sync(now());
end $$;
revoke execute on function public.ajc_schedule_sync(text) from public, authenticated;
grant execute on function public.ajc_schedule_sync(text) to anon;

create extension if not exists pg_cron;
do $$ begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'ajc-schedule-sync';
  perform cron.schedule('ajc-schedule-sync', '* * * * *', 'select public._ajc_schedule_sync()');
end $$;
