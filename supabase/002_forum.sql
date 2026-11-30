-- Forum: Prayer requests and The app (team-only threads). Same model as 001: RLS forced, no grants,
-- only SECURITY DEFINER ajc_* functions that check the session; author is always the session's caregiver.
create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  topic text not null check (topic in ('prayer','app')),
  parent uuid references public.forum_posts(id) on delete cascade,
  author text not null references public.caregivers(name) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists forum_posts_topic_idx on public.forum_posts(topic, created_at desc);
create index if not exists forum_posts_parent_idx on public.forum_posts(parent);
alter table public.forum_posts enable row level security;
alter table public.forum_posts force row level security;
revoke all on public.forum_posts from anon, authenticated, public;

-- Read a topic (any unlocked caregiver; a temporary PIN must be changed first).
create or replace function public.ajc_forum_list(p_token text, p_topic text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  if c.pin_temp then perform _ajc_err('must_change'); end if;
  if p_topic not in ('prayer','app') then perform _ajc_err('bad_input'); end if;
  return jsonb_build_object('topic', p_topic, 'posts', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'author', p.author, 'body', p.body, 'pinned', p.pinned, 'at', p.created_at,
      'mine', p.author = c.name,
      'replies', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'author', r.author, 'body', r.body, 'at', r.created_at, 'mine', r.author = c.name) order by r.created_at)
                           from forum_posts r where r.parent = p.id), '[]'::jsonb))
      order by p.pinned desc, p.created_at desc)
    from forum_posts p where p.topic = p_topic and p.parent is null), '[]'::jsonb));
end $$;

-- New post or reply. Always written as the session's caregiver; p_target other than self is refused.
create or replace function public.ajc_forum_post(p_token text, p_topic text, p_body text, p_parent uuid default null, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token); b text := btrim(coalesce(p_body,'')); pid uuid; ptopic text; pparent uuid;
begin
  perform _ajc_self(c, p_target);
  if p_topic not in ('prayer','app') or char_length(b) < 1 or char_length(b) > 2000 then perform _ajc_err('bad_input'); end if;
  if p_parent is not null then
    select topic, parent into ptopic, pparent from forum_posts where id = p_parent;
    if not found then perform _ajc_err('not_found'); end if;
    if ptopic <> p_topic or pparent is not null then perform _ajc_err('bad_input'); end if;
  end if;
  insert into forum_posts(topic, parent, author, body) values (p_topic, p_parent, c.name, b) returning id into pid;
  return jsonb_build_object('ok', true, 'id', pid);
end $$;

-- Delete: your own post/reply, or anything if you are the admin (moderation). Replies go with their post.
create or replace function public.ajc_forum_delete(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token); a text;
begin
  if c.pin_temp then perform _ajc_err('must_change'); end if;
  select author into a from forum_posts where id = p_id;
  if not found then perform _ajc_err('not_found'); end if;
  if a <> c.name and c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  delete from forum_posts where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Pin / unpin a top-level post (admin only).
create or replace function public.ajc_forum_pin(p_token text, p_id uuid, p_pinned boolean) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  if c.role <> 'admin' or c.pin_temp then perform _ajc_err('forbidden'); end if;
  update forum_posts set pinned = coalesce(p_pinned, false) where id = p_id and parent is null;
  if not found then perform _ajc_err('not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.ajc_forum_list(text,text), public.ajc_forum_post(text,text,text,uuid,text),
  public.ajc_forum_delete(text,uuid), public.ajc_forum_pin(text,uuid,boolean) from public, authenticated;
grant execute on function public.ajc_forum_list(text,text), public.ajc_forum_post(text,text,text,uuid,text),
  public.ajc_forum_delete(text,uuid), public.ajc_forum_pin(text,uuid,boolean) to anon;
