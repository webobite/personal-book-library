-- Bookshelf online mode.
--
-- Everything here is protected by Row Level Security (RLS). The browser only ever holds the
-- project's public "anon" key, so these policies are the security boundary: a signed-in person
-- can read and change only their own library, and sees other people only through the
-- functions at the end, which return display names and statuses and never emails.
--
-- Tables
--   profiles              one row per person: display name, role, disabled, last seen
--   records               the private library, synced from the browser (books, notes, history, covers)
--   reading_lists         recommendation lists; shareable by an unguessable link
--   reading_list_items
--   community_posts       book recommendations every signed-in reader can see
--   conversations         one-to-one chats
--   messages
--   blocks                people you don't want messages from
-- Storage
--   covers bucket         private cover images, one folder per person

------------------------------------------------------------------------------------------------
-- Profiles
------------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (char_length(display_name) between 2 and 40
           and display_name = btrim(display_name)
           and display_name !~ '[[:cntrl:]]'),
  role text not null default 'member' check (role in ('member', 'admin')),
  disabled boolean not null default false,
  -- Shown in the members list. People can hide themselves; admins still see everyone.
  listed boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Display names are unique regardless of case, so nobody can pose as someone else.
create unique index profiles_display_name_key on public.profiles (lower(display_name));

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
-- Role, disabled and last_seen_at can't be written by anyone through the API.
grant insert (id, display_name, listed) on public.profiles to authenticated;
grant update (display_name, listed) on public.profiles to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Helpers used by policies. SECURITY DEFINER so they can read profiles other than the caller's,
-- and each returns only a yes or no.
create function public.is_active_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and not p.disabled)
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin' and not p.disabled)
$$;

create function public.is_disabled(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.disabled from public.profiles p where p.id = p_user), false)
$$;

------------------------------------------------------------------------------------------------
-- Private library sync
------------------------------------------------------------------------------------------------

create table public.records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  collection text not null check (collection in ('books', 'bookNotes', 'readingActivity', 'bookCovers')),
  id text not null check (char_length(id) between 1 and 100),
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 65536),
  -- When the change was made on the device. The newest change wins.
  client_updated_at timestamptz not null,
  -- Deleted rows stay as empty markers so other devices learn about the delete.
  deleted boolean not null default false,
  -- When the server stored it. Devices ask for everything changed since their last look.
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, collection, id)
);

create index records_user_updated on public.records (user_id, updated_at);
-- The same ISBN can't be on two of your books.
create unique index records_book_isbn_key on public.records (user_id, (data ->> 'isbn'))
  where collection = 'books' and not deleted and data ? 'isbn';

create function public.records_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id or new.collection <> old.collection or new.id <> old.id then
      raise exception 'A record''s owner, collection and id cannot change.' using errcode = '42501';
    end if;
    -- An older change never overwrites a newer one; it is quietly skipped.
    if new.client_updated_at < old.client_updated_at then
      return null;
    end if;
  end if;
  if new.deleted then
    new.data := '{}'::jsonb; -- a delete removes the content, not just hides it
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;

create trigger records_before_write before insert or update on public.records
  for each row execute function public.records_before_write();

-- Generous limits that stop one account from filling the free database.
create function public.records_enforce_limits() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1
    from public.records r
    where r.user_id in (select distinct n.user_id from new_rows n)
    group by r.user_id, r.collection
    having count(*) > case r.collection
      when 'books' then 20000
      when 'bookCovers' then 5000
      else 200000
    end
  ) then
    raise exception 'This account has reached its storage limit.' using errcode = '54000';
  end if;
  return null;
end $$;

create trigger records_enforce_limits after insert on public.records
  referencing new table as new_rows
  for each statement execute function public.records_enforce_limits();

alter table public.records enable row level security;
alter table public.records force row level security;

revoke all on public.records from anon, authenticated;
-- No DELETE: deletes are markers, and removing an account removes everything.
grant select, insert, update on public.records to authenticated;

create policy records_select_own on public.records
  for select to authenticated using (user_id = (select auth.uid()));
create policy records_insert_own on public.records
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy records_update_own on public.records
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------------------------------------
-- Cover images: a private bucket with one folder per person (covers/<user id>/<cover id>)
------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy covers_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy covers_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy covers_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy covers_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = (select auth.uid())::text);

