# Bengaluru library data

The **Bengaluru Libraries** page (`#/libraries`) is stage 1 of the "Readers of Bengaluru" idea: a 2D map of the city's libraries with a page for each one. It has no server and no accounts. Personal notes on a library page stay in the browser's `localStorage` and are not part of backups yet.

## The rule: real data only

Every value in the data file comes from a named source. Nothing is guessed or filled in.

- A field that no source gives is `null`, and the library gets a `missing` entry that says which field and why. The library page shows these under **Missing information**.
- A library is pinned on the map only when a source gives its exact coordinates. Libraries known only by area or landmark are listed under **Not on the map yet**.
- `fieldSources` records where coordinates (and any field filled from OpenStreetMap) came from.
- Facts from articles are summarised in our own words, with a link to each article.

## Files

| File | What it is |
|---|---|
| `public/data/bengaluru-libraries.json` | The data the app loads. Generated; don't edit by hand. |
| `scripts/libraries/curated.json` | Hand-gathered libraries with their sources. Edit this to add or correct one. |
| `scripts/libraries/lib.mjs` | Pure helpers: OpenStreetMap parsing, merging, missing-field notes. Tested in `tests/libraries.test.ts`. |
| `scripts/libraries/build-libraries.mjs` | Builds the data file. |
| `.github/workflows/refresh-library-data.yml` | Runs the build with OpenStreetMap from GitHub Actions. |
| `src/data/library-refresh.ts` | The in-app refresh: asks Overpass from the browser and keeps the answer in `localStorage`. |

## Refreshing from OpenStreetMap

OpenStreetMap is the main source for locations. The build asks the public Overpass API once for every object tagged `amenity=library` inside the box 12.8–13.2 N, 77.4–77.85 E (Bengaluru Urban) and keeps only tags that exist: name, address parts, operator, opening hours and website.

A curated library is merged with an OpenStreetMap one only when exactly one OpenStreetMap library has the same normalised name. The merge fills only fields the curated entry lacks and keeps both sources.

To run it:

- **In the app:** on the Bengaluru Libraries page, press **Refresh from OpenStreetMap**. The browser asks a public Overpass server directly (Private.coffee first, then the main FOSSGIS server; each is tried twice, since busy servers often answer 502 or 504), merges the answer with the shipped list using the same helpers (`applyOsmElements` in `lib.mjs`), and keeps the raw answer in this browser (`bengaluru-libraries:osm-cache:v1`) so it survives a reload. Each refresh replaces the previous one. **Remove refreshed data** goes back to the shared list. This updates only the browser that pressed it; the shared file on the site changes only through the workflow below. If the shared file later has newer OpenStreetMap data, the app uses that instead of the older copy in the browser.
- **On GitHub:** Actions → **Refresh library data** → **Run workflow**. It commits the new file if anything changed and then starts CI, which tests and deploys it.
- **Locally:** `node scripts/libraries/build-libraries.mjs` (needs internet). `--no-osm` rebuilds from `curated.json` alone, and refuses to run once OpenStreetMap data is in the file, so it can't drop it by accident.

## Near me and open now

- **Near me** asks the browser for the visitor's location, sorts pinned libraries by straight-line distance and draws a blue dot. The location stays in the page's memory: it isn't saved or sent anywhere.
- **Open now** reads OpenStreetMap-style `opening_hours` (`src/domain/opening-hours.ts`) in Bengaluru time (IST), wherever the visitor is. It understands day ranges and lists, several time ranges, `off`, `24/7`, `;` and `, ` rules, and skips `PH`/`SH` holiday rules. Anything else, including hours written as free text in the hand-gathered entries, counts as unknown and is hidden by the filter with a note saying how many.

## Visited, favourites and corrections

- **Favourite / Visited** buttons on each library page; the **My libraries** filter on the map page. Kept in this browser (`library-marks:v1`), not sent anywhere.
- **Suggest a correction** opens the GitHub issue form `.github/ISSUE_TEMPLATE/library-correction.yml` with the library filled in. The form requires a source link, so a correction can be checked before it goes into `curated.json`.

## Discussion per library

Each library page has a **Discussion** section backed by Supabase, using the same sign-in as online accounts.

- Table and security rules: `supabase/migrations/20261214000100_library_comments.sql`. Anyone can read; signed-in users post as themselves (the database sets `user_id`); authors can delete, nobody can edit; at most 10 comments a minute per person; live updates through Supabase Realtime.
- Code: `src/features/libraries/discussion/`. `backend.ts` is the interface, `supabase-backend.ts` the Supabase version, `library-discussion.tsx` the section.
- Names on comments come from the user's display name, never their email. Until a backend is registered, the section says discussion isn't switched on yet.
- To switch it on, register the backend once at start-up with the app's Supabase client:

```ts
import { registerDiscussionBackend } from '@/features/libraries/discussion/backend';
import { createSupabaseDiscussionBackend, type SupabaseLike } from '@/features/libraries/discussion/supabase-backend';

registerDiscussionBackend(createSupabaseDiscussionBackend(supabase as unknown as SupabaseLike, { signInHref: '#/sign-in' }));
```

## Licences

- OpenStreetMap data and map tiles: © OpenStreetMap contributors, [Open Database Licence (ODbL 1.0)](https://www.openstreetmap.org/copyright). The attribution shows on the map and in the data file. Tiles come from `tile.openstreetmap.org` under the OSMF tile usage policy, which suits light use like this.
- Article facts are short summaries with links to the original pages.

## Known gaps (Dec 2026)

- The first build has 12 hand-gathered libraries; only The Mythic Society Library has published coordinates (from Wikipedia). The rest appear in the list until OpenStreetMap or another source gives exact locations.
- The official Karnataka public library site and the OpenCity "Libraries in Karnataka" dataset (public domain list, CC BY 2020 map) could not be read from the build environment. They are good next sources, especially for the city's public library branches.
- Pages whose date isn't shown (karnataka.com, bengaluru.com) may describe libraries that have moved or closed; their entries say so.
