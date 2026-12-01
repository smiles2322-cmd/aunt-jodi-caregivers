-- 010 (t63u): zero-tap in-app handoff. The moment a caregiver is clocked out (automatically at the scheduled
-- end minute by the every-minute pg_cron sync / any app refresh, or by tapping Clock out), their saved shift
-- update is copied into public.handoffs for Jodi (admin) and the incoming caregiver only.
create table if not exists public.handoffs (
  id uuid primary key default gen_random_uuid(),
  clock_id uuid unique references public.clock(id) on delete cascade,
  from_caregiver text not null references public.caregivers(name) on delete cascade,
  to_caregiver text references public.caregivers(name) on delete set null,
  at timestamptz not null,                -- clock-out time
  auto boolean not null default false,    -- true = clocked out automatically at the scheduled end
  notes text not null,                    -- the departing caregiver's saved shift update, word for word
  quick text,                             -- quick updates logged during the shift
  created_at timestamptz not null default now()
);
create index if not exists handoffs_to_idx on public.handoffs(to_caregiver, at desc);
alter table public.handoffs enable row level security;
alter table public.handoffs force row level security;
revoke all on public.handoffs from anon, authenticated, public;

-- Who takes over: the caregiver whose scheduled shift starts at this minute (±5 min), else whoever else is
-- clocked in right now. (If nobody yet, the next caregiver to clock in within 60 minutes gets it.)
create or replace function public._ajc_handoff_to(p_out timestamptz, p_from text) returns text
language plpgsql stable security definer set search_path = public as $$
declare w text;
begin
  select n.caregiver into w from _ajc_next_shift(p_out - interval '3 minutes', p_from) n where n.st <= p_out + interval '5 minutes';
  if w is null then
    select c.caregiver into w from clock c where c.out_at is null and c.caregiver <> p_from order by c.in_at desc limit 1;
  end if;
  return w;
end $$;
revoke execute on function public._ajc_handoff_to(timestamptz, text) from public, anon, authenticated;

-- Clock-out → in-app handoff (instant) + Google Calendar handoff event (via the 5-minute routine).
create or replace function public._ajc_cal_handoff() returns trigger language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare nb text; lg text; nx record; nxt text; who_next text; is_auto boolean;
begin
  if not (old.out_at is null and new.out_at is not null) then return new; end if;
  is_auto := coalesce(new.out_pos, '') = 'Scheduled shift end';
  select body into nb from notes where caregiver = new.caregiver;
  select string_agg(_ajc_ct(l.at) || ' · ' || l.text, E'\n' order by l.at) into lg
    from shift_log l where l.caregiver = new.caregiver and l.at >= new.in_at and l.at <= new.out_at + interval '1 minute';
  who_next := _ajc_handoff_to(new.out_at, new.caregiver);
  insert into handoffs(clock_id, from_caregiver, to_caregiver, at, auto, notes, quick)
    values (new.id, new.caregiver, who_next, new.out_at, is_auto, coalesce(nb, ''), lg)
    on conflict (clock_id) do nothing;
  select * into nx from _ajc_next_shift(new.out_at, new.caregiver);
  nxt := case when who_next is not null then who_next || ' is taking over and already has this update in the app.'
              when nx.caregiver is not null then nx.caregiver || ' is up next at ' || _ajc_ct(nx.st) || ' ' || to_char(nx.st at time zone 'America/Chicago', 'Dy Mon FMDD') || '.'
              else 'No one is on the work schedule after this shift yet.' end;
  insert into cal_updates(source_key, kind, caregiver, at, title, body)
  values ('handoff:' || new.id, 'handoff', new.caregiver, new.out_at,
    'Shift handoff: ' || new.caregiver || ' off' || coalesce(', ' || coalesce(who_next, nx.caregiver) || ' next', '') || ' for Aunt Jodi',
    new.caregiver || '''s shift ended at ' || _ajc_ct(new.out_at) || ' ' || to_char(new.out_at at time zone 'America/Chicago', 'TZ')
      || case when is_auto then ' (clocked out automatically at the scheduled end).' else ' (clocked out in the app).' end
      || ' ' || nxt
      || E'\n\nShift update from ' || new.caregiver || E':\n' || coalesce(nullif(btrim(nb), ''), '(no shift notes saved)')
      || coalesce(E'\n\nQuick updates this shift:\n' || lg, ''))
  on conflict (source_key) do nothing;
  return new;
end $$;

-- Nobody was on yet at clock-out: the next caregiver to clock in within 60 minutes receives the handoff.
create or replace function public._ajc_handoff_claim() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update handoffs set to_caregiver = new.caregiver
   where to_caregiver is null and from_caregiver <> new.caregiver
     and at >= new.in_at - interval '60 minutes' and at <= new.in_at + interval '1 minute';
  return new;
end $$;
drop trigger if exists ajc_handoff_claim on public.clock;
create trigger ajc_handoff_claim after insert on public.clock for each row execute function public._ajc_handoff_claim();

-- Read: Jodi sees every handoff; a caregiver sees only handoffs given TO them (plus a receipt of their own sent ones).
create or replace function public.ajc_handoffs(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  return jsonb_build_object(
    'received', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'from', h.from_caregiver, 'to', h.to_caregiver, 'at', h.at,
        'auto', h.auto, 'notes', h.notes, 'quick', h.quick) order by h.at desc)
      from handoffs h
      where (case when c.role = 'admin' then h.at > now() - interval '3 days'
                  else h.to_caregiver = c.name and h.at > now() - interval '24 hours' end)), '[]'::jsonb),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('to', h.to_caregiver, 'at', h.at, 'auto', h.auto) order by h.at desc)
      from handoffs h where h.from_caregiver = c.name and h.at > now() - interval '24 hours'), '[]'::jsonb));
end $$;
revoke execute on function public.ajc_handoffs(text) from public, authenticated;
grant execute on function public.ajc_handoffs(text) to anon;
