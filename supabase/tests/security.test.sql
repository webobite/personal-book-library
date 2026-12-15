-- Security tests for the online mode database.
-- Run with: npm run test:db   (needs a local Postgres; see docs/online-mode.md)
--
-- Each block switches to the API role a browser would use ("anon" or "authenticated") with a
-- given signed-in user, then checks what that user can and can't see or change.

\set ON_ERROR_STOP on
\set QUIET on

create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.ok(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is distinct from true then
    raise exception 'FAILED: %', p_message;
  end if;
  raise notice 'ok - %', p_message;
end $$;

-- Runs a statement and passes only if it fails.
create function tests.fails(p_sql text, p_message text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok - % (%)', p_message, sqlerrm;
    return;
  end;
  raise exception 'FAILED (statement succeeded): %', p_message;
end $$;

-- How many rows a statement touched, for UPDATE/DELETE checks.
create function tests.affected(p_sql text) returns integer
language plpgsql as $$
declare n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema tests to anon, authenticated;

create function tests.login(p_user uuid) returns void
language sql as $$
  select set_config('request.jwt.claims', case when p_user is null then '' else json_build_object('sub', p_user, 'role', 'authenticated')::text end, false)
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'carol@example.com'),
  ('00000000-0000-0000-0000-00000000000d', 'dave@example.com'),
  ('00000000-0000-0000-0000-00000000000e', 'eve@example.com');

\set alice '00000000-0000-0000-0000-00000000000a'
\set bob '00000000-0000-0000-0000-00000000000b'
\set carol '00000000-0000-0000-0000-00000000000c'
\set dave '00000000-0000-0000-0000-00000000000d'
\set eve '00000000-0000-0000-0000-00000000000e'

------------------------------------------------------------------ profiles
select tests.login(:'alice');
set role authenticated;
insert into public.profiles (id, display_name) values (:'alice', 'Alice');
select tests.fails($$insert into public.profiles (id, display_name, role) values (auth.uid(), 'Alice2', 'admin')$$, 'cannot pick a role when creating a profile');
select tests.fails($$update public.profiles set role = 'admin' where id = auth.uid()$$, 'cannot make yourself an admin');
select tests.fails($$update public.profiles set disabled = false where id = auth.uid()$$, 'cannot change your own disabled flag');
select tests.fails($$update public.profiles set last_seen_at = now() where id = auth.uid()$$, 'cannot fake your last-seen time directly');
select tests.fails($$insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-00000000000b', 'Not Bob')$$, 'cannot create a profile for someone else');
reset role;

select tests.login(:'bob');
set role authenticated;
insert into public.profiles (id, display_name) values (:'bob', 'Bob');
select tests.ok((select count(*) from public.profiles) = 1, 'a member sees only their own profile row');
select tests.ok(tests.affected($$update public.profiles set display_name = 'Hacked' where id = '00000000-0000-0000-0000-00000000000a'$$) = 0, 'cannot rename someone else');
select tests.fails($$update public.profiles set display_name = 'ALICE' where id = auth.uid()$$, 'display names are unique regardless of case');
select tests.fails($$update public.profiles set display_name = ' Bob' where id = auth.uid()$$, 'display names cannot start with a space');
reset role;

select tests.login(:'carol');
set role authenticated;
insert into public.profiles (id, display_name) values (:'carol', 'Carol');
reset role;
-- The setup doc makes the first admin this way, from the SQL editor.
update public.profiles set role = 'admin' where id = :'carol';

select tests.login(:'dave');
set role authenticated;
insert into public.profiles (id, display_name, listed) values (:'dave', 'Dave', false);
reset role;

------------------------------------------------------------------ private library sync
select tests.login(:'alice');
set role authenticated;
insert into public.records (collection, id, data, client_updated_at)
values ('books', 'book-1', '{"id":"book-1","title":"Dune","isbn":"9780441013593"}', '2026-12-01T10:00:00Z');
select tests.ok((select user_id from public.records where id = 'book-1') = auth.uid(), 'a record belongs to whoever wrote it');
select tests.fails($$insert into public.records (user_id, collection, id, data, client_updated_at) values ('00000000-0000-0000-0000-00000000000b', 'books', 'x', '{}', now())$$, 'cannot write into someone else''s library');
select tests.fails($$insert into public.records (collection, id, data, client_updated_at) values ('books', 'book-2', '{"id":"book-2","isbn":"9780441013593"}', now())$$, 'one ISBN per library');
select tests.fails($$insert into public.records (collection, id, data, client_updated_at) values ('secrets', 'x', '{}', now())$$, 'only known collections');
select tests.fails($$insert into public.records (collection, id, data, client_updated_at) values ('books', 'big', jsonb_build_object('t', repeat('x', 200000)), now())$$, 'oversized records are refused');
-- An older change does not overwrite a newer one.
update public.records set data = '{"id":"book-1","title":"Old"}', client_updated_at = '2026-11-01T00:00:00Z' where id = 'book-1';
select tests.ok((select data ->> 'title' from public.records where id = 'book-1') = 'Dune', 'older changes are skipped');
update public.records set data = '{"id":"book-1","title":"Dune (2nd)","isbn":"9780441013593"}', client_updated_at = '2026-12-02T00:00:00Z' where id = 'book-1';
select tests.ok((select data ->> 'title' from public.records where id = 'book-1') = 'Dune (2nd)', 'newer changes are saved');
select tests.fails($$delete from public.records where id = 'book-1'$$, 'records are never hard-deleted through the API');
insert into public.records (collection, id, data, client_updated_at) values ('bookNotes', 'note-1', '{"text":"secret thought"}', now());
update public.records set deleted = true, data = '{"text":"secret thought"}', client_updated_at = now() where id = 'note-1';
select tests.ok((select data from public.records where id = 'note-1') = '{}'::jsonb, 'a deleted record keeps no content');
-- Storage: own folder only.
insert into storage.objects (bucket_id, name) values ('covers', '00000000-0000-0000-0000-00000000000a/cover-1');
select tests.fails($$insert into storage.objects (bucket_id, name) values ('covers', '00000000-0000-0000-0000-00000000000b/cover-x')$$, 'cannot upload into someone else''s cover folder');
select tests.fails($$insert into storage.objects (bucket_id, name) values ('covers', 'cover-at-top-level')$$, 'covers must go in your own folder');
reset role;

select tests.login(:'bob');
set role authenticated;
select tests.ok((select count(*) from public.records) = 0, 'cannot read someone else''s library');
select tests.ok(tests.affected($$update public.records set deleted = true, client_updated_at = now() + interval '1 year' where id = 'book-1'$$) = 0, 'cannot change someone else''s library');
select tests.ok((select count(*) from storage.objects) = 0, 'cannot see someone else''s cover files');
select tests.ok(tests.affected($$delete from storage.objects$$) = 0, 'cannot delete someone else''s cover files');
-- Same ISBN in a different library is fine.
insert into public.records (collection, id, data, client_updated_at) values ('books', 'book-1', '{"id":"book-1","isbn":"9780441013593"}', now());
select tests.ok((select count(*) from public.records) = 1, 'two people can own the same book id and ISBN');
reset role;

select tests.login(null);
set role anon;
select tests.fails($$select * from public.records$$, 'signed-out visitors cannot read libraries');
select tests.fails($$select * from public.profiles$$, 'signed-out visitors cannot read profiles');
select tests.fails($$select * from public.community_posts$$, 'signed-out visitors cannot read posts');
select tests.fails($$select * from public.messages$$, 'signed-out visitors cannot read messages');
select tests.fails($$select * from public.reading_lists$$, 'signed-out visitors cannot read lists');
select tests.fails($$select public.community_feed()$$, 'signed-out visitors cannot open the community feed');
select tests.fails($$select public.list_members()$$, 'signed-out visitors cannot list members');
select tests.fails($$select public.delete_my_account()$$, 'signed-out visitors cannot call account functions');
select tests.ok((select count(*) from storage.objects) = 0, 'signed-out visitors cannot see cover files');
reset role;

------------------------------------------------------------------ recommendation lists
select tests.login(:'alice');
set role authenticated;
insert into public.reading_lists (title, description) values ('Start here', 'Books I love') ;
insert into public.reading_list_items (list_id, title, authors, isbn, note)
  select id, 'Dune', array['Frank Herbert'], '9780441013593', 'The best world-building' from public.reading_lists where title = 'Start here';
select tests.fails($$insert into public.reading_list_items (list_id, title, authors, cover_url) select id, 'X', array['Y'], 'javascript:alert(1)' from public.reading_lists limit 1$$, 'cover links must be https');
select tests.fails($$update public.reading_lists set share_slug = '0123456789abcdef0123456789abcdef'$$, 'link codes are made by the server only');
select tests.fails($$insert into public.reading_lists (owner_id, title) values ('00000000-0000-0000-0000-00000000000b', 'Bob''s?')$$, 'cannot make a list for someone else');
select set_config('tests.slug', public.share_list((select id from public.reading_lists where title = 'Start here')), false);
select tests.ok(current_setting('tests.slug') ~ '^[0-9a-f]{32}$', 'sharing returns a 32-character link code');
select tests.ok(public.share_list((select id from public.reading_lists where title = 'Start here')) = current_setting('tests.slug'), 'sharing again keeps the same link');
reset role;

select tests.login(:'bob');
set role authenticated;
select tests.ok((select count(*) from public.reading_lists) = 0, 'cannot see someone else''s lists');
select tests.ok((select count(*) from public.reading_list_items) = 0, 'cannot see someone else''s list books');
select tests.fails($$select public.share_list((select id from public.reading_lists limit 1))$$, 'cannot share a list you can''t see');
select tests.fails(format($$select public.share_list(%L)$$, (select id from public.reading_lists r where false)), 'share_list needs a real list');
reset role;
-- Bob tries to add a book to Alice's list by its id.
select set_config('tests.alice_list', (select id::text from public.reading_lists where title = 'Start here'), false);
select tests.login(:'bob');
set role authenticated;
select tests.fails(format($$insert into public.reading_list_items (list_id, title, authors) values (%L, 'Spam', array['Bob'])$$, current_setting('tests.alice_list')), 'cannot add books to someone else''s list');
select tests.fails(format($$select public.unshare_list(%L)$$, current_setting('tests.alice_list')), 'cannot stop sharing someone else''s list');
reset role;

select tests.login(null);
set role anon;
select tests.ok((public.get_shared_list(current_setting('tests.slug')) ->> 'title') = 'Start here', 'anyone with the link can open a shared list');
select tests.ok((public.get_shared_list(current_setting('tests.slug')) ->> 'ownerName') = 'Alice', 'a shared list shows the owner''s display name');
select tests.ok(public.get_shared_list(current_setting('tests.slug'))::text !~* 'alice@|00000000-0000', 'a shared list shows no email and no ids');
select tests.ok(public.get_shared_list('00000000000000000000000000000000') is null, 'a wrong link shows nothing');
select tests.ok(public.get_shared_list('''; select 1; --') is null, 'odd link codes show nothing');
select tests.fails($$select public.share_list(gen_random_uuid())$$, 'signed-out visitors cannot share lists');
reset role;

select tests.login(:'alice');
set role authenticated;
select public.unshare_list(current_setting('tests.alice_list')::uuid);
reset role;
select tests.ok(public.get_shared_list(current_setting('tests.slug')) is null, 'a link stops working when sharing is turned off');

------------------------------------------------------------------ community
select tests.login(:'alice');
set role authenticated;
insert into public.community_posts (title, authors, note) values ('Dune', array['Frank Herbert'], 'Read it slowly.');
select tests.fails($$insert into public.community_posts (author_id, title, authors, note) values ('00000000-0000-0000-0000-00000000000b', 'Fake', array['X'], 'Posted as Bob')$$, 'cannot post as someone else');
select tests.fails($$insert into public.community_posts (title, authors, note) values ('No reason', array['X'], '   ')$$, 'a recommendation needs a reason');
reset role;

select tests.login(:'bob');
set role authenticated;
select tests.ok((select count(*) from public.community_feed()) = 1, 'members see community posts');
select tests.ok((select author_name from public.community_feed() limit 1) = 'Alice', 'posts show the author''s display name');
select tests.ok(tests.affected($$delete from public.community_posts$$) = 0, 'members cannot delete other people''s posts');
reset role;

select tests.login(:'eve');
set role authenticated;
select tests.fails($$insert into public.community_posts (title, authors, note) values ('X', array['Y'], 'No profile yet')$$, 'you need a profile before posting');
select tests.ok((select count(*) from public.community_feed()) = 0, 'no feed until you have a profile');
select tests.ok(public.community_stats() is null, 'no member counts until you have a profile');
reset role;

------------------------------------------------------------------ members, presence and admin
select tests.login(:'alice');
set role authenticated;
select public.heartbeat();
select tests.ok((select status from public.list_members() where display_name = 'Alice') = 'online', 'opening the app marks you online');
select tests.ok((select status from public.list_members() where display_name = 'Bob') = 'offline', 'members who have not been here lately are offline');
select tests.ok(not exists (select 1 from public.list_members() where display_name = 'Dave'), 'hidden members are left out of the list');
select tests.ok((select last_seen_at from public.list_members() where display_name = 'Alice') is null, 'exact last-seen times are for admins only');
select tests.ok((public.community_stats() ->> 'online')::int = 1 and (public.community_stats() ->> 'members')::int = 4, 'member counts add up');
select tests.fails($$select public.admin_set_disabled('00000000-0000-0000-0000-00000000000b', true)$$, 'members cannot disable anyone');
reset role;

select tests.login(:'carol');
set role authenticated;
select tests.ok(exists (select 1 from public.list_members() where display_name = 'Dave'), 'admins see hidden members');
select public.admin_set_disabled(:'dave', true);
select tests.ok((select status from public.list_members() where display_name = 'Dave') = 'disabled', 'a disabled member shows as disabled');
select tests.ok((public.community_stats() ->> 'disabled')::int = 1, 'disabled members are counted');
select tests.fails($$select public.admin_set_disabled(auth.uid(), true)$$, 'admins cannot disable themselves');
reset role;

select tests.login(:'dave');
set role authenticated;
select tests.fails($$insert into public.community_posts (title, authors, note) values ('X', array['Y'], 'still here')$$, 'disabled members cannot post');
select tests.fails($$select public.start_conversation('00000000-0000-0000-0000-00000000000a')$$, 'disabled members cannot start chats');
reset role;

------------------------------------------------------------------ chat
select tests.login(:'alice');
set role authenticated;
select set_config('tests.conv', public.start_conversation(:'bob')::text, false);
select tests.ok(public.start_conversation(:'bob')::text = current_setting('tests.conv'), 'starting a chat twice opens the same one');
select tests.fails($$select public.start_conversation(auth.uid())$$, 'cannot chat with yourself');
select tests.fails($$select public.start_conversation('00000000-0000-0000-0000-00000000000d')$$, 'cannot chat with a disabled member');
insert into public.messages (conversation_id, body) values (current_setting('tests.conv')::uuid, 'Hi Bob, read Dune!');
insert into public.messages (conversation_id, body, book_title, book_authors) values (current_setting('tests.conv')::uuid, '', 'Dune', array['Frank Herbert']);
select tests.fails($$insert into public.messages (conversation_id, body, book_title, book_authors, book_cover_url) values (current_setting('tests.conv')::uuid, '', 'X', array['Y'], 'http://not-https.example/x.jpg')$$, 'book covers in messages must be https');
select tests.fails($$insert into public.conversations (user_a, user_b) values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c')$$, 'chats are only made through start_conversation');
reset role;

select tests.login(:'bob');
set role authenticated;
select tests.ok((select count(*) from public.messages) = 2, 'the other person reads the chat');
select tests.ok((select unread from public.my_conversations()) = 2, 'unread messages are counted');
select public.mark_conversation_read(current_setting('tests.conv')::uuid);
select tests.ok((select unread from public.my_conversations()) = 0, 'reading a chat clears its unread count');
select tests.fails($$insert into public.messages (conversation_id, sender_id, body) values (current_setting('tests.conv')::uuid, '00000000-0000-0000-0000-00000000000a', 'I am Alice')$$, 'cannot send a message as someone else');
select tests.ok(tests.affected($$delete from public.messages$$) = 0, 'cannot delete the other person''s messages');
insert into public.blocks (blocked_id) values (:'alice');
reset role;

select tests.login(:'alice');
set role authenticated;
select tests.fails($$insert into public.messages (conversation_id, body) values (current_setting('tests.conv')::uuid, 'are you there?')$$, 'blocked people cannot send messages');
select tests.ok((select count(*) from public.blocks) = 0, 'you cannot see who blocked you');
reset role;

select tests.login(:'carol');
set role authenticated;
select tests.ok((select count(*) from public.messages) = 0, 'others cannot read a chat, admins included');
select tests.ok((select count(*) from public.conversations) = 0, 'others cannot see who chats with whom');
select tests.fails($$insert into public.messages (conversation_id, body) values (current_setting('tests.conv')::uuid, 'butting in')$$, 'others cannot write into a chat');
select tests.ok(tests.affected($$delete from public.community_posts$$) = 1, 'admins can remove community posts');
-- Message rate limit: 30 a minute.
select set_config('tests.conv2', public.start_conversation(:'alice')::text, false);
do $$ begin
  for i in 1..30 loop
    insert into public.messages (conversation_id, body) values (current_setting('tests.conv2')::uuid, 'msg ' || i);
  end loop;
end $$;
select tests.fails($$insert into public.messages (conversation_id, body) values (current_setting('tests.conv2')::uuid, 'one too many')$$, 'sending is limited to 30 messages a minute');
reset role;

------------------------------------------------------------------ library discussion comments
select tests.login(:'bob');
set role authenticated;
insert into public.library_comments (library_id, display_name, body) values ('lib-1', 'alice@example.com', 'Great reading room');
reset role;
select tests.ok((select display_name from public.library_comments where user_id = :'bob') = 'Bob',
  'a comment always carries the author''s own display name, whatever the browser sends');
select tests.login(:'alice');
set role authenticated;
insert into public.library_comments (library_id, display_name, body) values ('lib-1', 'Alice', 'Quiet on Sundays');
select tests.fails($$insert into public.library_comments (library_id, display_name, body, user_id) values ('lib-1', 'Bob', 'spoof', '00000000-0000-0000-0000-00000000000b')$$,
  'you can''t post a comment as someone else');
select tests.fails($$insert into public.library_comments (library_id, display_name, body) values ('<img src=x>', 'Alice', 'hi')$$,
  'a comment needs a real library id, not markup');
select tests.ok(tests.affected($$delete from public.library_comments where user_id = '00000000-0000-0000-0000-00000000000b'$$) = 0,
  'you can''t delete someone else''s comment');
select tests.fails($$update public.library_comments set body = 'edited' where library_id = 'lib-1'$$, 'comments can''t be edited');
reset role;
select tests.login(:'eve');
set role authenticated;
select tests.fails($$insert into public.library_comments (library_id, display_name, body) values ('lib-1', 'Eve', 'hi')$$,
  'you need a display name to comment');
reset role;
select tests.login(:'dave');
set role authenticated;
select tests.fails($$insert into public.library_comments (library_id, display_name, body) values ('lib-1', 'Dave', 'hi')$$,
  'a disabled member can''t comment');
reset role;
select tests.login(null);
set role anon;
select tests.ok((select count(*) from public.library_comments where library_id = 'lib-1') = 2, 'anyone can read library comments');
select tests.fails($$insert into public.library_comments (library_id, display_name, body) values ('lib-1', 'Anon', 'hi')$$,
  'signed-out visitors can''t comment');
reset role;
select tests.login(:'carol');
set role authenticated;
select tests.ok(tests.affected($$delete from public.library_comments where user_id = '00000000-0000-0000-0000-00000000000b'$$) = 1,
  'an admin can remove any comment');
reset role;

------------------------------------------------------------------ Readers of Bengaluru shelf link
select tests.login(:'alice');
set role authenticated;
insert into public.records (collection, id, data, client_updated_at) values
  ('books', 'shelf-1', '{"id":"shelf-1","title":"Piranesi","authors":["Susanna Clarke"],"status":"reading","notes":"private thought"}', now()),
  ('books', 'shelf-2', '{"id":"shelf-2","title":"Middlemarch","authors":["George Eliot"],"status":"completed","completedOn":"2026-11-02","rating":5}', now()),
  ('books', 'shelf-3', '{"id":"shelf-3","title":"Dropped Book","authors":["Someone"],"status":"dropped"}', now()),
  ('books', 'shelf-4', '{"id":"shelf-4","title":"Gone Book","authors":["Someone"],"status":"reading"}', now());
update public.records set deleted = true, data = '{}', client_updated_at = now() + interval '1 minute' where id = 'shelf-4';
select tests.ok((select shelf_code from public.profiles where id = auth.uid()) is null, 'the shelf link is off until you turn it on');
select tests.fails($$update public.profiles set shelf_code = '0123456789abcdef0123456789abcdef' where id = auth.uid()$$, 'cannot pick your own shelf link');
select set_config('tests.shelf', public.share_shelf(), false);
select tests.ok(public.share_shelf() = current_setting('tests.shelf'), 'turning the shelf link on again keeps the same link');
reset role;

select tests.login(:'bob');
set role authenticated;
select tests.ok((public.get_public_shelf(current_setting('tests.shelf')) ->> 'ownerName') = 'Alice', 'a shelf link shows the owner''s display name');
select tests.ok(jsonb_array_length(public.get_public_shelf(current_setting('tests.shelf')) -> 'books') = 2, 'a shelf shows reading, finished and want to read books only, never deleted ones');
select tests.ok((public.get_public_shelf(current_setting('tests.shelf')) -> 'books' -> 0 ->> 'state') = 'reading', 'books being read come first');
select tests.ok((public.get_public_shelf(current_setting('tests.shelf')) -> 'books' -> 1 ->> 'author') = 'George Eliot', 'a shelf shows the first author');
select tests.ok(public.get_public_shelf(current_setting('tests.shelf'))::text !~* 'private thought|rating|alice@|00000000-0000|completedOn', 'a shelf shows no notes, ratings, dates, emails or ids');
reset role;

select tests.login(null);
set role anon;
select tests.ok(jsonb_array_length(public.get_public_shelf(current_setting('tests.shelf')) -> 'books') = 2, 'anyone with the shelf link can read it');
select tests.ok(public.get_public_shelf('00000000000000000000000000000000') is null, 'a wrong shelf link shows nothing');
select tests.ok(public.get_public_shelf('''; select 1; --') is null, 'odd shelf codes show nothing');
select tests.fails($$select public.share_shelf()$$, 'signed-out visitors cannot turn on a shelf link');
reset role;

select tests.login(:'alice');
set role authenticated;
select public.unshare_shelf();
reset role;
select tests.ok(public.get_public_shelf(current_setting('tests.shelf')) is null, 'turning the shelf link off stops the old link at once');
select tests.login(:'alice');
set role authenticated;
select tests.ok(public.share_shelf() <> current_setting('tests.shelf'), 'turning it on again makes a new link');
reset role;

------------------------------------------------------------------ deleting an account
select tests.login(:'alice');
set role authenticated;
select public.delete_my_account();
reset role;
select tests.ok(not exists (select 1 from auth.users where id = :'alice'), 'deleting your account removes it');
select tests.ok(not exists (select 1 from public.records where user_id = :'alice'), 'deleting your account removes your library');
select tests.ok(not exists (select 1 from public.reading_lists where owner_id = :'alice'), 'deleting your account removes your lists');
select tests.ok(not exists (select 1 from public.messages where sender_id = :'alice'), 'deleting your account removes your messages');
select tests.ok(not exists (select 1 from public.profiles where id = :'alice'), 'deleting your account removes your profile');
select tests.ok(not exists (select 1 from public.library_comments where user_id = :'alice'), 'deleting your account removes your library comments');
select tests.ok(exists (select 1 from public.records where user_id = :'bob'), 'other people''s data stays');

------------------------------------------------------------------ nothing left open by default
select tests.ok(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
), 'every table has row level security turned on');
select tests.ok(not exists (
  select 1 from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon'
), 'signed-out visitors have no table access at all');
select tests.ok((
  select array_agg(p.proname order by p.proname)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
) = array['get_public_shelf', 'get_shared_list']::name[], 'signed-out visitors can run only get_public_shelf and get_shared_list');

\echo 'All database security tests passed.'
