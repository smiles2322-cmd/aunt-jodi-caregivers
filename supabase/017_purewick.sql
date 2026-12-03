-- 017 (t70u): shared PureWick care log and next-due tracker for the care team.
-- Intervals follow official BD PureWick at Home / Urine Collection System guidance
-- (wick 8–12 hours; clean canister, tubing and base at each use or at least daily;
--  replace standard accessory kit every 60 days). Test caregivers are omitted from reads.
create table if not exists public.purewick_logs (
  id uuid primary key default gen_random_uuid(),
  task_type text not null check (task_type in ('wick_change','canister_clean','canister_replace','base_wipe')),
  caregiver_name text not null references public.caregivers(name) on delete cascade,
  performed_at timestamptz not null default now(),
  next_due_at timestamptz not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists purewick_logs_task_at on public.purewick_logs (task_type, performed_at desc);
create index if not exists purewick_logs_at on public.purewick_logs (performed_at desc);
alter table public.purewick_logs enable row level security;
alter table public.purewick_logs force row level security;
revoke all on public.purewick_logs from public, anon, authenticated;

create or replace function public._ajc_purewick_due(p_task text, p_at timestamptz) returns timestamptz
language sql immutable set search_path = public as $$
  select case p_task
    when 'wick_change' then p_at + interval '8 hours'
    when 'canister_clean' then p_at + interval '24 hours'
    when 'canister_replace' then p_at + interval '60 days'
    when 'base_wipe' then p_at + interval '24 hours'
    else p_at
  end
$$;
revoke execute on function public._ajc_purewick_due(text, timestamptz) from public, anon, authenticated;

create or replace function public._ajc_purewick_payload() returns jsonb
language plpgsql stable security definer set search_path = public set timezone = 'America/Chicago' as $$
begin
  return jsonb_build_object(
    'at', now(),
    'tasks', jsonb_build_array(
      jsonb_build_object('id','wick_change','name','Wick change','every','Every 8–12 hours','due_window_h', 12),
      jsonb_build_object('id','canister_clean','name','Empty & wash canister and tubing','every','Daily, or at each use','due_window_h', 24),
      jsonb_build_object('id','canister_replace','name','Replace canister and tubing','every','Every 60 days','due_window_h', 60 * 24),
      jsonb_build_object('id','base_wipe','name','Clean the base unit and cord','every','Daily, or at each use','due_window_h', 24)
    ),
    'latest', coalesce((
      select jsonb_object_agg(t.task_type, jsonb_build_object(
        'id', t.id, 'task', t.task_type, 'caregiver', t.caregiver_name,
        'at', t.performed_at, 'next_due', t.next_due_at, 'note', t.note
      ))
      from (
        select distinct on (l.task_type) l.*
        from purewick_logs l
        order by l.task_type, l.performed_at desc
      ) t
    ), '{}'::jsonb),
    'logs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'task', l.task_type, 'caregiver', l.caregiver_name,
        'at', l.performed_at, 'next_due', l.next_due_at, 'note', l.note
      ) order by l.performed_at desc)
      from (
        select * from purewick_logs x
        order by x.performed_at desc
        limit 40
      ) l
    ), '[]'::jsonb)
  );
end $$;
revoke execute on function public._ajc_purewick_payload() from public, anon, authenticated;

create or replace function public.ajc_purewick_state(p_token text) returns jsonb
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  return _ajc_purewick_payload();
end $$;
revoke execute on function public.ajc_purewick_state(text) from public, authenticated;
grant execute on function public.ajc_purewick_state(text) to anon;

create or replace function public.ajc_purewick_log(p_token text, p_task text, p_note text default '', p_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare c public.caregivers := _ajc_member(p_token);
  at timestamptz := coalesce(p_at, clock_timestamp());
  note text := left(btrim(coalesce(p_note, '')), 300);
begin
  if p_task not in ('wick_change','canister_clean','canister_replace','base_wipe') then perform _ajc_err('bad_input'); end if;
  if at < clock_timestamp() - interval '90 days' or at > clock_timestamp() + interval '15 minutes' then perform _ajc_err('bad_input'); end if;
  insert into purewick_logs(task_type, caregiver_name, performed_at, next_due_at, note)
    values (p_task, c.name, at, _ajc_purewick_due(p_task, at), note);
  return _ajc_purewick_payload() || jsonb_build_object('ok', true);
end $$;
revoke execute on function public.ajc_purewick_log(text, text, text, timestamptz) from public, authenticated;
grant execute on function public.ajc_purewick_log(text, text, text, timestamptz) to anon;