------------------------------------------------------------------------------------------------
-- Book snapshots
-- Lists, posts and messages copy a few fields of a book. They never point at the private
-- library, so sharing a book shares only what you can see on the screen when you share it.
------------------------------------------------------------------------------------------------

create function public.valid_book_snapshot(p_title text, p_authors text[], p_isbn text, p_cover_url text)
returns boolean language sql immutable set search_path = '' as $$
  select char_length(btrim(p_title)) between 1 and 500
     and cardinality(p_authors) between 1 and 20
     and array_position(p_authors, null) is null
     and char_length(array_to_string(p_authors, '')) <= 2000
     and (p_isbn is null or p_isbn ~ '^97[89][0-9]{10}$')
     and (p_cover_url is null or (p_cover_url ~ '^https://[^\s]+$' and char_length(p_cover_url) <= 2048))
$$;

------------------------------------------------------------------------------------------------
-- Recommendation lists
------------------------------------------------------------------------------------------------

create table public.reading_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  -- Set only by share_list(). 128 random bits, so links can't be guessed.
  share_slug text unique check (share_slug ~ '^[0-9a-f]{32}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index reading_lists_owner on public.reading_lists (owner_id, updated_at desc);

create trigger reading_lists_touch before update on public.reading_lists
  for each row execute function public.touch_updated_at();

create table public.reading_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.reading_lists (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position integer not null default 0 check (position between 0 and 100000),
  title text not null,
  authors text[] not null,
  isbn text,
  cover_url text,
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  check (public.valid_book_snapshot(title, authors, isbn, cover_url))
);

create index reading_list_items_list on public.reading_list_items (list_id, position);

alter table public.reading_lists enable row level security;
alter table public.reading_lists force row level security;
alter table public.reading_list_items enable row level security;
alter table public.reading_list_items force row level security;

revoke all on public.reading_lists, public.reading_list_items from anon, authenticated;
grant select, delete on public.reading_lists to authenticated;
grant insert (title, description) on public.reading_lists to authenticated;
grant update (title, description) on public.reading_lists to authenticated;
grant select, delete on public.reading_list_items to authenticated;
grant insert (list_id, position, title, authors, isbn, cover_url, note) on public.reading_list_items to authenticated;
grant update (position, note) on public.reading_list_items to authenticated;

create policy lists_select_own on public.reading_lists
  for select to authenticated using (owner_id = (select auth.uid()));
create policy lists_insert_own on public.reading_lists
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy lists_update_own on public.reading_lists
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy lists_delete_own on public.reading_lists
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy list_items_select_own on public.reading_list_items
  for select to authenticated using (owner_id = (select auth.uid()));
create policy list_items_insert_own on public.reading_list_items
  for insert to authenticated with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.reading_lists l where l.id = list_id and l.owner_id = (select auth.uid()))
  );
create policy list_items_update_own on public.reading_list_items
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy list_items_delete_own on public.reading_list_items
  for delete to authenticated using (owner_id = (select auth.uid()));

-- A change to a list's books counts as a change to the list.
create function public.reading_list_items_touch_list() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.reading_lists set updated_at = now()
  where id in (select list_id from changed);
  return null;
end $$;

create trigger reading_list_items_touch_ins after insert on public.reading_list_items
  referencing new table as changed for each statement execute function public.reading_list_items_touch_list();
create trigger reading_list_items_touch_upd after update on public.reading_list_items
  referencing new table as changed for each statement execute function public.reading_list_items_touch_list();
create trigger reading_list_items_touch_del after delete on public.reading_list_items
  referencing old table as changed for each statement execute function public.reading_list_items_touch_list();

create function public.reading_lists_enforce_limits() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.reading_lists l
    where l.owner_id in (select distinct n.owner_id from new_rows n)
    group by l.owner_id having count(*) > 200
  ) then
    raise exception 'You can have up to 200 lists.' using errcode = '54000';
  end if;
  return null;
end $$;

create trigger reading_lists_enforce_limits after insert on public.reading_lists
  referencing new table as new_rows for each statement execute function public.reading_lists_enforce_limits();

create function public.reading_list_items_enforce_limits() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.reading_list_items i
    where i.list_id in (select distinct n.list_id from new_rows n)
    group by i.list_id having count(*) > 500
  ) then
    raise exception 'A list can hold up to 500 books.' using errcode = '54000';
  end if;
  return null;
end $$;

create trigger reading_list_items_enforce_limits after insert on public.reading_list_items
  referencing new table as new_rows for each statement execute function public.reading_list_items_enforce_limits();

