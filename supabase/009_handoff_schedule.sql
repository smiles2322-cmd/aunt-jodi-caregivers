-- 009 (t62u): Google Calendar gets the shift update only at clock-out (handoff), plus the weekly shift schedule
-- and medicine doses. Saving notes / quick updates mid-shift no longer creates calendar events.
alter table public.cal_updates drop constraint if exists cal_updates_kind_check;
alter table public.cal_updates add constraint cal_updates_kind_check check (kind in ('notes','update','med','handoff','shift'));
alter table public.cal_updates add column if not exists ends_at timestamptz;     -- shift events: end of first occurrence
alter table public.cal_updates add column if not exists recurrence text;         -- shift events: RRULE (weekly)

-- Mid-shift saves stay private in the app (existing synced rows are left as they are).
drop trigger if exists ajc_cal_notes on public.notes;
drop trigger if exists ajc_cal_log on public.shift_log;

-- Next scheduled shift (America/Chicago) starting at/after p_after, not for p_not.
create or replace function public._ajc_next_shift(p_after timestamptz, p_not text)
returns table (caregiver text, label text, st timestamptz) language sql stable security definer set search_path = public as $$
  select s.caregiver, s.label, (d.d + s.start_time) at time zone 'America/Chicago' as st
  from schedule s
  cross join lateral (select ((p_after at time zone 'America/Chicago')::date + i) as d from generate_series(-1, 8) i) d
  where extract(dow from d.d)::int = s.weekday and s.caregiver is distinct from p_not
    and (d.d + s.start_time) at time zone 'America/Chicago' >= p_after - interval '2 minutes'
  order by 3 limit 1 $$;
revoke execute on function public._ajc_next_shift(timestamptz, text) from public, anon, authenticated;

