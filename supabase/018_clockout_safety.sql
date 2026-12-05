-- 018: backup auto clock-out so open shifts do not stay open forever.
-- Existing real open clocks are marked legacy_open and are never closed by the new jobs.
-- planned_out_at lets Jodi (or a confirmed current shift) set a one-time end the minute job honors
-- as source auto-shift-end, without adding a recurring weekly schedule row.

alter table public.clock
  add column if not exists out_via text,
  add column if not exists legacy_open boolean not null default false,
  add column if not exists planned_out_at timestamptz,
  add column if not exists out_edited_at timestamptz,
  add column if not exists out_edited_by text,
  add column if not exists out_edit_note text;

alter table public.handoffs
  add column if not exists out_via text,
  add column if not exists reason text;

-- Mark every clock that is already open as legacy so deploy does not auto-close them or fire handoffs.
update public.clock set legacy_open = true where out_at is null and legacy_open = false;

create table if not exists public.ajc_settings (
  id int primary key default 1 check (id = 1),
  max_shift_hours int not null default 12 check (max_shift_hours between 4 and 24),
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.ajc_settings enable row level security;
alter table public.ajc_settings force row level security;
revoke all on public.ajc_settings from public, anon, authenticated;
insert into public.ajc_settings(id, max_shift_hours) values (1, 12) on conflict (id) do nothing;

create or replace function public._ajc_on_scheduled_shift(p_name text, p_at timestamptz)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare today date := (p_at at time zone 'America/Chicago')::date;
  s record; d date; st timestamptz; en timestamptz;
begin
  for s in select * from schedule where caregiver = p_name loop
    foreach d in array array[today - 1, today] loop
      continue when extract(dow from d) <> s.weekday;
      st := (d + s.start_time) at time zone 'America/Chicago';
      en := ((d + s.end_time) + case when s.end_time > s.start_time then interval '0' else interval '1 day' end) at time zone 'America/Chicago';
      if p_at >= st and p_at < en then return true; end if;
    end loop;
  end loop;
  return false;
end $$;
revoke execute on function public._ajc_on_scheduled_shift(text, timestamptz) from public, anon, authenticated;

create or replace function public._ajc_out_reason(p_via text, p_pos text, p_hours int default null)
returns text language sql immutable as $$
  select case p_via
    when 'auto-next-caregiver' then 'Auto · next caregiver clocked in'
    when 'auto-max-12h' then 'Auto · max shift (' || coalesce(p_hours, 12)::text || 'h)'
    when 'auto-shift-end' then 'Auto · planned shift end'
    when 'schedule' then 'Auto · scheduled shift end'
    when 'admin' then 'Clocked out by Jodi'
    when 'geo' then 'Auto · departure detected'
    else nullif(p_pos, '')
  end $$;

-- Close other open (non-legacy) clocks when someone new clocks in, unless both have a scheduled shift right now.
create or replace function public._ajc_on_clock_in() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.clock;
begin
  if new.out_at is not null then return new; end if;
  for r in
    select * from clock
     where out_at is null and id <> new.id and caregiver <> new.caregiver and not legacy_open
  loop
    if _ajc_on_scheduled_shift(r.caregiver, new.in_at) and _ajc_on_scheduled_shift(new.caregiver, new.in_at) then
      continue;
    end if;
    update clock
       set out_at = new.in_at,
           out_via = 'auto-next-caregiver',
           out_pos = _ajc_out_reason('auto-next-caregiver', null)
     where id = r.id and out_at is null and not legacy_open;
  end loop;
  return new;
end $$;
revoke execute on function public._ajc_on_clock_in() from public, anon, authenticated;
drop trigger if exists ajc_on_clock_in on public.clock;
create trigger ajc_on_clock_in after insert on public.clock
  for each row execute function public._ajc_on_clock_in();

-- Honor planned_out_at (auto-shift-end) and max-shift length. Never touches legacy_open rows
-- unless Jodi has explicitly set planned_out_at on that row later.
create or replace function public._ajc_max_shift_sweep(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare hrs int; n_max int := 0; n_plan int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('ajc_max_shift_sweep'));
  select max_shift_hours into hrs from ajc_settings where id = 1;
  hrs := coalesce(hrs, 12);

  update clock
     set out_at = planned_out_at,
         out_via = 'auto-shift-end',
         out_pos = _ajc_out_reason('auto-shift-end', null)
   where out_at is null
     and planned_out_at is not null
     and p_now >= planned_out_at;
  get diagnostics n_plan = row_count;

  update clock
     set out_at = in_at + make_interval(hours => hrs),
         out_via = 'auto-max-12h',
         out_pos = _ajc_out_reason('auto-max-12h', null, hrs)
   where out_at is null
     and not legacy_open
     and planned_out_at is null
     and p_now >= in_at + make_interval(hours => hrs);
  get diagnostics n_max = row_count;

  return jsonb_build_object('planned_out', n_plan, 'max_shift_out', n_max, 'max_shift_hours', hrs);
end $$;
revoke execute on function public._ajc_max_shift_sweep(timestamptz) from public, anon, authenticated;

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
      st := (d + s.start_time) at time zone 'America/Chicago';
      en := ((d + s.end_time) + case when s.end_time > s.start_time then interval '0' else interval '1 day' end) at time zone 'America/Chicago';
      select * into run from schedule_runs where slot_id = s.id and occ_date = d;
      select id into open_id from clock where caregiver = s.caregiver and out_at is null order by in_at desc limit 1;
      if p_now >= st and p_now < en and run.slot_id is null then
        if open_id is not null then
          insert into schedule_runs(slot_id, occ_date, clock_id) values (s.id, d, open_id);
        elsif p_now < st + interval '15 minutes'
          and not exists (select 1 from clock where caregiver = s.caregiver and out_at >= st) then
          insert into clock(caregiver, in_at, in_pos, via) values (s.caregiver, p_now, 'Scheduled shift start', 'schedule') returning id into cid;
          insert into schedule_runs(slot_id, occ_date, clock_id, auto_in) values (s.id, d, cid, true);
          n_in := n_in + 1;
        end if;
      elsif p_now >= en and p_now < en + interval '12 hours' and run.slot_id is not null and not run.out_done then
        if run.clock_id is not null and exists (select 1 from clock where id = run.clock_id and out_at is null and not legacy_open) then
          update clock set out_at = en, out_via = 'schedule', out_pos = 'Scheduled shift end' where id = run.clock_id and out_at is null and not legacy_open;
          update schedule_runs set out_done = true, auto_out = true where slot_id = s.id and occ_date = d;
          n_out := n_out + 1;
        else
          update schedule_runs set out_done = true where slot_id = s.id and occ_date = d;
        end if;
      end if;
    end loop;
  end loop;
  delete from schedule_runs where occ_date < today - 14;
  sweep := _ajc_max_shift_sweep(p_now);
  return jsonb_build_object('clocked_in', n_in, 'clocked_out', n_out) || sweep;
end $$;

create or replace function public.ajc_clock(p_token text, p_kind text, p_pos text default null, p_via text default 'button', p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); open_id uuid; via_ text;
begin
  perform _ajc_self(c, p_target);
  via_ := case when p_via = 'geo' then 'geo' when p_via = 'schedule' then 'schedule' else 'button' end;
  select id into open_id from clock where caregiver = c.name and out_at is null order by in_at desc limit 1;
  if p_kind = 'in' then
    if open_id is not null then perform _ajc_err('already_in'); end if;
    insert into clock(caregiver, in_pos, via) values (c.name, left(p_pos, 200), via_);
  elsif p_kind = 'out' then
    if open_id is null then perform _ajc_err('not_in'); end if;
    update clock set out_at = now(), out_via = via_, out_pos = left(p_pos, 200), legacy_open = false
     where id = open_id;
  else perform _ajc_err('bad_kind'); end if;
  return jsonb_build_object('ok', true, 'at', now());
end $$;

-- Jodi clocks someone else out at a chosen America/Chicago time. Fires the normal handoff pipeline.
create or replace function public.ajc_admin_clock_out(p_token text, p_target text, p_out_local text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); rec public.clock; v_out timestamptz;
begin
  if c.role <> 'admin' or c.pin_temp then perform _ajc_err('forbidden'); end if;
  if p_target is null or p_target = '' then perform _ajc_err('bad_input'); end if;
  begin
    v_out := (replace(p_out_local, 'T', ' '))::timestamp at time zone 'America/Chicago';
  exception when others then perform _ajc_err('bad_input'); end;
  if v_out is null then perform _ajc_err('bad_input'); end if;
  select * into rec from clock where caregiver = p_target and out_at is null order by in_at desc limit 1;
  if rec.id is null then perform _ajc_err('not_in'); end if;
  if v_out < rec.in_at or v_out > now() + interval '5 minutes' then perform _ajc_err('bad_input'); end if;
  update clock
     set out_at = v_out, out_via = 'admin', out_pos = 'Clocked out by Jodi', legacy_open = false
   where id = rec.id and out_at is null;
  return jsonb_build_object('ok', true, 'id', rec.id, 'out_at', v_out);
end $$;
grant execute on function public.ajc_admin_clock_out(text, text, text) to anon;

-- Jodi edits a clock-out time already on file. Noted; does not re-fire deliveries.
create or replace function public.ajc_admin_edit_clock_out(p_token text, p_id uuid, p_out_local text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); rec public.clock; v_out timestamptz; note text;
begin
  if c.role <> 'admin' or c.pin_temp then perform _ajc_err('forbidden'); end if;
  begin
    v_out := (replace(p_out_local, 'T', ' '))::timestamp at time zone 'America/Chicago';
  exception when others then perform _ajc_err('bad_input'); end;
  select * into rec from clock where id = p_id;
  if rec.id is null then perform _ajc_err('not_found'); end if;
  if rec.out_at is null then perform _ajc_err('not_in'); end if;
  if v_out < rec.in_at or v_out > now() + interval '5 minutes' then perform _ajc_err('bad_input'); end if;
  note := 'Out time changed by Jodi from ' || to_char(rec.out_at at time zone 'America/Chicago', 'FMHH12:MI AM') ||
          ' to ' || to_char(v_out at time zone 'America/Chicago', 'FMHH12:MI AM') || ' CT';
  update clock
     set out_at = v_out, out_edited_at = now(), out_edited_by = c.name,
         out_edit_note = left(coalesce(out_edit_note || E'\n', '') || note, 1000)
   where id = rec.id;
  update handoffs set at = v_out where clock_id = rec.id;
  return jsonb_build_object('ok', true, 'id', rec.id, 'out_at', v_out, 'note', note);
end $$;
grant execute on function public.ajc_admin_edit_clock_out(text, uuid, text) to anon;

-- Optional one-time planned end (does not add a weekly schedule row). Honored by the minute job.
create or replace function public.ajc_admin_plan_clock_out(p_token text, p_id uuid, p_out_local text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); rec public.clock; v_out timestamptz;
begin
  if c.role <> 'admin' or c.pin_temp then perform _ajc_err('forbidden'); end if;
  begin
    v_out := (replace(p_out_local, 'T', ' '))::timestamp at time zone 'America/Chicago';
  exception when others then perform _ajc_err('bad_input'); end;
  select * into rec from clock where id = p_id;
  if rec.id is null then perform _ajc_err('not_found'); end if;
  if rec.out_at is not null then perform _ajc_err('bad_input'); end if;
  if v_out < rec.in_at then perform _ajc_err('bad_input'); end if;
  update clock set planned_out_at = v_out where id = rec.id and out_at is null;
  return jsonb_build_object('ok', true, 'id', rec.id, 'planned_out_at', v_out);
end $$;
grant execute on function public.ajc_admin_plan_clock_out(text, uuid, text) to anon;

create or replace function public.ajc_admin_set_max_shift_hours(p_token text, p_hours int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  if c.role <> 'admin' or c.pin_temp then perform _ajc_err('forbidden'); end if;
  if p_hours is null or p_hours < 4 or p_hours > 24 then perform _ajc_err('bad_input'); end if;
  insert into ajc_settings(id, max_shift_hours, updated_at, updated_by)
  values (1, p_hours, now(), c.name)
  on conflict (id) do update set max_shift_hours = excluded.max_shift_hours, updated_at = now(), updated_by = excluded.updated_by;
  return jsonb_build_object('ok', true, 'max_shift_hours', p_hours);
end $$;
grant execute on function public.ajc_admin_set_max_shift_hours(text, int) to anon;

-- Handoff trigger: Auto badge reason from out_via; same delivery pipeline.
create or replace function public._ajc_cal_handoff() returns trigger
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare nb text; lg text; nx record; nxt text; who_next text; is_auto boolean; why text; hrs int;
begin
  if not (old.out_at is null and new.out_at is not null) then return new; end if;
  select max_shift_hours into hrs from ajc_settings where id = 1;
  why := coalesce(_ajc_out_reason(new.out_via, new.out_pos, hrs), new.out_pos);
  is_auto := coalesce(new.out_via, '') in ('schedule','auto-next-caregiver','auto-max-12h','auto-shift-end')
             or coalesce(new.out_pos, '') = 'Scheduled shift end';
  select body into nb from notes where caregiver = new.caregiver;
  select string_agg(_ajc_ct(l.at) || ' · ' || l.text, E'\n' order by l.at) into lg
    from shift_log l where l.caregiver = new.caregiver and l.at >= new.in_at and l.at <= new.out_at + interval '1 minute';
  who_next := _ajc_handoff_to(new.out_at, new.caregiver);
  insert into handoffs(clock_id, from_caregiver, to_caregiver, at, auto, notes, quick, out_via, reason)
    values (new.id, new.caregiver, who_next, new.out_at, is_auto, coalesce(nb, ''), lg, new.out_via, why)
    on conflict (clock_id) do nothing;
  select * into nx from _ajc_next_shift(new.out_at, new.caregiver);
  nxt := case when who_next is not null then who_next || ' is taking over and already has this update in the app.'
              when nx.caregiver is not null then nx.caregiver || ' is up next at ' || _ajc_ct(nx.st) || ' ' || to_char(nx.st at time zone 'America/Chicago', 'Dy Mon FMDD') || '.'
              else 'No one is on the work schedule after this shift yet.' end;
  insert into cal_updates(source_key, kind, caregiver, at, title, body)
  values ('handoff:' || new.id, 'handoff', new.caregiver, new.out_at,
    'Shift handoff: ' || new.caregiver || ' off' || coalesce(', ' || coalesce(who_next, nx.caregiver) || ' next', '') || ' for Aunt Jodi',
    new.caregiver || '''s shift ended at ' || _ajc_ct(new.out_at) || ' ' || to_char(new.out_at at time zone 'America/Chicago', 'TZ')
      || case when why is not null then ' (' || why || ').' when is_auto then ' (clocked out automatically).' else ' (clocked out in the app).' end
      || ' ' || nxt
      || E'\n\nShift update from ' || new.caregiver || E':\n' || coalesce(nullif(btrim(nb), ''), '(no shift notes saved)')
      || coalesce(E'\n\nQuick updates this shift:\n' || lg, ''))
  on conflict (source_key) do nothing;
  return new;
end $$;

create or replace function public.ajc_handoffs(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  return jsonb_build_object(
    'received', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'from', h.from_caregiver, 'to', h.to_caregiver, 'at', h.at,
        'auto', h.auto, 'notes', h.notes, 'quick', h.quick, 'out_via', h.out_via, 'reason', h.reason, 'paths', _ajc_handoff_paths(h.id)) order by h.at desc)
      from handoffs h
      where (case when c.role = 'admin' then h.at > now() - interval '3 days'
                  else h.to_caregiver = c.name and h.at > now() - interval '24 hours' end)), '[]'::jsonb),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('to', h.to_caregiver, 'at', h.at, 'auto', h.auto, 'out_via', h.out_via, 'reason', h.reason, 'paths', _ajc_handoff_paths(h.id)) order by h.at desc)
      from handoffs h where h.from_caregiver = c.name and h.at > now() - interval '24 hours'), '[]'::jsonb));
end $$;

-- Skip ALL deliveries (Jodi and incoming) for is_test handoffs, and do not kick dispatch for them.
create or replace function public._ajc_handoff_enqueue() returns trigger
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare j public.caregivers; r public.caregivers; tst boolean; subj text; txt text; who text;
begin
  if tg_op = 'UPDATE' and new.to_caregiver is not distinct from old.to_caregiver then return new; end if;
  tst := exists (select 1 from caregivers where name in (new.from_caregiver, new.to_caregiver) and is_test);
  who := coalesce(new.to_caregiver, 'the next caregiver');
  subj := 'Aunt Jodi shift handoff: ' || new.from_caregiver || ' → ' || who || ' (' || _ajc_ct(new.at) || ' ' || to_char(new.at, 'TZ') || ')';
  txt := new.from_caregiver || '''s shift ended at ' || _ajc_ct(new.at) || ' ' || to_char(new.at, 'TZ') || ' ' || to_char(new.at, 'Dy Mon FMDD')
      || case when new.auto then ' (automatic clock-out)' else '' end || '. ' || coalesce(new.to_caregiver || ' is on duty now.', '')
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
      recipient_email, sms_gateway_email, subject, body, status, error, push_status, push_detail)
    values (new.id, 'incoming', r.name, coalesce(r.name, new.to_caregiver), nullif(r.phone, ''), r.email,
      _ajc_sms_gateway(r.phone, r.sms_carrier), subj, txt,
      case when tst then 'skipped' else 'pending' end,
      case when tst then 'synthetic test handoff: incoming not contacted' end,
      case when tst then 'skipped' end,
      case when tst then 'synthetic test handoff: incoming not contacted' end)
    on conflict (shift_handoff_id, recipient_role) do update set recipient_caregiver_id = excluded.recipient_caregiver_id,
      recipient_name = excluded.recipient_name, recipient_phone = excluded.recipient_phone, recipient_email = excluded.recipient_email,
      sms_gateway_email = excluded.sms_gateway_email, subject = excluded.subject, body = excluded.body
      where handoff_deliveries.status = 'pending';
  end if;
  update handoff_deliveries set subject = subj, body = txt where shift_handoff_id = new.id and recipient_role = 'jodi' and status = 'pending';
  if not tst then perform _ajc_dispatch_kick(new.id); end if;
  return new;
end $$;

-- Push claim also refuses test handoffs (email path already did).
create or replace function public.ajc_dispatch_claim(p_secret text, p_with_email boolean default false) returns jsonb
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare out jsonb;
begin
  if not _ajc_dispatch_ok(p_secret) then perform _ajc_err('forbidden'); end if;
  with c as (
    update handoff_deliveries d set push_status = 'sending', push_claimed_at = clock_timestamp()
     where d.created_at > now() - interval '24 hours'
       and (d.push_status is null or (d.push_status = 'sending' and d.push_claimed_at < clock_timestamp() - interval '2 minutes'))
       and not _ajc_is_test_handoff(d.shift_handoff_id)
       and d.status <> 'skipped'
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
        and coalesce(d.recipient_email, cg.email, d.sms_gateway_email, _ajc_sms_gateway(cg.phone, cg.sms_carrier)) is not null
        and not _ajc_is_test_handoff(d.shift_handoff_id)), '[]'::jsonb));
  else out := jsonb_build_object('push', out, 'email', '[]'::jsonb);
  end if;
  return out;