-- Turns on link sharing and returns the link's code. Calling it again returns the same code.
create function public.share_list(p_list_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_slug text;
begin
  update public.reading_lists
     set share_slug = coalesce(share_slug, replace(gen_random_uuid()::text, '-', ''))
   where id = p_list_id and owner_id = (select auth.uid())
  returning share_slug into v_slug;
  if v_slug is null then
    raise exception 'List not found.' using errcode = 'P0002';
  end if;
  return v_slug;
end $$;

-- Turns link sharing off. The old link stops working; sharing again makes a new one.
create function public.unshare_list(p_list_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.reading_lists set share_slug = null
   where id = p_list_id and owner_id = (select auth.uid());
  if not found then
    raise exception 'List not found.' using errcode = 'P0002';
  end if;
end $$;

-- What anyone with the link sees: the list, its books and the owner's display name. Nothing else.
create function public.get_shared_list(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', l.title,
    'description', l.description,
    'ownerName', coalesce(p.display_name, 'A reader'),
    'updatedAt', l.updated_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'title', i.title, 'authors', to_jsonb(i.authors), 'isbn', i.isbn,
               'coverUrl', i.cover_url, 'note', i.note)
             order by i.position, i.created_at)
      from public.reading_list_items i where i.list_id = l.id
    ), '[]'::jsonb)
  )
  from public.reading_lists l
  left join public.profiles p on p.id = l.owner_id
  where p_slug ~ '^[0-9a-f]{32}$'
    and l.share_slug = p_slug
    and not coalesce(p.disabled, false)
$$;

