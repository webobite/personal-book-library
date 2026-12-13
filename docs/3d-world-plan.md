# Readers of Bengaluru 3D: plan for forking the People of City world

**Status:** plan only. No code has been written for this, nothing has been forked on GitHub, and no accounts have been made.
**Written:** 14 December 2026, from a read of the open-source code (details in [Sources](#15-sources)).
**Branch:** `plan/3d-world`. This file is not meant to be merged into `main`.

This is Stage 2 of the "Readers of Bengaluru: research and plan" doc: a walkable 3D reading district, built on the open-source engine behind [People of Bengaluru](https://peopleofbengaluru.com). The 2D library map (Stage 1) is being built separately on `main`.

---

## 1. The short version

- **What you can clone.** People of Bengaluru's engine is open source as **People of City** under the **AGPL-3.0**. It gives you the 3D city, characters, title screen, onboarding, profiles, status, connect and chat, invites, missions, an admin review queue, and an optional live-presence server.
- **What you can't clone.** Several things on the live peopleofbengaluru.com are **not** in the open code: nearby voice, voice "Circles", live events with streaming, AI matching, the email templates and the payments. "The entire UI" you can legally take is the foundation's UI. The rest would have to be rebuilt by you.
- **Where it should live.** In its **own public repository** (suggested name `readers-of-bengaluru`), licensed AGPL-3.0, hosted on Vercel. Not inside `personal-book-library`, because that repo is MIT, built with Vite and hosted as static files on GitHub Pages, and the 3D app needs Next.js server routes. The two apps share data through files and links (section 8).
- **Good news for you:** the engine is already set in Bengaluru (IST clock, Kannada signs, Koramangala and HSR streets), so you change far less than someone building another city.
- **Path:** run it unchanged on your laptop → rename it → connect your own Supabase → turn residents into readers → build a Cubbon Park reading district → link libraries and shelves → live presence → invite-only launch. Eleven milestones in section 11.
- **Cost to start:** ₹0 on free tiers. Real email delivery needs a custom email provider (Supabase's built-in one only sends 2 emails an hour, and only to your own team).

---

## 2. Which code to start from

| Repository | What it is | Use it? |
|---|---|---|
| `github.com/peopleofcity/peopleofcity` | The official foundation, maintained by Shai Krish and Aaqif Shafi. Its README says to clone from here. | **Yes, if it's public when you start.** I couldn't open it from here: `git clone` asked for credentials and the page didn't load, so it may have been made private, moved or renamed. Check in your browser first. |
| `github.com/sureshkrishnan-ai/people-of-shrewsbury` | A public fork. At commit `1ec143b` (23 Nov 2026) its `src/` has no Shrewsbury changes, so it is effectively a copy of the foundation. This plan was written from it. | **Yes, as a fallback.** Keep its `LICENSE` and copyright notices. |
| `github.com/garfield-oo7/people-of-singapore` | A fork that built two Singapore districts, generated from OpenStreetMap. | Read it for ideas on building districts from map data. |
| `github.com/shaihq/peopleofbengaluru` | The People of Bengaluru app itself. GitHub showed it as public, with no licence. | **No.** Without a licence you may read it but not reuse it. Only the AGPL foundation is licensed for reuse. |

### How to fork and clone (when you're ready, not now)

1. On GitHub, open the foundation (or the fallback fork) and press **Fork**, under your account, named `readers-of-bengaluru`. Keep it **public** (section 3).
2. Clone and run it:
   ```bash
   git clone https://github.com/webobite/readers-of-bengaluru.git
   cd readers-of-bengaluru
   npm install            # needs Node.js 22
   npm run dev            # http://localhost:3000, press ENTER
   ```
3. Keep a link to the original so you can pull in its improvements later:
   ```bash
   git remote add upstream https://github.com/peopleofcity/peopleofcity.git
   git fetch upstream
   git merge upstream/main     # now and then, on a branch, then test
   ```
4. Write down the exact commit you forked from in your README ("Forked from People of City at `<hash>`").

The fork's `AGENTS.md` warns that its Next.js version (16) has breaking changes compared with older Next.js. Read the Next.js docs that ship in `node_modules/next/dist/docs/` before changing routing or server code.

---

## 3. The licence: what AGPL-3.0 means for you

This is my reading of the licence, not legal advice.

| Question | Answer |
|---|---|
| Can you use, change and host it? | Yes, including on your own domain. The README says: "Use it, change it and run it." |
| Must you publish your source? | **Yes.** If people use your modified version over the web, you must offer them its full source under the AGPL. A public GitHub repo linked from the site (for example in the pause menu or footer) does this. |
| Does your own code in the fork become AGPL? | Yes. Everything in `readers-of-bengaluru` is AGPL-3.0. |
| Does `personal-book-library` become AGPL? | **No, if you keep them separate.** Two apps that only exchange data files and links stay separately licensed. If you copied AGPL code into the MIT repo, that combined code would have to be released under the AGPL. That is the main reason for a separate repo. |
| Attribution | Keep `LICENSE`, the copyright line ("Copyright © 2026 People of City") and the credits file. Say "Built on People of City" in the README and on the site. |
| Names and logos | Their `SUBMISSIONS.md` asks you not to use the People of City, People of Bengaluru or People of SF names or logos in a way that suggests yours is official. "Readers of Bengaluru" is close in wording, so give it a clearly different look and say "an independent project built on People of City". Consider a less similar name (open question). |
| Character models | The characters are CC0 (public domain) models by Quaternius, listed in `public/models/CREDITS.md`. Free to reuse; keep the credits. |
| Real people | Their rules: only show real people who agreed to be in it; sample residents must be fictional. |
| Library data | If the library list comes from OpenStreetMap, it is under the ODbL: credit "© OpenStreetMap contributors" wherever you show it, in both apps. |

---

## 4. How the foundation is built

From the foundation's `ARCHITECTURE.md`:

| Part | Technology |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript |
| 3D | three.js through React Three Fiber and drei; post-processing (ambient occlusion, bloom, filmic tone, vignette) |
| State | zustand stores |
| Backend | Supabase: Postgres with row-level security, Auth (six-digit email codes), Realtime |
| Live city | Cloudflare Workers + Durable Objects (`realtime/`) |
| Tests | vitest; CI runs tests and type-checks on pull requests |

```
Browser: Next.js page → <Canvas> 3D city + HUD (React DOM over the canvas)
   ├─ Supabase JS → sign-in, profiles, connect, chat (Supabase)
   ├─ fetch /api/* → Next.js server routes (apply, invite, connect, admin, cron)
   └─ WebSocket → realtime/ on Cloudflare (live positions, 10 per second)
```

**Only the browser part is required.** With no Supabase and no realtime server, the city runs as a guest walk-through with fictional sample residents. That makes milestone 1 very cheap.

Key folders: `src/game/` (everything in the city), `src/game/hud/` (every on-screen panel), `src/game/world/` (buildings and the building kit), `src/game/districts/` (neighbourhoods), `src/app/` (routes, admin, API), `supabase/` (database), `realtime/` (live server), `shared/net/` (live-city rules shared by game and server).

---

## 5. Every UI piece: keep, change or drop

You asked for the entire UI. The plan is to bring **all of it in unchanged first** (milestone 1), then change it step by step. Nothing below is dropped on day one; "Drop" means "switch off later".

### 5.1 The 3D scene

| Piece | Files | Plan |
|---|---|---|
| Root canvas and HUD layering | `src/game/Game.tsx` | Keep. |
| Sky, sun, day and night on the real clock | `scene/Sky.tsx`, `scene/Lighting.tsx`, `scene/daylight.ts`, `scene/time.ts` | Keep. Already on IST (`bengaluruHour()`). |
| Post-processing and quality by device | `scene/Effects.tsx`, `scene/grade.ts`, `game/device.ts` | Keep. Check frame rate on a cheap phone (`?debug`). |
| Building kit (boxes, windows, balconies, signs, awnings…) | `world/kit.tsx` and `Building.tsx`, `Apartment.tsx`, `ShopRow.tsx`, `Darshini.tsx`, `StartupHouse.tsx`, `Park.tsx`, `BusStop.tsx`, `Trees.tsx`, `StreetPoles.tsx`, `Props.tsx` | Keep. Add new landmarks from the same kit: library buildings, a reading lawn, a bandstand (section 9). |
| Draw-call merging | `world/StaticMerge.tsx` | Keep. It's what keeps phones fast. |
| Runtime-drawn textures and signs | `game/textures.ts` | Keep. Change shop-sign text to bookshops and libraries. |
| Districts: Koramangala and HSR, portal and travel | `districts/`, `game/layout.ts`, `world/Portal.tsx`, `hud/PortalPicker.tsx`, `hud/Travel.tsx` | Keep both at first. Add **Cubbon Park** as the reading district and make it the default. Later decide whether Koramangala and HSR stay (bookshops and cafés there) or become "coming soon". |
| Sound: generative music, ambience, footsteps, UI sounds | `game/audio/` | Keep. Optionally a quieter "reading hour" mood with birds and leaves. |
| Character models and styles | `public/models/characters/*.glb`, `characters/roster.ts`, `characters/Avatar.tsx` | Keep. Rename styles from startup roles (Designer, Founder, Investor…) to reader types (Bookworm, Poet, Historian, Sci-fi fan…). Same models, new names and colours. |

### 5.2 Title screen and getting in

| Piece | Files | Plan |
|---|---|---|
| Title screen over a cinematic orbit | `hud/Intro.tsx` | Change the title to your name and tagline, for example "A city of readers". |
| Gate: invite code or application | `game/access.ts` | Keep invite-only plus free applications. **Drop the paid path** (it's a filler with no payments behind it, `src/lib/server/dodo.ts`). |
| Six-digit email code screen | `hud/CodeEntry.tsx` | Keep. Needs a custom email provider (section 7). |
| Character creator and profile form | `hud/Create.tsx`, `game/onboarding.ts`, `hud/DraftPlate.tsx` | Change the fields: role → "kind of reader"; company → favourite genre; "what you're building" → "currently reading"; add "my shelf" (section 8.3). Keep the live name-plate preview. |
| Invite landing (`?invite=CODE`) | `hud/Intro.tsx`, `game/invites.ts` | Keep. |

### 5.3 In-world HUD

| Piece | Files | Plan |
|---|---|---|
| Location badge and clock | `hud/HUD.tsx` | Change `BENGALURU` badge text only if your name needs it. |
| Day Zero missions tracker | `hud/Missions.tsx`, `game/missions.ts` | Change to reading missions: set your current book, visit the State Central Library, find a reader of the same book, join the Saturday silent-reading hour. |
| Approach prompt (`E`) and profile panel | `hud/Interaction.tsx` | Keep. Profile panel shows the reader's shelf. Add a second prompt for **libraries** (section 9). |
| Name plates with near/mid/far detail | `people/plates.ts` | Keep. Second line becomes the current book. |
| Status line and emoji above head | `hud/StatusBubble.tsx`, `hud/MyStatusBubble.tsx`, `hud/StatusEditor.tsx`, `game/status.ts` | Keep. Example presets: "📖 Reading Make It Stick", "🤫 Silent reading, don't disturb", "☕ Up for a book chat". |
| Find someone (`F`) and guide line | `hud/Search.tsx`, `game/search.ts`, `game/tracking.ts`, `hud/Tracker.tsx` | Keep. Add search by book title and by library. |
| Touch controls | `hud/TouchControls.tsx` | Keep. |
| Debug frame graph (`?debug`) | `hud/FrameGraph.tsx` | Keep (developer only). |

### 5.4 Panels

| Piece | Files | Plan |
|---|---|---|
| You panel (Profile · Status · Invites) and your card | `hud/YouPanel.tsx`, `hud/YouCard.tsx` | Keep. Add a "Shelf" tab. |
| Invites | `hud/Invites.tsx` | Keep. Change the share text. |
| Connect requests, matches and connections list (`C`) | `hud/Connections.tsx`, `game/connect.ts`, `game/connections.ts` | Keep. Change the reasons to connect (`src/lib/intents.ts`) to reading ones, for example "Talk books", "Swap recommendations", "Silent-reading buddy", "Start a reading circle". The database checks these ids, so the migration must change too. |
| Chat | `hud/Chat.tsx`, `game/chat.ts` | Keep. |
| Pause menu with controls, settings and source link | `hud/Pause.tsx` | Keep. Add "Source code" (AGPL) and "Library map" links. |
| "Live in another tab" card | `hud/LiveElsewhere.tsx` | Keep (used by the live city). |

### 5.5 Admin and app shell

| Piece | Files | Plan |
|---|---|---|
| Admin review queue, invites admin, reports | `src/app/admin/` | Keep. You are the first admin. Remove the refund button (no payments). |
| Server routes | `src/app/api/` (apply, invite, connect, admin, cron) | Keep apply, invite, connect, admin. **Leave the unread-message reminder (`cron/chat-digest`) off** until you have email set up. |
| Site identity, manifest, link preview, icon, robots, sitemap | `src/lib/site.ts`, `src/app/manifest.ts`, `src/app/opengraph-image.tsx`, `src/app/icon.svg`, `robots.ts`, `sitemap.ts`, `src/lib/server/env.ts` | Change all to your name and domain. |
| Analytics | `GA_ID` in `src/lib/site.ts` | Leave empty at first. |
| Colours and fonts | `src/lib/palette.ts`, `src/app/globals.css`, `src/app/layout.tsx` | Change the UI accent so it doesn't look like People of Bengaluru (for example a deep green and paper cream). Keep Noto Sans Kannada. |

### 5.6 Not in the open code (rebuild only if you need them)

| Feature on the live site | Plan |
|---|---|
| Nearby voice (about 12 m) and voice Circles of up to 8 | Not now. Text chat first; voice needs moderators and a voice relay. |
| Live events with chat and streaming | Later, as a simple "event" landmark with a schedule and a link to a real meetup. |
| AI matching, call transcription | No. |
| Email templates and sending | You add them (section 7). |
| Payments | No. |

---

## 6. Finding your way around the Bengaluru-specific bits

The foundation says Bengaluru is hardcoded in about 35 places in `src/`. For you that's mostly an advantage. Find them with:

```bash
git grep -n -E "Bengaluru|BENGALURU|peopleofbengaluru" -- src
```

Change only the **brand** ("People of Bengaluru" → your name, the domain), and keep the **place** (IST, Kannada, Bengaluru streets).

---

## 7. The backend: Supabase

### What's in the starter database

From `ARCHITECTURE.md` and `supabase/`:

- **10 tables**, all with row-level security: `profiles`, `applications`, `member_settings`, `app_settings`, `reports`, `admins` (read by the app), and `invites`, `connections`, `messages`, `blocks` (reached only through database functions).
- **Database functions** for invites, applications, connect and chat, safety (block, report) and admin.
- **Realtime:** one private channel per person, `user:<id>`, for new messages and connect updates.
- **Auth:** six-digit email codes. Sign-in never creates accounts; people join by invite or approved application.
- 17 migration files in `supabase/migrations/`, or the same thing as one file, `supabase/schema.sql`.

### What you'd need to run your own

1. A free Supabase project. Copy its URL, publishable key and secret key into `.env.local` (never commit them; the secret key stays on the server).
2. Run `supabase/schema.sql` once in the SQL Editor.
3. Make the sign-in email show the code (`Your code is {{ .Token }}`).
4. Create yourself as a user by hand, add yourself to `admins`, open `/admin`, issue invite codes.
5. **Set up custom email (SMTP).** Supabase's built-in sender only delivers to your project's team members, at 2 emails an hour, and is meant for testing only. Real readers need an email provider with a free tier, and ideally your own domain.

### Changes for readers (written as new migrations, never by editing old ones)

| Change | Why |
|---|---|
| New reading-intent ids in the `connections` check | Section 5.4 |
| Profile fields: `currently_reading`, `favourite_genre`, `shelf` (a short list of books) | Section 5.2 and 8.3 |
| Optional `library_checkins` (reader, library id, date) | "Here today at the State Central Library" |
| Optional `events` (title, library id, start time) | Weekly silent-reading hour |
| Drop or ignore payment columns | No payments |

Free plan limits (from the earlier plan doc and Supabase's pricing page): 50,000 monthly users, 500 MB database, and the project **pauses after a week with no activity**. Pro is from $25 a month.

---

## 8. Fitting it together with your book app and the 2D map

### 8.1 Same repo or separate app

| | Same repo (`personal-book-library`) | Separate repo (`readers-of-bengaluru`) |
|---|---|---|
| Licence | Mixes MIT and AGPL; the 3D part forces AGPL on what it's combined with | Clean: MIT stays MIT, AGPL stays AGPL |
| Framework | Vite app plus a Next.js 16 app in one repo, two builds, two CIs | Each app keeps its own tooling |
| Hosting | GitHub Pages can't run Next.js server routes; you'd deploy part of the repo elsewhere anyway | Book app on GitHub Pages, 3D app on Vercel |
| Pulling foundation updates | Hard, because their files would sit in a subfolder | `git merge upstream/main` works |
| **Verdict** | | **Recommended** |

### 8.2 Shared library data

- **One source of truth:** the library list the 2D map uses, kept as a JSON file in `personal-book-library` (whatever path the 2D map work settles on).
- **3D app reads it at build time:** a small script copies the published JSON into the 3D app before each build. That keeps the 3D app working even if the map site is down. Reading it live from the map site at runtime is possible too, but needs that host to allow cross-site reads; check before relying on it.
- **Each library gets a stable `id`** (for example `state-central-library`), used by both apps. The 3D app only places the few libraries that have a building; the rest show as "on the map" with a link.
- **Links both ways:** the 2D map's page for a library gets a "Walk in 3D" button where a 3D building exists; the 3D library card links back to that library's map page.
- **Credit:** "© OpenStreetMap contributors" in both apps if the data comes from OSM.

### 8.3 Your shelf, from the book app to your 3D profile

Your book app is local-first: books never leave the browser unless you choose. Keep it that way.

1. In the book app, add an "Export public shelf" option that writes a small JSON file: current book, a few favourites, with title, author and cover link only. No notes, no progress unless you choose.
2. In the 3D app's profile form, "Import shelf" reads that file and saves it to your Supabase profile.
3. Later, a one-click "Publish to Readers of Bengaluru" button could send it straight from the book app to the 3D app's API after you sign in there. That is the only point where the two apps talk directly.

---

## 9. Adding libraries and reading spaces to the 3D world

### How the world works today

- Every district is the same square, 92 m across (`BOUNDS = 46` in `shared/net/config.ts`). Districts are **stylised vignettes, not to scale**. You place things by hand; you don't import a whole city map.
- A district is three files (copy `src/game/districts/hsr/` as the template): `layout.ts` (where things stand and what you can't walk through), `index.ts` (registers the district), `World.tsx` (what's drawn, from the kit). Then add it to `registry.ts`, `districts/index.ts`, `world/DistrictWorld.tsx`, and `ROOM_DISTRICTS` in `shared/net/config.ts` for the live city.
- Landmarks are named in `LANDMARKS` with a radius, shown in the HUD when you're near. Hangout spots (`people/spots.ts`) are where residents stand.

### District 1: Cubbon Park reading district

| Element | How |
|---|---|
| State Central Library (the red building in Cubbon Park) | A hand-built landmark from kit pieces, in its colours. Ask the library before using its name or photos (risk list). |
| Indira Priyadarshini State Children's Library | A building on the edge, shown but not a social space (18+ world). |
| Reading lawns, benches, bandstand | Reuse `Park.tsx` and `Trees.tsx`; add benches. Each becomes a hangout spot ("silent reading lawn"). |
| A bookshop row | Reuse `ShopRow.tsx` with bookshop signs. |
| Portal | Keep, so the existing districts stay reachable. |

### A library card in the world

Walking up to a library building shows "E: Library". It opens a **library panel** (new, modelled on the profile panel): name, hours, fees, "last checked" date from the shared JSON, readers here now, the next reading event, and "Open on the library map".

### Growing beyond one district

- Add districts only where readers cluster (for example Jayanagar, Malleshwaram, Basavanagudi), each as `built: false` "coming soon" in the portal first.
- Most libraries stay on the 2D map. The 3D city never tries to model all of them.
- The Singapore fork generated districts from OpenStreetMap; worth reading if hand-placing gets slow.

---

## 10. Hosting and costs

Free tiers first. Figures from each provider's pricing page on 13 Dec 2026; check again before you rely on them.

| Service | Used for | Free tier | When you'd pay |
|---|---|---|---|
| **Vercel Hobby** | The Next.js app | Free: 1,000,000 function calls, 100 GB transfer, 4 CPU-hours a month. If you go over, features pause for 30 days. | Pro is $20 per user a month. Vercel's fair-use rules apply to Hobby; read them if you ever take money. |
| **Supabase** | Accounts, profiles, chat | 50,000 monthly users, 500 MB; pauses after a week idle | Pro from $25 a month |
| **Cloudflare Workers + Durable Objects** | Live presence (optional) | Free plan, SQLite-backed objects only: 100,000 requests a day, 13,000 GB-s a day, 5 GB storage. Incoming WebSocket messages count 20 to 1. | Paid plan, from $5 a month of usage |
| **Email provider (SMTP)** | Sign-in codes | Most have a free tier; choose one later | Depends on volume |
| **Domain** | Your own address | Optional; `*.vercel.app` works to start | A yearly fee |

**My estimate for the live city on the free plan:** a moving player sends up to 10 positions a second, which is about 1,800 billed requests an hour. So the free 100,000 a day covers roughly 50 to 55 player-hours of walking a day, and room time covers about one room awake all day. Plenty for an invite-only start; check the real numbers in Cloudflare's dashboard after launch.

**Total to start: ₹0.** Once people use it: roughly $30 to $35 a month (Supabase Pro plus Workers Paid), plus a domain and email.

---

## 11. Milestones, step by step

Each milestone ends with something you can see working. Sizes are rough evenings of work for one person.

### M0. Decide and prepare (1 evening)
- Answer the open questions in section 13, especially the name.
- Check whether `peopleofcity/peopleofcity` is public; pick the source repo.
- **Done when:** name chosen, source repo chosen.

### M1. Fork and run it unchanged (1 evening)
- Fork to `webobite/readers-of-bengaluru`, clone, `npm install`, `npm run dev`.
- Walk the city as a guest; try `?time=21:00` and `?debug`; open it on your phone over Wi-Fi.
- Run `npm test`, `npx tsc --noEmit -p .`, `npm run build`.
- **Done when:** the whole UI runs locally exactly as the foundation ships it.

### M2. Rename and rebrand (1 to 2 evenings)
- Site identity (`site.ts`, `env.ts`, manifest, link-preview image, icon), title screen, invite share text, pause menu help.
- New UI accent colours; README with "Built on People of City", licence and the forked commit.
- **Done when:** nothing on screen says People of Bengaluru, and the source link is visible in the app.

### M3. Your own Supabase (2 evenings)
- Create the project, run the schema, set up the code email, add yourself as admin, issue invites, join with one.
- Set up custom SMTP so codes reach anyone.
- **Done when:** you can sign in on your phone, a friend can join with your invite, and you can chat.

### M4. Deploy a private preview (1 evening)
- Vercel project from the repo, environment variables added, preview URL.
- **Done when:** the preview works on your phone outside your home Wi-Fi.

### M5. Turn residents into readers (3 to 4 evenings)
- Profile fields, character style names, reading intents (with a new migration), status presets, reading missions, fictional sample readers.
- **Done when:** a new member creates a reader profile with a current book that shows on their name plate.

### M6. Cubbon Park district (4 to 6 evenings)
- Copy the HSR district as a template; lay out lawns, paths, trees, benches, the two library buildings, a bookshop row, the portal.
- Register it, make it the default, add it to the live-city room list.
- **Done when:** you spawn in Cubbon Park at 9 AM on a Saturday (`?time=09:00`) and it runs smoothly on your phone.

### M7. Library data bridge and library card (2 to 3 evenings)
- Build-time copy of the library JSON; stable ids; library panel; links both ways with the 2D map; OSM credit.
- **Done when:** walking up to the State Central Library shows its real details and a link to its map page.

### M8. Shelf from the book app (2 evenings)
- "Export public shelf" in the book app (on its own branch and PR there); "Import shelf" in the 3D profile.
- **Done when:** your Make It Stick shelf shows when someone walks up to you.

### M9. Live city (2 evenings)
- Deploy `realtime/` to your Cloudflare account with your Supabase details; set the realtime URL.
- **Done when:** two phones see each other walk around Cubbon Park.

### M10. Invite-only soft launch (ongoing)
- Production deploy; first 20 to 30 readers from a reading community; one weekly silent-reading hour in the district.
- Turn on reports and blocks review in admin; write simple community rules.
- **Done when:** people come back for a second week without being asked.

### M11. Optional: show it to People of City
- If you like, post it in their Discussions as `SUBMISSIONS.md` describes. You'd post it yourself.

---

## 12. Risks

| Risk | What to do |
|---|---|
| The official repo isn't public any more | Fork the public copy; keep its licence and notices; you lose easy updates. |
| An empty world | Start from a real reading community and a weekly event, not from the launch post. |
| Moderation and safety between strangers | Invite-only, 18+, reports and blocks in admin, text only at first. |
| Privacy | No real-time real-world locations; shelves show only what readers export. |
| Licence mistakes | Keep the 3D code in its own AGPL repo; never copy it into the MIT book app. |
| Looking like People of Bengaluru | Different name, colours and title screen; say it's independent. |
| Using libraries' names and look | Ask the libraries before modelling their buildings or using their names prominently. |
| Phones too slow | Watch `?debug` draw calls as you add buildings; keep the district small. |
| Email codes not arriving | Custom SMTP with your own domain before inviting anyone. |
| Free tiers pausing | Supabase pauses after a week idle; keep a weekly event, or move to Pro when people rely on it. |
| Next.js 16 changes | Read the bundled Next.js docs before changing routes or server code. |
| Drifting from upstream | Merge `upstream/main` on a branch now and then, before your changes pile up. |
| Your time | You join Wellable on 19 Jan 2027. M0 to M4 fit before then at a few evenings a week; M5 onwards probably doesn't. |

---

## 13. Open questions for you

1. **Name:** "Readers of Bengaluru" or something less close to People of Bengaluru?
2. **Repo:** OK to create a separate public repo `readers-of-bengaluru` when you start (recommended), rather than putting it in this repo?
3. **Districts:** keep Koramangala and HSR as reachable districts, or only Cubbon Park at launch?
4. **Joining:** invite-only, or also open applications that you review?
5. **Email:** which email provider and which domain for sign-in codes?
6. **Live city:** at launch (M9), or after the first readers join?
7. **Library partners:** which libraries will you ask first about using their name and building?
8. **Time:** how many evenings a week before 19 Jan?

---

## 14. What I couldn't check

- Whether `github.com/peopleofcity/peopleofcity` is public today, and whether it has changed since 23 Nov 2026. I read the Shrewsbury fork at commit `1ec143b`, whose `src/` has no Shrewsbury-specific changes.
- I didn't install or run the code, so "runs with no backend" and the test commands are as its docs describe, not tested by me.
- Which features on peopleofbengaluru.com are newer than the foundation beyond those listed in section 5.6.
- Whether GitHub Pages allows another site to read the library JSON at runtime.
- The examples in Vercel's fair-use page didn't load, so I can't say exactly how it treats non-commercial hobby projects.
- The live-city cost figures in section 10 are my own estimate from Cloudflare's published prices.
- Domain and email prices.

---

## 15. Sources

Code and docs of the foundation, read from the public fork `sureshkrishnan-ai/people-of-shrewsbury` at commit `1ec143b`:

- README (features, setup, build-your-own-city steps, licence, roadmap): https://github.com/sureshkrishnan-ai/people-of-shrewsbury
- `ARCHITECTURE.md` (stack, folders, database, live city, services)
- `CUSTOMIZATION.md` (every file to change for a new city, districts, kit, characters, intents)
- `SUBMISSIONS.md` (showcase rules, names and logos, real people)
- `AGENTS.md` (Next.js 16 warning), `design.md` (art direction), `public/models/CREDITS.md` (CC0 models)
- `package.json`, `.env.example`, `realtime/wrangler.toml`, `shared/net/config.ts`, `src/lib/server/dodo.ts`, `src/game/access.ts`, and the file headers in `src/game/hud/`

Other sources:

- Official foundation (not reachable from here): https://github.com/peopleofcity/peopleofcity
- People of Bengaluru app repo (no licence shown): https://github.com/shaihq/peopleofbengaluru
- Singapore fork: https://github.com/garfield-oo7/people-of-singapore
- People of Bengaluru: https://peopleofbengaluru.com
- Stage plan: "Readers of Bengaluru: research and plan" (Claude Doc, 14 Dec 2026)
- Supabase custom SMTP and default-sender limits: https://supabase.com/docs/guides/auth/auth-smtp
- Supabase pricing: https://supabase.com/pricing
- Cloudflare Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing
- Durable Objects on the Workers Free plan: https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier
- Vercel Hobby plan: https://vercel.com/docs/plans/hobby
- Vercel fair-use guidelines: https://vercel.com/docs/limits/fair-use-guidelines
- AGPL-3.0 text: https://www.gnu.org/licenses/agpl-3.0.html
- OpenStreetMap licence and credit: https://www.openstreetmap.org/copyright
