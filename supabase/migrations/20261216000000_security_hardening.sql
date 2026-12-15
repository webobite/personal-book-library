-- Security hardening (16 Dec 2026). Run after the earlier migrations. Safe to re-run.
--
-- Library discussion comments could be posted under any text as a library id, up to 200 characters
-- of anything. Ids in the libraries data are short slugs ("state-central-library",
-- "osm-node-123"), so only those are accepted now. This keeps junk and markup out of a column that
-- other apps (Readers of Bengaluru) also read and use in channel names.
--
-- NOT VALID: existing rows are left alone, new and changed rows must match.

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'library_comments_library_id_format'
      and conrelid = 'public.library_comments'::regclass
  ) then
    alter table public.library_comments
      add constraint library_comments_library_id_format
      check (library_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,199}$') not valid;
  end if;
end $$;