------------------------------------------------------------------------------------------------
-- Community recommendations
------------------------------------------------------------------------------------------------

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  authors text[] not null,
  isbn text,
  cover_url text,
  note text not null check (char_length(btrim(note)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (public.valid_book_snapshot(title, authors, isbn, cover_url))
);

create index community_posts_created on public.community_posts (created_at desc);
create index community_posts_author on public.community_posts (author_id, created_at desc);

alter table public.community_posts enable row level security;
alter table public.community_posts force row level security;

revoke all on public.community_posts from anon, authenticated;
grant select, delete on public.community_posts to authenticated;
grant insert (title, authors, isbn, cover_url, note) on public.community_posts to authenticated;

-- Reading the feed goes through community_feed(), which adds display names.
create policy posts_select_own on public.community_posts
  for select to authenticated using (author_id = (select auth.uid()) or (select public.is_admin()));
create policy posts_insert_member on public.community_posts
  for insert to authenticated with check (author_id = (select auth.uid()) and (select public.is_active_member()));
-- Your own posts, or any post if you're an admin (moderation).
create policy posts_delete_own_or_admin on public.community_posts
  for delete to authenticated using (author_id = (select auth.uid()) or (select public.is_admin()));

create function public.community_posts_rate_limit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.community_posts
       where author_id = new.author_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You can share up to 20 recommendations a day.' using errcode = '54000';
  end if;
  return new;
end $$;

create trigger community_posts_rate_limit before insert on public.community_posts
  for each row execute function public.community_posts_rate_limit();

create function public.community_feed(p_before timestamptz default null, p_limit integer default 30)
returns table (
  id uuid, title text, authors text[], isbn text, cover_url text, note text,
  created_at timestamptz, author_id uuid, author_name text, is_mine boolean
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, c.authors, c.isbn, c.cover_url, c.note, c.created_at,
         c.author_id, p.display_name, c.author_id = (select auth.uid())
  from public.community_posts c
  join public.profiles p on p.id = c.author_id
  where (select public.is_active_member())
    and not p.disabled
    and (p_before is null or c.created_at < p_before)
  order by c.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;

------------------------------------------------------------------------------------------------
-- Members and presence
------------------------------------------------------------------------------------------------

-- Online means the app was open in the last two minutes.
create function public.presence_status(p_disabled boolean, p_last_seen timestamptz) returns text
language sql stable set search_path = '' as $$
  select case
    when p_disabled then 'disabled'
    when p_last_seen > now() - interval '2 minutes' then 'online'
    else 'offline'
  end
$$;

-- Called every minute while the app is open.
create function public.heartbeat() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now() where id = (select auth.uid())
$$;

create function public.community_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not (select public.is_active_member()) then null else jsonb_build_object(
    'members', count(*),
    'online', count(*) filter (where public.presence_status(disabled, last_seen_at) = 'online'),
    'offline', count(*) filter (where public.presence_status(disabled, last_seen_at) = 'offline'),
    'disabled', count(*) filter (where disabled)
  ) end
  from public.profiles
$$;

create function public.list_members(p_query text default null, p_limit integer default 50)
returns table (id uuid, display_name text, status text, is_admin boolean, is_me boolean, last_seen_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, public.presence_status(p.disabled, p.last_seen_at),
         p.role = 'admin', p.id = (select auth.uid()),
         -- Exact times only for admins; everyone else sees the status.
         case when (select public.is_admin()) then p.last_seen_at end
  from public.profiles p
  where (select public.is_active_member())
    and (p.listed or p.id = (select auth.uid()) or (select public.is_admin()))
    and (p_query is null or btrim(p_query) = ''
         or strpos(lower(p.display_name), lower(left(btrim(p_query), 40))) > 0)
  order by (public.presence_status(p.disabled, p.last_seen_at) = 'online') desc, lower(p.display_name)
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;

-- Admins can disable or re-enable a member. Disabled members can't post, message or share,
-- and their posts and shared lists are hidden. Admins can't disable themselves or other admins.
create function public.admin_set_disabled(p_user uuid, p_disabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Only admins can do that.' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'You can''t disable yourself.' using errcode = '42501';
  end if;
  update public.profiles set disabled = p_disabled where id = p_user and role <> 'admin';
  if not found then
    raise exception 'Member not found, or they are an admin.' using errcode = 'P0002';
  end if;
end $$;

------------------------------------------------------------------------------------------------
-- Chat
------------------------------------------------------------------------------------------------

create table public.blocks (
  blocker_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocks enable row level security;
alter table public.blocks force row level security;
revoke all on public.blocks from anon, authenticated;
grant select, delete on public.blocks to authenticated;
grant insert (blocked_id) on public.blocks to authenticated;
create policy blocks_own on public.blocks
  for all to authenticated
  using (blocker_id = (select auth.uid()))
  with check (blocker_id = (select auth.uid()));

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  a_read_at timestamptz,
  b_read_at timestamptz,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);

create index conversations_user_b on public.conversations (user_b);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  -- An optional book recommendation sent with the message.
  book_title text,
  book_authors text[],
  book_isbn text,
  book_cover_url text,
  created_at timestamptz not null default now(),
  check (char_length(btrim(body)) > 0 or book_title is not null),
  check (book_title is null or public.valid_book_snapshot(book_title, book_authors, book_isbn, book_cover_url)),
  check (book_title is not null or (book_authors is null and book_isbn is null and book_cover_url is null))
);

create index messages_conversation on public.messages (conversation_id, created_at);
create index messages_sender_created on public.messages (sender_id, created_at desc);

create function public.is_conversation_member(p_conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation and (select auth.uid()) in (c.user_a, c.user_b)
  )
$$;

-- You can write in a conversation you're part of, while neither of you is disabled
-- and neither has blocked the other.
create function public.can_send_in(p_conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.conversations c
    join public.profiles me on me.id = (select auth.uid())
    join public.profiles other on other.id = case when c.user_a = me.id then c.user_b else c.user_a end
    where c.id = p_conversation
      and me.id in (c.user_a, c.user_b)
      and not me.disabled
      and not other.disabled
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = me.id and b.blocked_id = other.id)
           or (b.blocker_id = other.id and b.blocked_id = me.id)
      )
  )
$$;

alter table public.conversations enable row level security;
alter table public.conversations force row level security;
alter table public.messages enable row level security;
alter table public.messages force row level security;

revoke all on public.conversations, public.messages from anon, authenticated;
-- Conversations are made by start_conversation() and marked read by mark_conversation_read().
grant select on public.conversations to authenticated;
grant select, delete on public.messages to authenticated;
grant insert (conversation_id, body, book_title, book_authors, book_isbn, book_cover_url) on public.messages to authenticated;

create policy conversations_select_member on public.conversations
  for select to authenticated using ((select auth.uid()) in (user_a, user_b));

create policy messages_select_member on public.messages
  for select to authenticated using ((select public.is_conversation_member(conversation_id)));
create policy messages_insert_member on public.messages
  for insert to authenticated with check (
    sender_id = (select auth.uid()) and (select public.can_send_in(conversation_id))
  );
-- You can take back a message you sent.
create policy messages_delete_own on public.messages
  for delete to authenticated using (sender_id = (select auth.uid()));

create function public.messages_rate_limit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.messages
       where sender_id = new.sender_id and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'You''re sending messages too quickly. Wait a minute and try again.' using errcode = '54000';
  end if;
  return new;
end $$;

create trigger messages_rate_limit before insert on public.messages
  for each row execute function public.messages_rate_limit();

create function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations
     set last_message_at = new.created_at,
         a_read_at = case when user_a = new.sender_id then new.created_at else a_read_at end,
         b_read_at = case when user_b = new.sender_id then new.created_at else b_read_at end
   where id = new.conversation_id;
  return null;
end $$;

create trigger messages_after_insert after insert on public.messages
  for each row execute function public.messages_after_insert();

-- Opens (or finds) the conversation with another member and returns its id.
create function public.start_conversation(p_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_id uuid;
begin
  if v_me is null or not (select public.is_active_member()) then
    raise exception 'Set up your profile first.' using errcode = '42501';
  end if;
  if p_other is null or p_other = v_me then
    raise exception 'Choose someone else to message.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_other and not p.disabled) then
    raise exception 'That member isn''t available.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.blocks b
             where (b.blocker_id = v_me and b.blocked_id = p_other)
                or (b.blocker_id = p_other and b.blocked_id = v_me)) then
    raise exception 'You can''t message this member.' using errcode = '42501';
  end if;
  insert into public.conversations (user_a, user_b)
  values (least(v_me, p_other), greatest(v_me, p_other))
  on conflict (user_a, user_b) do nothing;
  select c.id into v_id from public.conversations c
   where c.user_a = least(v_me, p_other) and c.user_b = greatest(v_me, p_other);
  return v_id;
end $$;

create function public.mark_conversation_read(p_conversation uuid) returns void
language sql security definer set search_path = '' as $$
  update public.conversations
     set a_read_at = case when user_a = (select auth.uid()) then now() else a_read_at end,
         b_read_at = case when user_b = (select auth.uid()) then now() else b_read_at end
   where id = p_conversation and (select auth.uid()) in (user_a, user_b)
$$;

create function public.my_conversations()
returns table (
  id uuid, other_id uuid, other_name text, other_status text,
  last_message_at timestamptz, last_message text, unread integer, blocked boolean
)
language sql stable security definer set search_path = '' as $$
  select c.id, o.id, o.display_name, public.presence_status(o.disabled, o.last_seen_at),
         c.last_message_at,
         (select left(coalesce(nullif(btrim(m.body), ''), 'Recommended: ' || m.book_title), 140)
            from public.messages m where m.conversation_id = c.id
            order by m.created_at desc limit 1),
         (select count(*)::integer from public.messages m
           where m.conversation_id = c.id
             and m.sender_id <> (select auth.uid())
             and m.created_at > coalesce(case when c.user_a = (select auth.uid()) then c.a_read_at else c.b_read_at end, '-infinity')),
         exists (select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = o.id)
  from public.conversations c
  join public.profiles o on o.id = case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
  where (select auth.uid()) in (c.user_a, c.user_b)
  order by c.last_message_at desc nulls last, c.created_at desc
$$;

------------------------------------------------------------------------------------------------
-- Leaving
------------------------------------------------------------------------------------------------

-- Deletes the caller's account and, through the foreign keys, everything they stored:
-- library, lists, posts, messages and profile. Cover files are removed by the app first.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  delete from auth.users where id = (select auth.uid());
end $$;

------------------------------------------------------------------------------------------------
-- Function permissions. Postgres lets everyone run new functions by default, and Supabase also
-- grants them to its API roles, so close every one and open only what the app calls.
------------------------------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.is_active_member(), public.is_admin(), public.is_disabled(uuid),
  public.is_conversation_member(uuid), public.can_send_in(uuid),
  public.valid_book_snapshot(text, text[], text, text), public.presence_status(boolean, timestamptz),
  public.share_list(uuid), public.unshare_list(uuid),
  public.community_feed(timestamptz, integer), public.community_stats(),
  public.list_members(text, integer), public.heartbeat(), public.admin_set_disabled(uuid, boolean),
  public.start_conversation(uuid), public.mark_conversation_read(uuid), public.my_conversations(),
  public.delete_my_account()
to authenticated;

-- The only thing someone without an account can do: open a shared list by its link.
grant execute on function public.get_shared_list(text) to anon, authenticated;
