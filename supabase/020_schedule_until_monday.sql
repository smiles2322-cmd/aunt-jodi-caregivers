-- 020: Keep the previous app schedule in effect through Monday Dec 7, 2026 5:59 AM CT.
-- The only previous row was Sharon Wednesday 2–6 PM Mid Shift (created Dec 2).
-- That shift is identical in the new week, so it stays on one row with no effective_from/until
-- (active now and after Monday) and the same Google Calendar event.
-- The 25 new rows remain effective_from 2026-12-07 and will not fire this weekend.
-- effective_until is added so an old-only row can end at Dec 7 if one is ever needed.

alter table public.schedule add column if not exists effective_until date;

drop function if exists public._ajc_shift_in_effect(date, date);
create or replace function public._ajc_shift_in_effect(p_effective_from date, p_effective_until date, p_occ date)
returns boolean language sql immutable as $$
  select (p_effective_from is null or p_occ >= p_effective_from)
     and (p_effective_until is null or p_occ < p_effective_until)
$$;

create or replace function public._ajc_on_scheduled_shift(p_name text, p_at timestamptz)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare today date := (p_at at time zone 'America/Chicago')::date;
  s record; d date; st timestamptz; en timestamptz;
begin
  for s in select * from schedule where caregiver = p_name loop
    foreach d in array array[today - 1, today] loop
      continue when extract(dow from d) <> s.weekday;
      continue when not _ajc_shift_in_effect(s.effective_from, s.effective_until, d);
      select * into st, en from _ajc_shift_window(d, s.start_time, s.end_time);
      if p_at >= st and p_at < en then return true; end if;
    end loop;
  end loop;
  return false;
end $$;
revoke execute on function public._ajc_on_scheduled_shift(text, timestamptz) from public, anon, authenticated;

create or replace function public._ajc_next_shift(p_after timestamptz, p_not text)
returns table (caregiver text, label text, st timestamptz) language sql stable security definer set search_path = public as $$
  select s.caregiver, s.label, (d.d + s.start_time) at time zone 'America/Chicago' as st
  from schedule s
  cross join lateral (select ((p_after at time zone 'America/Chicago')::date + i) as d from generate_series(-1, 14) i) d
  where extract(dow from d.d)::int = s.weekday
    and s.caregiver is distinct from p_not
    and _ajc_shift_in_effect(s.effective_from, s.effective_until, d.d)
    and (d.d + s.start_time) at time zone 'America/Chicago' >= p_after - interval '2 minutes'
  order by 3 limit 1
$$;
revoke execute on function public._ajc_next_shift(timestamptz, text) from public, anon, authenticated;

create or replace function public.ajc_next_up(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token);
  now_l timestamp := (now() at time zone 'America/Chicago');
  r record;
begin
  select s.caregiver, s.label, s.weekday, s.start_time, s.end_time, occ.st, g.phone
    into r
    from schedule s
    join caregivers g on g.name = s.caregiver
    cross join lateral (select d from generate_series(0, 14) d) days
    cross join lateral (select (now_l::date + days.d) + s.start_time as st) occ
    where s.caregiver <> c.name
      and extract(dow from (now_l::date + days.d)) = s.weekday
      and _ajc_shift_in_effect(s.effective_from, s.effective_until, now_l::date + days.d)
      and (occ.st + case when s.end_time > s.start_time then s.end_time - s.start_time else (s.end_time - s.start_time) + interval '24 hours' end) > now_l
    order by occ.st, s.caregiver
    limit 1;
  if not found then return null; end if;
  return jsonb_build_object('name', r.caregiver, 'label', r.label, 'weekday', r.weekday,
    'start', to_char(r.start_time, 'HH24:MI'), 'end', to_char(r.end_time, 'HH24:MI'),
    'at', to_char(r.st, 'YYYY-MM-DD"T"HH24:MI'), 'phone', nullif(r.phone, ''));
end $$;

