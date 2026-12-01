-- 008: saves return the stored row + the Google Calendar outbox row, so the app can show
-- "Saved to database at h:mm" only after the database confirms it. Shift updates keep up to 2,000 characters.
create or replace function public.ajc_save_notes(p_token text, p_body text, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); n public.notes; q public.cal_updates;
begin
  perform _ajc_self(c, p_target);
  insert into notes(caregiver, body) values (c.name, left(coalesce(p_body,''), 20000))
    on conflict (caregiver) do update set body = excluded.body, updated_at = now()
    returning * into n;
  select * into q from cal_updates where kind = 'notes' and caregiver = c.name order by updated_at desc limit 1;
  return jsonb_build_object('ok', true,
    'saved', jsonb_build_object('caregiver', n.caregiver, 'body', n.body, 'updated_at', n.updated_at),
    'calendar', case when q.id is null then null else jsonb_build_object('source_key', q.source_key, 'queued_at', q.updated_at,
      'deleted', q.deleted, 'exact', q.body = n.body) end);
end $$;

create or replace function public.ajc_log(p_token text, p_text text, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.caregivers := _ajc_session(p_token); l public.shift_log; q public.cal_updates;
begin
  perform _ajc_self(c, p_target);
  if length(btrim(coalesce(p_text,''))) = 0 then perform _ajc_err('bad_input'); end if;
  insert into shift_log(caregiver, text) values (c.name, left(p_text, 2000)) returning * into l;
  select * into q from cal_updates where source_key = 'log:' || l.id;
  return jsonb_build_object('ok', true,
    'saved', jsonb_build_object('id', l.id, 'caregiver', l.caregiver, 'text', l.text, 'at', l.at),
    'calendar', case when q.id is null then null else jsonb_build_object('source_key', q.source_key, 'queued_at', q.updated_at, 'exact', q.body = l.text) end);
end $$;