end $$;

create or replace function public.ajc_state(p_token text, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); res jsonb; hrs int;
begin
  if p_target is not null and p_target <> c.name and c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  if p_target is not null and p_target <> c.name then return _ajc_person(p_target); end if;
  select max_shift_hours into hrs from ajc_settings where id = 1;
  res := jsonb_build_object(
    'me', jsonb_build_object('name', c.name, 'role', c.role, 'must_change', c.pin_temp),
    'mine', _ajc_person(c.name),
    'phones', (select jsonb_agg(jsonb_build_object('name', name, 'phone', phone) order by sort) from caregivers where phone <> ''),
    'jodi_sms', (select phone from caregivers where role = 'admin' limit 1),
    'max_shift_hours', coalesce(hrs, 12));
  if c.role = 'admin' then
    res := res || jsonb_build_object(
      'on_now', coalesce((select jsonb_agg(jsonb_build_object('name', caregiver, 'in_at', in_at, 'via', via, 'legacy_open', legacy_open, 'planned_out_at', planned_out_at, 'id', id) order by in_at) from clock where out_at is null), '[]'::jsonb),
      'team', (select jsonb_agg(_ajc_person(name) || jsonb_build_object('has_pin', pin_hash is not null, 'pin_temp', pin_temp, 'role', role,
                 'phone', phone, 'email', email, 'sms_carrier', sms_carrier,
                 'push_devices', (select count(*) from push_subscriptions s where s.caregiver_id = caregivers.name)) order by sort) from caregivers));
  else
    res := res || jsonb_build_object('on_now', coalesce((select jsonb_agg(jsonb_build_object('name', caregiver, 'in_at', in_at, 'via', via)) from clock where out_at is null and caregiver = c.name), '[]'::jsonb));
  end if;
  return res;
end $$;
