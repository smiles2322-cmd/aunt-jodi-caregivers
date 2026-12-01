-- Medication log + due times. PIN-session only (RPC-only, RLS forced, no table grants).
-- Lorazepam every 8 hours. Morphine and Hydrocodone alternate every 4 hours:
-- after Hydrocodone, Morphine is next; after Morphine, Hydrocodone is next.
-- The caregiver's documented shift notes / updates are the source of truth: saved text that names a med is parsed by
-- the API (api/_medparse.js) and logged here with source 'note' and NO note text, so private notes never leak.
create table if not exists public.med_log (
  id uuid primary key default gen_random_uuid(),
  med text not null check (med in ('lorazepam','morphine','hydrocodone')),
  given_at timestamptz not null default now(),
  caregiver text references public.caregivers(name) on delete set null,
  note text not null default '' check (char_length(note) <= 300),
  source text not null default 'button' check (source in ('button','note')),
  created_at timestamptz not null default now()
);
create index if not exists med_log_med_idx on public.med_log(med, given_at desc);
alter table public.med_log enable row level security;
alter table public.med_log force row level security;
revoke all on public.med_log from anon, authenticated, public;

create or replace function public._ajc_med_label(m text) returns text language sql immutable as $$
  select case m when 'lorazepam' then 'Lorazepam' when 'morphine' then 'Morphine' when 'hydrocodone' then 'Hydrocodone' end $$;

create or replace function public.ajc_meds(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token); lz public.med_log; rot public.med_log;
begin
  select * into lz from med_log where med = 'lorazepam' order by given_at desc limit 1;
  select * into rot from med_log where med in ('morphine','hydrocodone') order by given_at desc limit 1;
  return jsonb_build_object(
    'now', now(),
    'lorazepam', jsonb_build_object('every_h', 8,
       'last', case when lz.id is null then null else jsonb_build_object('at', lz.given_at, 'by', lz.caregiver, 'note', lz.note) end,
       'next_med', 'lorazepam', 'due', lz.given_at + interval '8 hours'),
    'rotation', jsonb_build_object('every_h', 4,
       'last', case when rot.id is null then null else jsonb_build_object('med', rot.med, 'at', rot.given_at, 'by', rot.caregiver, 'note', rot.note) end,
       'next_med', case rot.med when 'hydrocodone' then 'morphine' when 'morphine' then 'hydrocodone' else null end,
       'due', rot.given_at + interval '4 hours'),
    'log', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'med', l.med, 'at', l.given_at, 'by', l.caregiver, 'note', l.note,
              'source', l.source, 'mine', l.caregiver = c.name) order by l.given_at desc)
            from (select * from med_log order by given_at desc limit 30) l), '[]'::jsonb));
end $$;

-- Log a dose, credited to the signed-in caregiver (never to anyone else). Also writes a timestamped line to
-- that caregiver's own shift log so the notes and the med schedule stay in sync.
create or replace function public.ajc_med_give(p_token text, p_med text, p_note text default '', p_at timestamptz default null, p_source text default 'button', p_target text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token); at_ timestamptz := coalesce(p_at, now()); mid uuid; line text;
begin
  perform _ajc_self(c, p_target);
  if p_med not in ('lorazepam','morphine','hydrocodone') or char_length(coalesce(p_note,'')) > 300
     or at_ > now() + interval '5 minutes' or at_ < now() - interval '12 hours' then perform _ajc_err('bad_input'); end if;
  if exists (select 1 from med_log where med = p_med and abs(extract(epoch from (given_at - at_))) < 120) then perform _ajc_err('duplicate'); end if;
  insert into med_log(med, given_at, caregiver, note, source) values (p_med, at_, c.name, btrim(coalesce(p_note,'')), case when p_source = 'note' then 'note' else 'button' end)
    returning id into mid;
  line := 'Gave ' || _ajc_med_label(p_med) || ' at ' || to_char(at_ at time zone 'America/Chicago', 'FMHH12:MI AM') || '.'
    || case when btrim(coalesce(p_note,'')) <> '' then ' ' || btrim(p_note) else '' end;
  -- one-tap button doses are written into the caregiver's own updates; note doses are already documented there
  if p_source <> 'note' then insert into shift_log(caregiver, at, text) values (c.name, at_, left(line, 500)); end if;
  return jsonb_build_object('ok', true, 'id', mid);
end $$;

-- Undo a mistaken entry: the caregiver who logged it (within 30 minutes) or Jodi (admin) any time.
create or replace function public.ajc_med_delete(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token); r public.med_log;
begin
  select * into r from med_log where id = p_id;
  if r.id is null then perform _ajc_err('not_found'); end if;
  if c.role <> 'admin' and (r.caregiver is distinct from c.name or r.created_at < now() - interval '30 minutes') then perform _ajc_err('forbidden'); end if;
  delete from med_log where id = p_id;
  delete from shift_log where caregiver = r.caregiver and at = r.given_at and text like 'Gave ' || _ajc_med_label(r.med) || ' at %';
  return jsonb_build_object('ok', true);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('ajc_meds','ajc_med_give','ajc_med_delete','_ajc_med_label') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'ajc_%' then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
