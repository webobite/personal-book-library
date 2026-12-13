# Design: the reading room

Bookshelf should feel like a well-kept reading room, not an admin panel. This page records the research behind the look, the decisions it led to, and the tokens and components every new screen should use.

## What we were trying to avoid

The brief was a design that does not look like generic AI-built UI. The research below agrees on what that look is made of:

| Tell | Where it comes from |
| --- | --- |
| Inter everywhere, one weight of headings | [Spot the slop](https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c) (Kosta Canatselis) |
| Blue-violet primaries and purple gradients. One pixel study of AI-generated UIs found 95% of colours clustered around hue 240° | [Why AI-generated UIs are all the same colour](https://dev.to/kenimo49/why-ai-generated-uis-are-all-the-same-color-and-the-data-to-prove-it-12oe); [Blame Tailwind's indigo-500](https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p) |
| The same padding, radius and card height on everything; a grid of stat cards and a donut | Spot the slop; [AI makes bad design look good enough](https://builtin.com/articles/ai-design-slop-era) (Built In) |
| Boilerplate empty states: a round icon and two polite lines that fit any product | Built In; Spot the slop |
| Uniform fade-ins, or no motion at all | Spot the slop |
| Large radii (`rounded-2xl`), soft shadows on every box | [How to fix the AI-generated look](https://dev.to/alanwest/how-to-fix-the-ai-generated-look-in-your-frontend-1ahh) |

The forum side came from a Tildes thread on the [sameness of the current web](https://tildes.net/~design/1q4p/samification_of_the_current_web): frameworks and templates make everything converge, personal tools are the place where a handcrafted look is still worth it, and readability (50 to 70 characters a line, real serif or sans for long text) matters more than novelty. Smashing Magazine's piece on [brutalist web development](https://www.smashingmagazine.com/2020/01/split-personality-brutalist-web-development/) gave the rule we kept: let the content and purpose shape the form, and break conventions only on purpose, never at the cost of the core task.

## What we took from reading apps

- **Oku** ([book details on SaaSFrame](https://www.saasframe.io/examples/oku-book-details)): status set with one tap rather than a form; collections managed from the book page. We kept one-tap status changes on every card and added logging your page from the dashboard.
- **Open Library's Virtual Shelf** ([docs](https://openlibrary.org/docs/virtualshelf?v=18)): books shown spine-out, spine thickness from the book's size, hover to lift. This became the new **Spine view**: spine width follows page count, heights vary a little, and favourites carry a small ribbon.
- **Dribbble reading-tracker shots** (for example [Reading Tracker Mobile App](https://dribbble.com/shots/23557956-Reading-Tracker-Mobile-App) and [Library Mobile App](https://dribbble.com/shots/24243249-Library-Mobile-App)): covers carry the interface, and the book you are reading gets a hero with a large cover. We used the idea, not any one shot's look: no glossy gradients, no card stack.
- **Type research**: [the return of text serifs](https://fontalternatives.com/blog/text-serifs-comeback-2026/) recommends a serif for reading content paired with a sans for controls, and warns against serifs in dense controls. Production Type's [Newsreader](https://www.productiontype.com/news/new_fonts_from_production_type_newsreader) was drawn for on-screen long reading.

## Direction

**Warm paper, black ink, one red.** The red is laterite, the colour of the State Central Library's building in Cubbon Park, which ties the app to the Bengaluru libraries part of it. Blue-violet is left out on purpose.

1. **Type does the work.** Titles and book names are set in Newsreader, large and light, like chapter openings. Controls, labels and numbers in forms use Instrument Sans. Small caps "eyebrow" labels replace heavy section headings.
2. **Books are objects.** Covers have a spine crease and a shadow, and lift slightly when you point at them. Books without a cover image get a typeset cover in one of ten book-cloth colours, picked from the title so a book keeps its colour everywhere.
3. **Fewer boxes.** Book cards have no box: the cover is the card. Dashboard stats are a ruled row of numerals, not four cards. Boxes stay where they group a task (progress, notes, filters).
4. **Ink for actions, red for marks.** Primary buttons are ink. Laterite marks what matters: the active page, progress, favourites, focus, and the one main action on a screen (Add book).
5. **Motion with a reason.** A short settle when a screen opens, a lift on books, a pop on favourite, the active-page ribbon sliding in. Everything turns off with the system's reduced-motion setting.
6. **Phone first.** A bottom bar with Home, Books, Add, Reading and Notes under the thumb, safe-area padding for notched phones, swipeable shelves, and the full menu still one tap away.

## Tokens

All colours are CSS variables in `src/index.css`, in OKLCH, with a light and a dark value. Use the Tailwind classes, never raw colours, so new screens follow both themes.

| Token | Class | Use |
| --- | --- | --- |
| `--background` / `--foreground` | `bg-background`, `text-foreground` | Paper and ink |
| `--card` | `bg-card` | Raised paper: panels, inputs |
| `--muted-foreground` | `text-muted-foreground` | Secondary text (AA on every surface) |
| `--primary` | `bg-primary`, `text-primary-foreground` | Ink buttons, selected toggles |
| `--brand` | `bg-brand`, `text-brand`, `border-brand` | Laterite marks: active, progress, focus, favourite, the one main action |
| `--brand-soft` | `bg-brand-soft` | Text selection, quiet highlights |
| `--shelf` | `bg-shelf`, `border-shelf` | Shelf planks under books |
| `--status-*` | `text-status-reading` etc. | Reading status, text only |
| `--shadow-paper` | `shadow-[var(--shadow-paper)]` | Panels and cards |
| `--shadow-book`, `--shadow-book-lift` | via `.book-object` | Covers and spines |
| `--ease-out` | `ease-[var(--ease-out)]` | All entrances and lifts |
| `--radius` (6px) | `rounded-md`, `rounded-lg` | Corners stay small: books are rectangles |

Every text pairing was checked for WCAG AA contrast in both themes (body text 15:1 or more, muted text 5.5:1 or more, laterite on paper 5.9:1).

Fonts are self-hosted from `@fontsource-variable` (SIL Open Font License), so no request goes to a font service and nothing about the reader leaves the browser. Only the Latin subset a page needs is downloaded, with `font-display: swap`.

## Components and helpers

- `PageHeader` takes `eyebrow` (small red label), `title`, `description`, `actions`.
- `.eyebrow` class for small-caps section labels.
- `BookCover` takes `lift` to raise on hover; `clothFor(title)` in `components/book/cloth.ts` gives a book's cloth colour for anything else (spines, washes).
- `Button` variants: `default` (ink), `brand` (laterite, one per screen), `outline`, `secondary`, `ghost`, `link`.
- `EmptyState` draws an empty shelf; write copy specific to the screen.
- `LoadingState variant="shelf"` for book grids, `variant="rows"` (default) for forms and detail pages.
- `.page-enter` is applied to every screen by the app shell; don't add another entrance animation.
- `.scroll-shelf` for horizontal, swipeable rows.

## Rules for new screens

- Don't add new colours. If you need one, add a token with light and dark values and check contrast.
- Don't use `rounded-2xl` or larger, gradients on surfaces, or blue-violet accents.
- Use the serif for things people read (titles, book names, descriptions, quotes) and the sans for things people operate.
- Keep focus visible: the global laterite outline covers buttons and links; inputs use their border ring. Never `outline-none` without a replacement.
- Keep touch targets at least 36px (40px for primary controls on phones).
