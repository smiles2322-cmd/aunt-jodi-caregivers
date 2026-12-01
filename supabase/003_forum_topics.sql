-- Forum topic board: caregivers can create topics. Same model: RLS forced, no grants, SECURITY DEFINER RPCs only.
create table if not exists public.forum_topics (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 48),
  title text not null check (char_length(title) between 3 and 80),
  description text not null default '' check (char_length(description) <= 200),
  builtin boolean not null default false,
  pinned boolean not null default false,
  created_by text references public.caregivers(name) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists forum_topics_title_uq on public.forum_topics (lower(btrim(title)));
alter table public.forum_topics enable row level security;
alter table public.forum_topics force row level security;
revoke all on public.forum_topics from anon, authenticated, public;

insert into public.forum_topics(slug, title, description, builtin, pinned) values
  ('prayer', 'Prayer requests', 'Share prayer requests for Aunt Jodi, your family, and each other.', true, true),
  ('app', 'The app (Technical issues, Q&A, suggestions, etc.)', 'Something not working, a question about the app, or an idea to make it better? Post it here.', true, true)
on conflict (slug) do nothing;

alter table public.forum_posts drop constraint if exists forum_posts_topic_check;
alter table public.forum_posts drop constraint if exists forum_posts_topic_fkey;
alter table public.forum_posts add constraint forum_posts_topic_fkey foreign key (topic) references public.forum_topics(slug) on delete cascade;

create or replace function public._ajc_member(p_token text) returns public.caregivers
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token);
begin
  if c.pin_temp then perform _ajc_err('must_change'); end if;
  return c;
end $$;
revoke execute on function public._ajc_member(text) from public, anon, authenticated;

create or replace function public.ajc_forum_topics(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  return coalesce((select jsonb_agg(jsonb_build_object(
      'slug', t.slug, 'title', t.title, 'description', t.description, 'builtin', t.builtin, 'pinned', t.pinned,
      'created_by', t.created_by, 'created_at', t.created_at, 'mine', t.created_by = c.name,
      'posts', (select count(*) from forum_posts p where p.topic = t.slug),
      'last_at', coalesce((select max(p.created_at) from forum_posts p where p.topic = t.slug), t.created_at))
    order by t.pinned desc, t.builtin desc, coalesce((select max(p.created_at) from forum_posts p where p.topic = t.slug), t.created_at) desc)
    from forum_topics t), '[]'::jsonb);
end $$;

create or replace function public.ajc_forum_topic_create(p_token text, p_title text, p_description text, p_body text default null, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token);
  t text := regexp_replace(btrim(coalesce(p_title,'')), '\s+', ' ', 'g');
  d text := btrim(coalesce(p_description,''));
  b text := btrim(coalesce(p_body,''));
  s text;
begin
  perform _ajc_self(c, p_target);
  if char_length(t) < 3 or char_length(t) > 80 or char_length(d) > 200 or char_length(b) > 2000 then perform _ajc_err('bad_input'); end if;
  s := left(btrim(regexp_replace(lower(t), '[^a-z0-9]+', '-', 'g'), '-'), 40);
  s := btrim(s, '-');
  if char_length(s) < 2 then s := 'topic-' || substr(md5(t || clock_timestamp()::text), 1, 6); end if;
  if s in ('daily', 'new', 'topics') or exists (select 1 from forum_topics where slug = s or lower(btrim(title)) = lower(t)) then
    perform _ajc_err('duplicate');
  end if;
  insert into forum_topics(slug, title, description, created_by) values (s, t, d, c.name);
  if char_length(b) > 0 then insert into forum_posts(topic, author, body) values (s, c.name, b); end if;
  return jsonb_build_object('ok', true, 'slug', s);
end $$;

-- Delete a topic (and its posts): its creator, or the admin. Built-in topics: admin only.
create or replace function public.ajc_forum_topic_delete(p_token text, p_slug text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token); t public.forum_topics;
begin
  select * into t from forum_topics where slug = p_slug;
  if not found then perform _ajc_err('not_found'); end if;
  if c.role <> 'admin' and (t.builtin or t.created_by is distinct from c.name) then perform _ajc_err('forbidden'); end if;
  delete from forum_topics where slug = p_slug;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.ajc_forum_topic_pin(p_token text, p_slug text, p_pinned boolean) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token);
begin
  if c.role <> 'admin' then perform _ajc_err('forbidden'); end if;
  update forum_topics set pinned = coalesce(p_pinned, false) where slug = p_slug;
  if not found then perform _ajc_err('not_found'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Topic posts: now any existing topic.
create or replace function public.ajc_forum_list(p_token text, p_topic text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_member(p_token); t public.forum_topics;
begin
  select * into t from forum_topics where slug = p_topic;
  if not found then perform _ajc_err('not_found'); end if;
  return jsonb_build_object('topic', p_topic,
    'meta', jsonb_build_object('slug', t.slug, 'title', t.title, 'description', t.description, 'builtin', t.builtin, 'pinned', t.pinned, 'created_by', t.created_by, 'created_at', t.created_at, 'mine', t.created_by = c.name),
    'posts', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'author', p.author, 'body', p.body, 'pinned', p.pinned, 'at', p.created_at,
      'mine', p.author = c.name,
      'replies', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'author', r.author, 'body', r.body, 'at', r.created_at, 'mine', r.author = c.name) order by r.created_at)
                           from forum_posts r where r.parent = p.id), '[]'::jsonb))
      order by p.pinned desc, p.created_at desc)
    from forum_posts p where p.topic = p_topic and p.parent is null), '[]'::jsonb));
end $$;

create or replace function public.ajc_forum_post(p_token text, p_topic text, p_body text, p_parent uuid default null, p_target text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c public.caregivers := _ajc_session(p_token); b text := btrim(coalesce(p_body,'')); pid uuid; ptopic text; pparent uuid;
begin
  perform _ajc_self(c, p_target);
  if char_length(b) < 1 or char_length(b) > 2000 then perform _ajc_err('bad_input'); end if;
  if not exists (select 1 from forum_topics where slug = p_topic) then perform _ajc_err('not_found'); end if;
  if p_parent is not null then
    select topic, parent into ptopic, pparent from forum_posts where id = p_parent;
    if not found then perform _ajc_err('not_found'); end if;
    if ptopic <> p_topic or pparent is not null then perform _ajc_err('bad_input'); end if;
  end if;
  insert into forum_posts(topic, parent, author, body) values (p_topic, p_parent, c.name, b) returning id into pid;
  return jsonb_build_object('ok', true, 'id', pid);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'ajc\_forum%' loop
    execute format('revoke execute on function %s from public, authenticated', f.sig);
    execute format('grant execute on function %s to anon', f.sig);
  end loop;
end $$;