create or replace function public.ajc_schedule(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'weekday', s.weekday, 'start', to_char(s.start_time, 'HH24:MI'),
      'end', to_char(s.end_time, 'HH24:MI'), 'label', s.label, 'caregiver', s.caregiver,
      'effective_from', s.effective_from, 'effective_until', s.effective_until)
      order by s.weekday, s.start_time, s.caregiver)
    from schedule s), '[]'::jsonb);
end $$;

create or replace function public._ajc_schedule_sync(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  today date := (p_now at time zone 'America/Chicago')::date;
  s record; d date; st timestamptz; en timestamptz; run public.schedule_runs; open_id uuid; cid uuid;
  n_in int := 0; n_out int := 0; sweep jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('ajc_schedule_sync'));

  for s in select * from schedule loop
    foreach d in array array[today - 1, today] loop
      continue when extract(dow from d) <> s.weekday;
      continue when not _ajc_shift_in_effect(s.effective_from, s.effective_until, d);
      select * into st, en from _ajc_shift_window(d, s.start_time, s.end_time);
      select * into run from schedule_runs where slot_id = s.id and occ_date = d;
      if p_now >= en and p_now < en + interval '12 hours' and run.slot_id is not null and not run.out_done then
        if run.clock_id is not null and exists (select 1 from clock where id = run.clock_id and out_at is null and not legacy_open) then
          update clock set out_at = en, out_via = 'schedule', out_pos = 'Scheduled shift end'
           where id = run.clock_id and out_at is null and not legacy_open;
          update schedule_runs set out_done = true, auto_out = true where slot_id = s.id and occ_date = d;
          n_out := n_out + 1;
        else
          update schedule_runs set out_done = true where slot_id = s.id and occ_date = d;
        end if;
      end if;
    end loop;
  end loop;

  for s in select * from schedule loop
    foreach d in array array[today - 1, today] loop
      continue when extract(dow from d) <> s.weekday;
      continue when not _ajc_shift_in_effect(s.effective_from, s.effective_until, d);
      select * into st, en from _ajc_shift_window(d, s.start_time, s.end_time);
      select * into run from schedule_runs where slot_id = s.id and occ_date = d;
      select id into open_id from clock
       where caregiver = s.caregiver and out_at is null and not legacy_open
       order by in_at desc limit 1;
      if p_now >= st and p_now < en and run.slot_id is null then
        if open_id is not null then
          insert into schedule_runs(slot_id, occ_date, clock_id) values (s.id, d, open_id);
        elsif p_now < st + interval '15 minutes'
          and not exists (select 1 from clock where caregiver = s.caregiver and out_at >= st and not legacy_open) then
          insert into clock(caregiver, in_at, in_pos, via) values (s.caregiver, p_now, 'Scheduled shift start', 'schedule') returning id into cid;
          insert into schedule_runs(slot_id, occ_date, clock_id, auto_in) values (s.id, d, cid, true);
          n_in := n_in + 1;
        end if;
      end if;
    end loop;
  end loop;

  delete from schedule_runs where occ_date < today - 14;
  sweep := _ajc_max_shift_sweep(p_now);
  return jsonb_build_object('clocked_in', n_in, 'clocked_out', n_out) || sweep;
end $$;

create or replace function public._ajc_cal_shift() returns trigger language plpgsql security definer set search_path = public as $$
declare r public.schedule; d date; st timestamptz; en timestamptz;
  dd text[] := array['SU','MO','TU','WE','TH','FR','SA'];
  dn text[] := array['Sundays','Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays'];
  t1 text; t2 text; body text;
