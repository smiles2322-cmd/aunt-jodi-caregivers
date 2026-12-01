-- 016 (t68u): the moment a caregiver signs the checklist, or the moment their shift ends
-- (manual or scheduled clock-out), a snapshot appears on Jodi's Admin dashboard.
-- Signed mid-shift rows are linked at clock-out (no duplicates). Test caregivers are omitted from the report.
create table if not exists public.shift_checklists (
  id uuid primary key default gen_random_uuid(),
  clock_id uuid unique references public.clock(id) on delete set null,
  signature_id uuid unique references public.signatures(id) on delete set null,
  caregiver text not null references public.caregivers(name) on delete cascade,
  at timestamptz not null default now(),
  source text not null check (source in ('sign','clock_out')),
  signed boolean not null default false,
  done int not null default 0,
  total int not null default 39,
  checked jsonb not null default '[]'::jsonb,
  initials text not null default '',
  signature_img text not null default '',
  shift_date text not null default '',
  start_time text not null default '',
  end_time text not null default '',
  in_at timestamptz,
  out_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.shift_checklists enable row level security;
alter table public.shift_checklists force row level security;
revoke all on public.shift_checklists from public, anon, authenticated;

-- Object { "Section|0": true } or already an array of keys → a JSON array of checked keys.
create or replace function public._ajc_checked_keys(p jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case
    when p is null then '[]'::jsonb
    when jsonb_typeof(p) = 'array' then p
    else coalesce((select jsonb_agg(key) from jsonb_each(p) where value = 'true'::jsonb or value = to_jsonb(true)), '[]'::jsonb)
  end
$$;
revoke execute on function public._ajc_checked_keys(jsonb) from public, anon, authenticated;

-- Open clock, or the shift that contained p_at.
create or replace function public._ajc_clock_at(p_name text, p_at timestamptz) returns public.clock
language plpgsql stable security definer set search_path = public as $$
declare r public.clock;
begin
  select * into r from clock where caregiver = p_name and out_at is null order by in_at desc limit 1;
  if r.id is not null then return r; end if;
  select * into r from clock
   where caregiver = p_name and in_at <= p_at + interval '1 minute'
     and (out_at is null or out_at >= p_at - interval '15 minutes')
   order by in_at desc limit 1;
  return r;
end $$;
revoke execute on function public._ajc_clock_at(text, timestamptz) from public, anon, authenticated;

-- Instantly on Sign and Send.
create or replace function public._ajc_checklist_on_sign() returns trigger
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare clk public.clock;
begin
  clk := _ajc_clock_at(new.caregiver, new.at);
  if clk.id is not null and exists (select 1 from shift_checklists where clock_id = clk.id) then
    update shift_checklists set
      signature_id = new.id, signed = true, source = 'sign', at = new.at,
      done = new.done, total = greatest(new.total, 1), checked = _ajc_checked_keys(new.checked),
      initials = new.initials, signature_img = coalesce(new.signature_img, ''),
      shift_date = coalesce(nullif(new.shift_date, ''), shift_date),
      start_time = coalesce(nullif(new.start_time, ''), start_time),
      end_time = coalesce(nullif(new.end_time, ''), end_time),
      in_at = coalesce(in_at, clk.in_at), out_at = clk.out_at
    where clock_id = clk.id;
  else
    insert into shift_checklists(clock_id, signature_id, caregiver, at, source, signed, done, total, checked,
      initials, signature_img, shift_date, start_time, end_time, in_at, out_at)
    values (clk.id, new.id, new.caregiver, new.at, 'sign', true, new.done, greatest(new.total, 1),
      _ajc_checked_keys(new.checked), new.initials, coalesce(new.signature_img, ''),
      coalesce(new.shift_date, to_char(new.at, 'FMMonth FMDD, YYYY')),
      coalesce(nullif(new.start_time, ''), case when clk.in_at is not null then _ajc_ct(clk.in_at) else '' end),
      coalesce(nullif(new.end_time, ''), case when clk.out_at is not null then _ajc_ct(clk.out_at) else '' end),
      clk.in_at, clk.out_at)
    on conflict (signature_id) do nothing;
  end if;
  return new;
exception when others then raise warning 'ajc checklist on sign failed: %', sqlerrm; return new;
end $$;
drop trigger if exists ajc_checklist_on_sign on public.signatures;
create trigger ajc_checklist_on_sign after insert on public.signatures
  for each row execute function public._ajc_checklist_on_sign();

-- Instantly at scheduled or manual clock-out. Links an already-signed checklist; otherwise snapshots in-progress checks.
create or replace function public._ajc_checklist_on_clockout() returns trigger
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare keys jsonb; n int; initials_ text := ''; img text := '';
begin
  if not (old.out_at is null and new.out_at is not null) then return new; end if;
  -- Already on the dashboard for this shift (signed mid-shift): just attach the end time.
  if exists (select 1 from shift_checklists where clock_id = new.id) then
    update shift_checklists set out_at = new.out_at,
      end_time = coalesce(nullif(end_time, ''), _ajc_ct(new.out_at))
    where clock_id = new.id;
    return new;
  end if;
  -- Signed during this shift but not yet linked to the clock row.
  update shift_checklists set clock_id = new.id, in_at = coalesce(in_at, new.in_at), out_at = new.out_at,
    end_time = coalesce(nullif(end_time, ''), _ajc_ct(new.out_at)),
    start_time = coalesce(nullif(start_time, ''), _ajc_ct(new.in_at))
   where caregiver = new.caregiver and clock_id is null and signed
     and at >= new.in_at - interval '15 minutes' and at <= new.out_at + interval '1 minute';
  if found then return new; end if;
  -- In-progress (unsigned) checks saved during the shift.
  select _ajc_checked_keys(cs.checked) into keys from checklist_state cs where cs.caregiver = new.caregiver;
  n := coalesce(jsonb_array_length(keys), 0);
  if n > 0 then
    select coalesce(pr.initials, ''), coalesce(pr.signature_img, '') into initials_, img from profile pr where pr.caregiver = new.caregiver;
    insert into shift_checklists(clock_id, caregiver, at, source, signed, done, total, checked,
      initials, signature_img, shift_date, start_time, end_time, in_at, out_at)
    values (new.id, new.caregiver, new.out_at, 'clock_out', false, n, 39, keys,
      initials_, '', to_char(new.out_at, 'FMMonth FMDD, YYYY'), _ajc_ct(new.in_at), _ajc_ct(new.out_at),
      new.in_at, new.out_at)
    on conflict (clock_id) do nothing;
    update checklist_state set checked = '{}'::jsonb, updated_at = clock_timestamp() where caregiver = new.caregiver;
  end if;
  return new;
exception when others then raise warning 'ajc checklist on clockout failed: %', sqlerrm; return new;
end $$;
drop trigger if exists ajc_checklist_on_clockout on public.clock;
create trigger ajc_checklist_on_clockout after update of out_at on public.clock
  for each row execute function public._ajc_checklist_on_clockout();

-- Jodi only. Newest first. No phones or emails.
create or replace function public.ajc_shift_checklists(p_token text) returns jsonb
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  if c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  return jsonb_build_object(
    'at', now(),
    'total_items', 39,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'caregiver', s.caregiver, 'at', s.at, 'source', s.source, 'signed', s.signed,
        'done', s.done, 'total', s.total, 'checked', s.checked, 'initials', s.initials,
        'signature_img', s.signature_img, 'shift_date', s.shift_date,
        'start_time', s.start_time, 'end_time', s.end_time, 'in_at', s.in_at, 'out_at', s.out_at)
      order by s.at desc)
      from (select * from shift_checklists s
            where s.at > now() - interval '30 days'
              and not exists (select 1 from caregivers t where t.is_test and t.name = s.caregiver)
            order by s.at desc limit 40) s), '[]'::jsonb));
end $$;
revoke execute on function public.ajc_shift_checklists(text) from public, authenticated;
grant execute on function public.ajc_shift_checklists(text) to anon;
