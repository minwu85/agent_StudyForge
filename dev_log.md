# Development Log

Chronological and append-only: nothing is removed, mistakes included. Every version has **Plan**, **Problems**,
**Solutions** and **Next steps**; the plan is written *before* the code and the rest is filled in after testing.
Rules: [restriction.md](restriction.md). Overall plan and architecture: [dev_roadmap.md](dev_roadmap.md).

Versions are `MAJOR.MINOR.PATCH`, and each released step is one commit and one annotated tag `vMAJOR.MINOR.PATCH`
(earlier tags such as `v0.16.2` already fit). Commit messages follow Conventional Commits.

## Before this log (0.1.0 to 0.16.2)

Everything before `0.17.0` was recorded in [docs/progress.md](docs/progress.md) (stages and their problems and
solutions), [docs/versions.md](docs/versions.md) (commit map), [docs/web_log.md](docs/web_log.md) (the web track,
`web-v0.1.0` to `web-v0.1.19`) and [docs/plan.md](docs/plan.md). Those files are kept as they were and are not
rewritten. **From `0.17.0` this file is the single log**: the separate `web-v0.1.x` track ends at `web-v0.1.19`
(decision made now because `restriction.md` asks for one log with one version line; the old log stays readable).

Summary of what is working at `0.16.2`: see section 1 of [dev_roadmap.md](dev_roadmap.md). Carried-over open
problems: nothing has run on PostgreSQL (Docker will not start; section "0.18.0" below); the last full test run was
`0.15.4` (801 tests) plus 14 added since.

---

## 0.17.0 Look and feel v2: design tokens and the new shell

**Date:** 2026-12-20 | **Status:** done, tested, committed locally (not pushed) as `v0.17.0`

### Plan
The owner finds the app "really boring" and wants a more active, inviting design with more reasons to click. From
the research in [dev_roadmap.md](dev_roadmap.md) section 3 (card hierarchy, progress modules, a personal start point,
no pressure tactics) the redesign has three steps. This first step builds the foundation and the frame around every
page, and changes no page content.

1. **Accent colours.** Six hues (sky, violet, rose, amber, teal, and the existing leaf green) as CSS custom
   properties for a soft background, a foreground and a strong colour, each with a dark-theme value. Pages and tiles
   pick one by name. Tailwind's own scales are used where they already exist, and the dark theme redefines them the
   way it already does for leaf, red, amber and emerald, so the contrast guard keeps checking them.
2. **Depth and motion.** One shadow scale and one radius scale; a lift-on-hover utility; a soft entrance animation.
   Everything animated is switched off under `prefers-reduced-motion`.
3. **New shell.** Sidebar: a gradient brand mark, an active-item indicator (a coloured bar and a tinted chip behind
   the icon, one accent per section), group titles kept. Top bar: the page title as a larger heading-style label,
   today's date, search and theme buttons as they are. Mobile: a bottom tab bar with five main places and a "More"
   button that opens the command palette, instead of the long scrolling strip at the top.

**Files affected.** `frontend/src/index.css`; `components/layout/Layout.tsx`, `navigation.ts` (an accent per item);
new `components/ui/BrandMark.tsx`; tests `Layout.test.tsx`, `App.test.tsx` if the markup they read changes; the
contrast and accessibility guards are run. No backend change.

**Expected outcome.** Every page looks different at the edges (sidebar, bar) and keeps working: all links and
shortcuts as before, every page still has one level-1 heading, contrast passes in both themes, nothing overflows at
375 px, reduced motion switches the animations off.

**How it will be tested.** Targeted: the Layout, CommandPalette, App, contrast and accessibility tests; a few new
tests for the mobile bar and the active indicator; a look in the browser (desktop, 375 px, dark, reduced motion).

### Problems
1. **The contrast guard could not see the new colours.** It only read `.tsx` files, and the accent class strings live in
   `components/ui/accents.ts`, so a bad colour pair there would have passed unnoticed.
2. **The Layout tests were tied to the markup**, not to behaviour: "active" meant the class `bg-leaf-100`, and the
   mobile navigation was found with `.md:hidden nav`. A restyle would have broken them for no real reason.
3. **Phone navigation.** The old strip of twelve links scrolled sideways at the top; the new bottom bar shows only
   four places, so every other page needs a way in that works with a thumb and with a screen reader.
4. A browser check at first showed "Could not load the topics" and 502 errors. This was not a bug in the app: the
   SQLite-backed API for the check had not finished starting. The scratch script that starts it had also been lost
   with the old scratchpad and was rebuilt from `tests/integration/conftest.py`.

### Solutions
1. The guard now reads `.ts` as well as `.tsx` (tests and test helpers still excluded). Proof it is not vacuous: I
   changed `text-sky-800` to `text-sky-300` in `accents.ts` and it failed with `text-sky-300 on bg-sky-100: 1.45:1`;
   the file was restored byte for byte. All accents pass in both themes (the dark theme redefines the sky, violet,
   rose and teal scales in `index.css`).
