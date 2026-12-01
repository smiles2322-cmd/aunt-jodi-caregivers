-- 014 (t66u): Jodi-only Print Center data. Returns schedule, shift notes/handoffs, meds, signed checklists and
-- forum topics. Never includes phone numbers, emails, PIN hashes or other contact details.
create or replace function public.ajc_print_data(p_token text, p_range text default '7') returns jsonb
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare c public.caregivers := _ajc_member(p_token);
  rng text := lower(btrim(coalesce(p_range, '7')));
  since timestamptz;
begin
  if c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  if rng not in ('today', '7', '30', 'all') then perform _ajc_err('bad_input'); end if;
  since := case rng
    when 'today' then date_trunc('day', timezone('America/Chicago', now())) at time zone 'America/Chicago'
    when '7' then now() - interval '7 days'
    when '30' then now() - interval '30 days'
    else timestamptz 'epoch' end;
  return jsonb_build_object(
    'printed_at', now(),
    'range', rng,
    'since', since,
    'schedule', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'weekday', s.weekday, 'start', to_char(s.start_time, 'HH24:MI'),
        'end', to_char(s.end_time, 'HH24:MI'), 'label', s.label, 'caregiver', s.caregiver)
      order by s.weekday, s.start_time, s.caregiver) from schedule s), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object(
        'caregiver', cg.name, 'role', cg.role,
        'body', coalesce(n.body, ''), 'updated_at', n.updated_at,
        'log', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'text', l.text) order by l.at)
                         from (select at, text from shift_log l where l.caregiver = cg.name and l.at >= since order by at desc limit 80) l), '[]'::jsonb))
      order by cg.sort)
      from caregivers cg
      left join notes n on n.caregiver = cg.name
      where coalesce(cg.is_test, false) = false
        and (coalesce(n.updated_at, timestamptz 'epoch') >= since
             or exists (select 1 from shift_log l where l.caregiver = cg.name and l.at >= since)
             or (rng = 'all' and coalesce(n.body, '') <> ''))), '[]'::jsonb),
    'handoffs', coalesce((select jsonb_agg(jsonb_build_object(
        'from', h.from_caregiver, 'to', h.to_caregiver, 'at', h.at, 'auto', h.auto, 'notes', h.notes, 'quick', h.quick)
      order by h.at desc)
      from handoffs h
      where h.at >= since
        and not exists (select 1 from caregivers t where t.is_test and t.name in (h.from_caregiver, h.to_caregiver))), '[]'::jsonb),
    'meds', (select jsonb_build_object(
      'lorazepam', jsonb_build_object('every_h', 8,
        'last', case when lz.id is null then null else jsonb_build_object('at', lz.given_at, 'by', lz.caregiver, 'note', lz.note, 'source', lz.source, 'med', 'lorazepam') end,
        'due', lz.given_at + interval '8 hours'),
      'rotation', jsonb_build_object('every_h', 4,
        'last', case when rot.id is null then null else jsonb_build_object('med', rot.med, 'at', rot.given_at, 'by', rot.caregiver, 'note', rot.note, 'source', rot.source) end,
        'next_med', case rot.med when 'hydrocodone' then 'morphine' when 'morphine' then 'hydrocodone' else null end,
        'due', rot.given_at + interval '4 hours'),
      'log', coalesce((select jsonb_agg(jsonb_build_object('med', l.med, 'at', l.given_at, 'by', l.caregiver, 'note', l.note, 'source', l.source) order by l.given_at desc)
                       from (select * from med_log m
                             where m.given_at >= since
                               and not exists (select 1 from caregivers t where t.is_test and t.name = m.caregiver)
                             order by m.given_at desc limit 80) l), '[]'::jsonb))
      from (select 1) _x
      left join lateral (select * from med_log m where m.med = 'lorazepam'
              and not exists (select 1 from caregivers t where t.is_test and t.name = m.caregiver)
            order by given_at desc limit 1) lz on true
      left join lateral (select * from med_log m where m.med in ('morphine','hydrocodone')
              and not exists (select 1 from caregivers t where t.is_test and t.name = m.caregiver)
            order by given_at desc limit 1) rot on true),
    'signatures', coalesce((select jsonb_agg(jsonb_build_object(
        'caregiver', s.caregiver, 'initials', s.initials, 'shift_date', s.shift_date,
        'start_time', s.start_time, 'end_time', s.end_time, 'at', s.at, 'done', s.done, 'total', s.total)
      order by s.at desc)
      from (select caregiver, initials, shift_date, start_time, end_time, at, done, total from signatures s
            where s.at >= since
              and not exists (select 1 from caregivers t where t.is_test and t.name = s.caregiver)
            order by s.at desc limit 40) s), '[]'::jsonb),
    'forum', coalesce((select jsonb_agg(jsonb_build_object(
        'slug', t.slug, 'title', t.title, 'description', t.description, 'pinned', t.pinned,
        'posts', coalesce((select jsonb_agg(jsonb_build_object(
            'author', p.author, 'body', p.body, 'pinned', p.pinned, 'at', p.created_at,
            'replies', coalesce((select jsonb_agg(jsonb_build_object('author', r.author, 'body', r.body, 'at', r.created_at) order by r.created_at)
                                 from forum_posts r where r.parent = p.id), '[]'::jsonb))
          order by p.pinned desc, p.created_at)
          from forum_posts p where p.topic = t.slug and p.parent is null), '[]'::jsonb))
      order by t.pinned desc, t.builtin desc, t.title)
      from forum_topics t), '[]'::jsonb)
  );
end $$;
revoke execute on function public.ajc_print_data(text, text) from public, authenticated;
grant execute on function public.ajc_print_data(text, text) to anon;
