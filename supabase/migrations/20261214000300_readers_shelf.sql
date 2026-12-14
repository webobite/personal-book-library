-- Readers of Bengaluru shelf link.
--
-- A member can turn on a link to their shelf: the books they're reading, have finished or want to
-- read, with only each book's title and first author. Readers of Bengaluru
-- (https://github.com/webobite/readers-of-bengaluru) reads it by the link's code and shows it on the
-- member's profile there, so their city shelf follows their library without exporting files.
--
-- Notes, ratings, progress, dates, covers, emails and ids never leave through this link.
-- Stopping sharing makes the old link show nothing; sharing again makes a new one.
-- Run after 20261214000000_online_mode.sql. Safe to re-run.

alter table public.profiles add column if not exists shelf_code text unique
  check (shelf_code ~ '^[0-9a-f]{32}$');
-- Readable by its owner through the existing "own row" policy; set only by the functions below.

-- Turns the shelf link on and returns its code. Calling it again returns the same code.
create or replace function public.share_shelf() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text;
begin
  update public.profiles
     set shelf_code = coalesce(shelf_code, replace(gen_random_uuid()::text, '-', ''))
   where id = (select auth.uid()) and not disabled
  returning shelf_code into v_code;
  if v_code is null then
    raise exception 'Choose a display name first.' using errcode = 'P0002';
  end if;
  return v_code;
end $$;

-- Turns the shelf link off. The old link stops working at once.
create or replace function public.unshare_shelf() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set shelf_code = null where id = (select auth.uid());
end $$;

-- What anyone with the link gets: the owner's display name and up to 30 books, reading first, then the
-- most recently finished, then want to read. On hold and dropped books are left out.
create or replace function public.get_public_shelf(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ownerName', p.display_name,
    'updatedAt', (select max(r.updated_at) from public.records r where r.user_id = p.id and r.collection = 'books'),
    'books', coalesce((
      select jsonb_agg(jsonb_build_object('title', b.title, 'author', b.author, 'state', b.state) order by b.ord, b.at desc)
      from (
        select left(btrim(r.data ->> 'title'), 120) as title,
               left(btrim(coalesce(case when jsonb_typeof(r.data -> 'authors') = 'array' then r.data -> 'authors' ->> 0 end, '')), 80) as author,
               case r.data ->> 'status' when 'reading' then 'reading' when 'completed' then 'finished' else 'want' end as state,
               case r.data ->> 'status' when 'reading' then 0 when 'completed' then 1 else 2 end as ord,
               coalesce(r.data ->> 'completedOn', r.data ->> 'updatedAt', '') as at
          from public.records r
         where r.user_id = p.id
           and r.collection = 'books'
           and not r.deleted
           and r.data ->> 'status' in ('reading', 'completed', 'want_to_read')
           and coalesce(btrim(r.data ->> 'title'), '') <> ''
         order by ord, at desc
         limit 30
      ) b
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p_code ~ '^[0-9a-f]{32}$'
    and p.shelf_code = p_code
    and not p.disabled
$$;

revoke execute on function public.share_shelf(), public.unshare_shelf(), public.get_public_shelf(text) from public, anon, authenticated;
grant execute on function public.share_shelf(), public.unshare_shelf() to authenticated;
-- Like a shared list, a shelf link works for anyone who has it.
grant execute on function public.get_public_shelf(text) to anon, authenticated;
