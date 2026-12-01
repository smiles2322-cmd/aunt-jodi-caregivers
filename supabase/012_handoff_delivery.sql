-- 012 (t65u HARD RULE): at the exact scheduled clock-out minute (America/Chicago) the outgoing caregiver's saved
-- update goes to Jodi AND the incoming on-duty caregiver automatically, over every path at once:
--   A in-app handoff card (handoffs table, 010) · B Web Push (push_subscriptions + /api/cron/dispatch-handoffs via pg_net)
--   C email + carrier email-to-SMS (handoff_deliveries queue, sent by the Google routine) · D Google Calendar (cal_updates
--   + attendee_emails) · E pre-filled group text in the app.  Nobody has to tap or open anything.
create extension if not exists pg_net;

-- Contact details for automatic delivery (admin-only; never in the client bundle or to unauthenticated requests).
alter table public.caregivers add column if not exists email text;
alter table public.caregivers add column if not exists sms_carrier text not null default 'none';
alter table public.caregivers add column if not exists is_test boolean not null default false;
alter table public.caregivers drop constraint if exists caregivers_sms_carrier_check;
alter table public.caregivers add constraint caregivers_sms_carrier_check check (sms_carrier in
  ('verizon','tmobile','uscellular','boost','cricket','metro','mint','googlefi','att_unsupported','none'));
alter table public.caregivers drop constraint if exists caregivers_email_check;
alter table public.caregivers add constraint caregivers_email_check check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- 10-digit US number @ carrier gateway. MMS gateways where they exist so the FULL update fits (SMS ones cut at ~160 chars).
create or replace function public._ajc_sms_gateway(p_phone text, p_carrier text) returns text
language sql immutable set search_path = public as $$
  select case when d is null then null else d || '@' || dom end
  from (select right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10) as d0) x,
  lateral (select case when length(x.d0) = 10 then x.d0 end as d) y,
  lateral (select case p_carrier
      when 'verizon' then 'vzwpix.com' when 'tmobile' then 'tmomail.net' when 'mint' then 'tmomail.net'
      when 'uscellular' then 'mms.uscc.net' when 'boost' then 'myboostmobile.com' when 'cricket' then 'mms.cricketwireless.net'
      when 'metro' then 'mymetropcs.com' when 'googlefi' then 'msg.fi.google.com' else null end as dom) z
  where dom is not null $$;
revoke execute on function public._ajc_sms_gateway(text, text) from public, anon, authenticated;

alter table public.handoffs add column if not exists dispatched_at timestamptz;
alter table public.handoffs add column if not exists dispatch_kicks int not null default 0;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  caregiver_id text not null references public.caregivers(name) on delete cascade on update cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  last_ok_at timestamptz, last_error text);
alter table public.push_subscriptions enable row level security; alter table public.push_subscriptions force row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;

