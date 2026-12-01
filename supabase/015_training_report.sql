-- 015 (t67u): Jodi-only training & quiz-pass report (no phones, emails or PIN hashes).
-- Used by /api/admin/training and the Admin Print Center. Does not change existing training rows.
create or replace function public.ajc_training_report(p_token text) returns jsonb
language plpgsql security definer set search_path = public set timezone = 'America/Chicago' as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  if c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  return jsonb_build_object(
    'at', now(),
    'pass_score', 80,
    'modules', jsonb_build_array(
      jsonb_build_object('id', 'cpr', 'name', 'Adult First Aid, CPR, and AED'),
      jsonb_build_object('id', 'fire', 'name', 'Home Fire Safety and Evacuation')),
    'caregivers', coalesce((select jsonb_agg(jsonb_build_object(
        'name', cg.name, 'role', cg.role,
        'modules', coalesce((select jsonb_agg(jsonb_build_object(
            'id', t.module, 'score', t.quiz_score, 'passed', coalesce(t.quiz_score, 0) >= 80,
            'passed_at', t.passed_at, 'lessons_done', t.lessons_done)
          order by t.module) from training t where t.caregiver = cg.name), '[]'::jsonb))
      order by cg.sort) from caregivers cg where not coalesce(cg.is_test, false)), '[]'::jsonb));
end $$;
revoke execute on function public.ajc_training_report(text) from public, authenticated;
grant execute on function public.ajc_training_report(text) to anon;
