-- Ties library discussion comments to online-mode accounts (runs after both earlier migrations).
--
-- * A comment's name is always the author's own display name from public.profiles, never text the
--   browser sends, so nobody can post as someone else or show an email address.
-- * Only active members can comment: signed in, with a display name, and not disabled by an admin.
-- * Admins can remove any comment, as they can community recommendations.
-- * The rate-limit trigger function isn't callable through the API.

alter table public.library_comments force row level security;

create or replace function public.library_comments_author() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  new.user_id := (select auth.uid());
  select p.display_name into v_name
  from public.profiles p
  where p.id = new.user_id and not p.disabled;
  if v_name is null then
    raise exception 'Choose a display name on the Account page before you comment.' using errcode = '42501';
  end if;
  new.display_name := v_name;
  new.created_at := now();
  return new;
end $$;

-- Triggers run in name order, so this one runs before library_comments_rate_limit.
drop trigger if exists library_comments_author on public.library_comments;
create trigger library_comments_author
  before insert on public.library_comments
  for each row execute function public.library_comments_author();

drop policy if exists "Admins delete any comment" on public.library_comments;
create policy "Admins delete any comment"
  on public.library_comments for delete
  to authenticated
  using ((select public.is_admin()));

revoke execute on function public.library_comments_rate_limit() from public, anon, authenticated;
revoke execute on function public.library_comments_author() from public, anon, authenticated;
