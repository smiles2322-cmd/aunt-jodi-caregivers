-- 021 (t95u): Jodi's dashboard reflects caregiver logs in real time.
-- Log tables are added to supabase_realtime so INSERT/UPDATE/DELETE can be observed.
-- The unlocked app does not read those tables over Realtime (anon still has no SELECT
-- on care data, contact details, or PINs). A small pulse table with only the source
-- table name and operation is the one table the dashboard subscribes to; it then
-- reloads through the existing session RPCs. Polling and refetch-on-focus stay as fallback.
create table if not exists public.ajc_live (
  id bigint generated always as identity primary key,
  src text not null,
  op text not null,
  at timestamptz not null default now()
);
create index if not exists ajc_live_at_idx on public.ajc_live(at desc);
alter table public.ajc_live enable row level security;
alter table public.ajc_live force row level security;
revoke all on public.ajc_live from public, anon, authenticated;
grant select on public.ajc_live to anon;
drop policy if exists ajc_live_read on public.ajc_live;
create policy ajc_live_read on public.ajc_live for select to anon using (true);

create or replace function public._ajc_live_ping() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.ajc_live(src, op) values (tg_table_name, tg_op);
  delete from public.ajc_live where at < now() - interval '1 hour';
  return coalesce(new, old);
end $$;
revoke all on function public._ajc_live_ping() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'med_log','clock','notes','shift_log','schedule','handoffs',
    'shift_checklists','checklist_state','forum_posts','forum_topics',
    'purewick_logs','training','signatures','schedule_runs','ajc_settings'
  ]
  loop
    execute format('drop trigger if exists ajc_live_ping on public.%I', t);
    execute format(
      'create trigger ajc_live_ping after insert or update or delete on public.%I
       for each row execute function public._ajc_live_ping()', t);
  end loop;
end $$;

-- Publication membership (idempotent): care-log tables plus the pulse table.
-- Sensitive tables (sessions, caregivers, push_subscriptions, handoff_deliveries,
-- profile, cal_feed) stay out of the publication.
do $$
declare t text;
begin
  foreach t in array array[
    'ajc_live','med_log','clock','notes','shift_log','schedule','handoffs',
    'shift_checklists','checklist_state','forum_posts','forum_topics',
    'purewick_logs','training','signatures','schedule_runs','ajc_settings'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