2. "Active" is now `aria-current="page"`, which is what a screen reader reads, and the mobile bar is found by its
   accessible name. Five new tests cover the bottom bar (its four places, the current one marked, the More button).
3. **More** opens a menu dialog (`MobileMenu`) of every page in the same groups as the sidebar, with the section
   colours, a focus trap, Escape and outside-tap to close, and focus handed back to the More button. Tests cover
   opening, listing every page in order, choosing a page, and closing three ways.
4. Waited for the API ("seeded; serving on 8000") and re-checked: Topics showed real data.

**What was checked.** `tsc`, lint, build; the 139 tests related to the changed files plus the contrast and
accessibility guards, all passing; in the browser at desktop (light and dark) and at 375 px: coloured icon chips,
the active bar, the date, the bottom bar and the More menu. **Not run:** the full suite (policy: next at `0.20.0`);
reduced-motion was checked by reading the CSS, not by emulating the setting (nothing animated is on a page yet; the
animation classes are first used in `0.17.1`).

### Next steps
`0.17.1`: the Home page (hero with the next step and goal ring, colour-coded section tiles, first use of the motion
classes), then `0.17.2` a shared page header for every page.

---

## 0.17.1 Look and feel v2: the Home page

**Date:** 2026-12-20 | **Status:** done, tested, committed locally (not pushed) as `v0.17.1`

### Plan
Home is the page every visit starts on, so it carries most of the "make people want to click" goal. Nothing it shows
or links to is removed (the existing Home tests are the safety net); it gets a new face.

1. **Hero.** A full-width banner on a deep green-to-teal gradient (a solid dark green class sits beside the gradient so
   the contrast guard still checks the white text), soft decorative circles, the greeting, a larger title, and "Your
   next step" as a frosted card with a clear button. If there is a streak of one day or more, a small "N day streak"
   chip; nothing is shown (and nothing is said) when there is none, so a missed day is never pointed out.
2. **Stat tiles** get a coloured icon square and larger numbers (`StatTile` takes an accent, default leaf).
3. **Section tiles** ("Jump to") become colour-coded cards, one accent per section as in the sidebar, with a lift on
   hover, an arrow that slides in, and a staggered entrance. They keep the region name `All sections`, their order and
   their links.
4. **Cards** use one corner radius and the new shadow.

**Files affected.** `pages/Home/Home.tsx`, `components/dashboard/StatTile.tsx`, `Home.test.tsx` (new tests only; the
old ones must still pass unchanged). No backend change.

**Expected outcome.** A Home page with a clear focal point, colour that matches the sidebar, and motion that stops
under "reduce motion". All old Home tests pass unmodified; contrast and accessibility guards pass; no overflow at 375 px.

**How it will be tested.** Targeted: Home, StatTile (through Home), App, contrast and accessibility tests; new tests for
the streak chip (shown at 1+, absent at 0) and the tiles' accents; a browser look at desktop, 375 px, dark mode, and
with `prefers-reduced-motion` emulated if the browser pane allows it.

### Problems
1. **The contrast guard caught two real faults in my first version of the hero** (it only ran because I made it able
   to see the hero at all, see 3):
   - light theme: `text-leaf-100` on the gradient was 4.48:1, just under the 4.5 needed;
   - dark theme: I had written the gradient's last stop as `teal-700`, but `0.17.0` redefines `teal-700` as a *light*
     colour in dark mode, so the banner would have turned pale with white text on it (1.26:1). The same trap applied
     to `leaf-50/100`, which are dark tints in dark mode.
2. A white button on the banner (`bg-white`) would have turned into a dark button in dark mode, because the dark theme
   maps `bg-white` to the dark surface colour.
3. **The guard could not check text on a gradient or an overlay** and skipped white text with no background class,
   so the banner's text was effectively unchecked.
4. The "Recent quizzes" card stretched to the height of the taller right-hand column and showed a large empty area.
   (I first suspected a data bug, because the accessibility tree summary listed one quiz; the API and the DOM both had
   all three, so it was only the layout.)

### Solutions
1. The banner now uses only colours the dark theme leaves alone (`leaf-800`, `leaf-700`, `emerald-700` and white
   text), so it reads the same in both themes. The light-theme failure went away with white text.
2. The call-to-action buttons are amber (`amber-300` with `amber-950` text), colours neither theme redefines. It is
   also the one warm colour on the page, so the eye goes to it.
3. The guard learned a marker, `[--on:emerald-700]`, a harmless custom-property class that declares the surface text
   sits on; the guard then checks the text against it (a new test in `classScan.test.ts`, and an injected bug that
   ignores the marker is caught). Overlay text is checked against the most demanding gradient stop.
