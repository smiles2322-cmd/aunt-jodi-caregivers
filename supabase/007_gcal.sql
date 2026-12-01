-- Google Calendar bridge for caregiver-typed updates.
-- Every saved shift note, shift update and medication dose lands in public.cal_updates (an outbox) with the
-- EXACT caregiver-typed text. A sync job (Grok Bot routine with the Supabase + Google Calendar connectors)
-- reads gcal_pending(), creates/updates/deletes the Google Calendar event, then calls gcal_mark_synced().
-- gcal_event_id + gcal_synced_at make the sync idempotent (no duplicates; edits update the same event).
create table if not exists public.cal_updates (
  id uuid primary key default gen_random_uuid(),
  source_key text not null unique,            -- notes:<caregiver>:<YYYY-MM-DD> | log:<shift_log.id> | med:<med_log.id>
  kind text not null check (kind in ('notes','update','med')),
  caregiver text,
  at timestamptz not null,                    -- when the update happened (event start)
  title text not null,
  body text not null,                         -- exact text the caregiver typed (or the dose record)
  next_due timestamptz,                       -- meds: when the next dose is due
  next_med text,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  gcal_event_id text,
  gcal_synced_at timestamptz
);
create index if not exists cal_updates_pending_idx on public.cal_updates (updated_at) where gcal_synced_at is null or gcal_synced_at < updated_at;
alter table public.cal_updates enable row level security;
alter table public.cal_updates force row level security;
revoke all on public.cal_updates from anon, authenticated, public;

create or replace function public._ajc_ct(t timestamptz) returns text language sql stable as $$
  select to_char(t at time zone 'America/Chicago', 'FMHH12:MI AM') $$;

-- Shift notes: one event per caregiver per Chicago day; the description is the full notes box, word for word.
create or replace function public._ajc_cal_notes() returns trigger language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'America/Chicago')::date; k text := 'notes:' || new.caregiver || ':' || d;
begin
  if btrim(coalesce(new.body, '')) = '' then
    update cal_updates set deleted = true, updated_at = now() where source_key = k and not deleted;
    return new;
  end if;
  insert into cal_updates(source_key, kind, caregiver, at, title, body)
    values (k, 'notes', new.caregiver, now(), 'Shift notes: ' || new.caregiver || ' for Aunt Jodi', new.body)
  on conflict (source_key) do update set body = excluded.body, deleted = false, updated_at = now()
    where cal_updates.body is distinct from excluded.body or cal_updates.deleted;
  return new;
end $$;
drop trigger if exists ajc_cal_notes on public.notes;
create trigger ajc_cal_notes after insert or update of body on public.notes for each row execute function public._ajc_cal_notes();

-- Shift updates (quick updates, "Save to my updates", one-tap dose lines): one event each, exact text.
create or replace function public._ajc_cal_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update cal_updates set deleted = true, updated_at = now() where source_key = 'log:' || old.id; return old;
  end if;
  insert into cal_updates(source_key, kind, caregiver, at, title, body)
    values ('log:' || new.id, 'update', new.caregiver, new.at, 'Update from ' || new.caregiver || ': ' || left(new.text, 60), new.text)
  on conflict (source_key) do nothing;
  return new;
end $$;
drop trigger if exists ajc_cal_log on public.shift_log;
create trigger ajc_cal_log after insert or delete on public.shift_log for each row execute function public._ajc_cal_log();

-- Medication doses: one event each, with the next due dose (Lorazepam +8 h; Hydrocodone → Morphine +4 h; Morphine → Hydrocodone +4 h).
create or replace function public._ajc_cal_med() returns trigger language plpgsql security definer set search_path = public as $$
declare lbl text; nm text; nd timestamptz; nl text;
begin
  if tg_op = 'DELETE' then
    update cal_updates set deleted = true, updated_at = now() where source_key = 'med:' || old.id; return old;
  end if;
  lbl := _ajc_med_label(new.med);
  nm := case new.med when 'lorazepam' then 'lorazepam' when 'hydrocodone' then 'morphine' else 'hydrocodone' end;
  nd := new.given_at + case when new.med = 'lorazepam' then interval '8 hours' else interval '4 hours' end;
  nl := _ajc_med_label(nm);
  insert into cal_updates(source_key, kind, caregiver, at, title, body, next_due, next_med)
    values ('med:' || new.id, 'med', new.caregiver, new.given_at,
      lbl || ' given by ' || coalesce(new.caregiver, 'caregiver') || ' · next ' || nl || ' ' || _ajc_ct(nd),
      lbl || ' given at ' || _ajc_ct(new.given_at) || ' by ' || coalesce(new.caregiver, 'caregiver')
        || case when new.source = 'note' then ' (from shift notes)' else '' end || '.'
        || case when btrim(new.note) <> '' then E'\nNote: ' || new.note else '' end
        || E'\nNext: ' || nl || ' due at ' || _ajc_ct(nd) || ' (' || to_char(nd at time zone 'America/Chicago', 'Dy Mon FMDD') || ').',
      nd, nm)
  on conflict (source_key) do nothing;
  return new;
