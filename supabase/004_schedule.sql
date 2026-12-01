-- Work schedule: weekly recurring shifts. Readable by unlocked caregivers (names only), editable by the admin.
-- Times are America/Chicago local times. weekday: 0 = Sunday ... 6 = Saturday.
create table if not exists public.schedule (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  label text not null default '' check (char_length(label) <= 40),
  caregiver text not null references public.caregivers(name) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists schedule_day_idx on public.schedule(weekday, start_time);
alter table public.schedule enable row level security;
alter table public.schedule force row level security;
revoke all on public.schedule from anon, authenticated, public;

create or replace function public.ajc_schedule(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'weekday', s.weekday, 'start', to_char(s.start_time, 'HH24:MI'),
      'end', to_char(s.end_time, 'HH24:MI'), 'label', s.label, 'caregiver', s.caregiver) order by s.weekday, s.start_time, s.caregiver)
    from schedule s), '[]'::jsonb);
end $$;

create or replace function public.ajc_schedule_add(p_token text, p_weekday int, p_start text, p_end text, p_label text, p_caregiver text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token); sid uuid; st time; en time;
begin
  if c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  if p_weekday is null or p_weekday < 0 or p_weekday > 6 or char_length(coalesce(p_label,'')) > 40
     or coalesce(p_start,'') !~ '^\d{2}:\d{2}$' or coalesce(p_end,'') !~ '^\d{2}:\d{2}$' then perform _ajc_err('bad_input'); end if;
  begin st := p_start::time; en := p_end::time; exception when others then perform _ajc_err('bad_input'); end;
  if st = en then perform _ajc_err('bad_input'); end if;
  if not exists (select 1 from caregivers where name = p_caregiver) then perform _ajc_err('not_found'); end if;
  insert into schedule(weekday, start_time, end_time, label, caregiver) values (p_weekday, st, en, btrim(coalesce(p_label,'')), p_caregiver) returning id into sid;
  return jsonb_build_object('ok', true, 'id', sid);
end $$;

create or replace function public.ajc_schedule_delete(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  if c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  delete from schedule where id = p_id;
  if not found then perform _ajc_err('not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Who is next in line after the signed-in caregiver: the earliest scheduled shift (this week or next) for someone
-- else that hasn't finished yet. Returns that caregiver's phone only to this unlocked session (for the clock-out text).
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
    cross join lateral (select d from generate_series(0, 7) d) days
    cross join lateral (select (now_l::date + days.d) + s.start_time as st) occ
    where s.caregiver <> c.name
      and extract(dow from (now_l::date + days.d)) = s.weekday
      and (occ.st + case when s.end_time > s.start_time then s.end_time - s.start_time else (s.end_time - s.start_time) + interval '24 hours' end) > now_l
    order by occ.st, s.caregiver
    limit 1;
  if not found then return null; end if;
  return jsonb_build_object('name', r.caregiver, 'label', r.label, 'weekday', r.weekday,
    'start', to_char(r.start_time, 'HH24:MI'), 'end', to_char(r.end_time, 'HH24:MI'),
    'at', to_char(r.st, 'YYYY-MM-DD"T"HH24:MI'), 'phone', nullif(r.phone, ''));
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('ajc_schedule','ajc_schedule_add','ajc_schedule_delete','ajc_next_up') loop
    execute format('revoke execute on function %s from public, authenticated', f.sig);
    execute format('grant execute on function %s to anon', f.sig);
  end loop;
end $$;
