-- Discussion threads on the Bengaluru Libraries pages.
-- Anyone can read; only signed-in users can post, as themselves; authors can delete their own comments.

create table if not exists public.library_comments (
  id uuid primary key default gen_random_uuid(),
  library_id text not null check (char_length(library_id) between 1 and 200),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists library_comments_library_created_idx
  on public.library_comments (library_id, created_at desc);

alter table public.library_comments enable row level security;

drop policy if exists "Anyone can read library comments" on public.library_comments;
create policy "Anyone can read library comments"
  on public.library_comments for select
  to anon, authenticated
  using (true);

drop policy if exists "Signed-in users post as themselves" on public.library_comments;
create policy "Signed-in users post as themselves"
  on public.library_comments for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Authors delete their own comments" on public.library_comments;
create policy "Authors delete their own comments"
  on public.library_comments for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- No update policy: comments can't be edited after posting, only deleted.

-- Only expose the columns the app needs. user_id is kept so the app can show a delete
-- button on your own comments; it is a random id, not an email.
revoke all on public.library_comments from anon, authenticated;
grant select (id, library_id, user_id, display_name, body, created_at) on public.library_comments to anon, authenticated;
grant insert (library_id, display_name, body) on public.library_comments to authenticated;
grant delete on public.library_comments to authenticated;

-- Simple flood control: at most 10 comments per user per minute.
create or replace function public.library_comments_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*) from public.library_comments
    where user_id = new.user_id and created_at > now() - interval '1 minute'
  ) >= 10 then
    raise exception 'Too many comments in a short time. Please wait a minute.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists library_comments_rate_limit on public.library_comments;
create trigger library_comments_rate_limit
  before insert on public.library_comments
  for each row execute function public.library_comments_rate_limit();

-- Live updates for open library pages.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.library_comments;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
