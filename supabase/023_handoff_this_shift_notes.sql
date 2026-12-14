-- 023 (t578u): An auto handoff copied the caregiver's Updates box (notes) even when it had not been touched
-- since an earlier shift, so old text (for example Jodi's Dec 6 note) showed as a new handoff.
-- Fix: the handoff and its calendar copy use the Updates box only if it was saved after this shift's clock-in.
create or replace function public._ajc_cal_handoff() returns trigger
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare nb text; lg text; nx record; nxt text; who_next text; is_auto boolean; why text; hrs int;
begin
  if not (old.out_at is null and new.out_at is not null) then return new; end if;
  select max_shift_hours into hrs from ajc_settings where id = 1;
  why := coalesce(_ajc_out_reason(new.out_via, new.out_pos, hrs), new.out_pos);
  is_auto := coalesce(new.out_via, '') in ('schedule','auto-next-caregiver','auto-max-12h','auto-shift-end')
             or coalesce(new.out_pos, '') = 'Scheduled shift end';
  -- Only notes saved during THIS shift. The Updates box keeps old text between shifts, so an older note is not this shift's update.
  select body into nb from notes where caregiver = new.caregiver and updated_at >= new.in_at;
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
