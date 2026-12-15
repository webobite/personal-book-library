# Online mode

Bookshelf works in two ways:

- **Local-only (the default).** The library lives in this browser's IndexedDB. No account, nothing leaves the device.
- **Online.** When the site is built with a [Supabase](https://supabase.com) project's address and public key, people can
  sign in with an emailed code. Their library is still kept in the browser, and it also syncs to their private account,
  so it follows them to other devices. Signed-in readers can also share recommendation lists by link, recommend books to the
  community, see who is online, and message each other.

A site without the two settings is exactly the local-only app: no online menu, no Supabase code downloaded.

## Setting it up (about 20 minutes, all free)

These steps are for the site owner. Everything here uses Supabase's free plan.

### 1. Create the Supabase project

1. Sign up at supabase.com and create a new project. Pick the region closest to your readers (for India, Mumbai).
2. Save the database password in your password manager. The app never needs it.

### 2. Create the database

1. In the project, open **SQL Editor**, start a new query, paste the whole of
   [`supabase/migrations/20261214000000_online_mode.sql`](../supabase/migrations/20261214000000_online_mode.sql), and run it.
   It creates every table, the security rules, and the private `covers` storage bucket.
2. Do the same, in order, for `20261214000100_library_comments.sql` and `20261214000200_library_comments_accounts.sql`
   (comments on the Bengaluru library pages), then `20261214000300_readers_shelf.sql` (the shelf link that
   [Readers of Bengaluru](https://readers-of-bengaluru.vercel.app/) reads), then
   `20261216000000_security_hardening.sql` (only real library ids for comments).
3. Each should finish with "Success. No rows returned". Run each only once.

### 3. Set up sign-in

1. **Authentication → Sign In / Providers → Email:** keep Email on. Keep "Confirm email" on.
2. **Authentication → URL Configuration:**
   - Site URL: `https://webobite.github.io/personal-book-library/`
   - Redirect URLs: add `https://webobite.github.io/personal-book-library/**`, and for local testing `http://localhost:5173/**`
     and `http://localhost:4173/**`.
3. **Authentication → Emails → Templates:** the app signs people in with a code they type (a link works too). In both the
   **Confirm signup** and **Magic Link** templates, put the code in the email, for example (since June 2026, new free
   projects can only edit templates after adding their own SMTP in step 4; until then the standard email's link works when
   opened on the same device and browser):

   ```html
   <h2>Your Bookshelf sign-in code</h2>
   <p>Type this code in Bookshelf: <strong>{{ .Token }}</strong></p>
   <p>Or open this link on the same device: <a href="{{ .ConfirmationURL }}">Sign in</a></p>
   <p>If you didn't ask for this, ignore this email.</p>
   ```

4. **Email sending.** Supabase's built-in email only sends a few emails an hour, and only to the project's own team members.
   That is enough to try it yourself. Before inviting other readers, add a free SMTP service under
   **Project Settings → Authentication → SMTP Settings** (for example Resend or Brevo, both with free tiers).
5. Leave CAPTCHA off: the app doesn't send CAPTCHA tokens yet, so turning it on would stop sign-in. Supabase's own sign-in
   rate limits (Authentication → Rate Limits) stay on.

### 4. Connect the site

1. In **Project Settings → API Keys** (or **API**), copy the **Project URL** and the **anon / publishable** key.
   Never copy the `service_role` / secret key anywhere: it bypasses every security rule.
2. Put them in `.github/workflows/ci.yml` (the `pages-build` job's build step, already set for this site's project), or in
   GitHub: the repository's **Settings → Secrets and variables → Actions → Variables** tab, add two repository variables,
   which take priority:
   - `SUPABASE_URL` = the Project URL
   - `SUPABASE_ANON_KEY` = the anon / publishable key

   They are variables rather than secrets because both end up in the public JavaScript anyway; that is how Supabase is
   designed. The database's row-level security is what protects people's data.
3. Rebuild the site: **Actions → CI → Run workflow** on `main` (or push any commit). The online menu appears once it deploys.

### 5. Make yourself the admin

1. Open the live site, go to **Account**, sign in with your email, and choose a display name.
2. In Supabase's SQL Editor, run (with your own email):

   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

Admins can disable and re-enable members (Members page) and remove any community recommendation. Admins can't disable
themselves or other admins. To stop someone signing in at all, ban them in **Authentication → Users**.

### Trying it on your computer

Copy `.env.example` to `.env.local`, fill in the two values, and run `npm run dev`.

## What is stored where

| Data | Where | Who can see it |
|---|---|---|
| Books, notes, quotes, reading history | Browser, plus the `records` table when signed in | Only the owner |
| Uploaded covers | Browser, plus the private `covers` bucket (`covers/<user id>/…`) | Only the owner |
| Email address | Supabase Auth only | Only the owner (and the project owner in the dashboard). Never shown to other readers |
| Display name, online status | `profiles` | Signed-in readers. Readers who turn off "Show me in the members list" are hidden from the list |
| Recommendation lists | `reading_lists`, `reading_list_items` | Only the owner, until shared. A shared list's link shows its books, notes and the owner's display name |
| Community recommendations | `community_posts` | Signed-in readers |
| Messages | `conversations`, `messages` | Only the two people in the conversation |
| Library page comments | `library_comments` | Everyone, including visitors who aren't signed in. Signed with the author's display name |
| Shelf link for Readers of Bengaluru | `profiles.shelf_code`, read by `get_public_shelf()` | Off until you turn it on (Account page). Anyone with the link sees your display name and up to 30 books: title, first author, and reading, finished or want to read. Never notes, ratings, progress, dates or covers. Turning it off stops the link at once |

Shared things (lists, recommendations, messages) carry a copy of the book's title, authors, ISBN and web cover link,
never notes, progress or uploaded covers.

## How it is protected

- **Row-level security on every table**, forced, written against `auth.uid()`. Writes are limited further by column
  grants, so nobody can change their own `role` or `disabled` flag, or someone else's anything.
- **Public visitors** (not signed in) can do exactly three things: open a shared list or a shelf link by its 32-character
  random code, and read the comments on library pages.
- **Names can't be faked.** Comments, recommendations and messages show the author's display name as stored in their
  profile; the database ignores any name the browser sends.
- **Functions** that read across accounts (feed, members, stats, conversations) run with fixed `search_path` and return
  only display names and statuses. Last-seen times are shown only to admins.
- **Limits in the database:** sizes of every text field, 20,000 books per account, 200 lists, 500 books per list,
  20 recommendations a day, 30 messages a minute. Blocked or disabled readers can't send messages.
- **Deleting an account** removes the sign-in and, through cascades, every row and cover it owns.
- **Content Security Policy** in the built page: scripts only from the site, network calls only to the site, the
  configured Supabase project and the OpenStreetMap service the libraries page uses, no plugins, and forms may only submit to the site.
  Add a host to `CONNECT_HOSTS` in `vite.config.ts` when a feature needs a new one.
- **Tests:** `npm run test:db` applies the migration to a throwaway Postgres and runs about 100 checks of who can read and
  change what (other users' libraries, lists, messages, admin actions, anonymous access). CI runs it on every push.

## How sync works

The browser stays the source of truth for the screens. A background sync (on change, every 5 minutes, and when the tab
comes back) pushes changed rows and pulls rows changed elsewhere. Each row carries its last-change time and the newer
change wins. Deletes are kept as markers so they reach other devices. If a browser already has books when someone signs
in, they are asked whether to add them to the account; a browser holding another account's library is never mixed into
yours. Signing out offers to keep the library on the device or remove it (for shared computers).

Chat and online status refresh by polling (messages every 5 seconds while a conversation is open, presence every minute),
which keeps within the free plan and needs no extra service.

## Readers of Bengaluru

[Readers of Bengaluru](https://readers-of-bengaluru.vercel.app/) is the companion 3D city. The two apps keep separate
accounts (each has its own Supabase project) and connect in three ways:

- **Shelf link.** On the Account page, "Show my shelf in the city" turns on a link. Opening it in the city while signed in
  there saves it to your city profile, and the city refreshes your shelf from this library each time you open it.
  "Turn off" stops it at once.
- **Library discussions.** The city's library cards show the latest comments from the library pages here (they are public
  already) and link back to post.
- **Libraries data.** The city copies `public/data/bengaluru-libraries.json` from this site every week, so both show the
  same libraries.