create table if not exists public.handoff_deliveries (
  id uuid primary key default gen_random_uuid(),
  shift_handoff_id uuid not null references public.handoffs(id) on delete cascade,
  recipient_role text not null check (recipient_role in ('jodi','incoming')),
  recipient_caregiver_id text,            -- caregivers.name (the table's key)
  recipient_name text not null,
  recipient_phone text, recipient_email text, sms_gateway_email text,
  subject text not null, body text not null,
  status text not null default 'pending' check (status in ('pending','sent','skipped','failed')),
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  push_status text check (push_status in ('sending','sent','no_device','failed','skipped')),
  push_claimed_at timestamptz, push_at timestamptz, push_detail text,
  unique (shift_handoff_id, recipient_role));
alter table public.handoff_deliveries enable row level security; alter table public.handoff_deliveries force row level security;
revoke all on public.handoff_deliveries from public, anon, authenticated;

-- Wake /api/cron/dispatch-handoffs right now (pg_net sends it the moment the transaction commits).
create or replace function public._ajc_dispatch_kick(p_handoff uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare sec text;
begin
  select decrypted_secret into sec from vault.decrypted_secrets where name = 'ajc_dispatch_secret';
  if sec is null then return; end if;
  perform net.http_post(url := 'https://aunt-jodi-caregivers.vercel.app/api/cron/dispatch-handoffs',
    body := jsonb_build_object('handoff_id', p_handoff),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-dispatch-secret', sec),
    timeout_milliseconds := 20000);
  update handoffs set dispatch_kicks = dispatch_kicks + 1 where id = p_handoff;
exception when others then raise warning 'ajc dispatch kick failed: %', sqlerrm;  -- a handoff must never fail because of delivery
end $$;
revoke execute on function public._ajc_dispatch_kick(uuid) from public, anon, authenticated;

-- Queue one delivery for Jodi and one for the incoming caregiver, with the exact full saved update.
create or replace function public._ajc_handoff_enqueue() returns trigger
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare j public.caregivers; r public.caregivers; tst boolean; subj text; txt text; who text;
begin
  if tg_op = 'UPDATE' and new.to_caregiver is not distinct from old.to_caregiver then return new; end if;
  tst := exists (select 1 from caregivers where name in (new.from_caregiver, new.to_caregiver) and is_test);
  who := coalesce(new.to_caregiver, 'the next caregiver');
  subj := 'Aunt Jodi shift handoff: ' || new.from_caregiver || ' → ' || who || ' (' || _ajc_ct(new.at) || ' ' || to_char(new.at, 'TZ') || ')';
  txt := new.from_caregiver || '''s shift ended at ' || _ajc_ct(new.at) || ' ' || to_char(new.at, 'TZ') || ' ' || to_char(new.at, 'Dy Mon FMDD')
      || case when new.auto then ' (scheduled clock-out)' else '' end || '. ' || coalesce(new.to_caregiver || ' is on duty now.', '')
      || E'\n\nShift update from ' || new.from_caregiver || E':\n' || coalesce(nullif(btrim(new.notes), ''), '(no shift notes saved)')
      || coalesce(E'\n\nQuick updates:\n' || new.quick, '')
      || E'\n\nAunt Jodi''s Caregivers: https://aunt-jodi-caregivers.vercel.app';
  select * into j from caregivers where role = 'admin' order by sort limit 1;
  if j.name is not null and tg_op = 'INSERT' then
    insert into handoff_deliveries(shift_handoff_id, recipient_role, recipient_caregiver_id, recipient_name, recipient_phone,
      recipient_email, sms_gateway_email, subject, body, status, error, push_status, push_detail)
    values (new.id, 'jodi', j.name, j.name, nullif(j.phone, ''), j.email, _ajc_sms_gateway(j.phone, j.sms_carrier), subj, txt,
      case when tst then 'skipped' when new.from_caregiver = j.name then 'skipped' else 'pending' end,
      case when tst then 'synthetic test handoff: Jodi not contacted' when new.from_caregiver = j.name then 'Jodi wrote this update' end,
      case when tst or new.from_caregiver = j.name then 'skipped' end,
      case when tst then 'synthetic test handoff: Jodi not contacted' end)
    on conflict (shift_handoff_id, recipient_role) do nothing;
  end if;
  if new.to_caregiver is not null and new.to_caregiver is distinct from j.name then
    select * into r from caregivers where name = new.to_caregiver;
    insert into handoff_deliveries(shift_handoff_id, recipient_role, recipient_caregiver_id, recipient_name, recipient_phone,
      recipient_email, sms_gateway_email, subject, body)
    values (new.id, 'incoming', r.name, coalesce(r.name, new.to_caregiver), nullif(r.phone, ''), r.email,
      _ajc_sms_gateway(r.phone, r.sms_carrier), subj, txt)
    on conflict (shift_handoff_id, recipient_role) do update set recipient_caregiver_id = excluded.recipient_caregiver_id,
      recipient_name = excluded.recipient_name, recipient_phone = excluded.recipient_phone, recipient_email = excluded.recipient_email,
      sms_gateway_email = excluded.sms_gateway_email, subject = excluded.subject, body = excluded.body
      where handoff_deliveries.status = 'pending';
  end if;
  -- Jodi's queued text names who took over once we know.
  update handoff_deliveries set subject = subj, body = txt where shift_handoff_id = new.id and recipient_role = 'jodi' and status = 'pending';
  perform _ajc_dispatch_kick(new.id);
  return new;
end $$;
revoke execute on function public._ajc_handoff_enqueue() from public, anon, authenticated;
drop trigger if exists ajc_handoff_enqueue on public.handoffs;
create trigger ajc_handoff_enqueue after insert or update of to_caregiver on public.handoffs
  for each row execute function public._ajc_handoff_enqueue();

-- ---- Web Push dispatch (called by Vercel with the shared secret; anon can call but gets nothing without it) ----
create or replace function public._ajc_dispatch_ok(p_secret text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(length(p_secret) >= 32 and p_secret = (select decrypted_secret from vault.decrypted_secrets where name = 'ajc_dispatch_secret'), false) $$;
revoke execute on function public._ajc_dispatch_ok(text) from public, anon, authenticated;

create or replace function public.ajc_dispatch_claim(p_secret text, p_with_email boolean default false) returns jsonb
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare out jsonb;
begin
  if not _ajc_dispatch_ok(p_secret) then perform _ajc_err('forbidden'); end if;
  with c as (
    update handoff_deliveries d set push_status = 'sending', push_claimed_at = clock_timestamp()
     where d.created_at > now() - interval '24 hours'
       and (d.push_status is null or (d.push_status = 'sending' and d.push_claimed_at < clock_timestamp() - interval '2 minutes'))
    returning d.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'role', c.recipient_role, 'name', c.recipient_name,
      'title', 'Shift handoff from ' || h.from_caregiver,
      'body', h.from_caregiver || ' clocked out ' || _ajc_ct(h.at) || ' ' || to_char(h.at, 'TZ') || coalesce(' · ' || h.to_caregiver || ' on duty', '') || E'\n'
              || left(coalesce(nullif(btrim(h.notes), ''), '(no shift notes saved)'), 600),
      'tag', 'handoff-' || h.id, 'url', '/#home',
      'subs', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                        from push_subscriptions s where s.caregiver_id = c.recipient_caregiver_id), '[]'::jsonb))), '[]'::jsonb)
    into out from c join handoffs h on h.id = c.shift_handoff_id;
  if p_with_email then
    out := jsonb_build_object('push', out, 'email', coalesce((select jsonb_agg(jsonb_build_object('id', d.id,
        'to', array_remove(array[coalesce(d.recipient_email, cg.email), coalesce(d.sms_gateway_email, _ajc_sms_gateway(cg.phone, cg.sms_carrier))], null),
        'subject', d.subject, 'body', d.body))
      from handoff_deliveries d left join caregivers cg on cg.name = d.recipient_caregiver_id
      where d.status = 'pending' and d.created_at > now() - interval '24 hours'
        and coalesce(d.recipient_email, cg.email, d.sms_gateway_email, _ajc_sms_gateway(cg.phone, cg.sms_carrier)) is not null), '[]'::jsonb));
  else out := jsonb_build_object('push', out, 'email', '[]'::jsonb);
  end if;
  return out;
end $$;
grant execute on function public.ajc_dispatch_claim(text, boolean) to anon;

-- p_results: [{id, push: 'sent'|'no_device'|'failed', detail, gone: [sub ids], ok: [sub ids]}], p_email: [{id, ok, error}]
create or replace function public.ajc_dispatch_report(p_secret text, p_results jsonb, p_email jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; n int := 0;
begin
  if not _ajc_dispatch_ok(p_secret) then perform _ajc_err('forbidden'); end if;
  for r in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    update handoff_deliveries set push_status = case when r->>'push' in ('sent','no_device','failed') then r->>'push' else 'failed' end,
      push_at = clock_timestamp(), push_detail = left(r->>'detail', 300)
     where id = (r->>'id')::uuid and push_status = 'sending';
    delete from push_subscriptions where id in (select (x)::uuid from jsonb_array_elements_text(coalesce(r->'gone', '[]'::jsonb)) x);
    update push_subscriptions set last_ok_at = clock_timestamp(), last_error = null
     where id in (select (x)::uuid from jsonb_array_elements_text(coalesce(r->'ok', '[]'::jsonb)) x);
    n := n + 1;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_email, '[]'::jsonb)) loop
    update handoff_deliveries set status = case when (r->>'ok')::boolean then 'sent' else status end,
      sent_at = case when (r->>'ok')::boolean then clock_timestamp() else sent_at end,
      error = case when (r->>'ok')::boolean then null else left(r->>'error', 300) end
     where id = (r->>'id')::uuid and status = 'pending';
  end loop;
  update handoffs h set dispatched_at = clock_timestamp()
   where h.dispatched_at is null and exists (select 1 from handoff_deliveries d where d.shift_handoff_id = h.id)
     and not exists (select 1 from handoff_deliveries d where d.shift_handoff_id = h.id and (d.push_status is null or d.push_status = 'sending'));
  return jsonb_build_object('ok', true, 'reported', n);
end $$;
grant execute on function public.ajc_dispatch_report(text, jsonb, jsonb) to anon;

-- Backup: every minute, re-kick anything not yet pushed (e.g. a Vercel cold-start failure).
create or replace function public._ajc_dispatch_sweep() returns int
language plpgsql security definer set search_path = public as $$
declare h uuid; n int := 0;
begin
  for h in select distinct d.shift_handoff_id from handoff_deliveries d
            where d.created_at > now() - interval '24 hours' and d.created_at < clock_timestamp() - interval '45 seconds'
              and (d.push_status is null or (d.push_status = 'sending' and d.push_claimed_at < clock_timestamp() - interval '2 minutes')) loop
    perform _ajc_dispatch_kick(h); n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public._ajc_dispatch_sweep() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'ajc-handoff-dispatch';
select cron.schedule('ajc-handoff-dispatch', '* * * * *', 'select public._ajc_dispatch_sweep()');

-- ---- Push subscriptions for the signed-in caregiver ----
create or replace function public.ajc_push_subscribe(p_token text, p_endpoint text, p_p256dh text, p_auth text, p_ua text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = ''
     or char_length(p_p256dh) > 200 or char_length(p_auth) > 100 then perform _ajc_err('bad_input'); end if;
  insert into push_subscriptions(caregiver_id, endpoint, p256dh, auth, user_agent) values (c.name, p_endpoint, p_p256dh, p_auth, left(coalesce(p_ua, ''), 200))
  on conflict (endpoint) do update set caregiver_id = excluded.caregiver_id, p256dh = excluded.p256dh, auth = excluded.auth,
    user_agent = excluded.user_agent, last_error = null;
  return jsonb_build_object('ok', true, 'devices', (select count(*) from push_subscriptions where caregiver_id = c.name));
end $$;
grant execute on function public.ajc_push_subscribe(text, text, text, text, text) to anon;
create or replace function public.ajc_push_unsubscribe(p_token text, p_endpoint text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  delete from push_subscriptions where caregiver_id = c.name and endpoint = p_endpoint;
  return jsonb_build_object('ok', true, 'devices', (select count(*) from push_subscriptions where caregiver_id = c.name));
end $$;
grant execute on function public.ajc_push_unsubscribe(text, text) to anon;
create or replace function public.ajc_push_status(p_token text, p_endpoint text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  return jsonb_build_object('devices', (select count(*) from push_subscriptions where caregiver_id = c.name),
    'this_device', p_endpoint is not null and exists (select 1 from push_subscriptions where caregiver_id = c.name and endpoint = p_endpoint));
end $$;
grant execute on function public.ajc_push_status(text, text) to anon;

-- ---- Routine (Google, as Smiles2322): send every pending email + email-to-SMS. Not callable by anon. ----
create or replace function public.handoff_deliveries_pending(limit_n int default 25)
returns table(id uuid, recipient_role text, recipient_name text, to_emails text[], subject text, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, d.recipient_role, d.recipient_name,
    array_remove(array[coalesce(d.recipient_email, cg.email), coalesce(d.sms_gateway_email, _ajc_sms_gateway(cg.phone, cg.sms_carrier))], null),
    d.subject, d.body, d.created_at
  from handoff_deliveries d left join caregivers cg on cg.name = d.recipient_caregiver_id
  where d.status = 'pending' and d.created_at > now() - interval '24 hours'
    and coalesce(d.recipient_email, cg.email, d.sms_gateway_email, _ajc_sms_gateway(cg.phone, cg.sms_carrier)) is not null
  order by d.created_at limit greatest(1, least(limit_n, 100)) $$;
revoke execute on function public.handoff_deliveries_pending(int) from public, anon, authenticated;
create or replace function public.handoff_delivery_mark(id uuid, new_status text, err text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if new_status not in ('sent','skipped','failed','pending') then raise exception 'bad status'; end if;
  update handoff_deliveries d set status = new_status, error = err,
    sent_at = case when new_status = 'sent' then clock_timestamp() else d.sent_at end
   where d.id = handoff_delivery_mark.id;
end $$;
revoke execute on function public.handoff_delivery_mark(uuid, text, text) from public, anon, authenticated;

-- ---- Path D: Google Calendar invites Jodi + the incoming caregiver (when they have an email) ----
drop function if exists public.gcal_pending(integer);
create function public.gcal_pending(p_limit integer default 25)
returns table(id uuid, action text, gcal_event_id text, kind text, caregiver text, title text, description text,
              start_time text, end_time text, recurrence text, attendee_emails text[])
language sql stable security definer set search_path = public set timezone = 'America/Chicago' as $$
  select u.id,
    case when u.deleted then 'delete' when u.gcal_event_id is null then 'create' else 'update' end,
    u.gcal_event_id, u.kind, u.caregiver, u.title,
    u.body || case when u.kind in ('shift','due') then '' else E'\n\n— ' || coalesce(u.caregiver, 'Caregiver') || ', ' || to_char(u.at at time zone 'America/Chicago', 'Dy Mon FMDD, FMHH12:MI AM') || ' CT' end
      || E'\nApp: https://aunt-jodi-caregivers.vercel.app',
    to_char(u.at, 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM'),
    to_char(coalesce(u.ends_at, u.at + interval '5 minutes'), 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM'),
    u.recurrence,
    case when u.kind = 'handoff' then coalesce((
      select array_agg(distinct cg.email) from handoffs h join caregivers cg
        on (cg.role = 'admin' or cg.name = h.to_caregiver) and cg.email is not null
       where u.source_key = 'handoff:' || h.clock_id
         and not exists (select 1 from caregivers t where t.name in (h.from_caregiver, h.to_caregiver) and t.is_test and cg.role = 'admin')), '{}') else '{}' end
  from cal_updates u
  where (u.gcal_synced_at is null or u.gcal_synced_at < u.updated_at)
    and not (u.deleted and u.gcal_event_id is null)
  order by u.updated_at limit greatest(1, least(p_limit, 100)) $$;
revoke execute on function public.gcal_pending(integer) from public, anon, authenticated;

-- ---- In-app: handoff cards show which paths fired (no addresses or phones) ----
create or replace function public._ajc_handoff_paths(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('in_app', true,
    'push', coalesce((select jsonb_object_agg(d.recipient_role, coalesce(d.push_status, 'queued')) from handoff_deliveries d where d.shift_handoff_id = p_id), '{}'),
    'text_email', coalesce((select jsonb_object_agg(d.recipient_role, case when d.status = 'pending' and coalesce(d.recipient_email, cg.email, d.sms_gateway_email, _ajc_sms_gateway(cg.phone, cg.sms_carrier)) is null
        then 'no_contact' else d.status end) from handoff_deliveries d left join caregivers cg on cg.name = d.recipient_caregiver_id where d.shift_handoff_id = p_id), '{}'),
    'calendar', (select case when u.gcal_event_id is not null then 'on_calendar' when u.id is not null then 'queued' end
                   from handoffs h join cal_updates u on u.source_key = 'handoff:' || h.clock_id where h.id = p_id)) $$;
revoke execute on function public._ajc_handoff_paths(uuid) from public, anon, authenticated;

create or replace function public.ajc_handoffs(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  return jsonb_build_object(
    'received', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'from', h.from_caregiver, 'to', h.to_caregiver, 'at', h.at,
        'auto', h.auto, 'notes', h.notes, 'quick', h.quick, 'paths', _ajc_handoff_paths(h.id)) order by h.at desc)
      from handoffs h
      where (case when c.role = 'admin' then h.at > now() - interval '3 days'
                  else h.to_caregiver = c.name and h.at > now() - interval '24 hours' end)), '[]'::jsonb),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('to', h.to_caregiver, 'at', h.at, 'auto', h.auto, 'paths', _ajc_handoff_paths(h.id)) order by h.at desc)
      from handoffs h where h.from_caregiver = c.name and h.at > now() - interval '24 hours'), '[]'::jsonb));
end $$;

-- ---- Jodi's Team panel: contact details for automatic delivery (admin only) ----
create or replace function public.ajc_state(p_token text, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); res jsonb;
begin
  if p_target is not null and p_target <> c.name and c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  if p_target is not null and p_target <> c.name then return _ajc_person(p_target); end if;
  res := jsonb_build_object(
    'me', jsonb_build_object('name', c.name, 'role', c.role, 'must_change', c.pin_temp),
    'mine', _ajc_person(c.name),
    'phones', (select jsonb_agg(jsonb_build_object('name', name, 'phone', phone) order by sort) from caregivers where phone <> ''),
    'jodi_sms', (select phone from caregivers where role = 'admin' limit 1));
  if c.role = 'admin' then
    res := res || jsonb_build_object(
      'on_now', coalesce((select jsonb_agg(jsonb_build_object('name', caregiver, 'in_at', in_at, 'via', via) order by in_at) from clock where out_at is null), '[]'::jsonb),
      'team', (select jsonb_agg(_ajc_person(name) || jsonb_build_object('has_pin', pin_hash is not null, 'pin_temp', pin_temp, 'role', role,
                 'phone', phone, 'email', email, 'sms_carrier', sms_carrier,
                 'push_devices', (select count(*) from push_subscriptions s where s.caregiver_id = caregivers.name)) order by sort) from caregivers));
  else
    res := res || jsonb_build_object('on_now', coalesce((select jsonb_agg(jsonb_build_object('name', caregiver, 'in_at', in_at, 'via', via)) from clock where out_at is null and caregiver = c.name), '[]'::jsonb));
  end if;
  return res;
end $$;

create or replace function public.ajc_admin_contact(p_token text, p_target text, p_email text, p_carrier text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_member(p_token); e text := nullif(btrim(coalesce(p_email, '')), '');
begin
  if c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  if not exists (select 1 from caregivers where name = p_target) then perform _ajc_err('not_found'); end if;
  if e is not null and (char_length(e) > 200 or e !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$') then perform _ajc_err('bad_input'); end if;
  if coalesce(p_carrier, 'none') not in ('verizon','tmobile','uscellular','boost','cricket','metro','mint','googlefi','att_unsupported','none') then perform _ajc_err('bad_input'); end if;
  update caregivers set email = lower(e), sms_carrier = coalesce(p_carrier, 'none') where name = p_target;
  return jsonb_build_object('ok', true, 'name', p_target, 'email', lower(e), 'sms_carrier', coalesce(p_carrier, 'none'),
    'sms_gateway', _ajc_sms_gateway((select phone from caregivers where name = p_target), coalesce(p_carrier, 'none')) is not null);
end $$;
grant execute on function public.ajc_admin_contact(text, text, text, text) to anon;