begin
  if tg_op = 'DELETE' then
    update cal_updates set deleted = true, updated_at = clock_timestamp() where source_key = 'shift:' || old.id; return old;
  end if;
  r := new;
  d := (now() at time zone 'America/Chicago')::date;
  if r.effective_from is not null and r.effective_from > d then d := r.effective_from; end if;
  d := d + ((r.weekday - extract(dow from d)::int + 7) % 7);
  if not _ajc_shift_in_effect(r.effective_from, r.effective_until, d) then
    update cal_updates set deleted = true, updated_at = clock_timestamp() where source_key = 'shift:' || r.id and not deleted;
    return new;
  end if;
  select * into st, en from _ajc_shift_window(d, r.start_time, r.end_time);
  t1 := to_char(r.start_time, 'FMHH12:MI AM'); t2 := to_char(r.end_time, 'FMHH12:MI AM');
  body := 'Weekly shift: ' || r.caregiver || ', ' || dn[r.weekday + 1] || ' ' || t1 || ' – ' || t2 || ' CT.'
      || case when r.effective_from is not null then E'\nStarts ' || to_char(r.effective_from, 'FMDay, FMMonth FMDD, YYYY') || '.' else '' end
      || case when r.effective_until is not null then E'\nThrough ' || to_char(r.effective_until - 1, 'FMDay, FMMonth FMDD, YYYY') || '.' else '' end
      || E'\nThe app clocks ' || r.caregiver || ' in automatically at ' || t1 || ' and out at ' || t2 || '.'
      || E'\nAt clock-out, ' || r.caregiver || '''s saved shift update goes to Jodi and the next caregiver.';
  insert into cal_updates(source_key, kind, caregiver, at, ends_at, recurrence, title, body)
  values ('shift:' || r.id, 'shift', r.caregiver, st, en, 'RRULE:FREQ=WEEKLY;BYDAY=' || dd[r.weekday + 1],
    'Shift: ' || r.caregiver || ' on for Aunt Jodi' || coalesce(' (' || nullif(btrim(r.label), '') || ')', ''),
    body)
  on conflict (source_key) do update set at = excluded.at, ends_at = excluded.ends_at, recurrence = excluded.recurrence,
    caregiver = excluded.caregiver, title = excluded.title, body = excluded.body, deleted = false, updated_at = clock_timestamp();
  return new;
end $$;

create or replace function public._ajc_schedule_preview(p_from timestamptz, p_to timestamptz)
returns table(at timestamptz, at_ct text, action text, caregiver text, label text, occ_date date, start_ct text, end_ct text, note text)
language sql stable security definer set search_path = public as $$
  with bounds as (
    select (p_from at time zone 'America/Chicago')::date - 1 as d0,
           (p_to at time zone 'America/Chicago')::date as d1
  ), occ as (
    select s.caregiver, s.label, d::date as occ_date, w.st, w.en
    from schedule s
    cross join bounds b
    cross join lateral generate_series(b.d0, b.d1, interval '1 day') d
    cross join lateral _ajc_shift_window(d::date, s.start_time, s.end_time) w
    where extract(dow from d)::int = s.weekday
      and _ajc_shift_in_effect(s.effective_from, s.effective_until, d::date)
  )
  select x.at, to_char(x.at at time zone 'America/Chicago', 'Dy Mon DD YYYY HH12:MI AM') as at_ct,
         x.action, x.caregiver, x.label, x.occ_date,
         to_char(x.st at time zone 'America/Chicago', 'Dy HH12:MI AM') as start_ct,
         to_char(x.en at time zone 'America/Chicago', 'Dy HH12:MI AM') as end_ct,
         case when x.action = 'clock_in' and exists (
                select 1 from clock c where c.caregiver = x.caregiver and c.out_at is null and c.legacy_open
              )
              then 'new scheduled clock row; existing legacy open record left untouched'
              else null end as note
  from (
    select st as at, 'clock_in'::text as action, caregiver, label, occ_date, st, en from occ
     where st >= p_from and st <= p_to
    union all
    select en as at, 'clock_out', caregiver, label, occ_date, st, en from occ
     where en >= p_from and en <= p_to
  ) x
  order by x.at, x.action, x.caregiver
$$;
revoke execute on function public._ajc_schedule_preview(timestamptz, timestamptz) from public, anon, authenticated;

-- Restore Sharon's original Mid Shift as continuously active (same id, same calendar event).
update public.schedule
   set effective_from = null, effective_until = null,
       label = 'Mid Shift', start_time = time '14:00', end_time = time '18:00', caregiver = 'Sharon'
 where id = '5ec020ac-b6fa-42ed-9722-d1ec4be03420';