4. The dashboard grid uses `items-start`, so each card is as tall as its content.

**What was checked.** `tsc`, lint, build; 88 related tests passing (5 new: 4 in Home, 1 in the guard's scanner;
the 13 old Home tests are unchanged; an earlier draft of this line said 9 new and 12 old, which was a counting slip); **11 injected bugs, all caught** (baseline run first); browser: Home at desktop
in light and dark, and at 375 px with no horizontal overflow; the reduce-motion rule is present in the compiled CSS
(the pane cannot emulate the setting, so that is a check of the rule, not of the behaviour). **Not done:** a full-suite run.

### Next steps
`0.17.2`: a shared page header on every page, so the other pages get the same lift as Home.

---

## 0.17.2 Look and feel v2: one page header for every page

**Date:** 2026-12-20 | **Status:** done, tested, committed locally (not pushed) as `v0.17.2`

### Plan
After `0.17.1` the shell and Home look new, but every other page still opens with a plain bold title, so the app
looks like two designs. A shared `PageHeader` gives each page the same opening: a tinted icon square in the section's
colour (taken from the same table as the sidebar, so a section is one colour everywhere) beside the title, with a short
entrance animation.

- **New:** `components/ui/PageHeader.tsx` (props: `path`, the page's navigation path, which supplies icon and colour;
  `title`; optional `className` for spacing). It renders the page's one `<h1>`; a path that has no navigation entry
  renders the title without a square instead of failing.
- **Changed (one line each, the `<h1>` becomes `<PageHeader>`):** Assistant, Coding, Documents, History, Mistakes,
  Progress, Quiz Setup, Settings, Study, Topics and Tutor (its start screen). **Not changed:** Home (own banner),
  Quiz and Results (hidden headings by design), Not found (no navigation entry), Tutor's "Session complete".
- **Not changing:** the text under each title, the layout of each page's body, any data or behaviour.

**Expected outcome.** Eleven pages share one opening; each still has exactly one level-1 heading with the same text,
so every existing page test and the accessibility sweep pass unchanged.

**How it will be tested.** Targeted: new `PageHeader.test.tsx` (about 4 tests); the tests of the eleven pages
(related run), App, contrast and accessibility. A look at two or three pages in the browser (light, dark, 375 px).

### Problems
1. **Nothing checked that a page wore *its own* section colour.** The injected-bug run made `Topics` ask for the
   `/history` header and every test still passed.
2. **A bug older than this step:** the new route-level test found that the **Progress** page had **no level-1
   heading while it was loading or after a failed request** (it returned a bare paragraph). `0.15.4` claimed a heading
   on every page, but its sweep did not include Progress and only looked at pages once loaded.
3. Two injected bugs were not caught, and both turned out to be *equivalent* (the program behaves the same):
   removing the icon's explicit `aria-hidden` (the icon library already adds it) and a `true &&` replacing
   `item && Icon` (when `item` is missing, `Icon` is missing too).

### Solutions
1. `App.test.tsx` gained one test per page (11): render the route, take the level-1 heading, and require the square
   before it to carry the accent of that route's sidebar entry. The mutation is now caught.
2. Progress keeps its `PageHeader` in the loading and the error state (two new tests); a mutation that drops the
   header while loading, and one that skips the loading branch, are both caught.
3. Recorded here as equivalent mutants, not as gaps; nothing to fix.

**What was checked.** `tsc`, lint, build; 222 related tests passing, including **28 new** (`PageHeader.test.tsx` 15,
`App.test.tsx` 11, `Progress.test.tsx` 2); injected bugs: 7 on the header and the pages first (4 caught, 2 equivalent,
1 real gap, closed as in 1), then the gap again plus 2 on the Progress fix, all 3 caught; browser: Mistakes shows the
rose square matching the sidebar. **Not done:** every page was
not looked at in the browser (only Mistakes, Topics and Home); a full-suite run (policy: `0.20.0`).

### Next steps
Stage 17 is complete. The roadmap order continues with `0.18.0` (Docker, needs one command from the owner) and
`0.19.0` (accounts). Because `0.18.0` is blocked, `0.19.0` starts next and `0.18.0` stays open.

---

## 0.19.0 Accounts API

**Date:** 2026-12-20 | **Status:** planned (not coded yet)

`0.18.0` (Docker) is still blocked on the owner, so the roadmap continues with `0.19.0`. Everything here runs on
SQLite in the tests, as before; nothing is claimed about PostgreSQL.

### Plan
Backend only. Routes other than the new ones stay public in this step, so the app keeps working unchanged; they are
locked in `0.20.0`.

**Endpoints** (all under `/api/auth`):