end $$;
drop trigger if exists ajc_cal_med on public.med_log;
create trigger ajc_cal_med after insert or delete on public.med_log for each row execute function public._ajc_cal_med();

-- ---- Sync helpers for the routine (NOT granted to anon; run via the Supabase connector) ----
create or replace function public.gcal_pending(p_limit int default 25) returns table (
  id uuid, action text, gcal_event_id text, kind text, caregiver text, title text, description text,
  start_time text, end_time text) language sql stable security definer set search_path = public set timezone = 'America/Chicago' as $$
  select u.id,
    case when u.deleted then 'delete' when u.gcal_event_id is null then 'create' else 'update' end,
    u.gcal_event_id, u.kind, u.caregiver, u.title,
    u.body || E'\n\n— ' || coalesce(u.caregiver, 'Caregiver') || ', ' || to_char(u.at at time zone 'America/Chicago', 'Dy Mon FMDD, FMHH12:MI AM') || ' CT'
      || E'\nApp: https://aunt-jodi-caregivers.vercel.app',
    to_char(u.at, 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM'),
    to_char(u.at + interval '5 minutes', 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM')
  from cal_updates u
  where (u.gcal_synced_at is null or u.gcal_synced_at < u.updated_at)
    and not (u.deleted and u.gcal_event_id is null)
  order by u.updated_at limit greatest(1, least(p_limit, 100)) $$;

create or replace function public.gcal_mark_synced(p_id uuid, p_event_id text) returns void
language sql security definer set search_path = public as $$
  update cal_updates set gcal_event_id = coalesce(p_event_id, gcal_event_id), gcal_synced_at = now() where id = p_id $$;
-- deleted rows never created on Calendar need no sync
create or replace function public.gcal_mark_deleted(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update cal_updates set gcal_event_id = null, gcal_synced_at = now() where id = p_id and deleted $$;
revoke execute on function public.gcal_pending(int), public.gcal_mark_synced(uuid, text), public.gcal_mark_deleted(uuid),
  public._ajc_cal_notes(), public._ajc_cal_log(), public._ajc_cal_med(), public._ajc_ct(timestamptz) from public, anon, authenticated;

-- ---- Private calendar feed (Google Calendar "From URL" / iPhone "Subscribed calendar") ----
create table if not exists public.cal_feed (id int primary key default 1 check (id = 1), token text not null, created_at timestamptz not null default now());
alter table public.cal_feed enable row level security;
alter table public.cal_feed force row level security;
revoke all on public.cal_feed from anon, authenticated, public;

-- Jodi (admin) reads or rotates the secret feed token.
create or replace function public.ajc_cal_feed_token(p_token text, p_rotate boolean default false) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token); t text;
begin
  if c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  if p_rotate then delete from cal_feed; end if;
  select token into t from cal_feed where id = 1;
  if t is null then
    t := encode(gen_random_bytes(24), 'hex');
    insert into cal_feed(id, token) values (1, t);
  end if;
  return jsonb_build_object('token', t);
end $$;

-- Feed contents for a valid secret token: the last 30 days of updates (exact text) + upcoming med due times.
create or replace function public.ajc_cal_feed(p_feed text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t text;
begin
  select token into t from cal_feed where id = 1;
  if t is null or p_feed is null or length(p_feed) <> 48 or p_feed <> t then perform _ajc_err('unauthorized'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'kind', u.kind, 'caregiver', u.caregiver, 'at', u.at,
      'title', u.title, 'body', u.body, 'next_due', u.next_due, 'next_med', u.next_med, 'updated_at', u.updated_at) order by u.at)
    from cal_updates u where not u.deleted and u.at > now() - interval '30 days'), '[]'::jsonb);
end $$;
revoke execute on function public.ajc_cal_feed_token(text, boolean), public.ajc_cal_feed(text) from public, authenticated;
grant execute on function public.ajc_cal_feed_token(text, boolean), public.ajc_cal_feed(text) to anon;
