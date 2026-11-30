-- Aunt Jodi's Caregivers: server-side data + per-caregiver PIN auth.
-- All tables have RLS on with NO policies and no grants: the browser can never read them directly.
-- Every read/write goes through SECURITY DEFINER functions that check a session token
-- and act ONLY on the session's own caregiver (Jodi/admin may read everyone).
create extension if not exists pgcrypto with schema extensions;

create table public.caregivers (
  name text primary key,
  role text not null default 'caregiver' check (role in ('admin','caregiver')),
  phone text not null default '',
  sort int not null default 0,
  pin_hash text,
  pin_temp boolean not null default false,
  failed int not null default 0,
  locked_until timestamptz
);
create table public.sessions (
  token_hash text primary key,
  caregiver text not null references public.caregivers(name) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create table public.clock (
  id uuid primary key default gen_random_uuid(),
  caregiver text not null references public.caregivers(name) on delete cascade,
  in_at timestamptz not null default now(),
  out_at timestamptz,
  in_pos text, out_pos text,
  via text not null default 'button'
);
create table public.notes (
  caregiver text primary key references public.caregivers(name) on delete cascade,
  body text not null default '',
  updated_at timestamptz not null default now()
);
create table public.shift_log (
  id uuid primary key default gen_random_uuid(),
  caregiver text not null references public.caregivers(name) on delete cascade,
  at timestamptz not null default now(),
  text text not null
);
create table public.checklist_state (
  caregiver text primary key references public.caregivers(name) on delete cascade,
  checked jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table public.profile (
  caregiver text primary key references public.caregivers(name) on delete cascade,
  initials text not null default '',
  signature_img text not null default ''
);
create table public.signatures (
  id uuid primary key default gen_random_uuid(),
  caregiver text not null references public.caregivers(name) on delete cascade,
  initials text not null,
  signature_img text not null default '',
  shift_date text not null,
  start_time text not null default '',
  end_time text not null default '',
  at timestamptz not null default now(),
  done int not null, total int not null,
  checked jsonb not null default '[]'::jsonb
);
create table public.training (
  caregiver text not null references public.caregivers(name) on delete cascade,
  module text not null,
  lessons_done int[] not null default '{}',
  quiz_score int,
  passed_at timestamptz,
  primary key (caregiver, module)
);

do $$ declare t text; begin
  foreach t in array array['caregivers','sessions','clock','notes','shift_log','checklist_state','profile','signatures','training'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, public', t);
  end loop;
end $$;

-- ---------- helpers (not callable from the browser) ----------
create or replace function public._ajc_err(code text) returns void language plpgsql as $$
begin raise exception '%', code using errcode = 'P0001'; end $$;

create or replace function public._ajc_session(p_token text) returns public.caregivers
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers;
begin
  if p_token is null or length(p_token) < 32 then perform _ajc_err('unauthorized'); end if;
  select g.* into c from sessions s join caregivers g on g.name = s.caregiver
   where s.token_hash = encode(digest(p_token, 'sha256'), 'hex') and s.expires_at > now();
  if not found then perform _ajc_err('unauthorized'); end if;
  return c;
end $$;

create or replace function public._ajc_new_session(p_name text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare tok text := encode(gen_random_bytes(32), 'hex');
begin
  delete from sessions where expires_at < now();
  insert into sessions(token_hash, caregiver, expires_at)
    values (encode(digest(tok, 'sha256'), 'hex'), p_name, now() + interval '7 days');
  return tok;
end $$;

create or replace function public._ajc_check_pin(p text) returns void language plpgsql as $$
begin if p is null or p !~ '^[0-9]{4,6}$' then perform _ajc_err('pin_format'); end if; end $$;

-- self-only guard: writes on behalf of someone else are always forbidden (even for admin)
-- Every write goes through this: only your own records, and a temporary PIN must be changed first.
create or replace function public._ajc_self(c public.caregivers, p_target text) returns void language plpgsql as $$
begin
  if p_target is not null and p_target <> c.name then perform _ajc_err('forbidden'); end if;
  if c.pin_temp then perform _ajc_err('must_change'); end if;
end $$;

revoke execute on function public._ajc_err(text), public._ajc_session(text), public._ajc_new_session(text),
  public._ajc_check_pin(text), public._ajc_self(public.caregivers, text) from public, anon, authenticated;

-- ---------- public API (called by the Vercel /api functions) ----------
create or replace function public.ajc_status() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'caregivers', coalesce(jsonb_agg(jsonb_build_object('name', name, 'role', role, 'has_pin', pin_hash is not null) order by sort), '[]'::jsonb),
    'admin_ready', bool_or(role = 'admin' and pin_hash is not null))
  from caregivers $$;

-- First run only: Jodi creates her own PIN. Requires confirming Jodi's mobile number.
create or replace function public.ajc_setup_admin(p_phone text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a public.caregivers; digits text := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
begin
  perform _ajc_check_pin(p_pin);
  select * into a from caregivers where role = 'admin' for update;
  if a.pin_hash is not null then perform _ajc_err('already_setup'); end if;
  if right(regexp_replace(a.phone, '[^0-9]', '', 'g'), 10) <> right(digits, 10) or length(digits) < 10 then perform _ajc_err('bad_confirm'); end if;
  update caregivers set pin_hash = crypt(p_pin, gen_salt('bf', 10)), pin_temp = false, failed = 0, locked_until = null where name = a.name;
  return jsonb_build_object('token', _ajc_new_session(a.name), 'name', a.name);
end $$;

create or replace function public.ajc_login(p_name text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers;
begin
  select * into c from caregivers where name = p_name for update;
  if not found or c.pin_hash is null then perform _ajc_err('no_pin'); end if;
  if c.locked_until is not null and c.locked_until > now() then perform _ajc_err('locked'); end if;
  if p_pin is null or crypt(p_pin, c.pin_hash) <> c.pin_hash then
    update caregivers set
      locked_until = case when failed + 1 >= 5 then now() + interval '15 minutes' else null end,
      failed = case when failed + 1 >= 5 then 0 else failed + 1 end
     where name = c.name;
    return jsonb_build_object('error', 'bad_pin');
  end if;
  update caregivers set failed = 0, locked_until = null where name = c.name;
  return jsonb_build_object('token', _ajc_new_session(c.name), 'name', c.name, 'must_change', c.pin_temp);
end $$;

create or replace function public.ajc_logout(p_token text) returns void
language sql security definer set search_path = public, extensions as $$
  delete from sessions where token_hash = encode(digest(coalesce(p_token,''), 'sha256'), 'hex') $$;

create or replace function public.ajc_change_pin(p_token text, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  perform _ajc_check_pin(p_new);
  if crypt(coalesce(p_old,''), c.pin_hash) <> c.pin_hash then perform _ajc_err('bad_pin'); end if;
  update caregivers set pin_hash = crypt(p_new, gen_salt('bf', 10)), pin_temp = false where name = c.name;
  return jsonb_build_object('ok', true);
end $$;

-- Admin only: set a temporary PIN for a caregiver (they must change it on first unlock).
create or replace function public.ajc_admin_set_pin(p_token text, p_target text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  if c.role <> 'admin' or c.pin_temp then perform _ajc_err('forbidden'); end if;
  perform _ajc_check_pin(p_pin);
  if p_target = c.name then perform _ajc_err('use_change_pin'); end if;
  update caregivers set pin_hash = crypt(p_pin, gen_salt('bf', 10)), pin_temp = true, failed = 0, locked_until = null where name = p_target;
  if not found then perform _ajc_err('not_found'); end if;
  delete from sessions where caregiver = p_target;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public._ajc_person(p_name text) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'name', p_name,
    'clock', coalesce((select jsonb_agg(to_jsonb(k) - 'caregiver' order by k.in_at desc) from (select * from clock where caregiver = p_name order by in_at desc limit 60) k), '[]'::jsonb),
    'notes', coalesce((select body from notes where caregiver = p_name), ''),
    'log', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'text', text) order by at desc) from (select * from shift_log where caregiver = p_name order by at desc limit 40) l), '[]'::jsonb),
    'checklist', coalesce((select checked from checklist_state where caregiver = p_name), '{}'::jsonb),
    'initials', coalesce((select initials from profile where caregiver = p_name), ''),
    'signature_img', coalesce((select signature_img from profile where caregiver = p_name), ''),
    'signatures', coalesce((select jsonb_agg(to_jsonb(s) - 'caregiver' order by s.at desc) from (select * from signatures where caregiver = p_name order by at desc limit 40) s), '[]'::jsonb),
    'training', coalesce((select jsonb_object_agg(module, jsonb_build_object('lessonsDone', lessons_done, 'quizScore', quiz_score, 'passedAt', passed_at)) from training where caregiver = p_name), '{}'::jsonb)
  ) $$;
revoke execute on function public._ajc_person(text) from public, anon, authenticated;

-- Read state. p_target lets the API ask for someone else's data: allowed only for admin.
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
      'team', (select jsonb_agg(_ajc_person(name) || jsonb_build_object('has_pin', pin_hash is not null, 'pin_temp', pin_temp, 'role', role) order by sort) from caregivers));
  else
    res := res || jsonb_build_object('on_now', coalesce((select jsonb_agg(jsonb_build_object('name', caregiver, 'in_at', in_at, 'via', via)) from clock where out_at is null and caregiver = c.name), '[]'::jsonb));
  end if;
  return res;
end $$;

create or replace function public.ajc_clock(p_token text, p_kind text, p_pos text default null, p_via text default 'button', p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); open_id uuid;
begin
  perform _ajc_self(c, p_target);
  select id into open_id from clock where caregiver = c.name and out_at is null order by in_at desc limit 1;
  if p_kind = 'in' then
    if open_id is not null then perform _ajc_err('already_in'); end if;
    insert into clock(caregiver, in_pos, via) values (c.name, left(p_pos, 200), case when p_via = 'geo' then 'geo' else 'button' end);
  elsif p_kind = 'out' then
    if open_id is null then perform _ajc_err('not_in'); end if;
    update clock set out_at = now(), out_pos = left(p_pos, 200) where id = open_id;
  else perform _ajc_err('bad_kind'); end if;
  return jsonb_build_object('ok', true, 'at', now());
end $$;

create or replace function public.ajc_save_notes(p_token text, p_body text, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  perform _ajc_self(c, p_target);
  insert into notes(caregiver, body) values (c.name, left(coalesce(p_body,''), 20000))
    on conflict (caregiver) do update set body = excluded.body, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ajc_log(p_token text, p_text text, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  perform _ajc_self(c, p_target);
  insert into shift_log(caregiver, text) values (c.name, left(coalesce(p_text,''), 200));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ajc_set_checklist(p_token text, p_checked jsonb, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  perform _ajc_self(c, p_target);
  if jsonb_typeof(p_checked) <> 'object' then perform _ajc_err('bad_input'); end if;
  insert into checklist_state(caregiver, checked) values (c.name, p_checked)
    on conflict (caregiver) do update set checked = excluded.checked, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ajc_save_profile(p_token text, p_initials text, p_signature text, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  perform _ajc_self(c, p_target);
  if length(coalesce(p_signature,'')) > 300000 then perform _ajc_err('too_big'); end if;
  insert into profile(caregiver, initials, signature_img) values (c.name, left(coalesce(p_initials,''), 5), coalesce(p_signature,''))
    on conflict (caregiver) do update set initials = excluded.initials, signature_img = excluded.signature_img;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ajc_sign(p_token text, p_date text, p_start text, p_end text, p_total int, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); pr public.profile; ch jsonb; keys jsonb;
begin
  perform _ajc_self(c, p_target);
  select * into pr from profile where caregiver = c.name;
  if pr.initials is null or pr.initials = '' then perform _ajc_err('no_initials'); end if;
  select coalesce(checked, '{}'::jsonb) into ch from checklist_state where caregiver = c.name;
  select coalesce(jsonb_agg(key), '[]'::jsonb) into keys from jsonb_each(coalesce(ch, '{}'::jsonb)) where value = 'true'::jsonb;
  insert into signatures(caregiver, initials, signature_img, shift_date, start_time, end_time, done, total, checked)
    values (c.name, pr.initials, pr.signature_img, left(coalesce(p_date,''), 40), left(coalesce(p_start,''), 10), left(coalesce(p_end,''), 10), jsonb_array_length(keys), greatest(coalesce(p_total, 0), 0), keys);
  update checklist_state set checked = '{}'::jsonb, updated_at = now() where caregiver = c.name;
  return jsonb_build_object('ok', true, 'done', jsonb_array_length(keys));
end $$;

create or replace function public.ajc_training(p_token text, p_module text, p_lessons int[], p_score int, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  perform _ajc_self(c, p_target);
  if p_module not in ('cpr','fire') then perform _ajc_err('bad_input'); end if;
  insert into training(caregiver, module, lessons_done, quiz_score, passed_at)
    values (c.name, p_module, coalesce(p_lessons, '{}'), p_score, case when p_score >= 80 then now() end)
  on conflict (caregiver, module) do update set
    lessons_done = (select array(select distinct unnest(training.lessons_done || coalesce(excluded.lessons_done, '{}')) order by 1)),
    quiz_score = greatest(training.quiz_score, excluded.quiz_score),
    passed_at = coalesce(training.passed_at, excluded.passed_at);
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.ajc_status(), public.ajc_setup_admin(text,text), public.ajc_login(text,text), public.ajc_logout(text),
  public.ajc_change_pin(text,text,text), public.ajc_admin_set_pin(text,text,text), public.ajc_state(text,text),
  public.ajc_clock(text,text,text,text,text), public.ajc_save_notes(text,text,text), public.ajc_log(text,text,text),
  public.ajc_set_checklist(text,jsonb,text), public.ajc_save_profile(text,text,text,text), public.ajc_sign(text,text,text,text,int,text),
  public.ajc_training(text,text,int[],int,text) to anon;
-- Hardening from Supabase security advisor
alter function public._ajc_err(text) set search_path = public, extensions;
alter function public._ajc_check_pin(text) set search_path = public, extensions;
alter function public._ajc_self(public.caregivers, text) set search_path = public, extensions;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'ajc\_%' loop
    execute format('revoke execute on function %s from authenticated, public', f.sig);
  end loop;
end $$;