| Method and path | Does | Notes |
| --- | --- | --- |
| `POST /register` | creates an account and signs in | first account becomes `admin` (used from `1.1.0`); duplicate email is `409` |
| `POST /login` | signs in | the same message for an unknown email and a wrong password; 5 failures lock the account for 15 minutes |
| `POST /logout` | ends this session | clears the cookie |
| `POST /logout-all` | ends every session of the user | for "sign out everywhere" (the button comes in `0.19.2`) |
| `GET /me` | the signed-in user, or `401` | never returns the hash |
| `POST /change-password` | needs the current password; sets a new one | ends the user's other sessions, keeps this one |

**Decisions** (each follows the research in [dev_roadmap.md](dev_roadmap.md) section 3, and none adds a dependency):
- Passwords: `hashlib.scrypt`, a 16-byte random salt per user, `N=2^17, r=8, p=1` in production. The parameters are
  stored inside the hash string (`scrypt$N$r$p$salt$hash`), so they can be raised later and an old hash is upgraded
  when its owner next signs in. Tests use a small `N` through a setting.
- Rules for a new password: 8 to 128 characters, and not the same as the email. No composition rules (they mostly make
  people pick predictable passwords). A list of common passwords is **not** included yet; recorded as a limitation.
- Email: trimmed, lower-cased, checked with a simple pattern (pydantic's `EmailStr` needs a new package), at most 254
  characters.
- Sessions: a random 256-bit token, **only its SHA-256 is stored**; sent as an `HttpOnly`, `SameSite=Lax` cookie
  (`Secure` when a setting says the site is served over HTTPS); fixed 14-day life, no sliding. The cookie cannot be read
  by script, and `SameSite=Lax` plus JSON-only bodies stop a cross-site form from using it.
- Timing: an unknown email still runs one hash, so response time does not reveal whether an account exists.
  (Registering with a taken email does reveal it; accepted for a local app, noted as a limitation.)
- A `current_user` dependency (`get_current_user`) is added now and used by `/me`, `/logout*` and
  `/change-password`; `0.20.0` puts it on every private route.

**Files affected.** New: `models/user.py`, `schemas/auth.py`, `repositories/user_repository.py`,
`services/password_service.py`, `services/auth_service.py`, `api/routes/auth.py`, tests. Changed: `models/__init__.py`
(register the tables), `config.py` (settings), `main.py` (router), `api/dependencies.py`.

**Expected outcome.** An account can be created, used and closed through the API with the behaviour in the table; a
wrong password never reveals whether the email exists; a password and a token never appear in any response or in the
database in readable form.

**How it will be tested.** Targeted backend tests: unit tests for hashing (round trip, wrong password, salt differs,
parameters inside the string, upgrade needed, rejects junk) and token hashing; integration tests for the whole flow with
cookies (register, `me`, logout, login, throttle and lock, change password revokes others, logout-all, duplicate,
validation, nothing sensitive in responses, tokens stored hashed), plus the schema and Postgres-DDL tests re-run because
tables and models changed. Injected bugs on the rules that matter.

### Problems / Solutions / Next steps
_To fill in after implementation._

---

## 0.18.0 Docker and PostgreSQL (planned, blocked on one command from the owner)

**Date:** 2026-12-20 | **Status:** open, written down so it is not forgotten

### What happened (found on 2026-12-07, details kept here because they are the problem record)
Docker Desktop exits on start with `initializing Ingest server ... rename ... sailor-ingest.sock ... .stale: The
file cannot be accessed by the system`. A real Windows restart (boot at 12:15 on 2026-12-07) did **not** clear it, so
the earlier belief that a restart was the fix was wrong. The files are AF_UNIX socket entries that Windows cannot
open or delete (error 1920) although the `afunix` driver is running. Renaming the parent folder
`%LOCALAPPDATA%\Docker\run` to `run_stale_20261207` worked and Docker got further. It then failed the same way on
`%LOCALAPPDATA%\docker-secrets-engine\engine.sock`; that folder cannot be renamed (access denied, no process found
holding it) and a recursive delete of it was blocked by the permission classifier, so it needs the owner.

### Plan for this version
1. The owner runs `cmd /c rd /s /q "\\?\$env:LOCALAPPDATA\docker-secrets-engine"` in their own terminal (if that is
   refused too, boot into Safe Mode or run it from the recovery command prompt).
2. Start Docker Desktop, `docker compose up -d`, wait for `healthy`.
3. Reseed (`python -m app.database.seed`; there are no migrations), upload a PDF, run the generate-questions, tutor,
   quiz, evaluation and assistant flows, with `CODE_EXECUTION_ENABLED=true` one coding submission.
4. Record every failure here with its fix; tag the result.

### Problems / Solutions / Next steps
_Open. Not started: it needs step 1 from the owner. Until then everything keeps running on SQLite, which is not
PostgreSQL, so no claim about PostgreSQL is made anywhere._

---
