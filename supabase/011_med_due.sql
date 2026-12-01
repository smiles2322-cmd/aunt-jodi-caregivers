-- 011 (t64u): exact-mark medicine reminders in Google Calendar + documented-dose details for the app.
-- Lorazepam: due exactly 8 h after the documented CST time. Morphine/Hydrocodone rotation: exactly 4 h, alternating.
alter table public.cal_updates drop constraint if exists cal_updates_kind_check;
alter table public.cal_updates add constraint cal_updates_kind_check check (kind in ('notes','update','med','handoff','shift','due'));

-- Med state for the app now says where each dose came from (button or shift notes).
create or replace function public.ajc_meds(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token); lz public.med_log; rot public.med_log;
begin
  select * into lz from med_log where med = 'lorazepam' order by given_at desc limit 1;
  select * into rot from med_log where med in ('morphine','hydrocodone') order by given_at desc limit 1;
  return jsonb_build_object(
    'now', now(),
    'lorazepam', jsonb_build_object('every_h', 8,
       'last', case when lz.id is null then null else jsonb_build_object('at', lz.given_at, 'by', lz.caregiver, 'note', lz.note, 'source', lz.source) end,
       'next_med', 'lorazepam', 'due', lz.given_at + interval '8 hours'),
    'rotation', jsonb_build_object('every_h', 4,
       'last', case when rot.id is null then null else jsonb_build_object('med', rot.med, 'at', rot.given_at, 'by', rot.caregiver, 'note', rot.note, 'source', rot.source) end,
       'next_med', case rot.med when 'hydrocodone' then 'morphine' when 'morphine' then 'hydrocodone' else null end,
       'due', rot.given_at + interval '4 hours'),
    'log', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'med', l.med, 'at', l.given_at, 'by', l.caregiver, 'note', l.note,
              'source', l.source, 'mine', l.caregiver = c.name) order by l.given_at desc)
            from (select * from med_log order by given_at desc limit 30) l), '[]'::jsonb));
end $$;

-- Exact-mark "give the next dose" event for the caregiver on duty, from the latest dose of each schedule.
create or replace function public._ajc_cal_due() returns trigger language plpgsql security definer
  set search_path = public set timezone = 'America/Chicago' as $$
declare sched text[]; nm text; nd timestamptz; lbl text; nl text; hrs int;
begin
  if tg_op = 'DELETE' then
    update cal_updates set deleted = true, updated_at = clock_timestamp() where source_key = 'due:' || old.id;
    return old;
  end if;
  sched := case when new.med = 'lorazepam' then array['lorazepam'] else array['morphine','hydrocodone'] end;
  -- Only the newest dose of a schedule sets the next reminder (a late back-filled older dose doesn't).
  if exists (select 1 from med_log m where m.med = any(sched) and m.given_at > new.given_at and m.id <> new.id) then return new; end if;
  hrs := case when new.med = 'lorazepam' then 8 else 4 end;
  nm := case new.med when 'lorazepam' then 'lorazepam' when 'hydrocodone' then 'morphine' else 'hydrocodone' end;
  nd := new.given_at + make_interval(hours => hrs);
  lbl := _ajc_med_label(new.med); nl := _ajc_med_label(nm);
  -- This dose answers any earlier reminder of the same schedule that hadn't come due yet.
  update cal_updates u set deleted = true, updated_at = clock_timestamp()
   where u.kind = 'due' and not u.deleted and u.at > new.given_at - interval '30 minutes'
     and u.next_med = any(case when new.med = 'lorazepam' then array['lorazepam'] else array['morphine','hydrocodone'] end);
  insert into cal_updates(source_key, kind, caregiver, at, ends_at, title, body, next_due, next_med)
  values ('due:' || new.id, 'due', new.caregiver, nd, nd + interval '15 minutes',
    'Give ' || nl || ' to Aunt Jodi · due ' || _ajc_ct(nd) || ' ' || to_char(nd, 'TZ'),
    nl || ' is due at ' || _ajc_ct(nd) || ' ' || to_char(nd, 'TZ') || ' (' || to_char(nd, 'Dy Mon FMDD') || '), exactly '
      || hrs || ' hours after ' || lbl || ' was given at ' || _ajc_ct(new.given_at) || ' ' || to_char(new.given_at, 'TZ')
      || ' by ' || coalesce(new.caregiver, 'a caregiver') || case when new.source = 'note' then ' (from shift notes)' else '' end || '.'
      || E'\nCaregiver on duty: please give ' || nl || ' as prescribed and document it in the app (Updates box or Med Alarms).'
      || E'\nGive medicines only as prescribed by the hospice/care team.',
    nd, nm)
  on conflict (source_key) do nothing;
  return new;
end $$;
drop trigger if exists ajc_cal_due on public.med_log;
create trigger ajc_cal_due after insert or delete on public.med_log for each row execute function public._ajc_cal_due();