-- Clock-out (manual or automatic at the scheduled end) → one handoff event with the caregiver's saved shift update.
create or replace function public._ajc_cal_handoff() returns trigger language plpgsql security definer set search_path = public as $$
declare nb text; lg text; onn text; nx record; nxt text; who_next text;
begin
  if not (old.out_at is null and new.out_at is not null) then return new; end if;
  select body into nb from notes where caregiver = new.caregiver;
  select string_agg(_ajc_ct(l.at) || ' · ' || l.text, E'\n' order by l.at) into lg
    from shift_log l where l.caregiver = new.caregiver and l.at >= new.in_at and l.at <= new.out_at + interval '1 minute';
  select c.caregiver into onn from clock c where c.out_at is null and c.caregiver <> new.caregiver order by c.in_at desc limit 1;
  select * into nx from _ajc_next_shift(new.out_at, new.caregiver);
  who_next := coalesce(onn, nx.caregiver);
  nxt := case when onn is not null then onn || ' is on shift now.'
              when nx.caregiver is not null then nx.caregiver || ' is up next at ' || _ajc_ct(nx.st) || ' ' || to_char(nx.st at time zone 'America/Chicago', 'Dy Mon FMDD') || '.'
              else 'No one is on the work schedule after this shift yet.' end;
  insert into cal_updates(source_key, kind, caregiver, at, title, body)
  values ('handoff:' || new.id, 'handoff', new.caregiver, new.out_at,
    'Shift handoff: ' || new.caregiver || ' off' || coalesce(', ' || who_next || ' next', '') || ' for Aunt Jodi',
    new.caregiver || '''s shift ended at ' || _ajc_ct(new.out_at) || ' CT'
      || case when new.out_pos = 'Scheduled shift end' then ' (clocked out automatically at the scheduled end).' else ' (clocked out in the app).' end
      || ' ' || nxt
      || E'\n\nShift update from ' || new.caregiver || E':\n' || coalesce(nullif(btrim(nb), ''), '(no shift notes saved)')
      || coalesce(E'\n\nQuick updates this shift:\n' || lg, ''))
  on conflict (source_key) do nothing;
  return new;
end $$;
drop trigger if exists ajc_cal_handoff on public.clock;
create trigger ajc_cal_handoff after update of out_at on public.clock for each row execute function public._ajc_cal_handoff();

-- Weekly schedule → one weekly recurring Google Calendar event per shift (edits update it, removal deletes it).
create or replace function public._ajc_cal_shift() returns trigger language plpgsql security definer set search_path = public as $$
declare r public.schedule; d date; st timestamptz; en timestamptz;
  dd text[] := array['SU','MO','TU','WE','TH','FR','SA'];
  dn text[] := array['Sundays','Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays'];
  t1 text; t2 text;
begin
  if tg_op = 'DELETE' then
    update cal_updates set deleted = true, updated_at = clock_timestamp() where source_key = 'shift:' || old.id; return old;
  end if;
  r := new;
  d := (now() at time zone 'America/Chicago')::date;
  d := d + ((r.weekday - extract(dow from d)::int + 7) % 7);
  st := (d + r.start_time) at time zone 'America/Chicago';
  en := ((d + r.end_time) + case when r.end_time > r.start_time then interval '0' else interval '1 day' end) at time zone 'America/Chicago';
  t1 := to_char(r.start_time, 'FMHH12:MI AM'); t2 := to_char(r.end_time, 'FMHH12:MI AM');
  insert into cal_updates(source_key, kind, caregiver, at, ends_at, recurrence, title, body)
  values ('shift:' || r.id, 'shift', r.caregiver, st, en, 'RRULE:FREQ=WEEKLY;BYDAY=' || dd[r.weekday + 1],
    'Shift: ' || r.caregiver || ' on for Aunt Jodi' || coalesce(' (' || nullif(btrim(r.label), '') || ')', ''),
    'Weekly shift: ' || r.caregiver || ', ' || dn[r.weekday + 1] || ' ' || t1 || ' – ' || t2 || ' CT.'
      || E'\nThe app clocks ' || r.caregiver || ' in automatically at ' || t1 || ' and out at ' || t2 || '.'
      || E'\nAt clock-out, ' || r.caregiver || '''s saved shift update goes to Jodi and the next caregiver.')
  on conflict (source_key) do update set at = excluded.at, ends_at = excluded.ends_at, recurrence = excluded.recurrence,
    caregiver = excluded.caregiver, title = excluded.title, body = excluded.body, deleted = false, updated_at = clock_timestamp();
  return new;
end $$;
drop trigger if exists ajc_cal_shift on public.schedule;
create trigger ajc_cal_shift after insert or update or delete on public.schedule for each row execute function public._ajc_cal_shift();
-- Backfill any shifts that already exist.
update public.schedule set label = label;

-- Routine helper: adds recurrence (weekly shifts) and real end times; footers fit each kind.
drop function if exists public.gcal_pending(int);
create or replace function public.gcal_pending(p_limit int default 25) returns table (
  id uuid, action text, gcal_event_id text, kind text, caregiver text, title text, description text,
  start_time text, end_time text, recurrence text) language sql stable security definer set search_path = public set timezone = 'America/Chicago' as $$
  select u.id,
    case when u.deleted then 'delete' when u.gcal_event_id is null then 'create' else 'update' end,
    u.gcal_event_id, u.kind, u.caregiver, u.title,
    u.body || case when u.kind = 'shift' then '' else E'\n\n— ' || coalesce(u.caregiver, 'Caregiver') || ', ' || to_char(u.at at time zone 'America/Chicago', 'Dy Mon FMDD, FMHH12:MI AM') || ' CT' end
      || E'\nApp: https://aunt-jodi-caregivers.vercel.app',
    to_char(u.at, 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM'),
    to_char(coalesce(u.ends_at, u.at + interval '5 minutes'), 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM'),
    u.recurrence
  from cal_updates u
  where (u.gcal_synced_at is null or u.gcal_synced_at < u.updated_at)
    and not (u.deleted and u.gcal_event_id is null)
  order by u.updated_at limit greatest(1, least(p_limit, 100)) $$;
revoke execute on function public.gcal_pending(int) from public, anon, authenticated;

-- Private feed: include end time + recurrence.
create or replace function public.ajc_cal_feed(p_feed text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t text;
begin
  select token into t from cal_feed where id = 1;
  if t is null or p_feed is null or length(p_feed) <> 48 or p_feed <> t then perform _ajc_err('unauthorized'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'kind', u.kind, 'caregiver', u.caregiver, 'at', u.at, 'ends_at', u.ends_at,
      'recurrence', u.recurrence, 'title', u.title, 'body', u.body, 'next_due', u.next_due, 'next_med', u.next_med, 'updated_at', u.updated_at) order by u.at)
    from cal_updates u where not u.deleted and (u.at > now() - interval '30 days' or u.kind = 'shift')), '[]'::jsonb);
end $$;
