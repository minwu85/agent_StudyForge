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

**Date:** 2026-12-20 | **Status:** done, tested, committed locally (not pushed) as `v0.19.0`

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

### Problems
1. **My estimate was wrong.** The plan and a test comment said the production hash costs "about a third of a second".
   Measured: **1.1 s** to hash and 1.15 s to verify on this machine, so register and login each take about a second.
2. **The tests passed first time (48 of 48).** That proves nothing until they can fail, so the next row.
3. Timestamps such as `created_at` are sent as UTC **without a "Z"** (for example `2026-12-19T15:01:09`), as every
   other endpoint already does; a client that reads them as local time would be hours off. Seen in the live check.
4. Limits I chose to accept and am recording, not hiding:
   - registering with a taken email reveals that the account exists, and the "try again in N minutes" answer reveals
     it for a locked account (the password path itself does not);
   - there is no list of common passwords (only length and "not your email"), so `password123` is allowed;
   - no CSRF token: the defence is `SameSite=Lax` plus JSON-only bodies, which relies on the browser honouring it;
   - the cookie is not `Secure` by default (the app is served over plain http locally); the setting exists;
   - the first-account-is-admin rule could, with two simultaneous first registrations, make two admins;
   - a session lives a fixed 14 days and is not extended by use; there is no page listing active sessions yet;
   - a user whose current password is guessed through `change-password` is locked out of sign-in as well (the two share
     one failure counter), which an attacker holding a stolen session could use to annoy them.

### Solutions
1. Kept the OWASP-level cost: a second per sign-in is acceptable for a study app, and `PASSWORD_SCRYPT_N` is a setting.
   Corrected the comment; the plan text above is left as written, as the rules ask, and this entry is the correction.
2. **21 injected bugs, all caught** (baseline run first): a malformed hash that verifies, a constant salt, the rehash
   direction reversed, 7- and 129-character passwords allowed, a case-sensitive email check, a token stored readably, no
   hash spent for an unknown email, the lock not enforced or one failure too late, a success that does not reset the
   count, expired sessions still accepted, change-password keeping no session or leaving others alive or accepting the
   same password, no first-admin rule, a script-readable cookie, a cross-site cookie, the hash leaking in the response,
   an un-normalised login email, and "sign out everywhere" ending everybody's sessions.
3. Not changed (a project-wide behaviour); recorded here so the account pages in `0.19.1` treat it carefully.
4. Left as listed. The ones worth fixing are on the roadmap: the common-password list needs a data file or a package
   (needs approval), and the admin race and session list belong to `1.1.0`.

**What was checked.** 49 new tests (17 unit, 32 integration) pass; with `test_response_schemas.py`,
`test_postgres_sql.py` (the DDL compiled for PostgreSQL includes the new tables) and `test_database_smoke.py` the
targeted run is 83 passing. Live over real HTTP against the SQLite-backed API: register (cookie flags
`HttpOnly; SameSite=lax; Max-Age=1209600`), `me`, wrong password and unknown email (identical bodies), logout (204),
`me` after logout (401), and the rest of the app still public. At the production cost (N=2^17) hashing, verifying and
`needs_rehash` were run once. **Not done:** the full suite (policy: `0.20.0`); nothing has run on PostgreSQL itself.

### Next steps
`0.19.1`: the sign-in and register pages, an `AuthProvider`, and a user menu in the top bar.

---

## 0.19.1 Sign in and out in the app

**Date:** 2026-12-20 | **Status:** done, tested, committed locally (not pushed) as `v0.19.1`

### Plan
The accounts API (`0.19.0`) gets a face. The rest of the app stays open to visitors in this step (the lock comes in
`0.20.0`), so this step adds the way in and out without taking anything away.

- **Session state:** `auth/AuthProvider.tsx` and `useAuth()`. On load it asks `GET /api/auth/me`; `401` means signed
  out, any other failure means "could not tell" and is treated as signed out without an error banner. It offers
  `login`, `register` and `logout`; each changes the state only after the server says yes.
- **API calls:** `services/authApi.ts` (register, login, logout, logout-all, me, change-password) and `types/Auth.ts`.
  The browser sends the cookie by itself (same origin through the dev proxy); the token is never in JavaScript.
- **Pages** (outside the sidebar layout, a split screen: a brand panel with the app's gradient on the left, the form on
  the right, a single column on a phone): `/login` and `/register`, with linked labels, a show/hide password button,
  the server's message in an `role="alert"` (a wrong password and an unknown email read the same), a disabled button
  while waiting, and a link between the two. A signed-in visitor who opens them is sent to Home. After signing in the
  user goes to the page they were trying to reach (`?next=`, only if it is a path inside the app) or Home.
- **User menu** in the top bar (desktop and phone): signed out, a "Sign in" link; signed in, a round button with the
  first letter of the name on the user's avatar colour that opens a small menu with the name and email and "Sign out".
  ("Profile" is added in `0.19.2`.)
- **Client-side checks** mirror the server's (valid-looking email, 8 or more characters) only to save a round trip; the
  server stays the authority.

**Files affected.** New: `types/Auth.ts`, `services/authApi.ts`, `auth/AuthProvider.tsx`, `auth/useAuth.ts`,
`components/layout/UserMenu.tsx`, `components/auth/AuthShell.tsx`, `pages/Auth/Login.tsx`, `pages/Auth/Register.tsx`,
tests. Changed: `App.tsx` (routes and provider), `Layout.tsx` (the menu), `test/accessibility.test.tsx` (two pages).
No backend change.

**Expected outcome.** In the browser against the real API: register, land on Home signed in with the menu showing the
name, reload and stay signed in, sign out, sign in again; wrong password shows the server's message; a stranger can still
use the rest of the app.

**How it will be tested.** Targeted: new tests for the API module, the provider (loading, signed in, signed out, login,
register, logout, a server error that is not 401), both pages (labels, validation, submit, server error, redirect, the
`next` rule that rejects `//evil.example` and `https://...`), the menu; the Layout, App, contrast and accessibility tests;
about 8 injected bugs; a live check in the browser pane.

### Problems
1. **Adding the account menu to the layout broke tests that I had not touched.** `vitest related` pulled in
   `Settings.test.tsx`, which renders the whole `Layout`; with no auth provider the menu threw. `Layout.test.tsx` had the
   same need. (This is the targeted-testing policy working: no full run was needed to find it.)
2. **The sign-in pages sit outside the layout, and the layout is what applies the theme.** Left alone, `/login` would
   have ignored dark mode on a fresh page load. I noticed it while writing the pages, but no test covered it.
3. **An open redirect was possible by design**: `?next=` sends the user somewhere after signing in. A value such as
   `//evil.example` or `https://evil.example` would turn a login link into a redirect to another site.
4. A lint rule rejected my first `safeNext` (control characters in a regular expression), and the provider test's probe
   reassigned a variable during render.
5. **Visible in the live check, not a bug:** a visitor's page load makes one `GET /api/auth/me` that answers `401`, so
   the browser console shows a red "401 Unauthorized". It is how the app learns nobody is signed in.
6. Still open (recorded, not hidden): there is no "forgot my password"; if a session ends while someone is using the app
   (a different tab signed out, or 14 days passed), the next request fails like any other and nothing sends them to the
   sign-in page; that comes with the locked routes in `0.20.0`. The routes are still public in this step.

### Solutions
1. `Layout.test.tsx` and `Settings.test.tsx` now wrap the layout in the provider and mock `getMe` as "not signed in".
2. `AuthShell` brings its own `ThemeProvider`; a test sets the saved theme to dark, renders `/login`, and checks the page
   is dark. With the provider removed that test fails (checked by hand).
3. `safeNext` accepts only a path that starts with `/` and not `//` or `/\`, and has no control characters; 11 inputs
   (`//evil.example`, `/\evil`, `https://...`, `javascript:...`, a line break, ...) are tested and two injected bugs on
   it are caught. The register link carries the destination across, also through `safeNext`.
4. Used a character-code check instead of a control-character pattern; the probe now stores the latest value in an
   object from an effect.
5. Left as it is; if it bothers, the app could check a flag first (needs the server to say "signed in" some other way).
6. Planned: `0.19.2` (change password; the forgot-password flow needs an email sender, which needs approval) and `0.20.0`.

**What was checked.** `tsc`, lint, build; **67 new tests** (61 in seven new files, 2 in `App.test`, 4 in the
accessibility sweep for the two new pages); 187 related tests passing (12 files); **16 injected bugs, all caught** (baseline
first), and a 17th for the theme test. **Live in the browser against the real API** (SQLite): the register page, a new
account (the hash takes about a second), landing on Home with the avatar, a full reload that kept the session, the account
menu, sign out, a wrong password (the server's message in an alert), the right password landing on the `?next=` page,
`document.cookie` unable to see the session cookie, a signed-in visitor sent away from `/register`, phone width with no
horizontal overflow. **Not done:** the sign-in page itself was not looked at in dark mode in the browser (the test
covers the theme, the contrast guard covers the colours); no full-suite run (policy: `0.20.0`).

### Next steps
`0.19.2`: a Profile page (name, avatar colour, change password, sign out everywhere).

---

## 0.19.2 Profile

**Date:** 2026-12-20 | **Status:** done, tested, committed locally (not pushed) as `v0.19.2`

### Plan
The last of the three account steps the owner asked for: a page where a signed-in user manages their own account.

- **Backend:** `PATCH /api/auth/me` changes the display name (same cleaning as at registration: spaces collapsed, 1 to
  80 characters) and the avatar colour (one of `leaf, sky, violet, rose, amber, teal, stone`, the accents the interface
  already has). Nothing else can be changed through it: a request that also names `role` or `email` has those
  fields ignored, and a test proves the role cannot be raised this way.
- **Frontend:** a `/profile` page inside the layout with three cards: **Your details** (email and "member since" shown,
  name field, a colour picker as a radio group with names, Save), **Password** (current, new, repeat; the repeat is
  checked in the browser; a success note says other devices were signed out) and **Sessions** (a "Sign out
  everywhere" button that explains it also ends this one, then goes to the sign-in page). A visitor who is not signed in
  sees a short note and a link to sign in (the routes stay public until `0.20.0`).
- **Reaching it:** a "Profile" item in the account menu; an "Open my profile" command in the palette; the top-bar title
  reads "Profile".
- **No new dependency.** Not included, and recorded as not included: changing the email address (it would need to be
  verified, which needs an email sender), deleting the account, and "forgot my password".

**Files affected.** Backend: `schemas/auth.py`, `services/auth_service.py`, `api/routes/auth.py`, tests. Frontend:
`services/authApi.ts`, `pages/Profile/Profile.tsx`, `components/layout/UserMenu.tsx`, `navigation.ts`, `App.tsx`, tests.

**Expected outcome.** In the browser: change the name and colour and see the top-bar avatar change at once and after a
reload; change the password with a wrong current password (refused with the server's words) and a right one; with a
second browser signed in, "sign out everywhere" ends both.

**How it will be tested.** Targeted: backend tests for the new endpoint (about 7) and the existing auth tests re-run;
frontend tests for the page, the API call and the menu item; the App, Layout and palette tests; about 8 injected bugs; a
live check in the browser.

### Problems
1. **The contrast guard caught a button that would have been unreadable in dark mode:** my red "Yes, sign out everywhere"
   used `bg-red-600`, but the dark theme redefines `red-600` as a light colour for text, so the button turned pale with
   white text (2.77:1). Same family of trap as the Home banner in `0.17.1`.
2. **A palette test assumed every command is a sidebar page** (`every command points at a real page`), so the new
   "Open my profile" command, which opens a page that is reached from the account menu, failed it.
3. **My first injected bug for "a role cannot be set through the profile" was an equivalent mutant** (adding an unused
   field changes nothing), so "not caught" meant nothing. The realistic way this goes wrong is a generic "apply every
   submitted field" update on a schema that accepts extra fields.
4. **No test checked that saving the profile updates the avatar and name in the top bar**; the page showed "Saved."
   whether or not the shared state changed.
5. Not built, on purpose (recorded): changing the email address (it would need verifying, which needs an email sender),
   deleting the account, and "forgot my password". Also: until `0.20.0` the profile route itself is public, so a visitor
   sees a short "you are not signed in" note.

### Solutions
1. The button uses `red-800` / `red-900`, which neither theme redefines; the guard passes in both.
2. The palette test now allows pages reached from elsewhere (`/profile`); `App.test.tsx` already opens every command's
   page, which is the stronger check.
3. Tried the realistic version by hand: schema with `extra="allow"` plus a service that `setattr`s every submitted
   field. The stack-level test (`test_the_profile_cannot_be_used_to_raise_a_role_or_change_the_email`) failed, so it
   is caught. Without that, 4 of the 5 backend mutants were caught and the fifth is recorded as equivalent.
4. A test renders the account menu beside the page, saves a new name and colour, and requires the menu button to
   change to the new name, letter and colour; an injected bug that drops the shared-state update is caught.
5. Left as listed; they are on the roadmap (`1.x`) or need approval (email).

**What was checked.** Backend: `PATCH /api/auth/me` with **9 new tests** (41 in the auth file), the unit and schema tests
re-run (63 passing), 5 injected bugs plus the realistic escalation (all caught except the one equivalent). Frontend:
**20 new tests** (the Profile page 17, the API call 1, the menu item 1, the header's own icon 1); `tsc`, lint, build;
342 related tests passing; **12 injected bugs, all caught**. **Live in the browser against the real API (SQLite):** sign in
with `?next=/profile`, save a new name and colour (the top-bar avatar and its label changed at once), a wrong current
password (the server's message), the right one (success note; a second session made with curl was ended, the old
password stopped working, the new one worked), "sign out everywhere" (asks first; a second session made with curl was
ended; the browser landed on the sign-in page). **Not done:** the full suite (policy: `0.20.0`); light mode and a phone
width for the Profile page were not looked at in the browser (dark desktop only).

### Next steps
`0.20.0`: put `get_current_user` on every private route, give quizzes, mistakes, memory, tutor and coding data an owner,
redirect visitors to the sign-in page, and run the **full** test suite.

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

---

## 0.20.x to 0.23.x: the database, skill levels, RAG with an LLM, and motion (plan for the whole block)

**Date:** 2026-12-21 | **Status:** planned; each step below gets its own entry (Plan first, then Problems / Solutions /
Next steps) before it is coded.

### What the owner asked for
Make the database side, quizzes and users, easier to manage and control; compare architectures online and pick the one
that fits; make interaction more interesting with animation and no strange cross-interaction bugs; apply RAG and an LLM;
plan personally by skill level, with a small skippable test to find the level or a manual choice, and levels that rise as
the user improves.

### Inspection (what is there today)
- **RAG exists and is real up to the last step:** documents are chunked, embedded (`all-MiniLM-L6-v2`), stored in pgvector
  and searched. **The LLM is a stub:** `rag/generation.py` returns the closest passage. Questions are generated by rules
  (`agents/quiz_agent.py`, cloze).
- **No migrations.** `Base.metadata.create_all` only creates missing tables; it never adds a column. Adding `user_id` to an
  existing database would silently not happen. This is the first problem to solve, so Alembic comes first.
- **Nothing is owned.** `quizzes`, `mistakes`, `learning_profiles` (`topic` is globally unique), `tutor_sessions`,
  `code_submissions`, `agent_runs`, `documents` and `document_chunks` have no owner. Quizzes have no title, cannot be
  archived or deleted, and there is no way to list them with a search.
- **Users:** only register, sign in, profile. No owner tools (list, disable, change role).

### Architecture options compared (sources in `dev_roadmap.md` section 3)
| Question | Options | Chosen, and why |
| --- | --- | --- |
| Data separation | (a) shared tables + owner column, (b) (a) + Postgres row-level security, (c) schema per user, (d) database per user | **(a) now, (b) later.** One migration path, one set of tables, scales fine for this app; (c) and (d) multiply migrations and connections for no benefit at this size. RLS cannot be verified until PostgreSQL runs here, and sources call it a safety net, so it follows `0.18.0` |
| Schema changes | Alembic, own SQL runner, keep `create_all` | **Alembic**, approved by the owner: versioned, reversible, works on SQLite and PostgreSQL, and `alembic check` can prove models and migrations agree |
| What is private | everything / only attempts / attempts and uploads | **Attempts and uploads are private; the seeded library is shared** (decision 3 revised). A passage can never leak because the owner is on every chunk and in the query |
| Skill model | Elo per topic, Rasch / Bayesian IRT, fixed score bands | **Elo per topic**: no calibration data, updates per answer, easy to explain; accuracy limits are noted. Five levels from the rating, raised only after enough answers |
| Placement | long test, short adaptive test, self-report only | **About 8 adaptive questions, skippable, plus a manual picker**; a manual choice is never overridden silently (the app only suggests a change) |
| LLM | SDK, plain `httpx`, none | **Plain `httpx` to the Anthropic API** (owner-approved), off by default, with timeouts, a size cap and a rules-based fallback |
| Motion | animation library, CSS only | **CSS only** (no dependency): tokens for duration and easing, `transform` and `opacity`, all off under "reduce motion" |

### Steps (see the table in `dev_roadmap.md`)
`0.20.0` Alembic baseline; `0.20.1` ownership columns and backfill; `0.20.2` private routes and leak tests; `0.20.3` manage
my quizzes; `0.20.4` manage users and the **full test run**; `0.21.0` and `0.21.1` skill levels, API then app;
`0.22.0` LLM client and owner-scoped RAG; `0.22.1` level-aware answers and questions; `0.22.2` personal plan;
`0.23.0` motion; `0.23.1` interaction audit. Then the personal dashboard, message centre and release candidate that were
planned before (now `0.24.0` to `0.26.0`).

### Risks and how they are handled
- A migration that loses data: every migration is run on a copy of a seeded database and checked, and each has a
  downgrade that is tested.
- An owner filter forgotten in one route: the two-user test is generated from the list of routes, so a new route without
  a test fails the build.
- The LLM cannot be called for real here (no key): it is tested against a fake transport and the real call is **not**
  claimed as working until the owner supplies a key and I run it once.
- PostgreSQL still cannot be run (Docker, `0.18.0`): migrations are checked on SQLite and, where possible, by compiling
  the DDL for PostgreSQL, as was done for the tables.

### Problems / Solutions / Next steps
_Recorded per step below._

---

## 0.20.0 Migrations (Alembic)

**Date:** 2026-12-21 | **Status:** done, tested, committed locally (not pushed) as `v0.20.0`

### Plan
- **Add `alembic`** (owner-approved 2026-12-21) to `requirements.txt`, pinned to the installed version.
- **Layout:** `backend/alembic.ini`, `backend/migrations/env.py`, `backend/migrations/versions/`. `env.py` takes the database
  URL from `app.config.settings` (so `.env` still decides), imports `app.models` so every table is known, uses batch mode
  on SQLite (SQLite cannot `ALTER` most things otherwise), and accepts a ready connection so tests can run migrations
  in memory.
- **Baseline `0001`:** creates exactly today's tables (generated from the models, then read and checked by hand), and on
  PostgreSQL first runs `CREATE EXTENSION IF NOT EXISTS vector`. An existing database that already has the tables is
  adopted with `alembic stamp 0001`, not re-created.
- **Seed:** `seed.py` stops calling `create_all` and builds the schema with `alembic upgrade head`, so a development
  database and a production database come from the same path.
- **A guard test:** run `upgrade head` on an empty in-memory SQLite database and compare it with the models
  (`alembic.autogenerate.compare_metadata` must find no difference); `downgrade base` must leave nothing. This is what
  stops a future model change without a migration.
- **Not in this step:** any new column (that is `0.20.1`), and anything on PostgreSQL that needs a running server.

**Files affected.** `backend/requirements.txt`, `backend/alembic.ini`, `backend/migrations/*`, `app/database/seed.py`,
`tests/integration/test_migrations.py`, `docs/backend.md`.

**Expected outcome.** `alembic upgrade head` on an empty SQLite file gives the same tables as `create_all`; the guard test
passes and fails when a model gets a column with no migration; `alembic upgrade head --sql` for PostgreSQL contains the
vector extension and a `vector(384)` column.

**How it will be tested.** The new test file; the existing database smoke and PostgreSQL-DDL tests; the integration
suite for the files that build their schema (conftest keeps `create_all`: fast, and the guard test proves it is
equivalent); injected bugs in the guard.

### Problems
1. **My first live check of `seed.py` was stopped by the safety classifier, rightly:** `seed()` does not only rebuild the
   schema, it also deletes the real `backend/storage/documents` folder. Running it "against a throwaway SQLite file" would
   still have wiped the uploaded files. Nothing was deleted (the command was refused before it ran), but I had planned
   something that could have.
2. **The schema rebuild and the file deletion were one function**, so the schema part could not be tested safely.
3. **PostgreSQL leaves its enum types behind when a table is dropped.** A baseline whose downgrade only drops tables
   would fail on the next upgrade with "type already exists". This cannot be seen on SQLite.
4. **A guard that always passes proves nothing.** The first draft of "models and migrations agree" had no test that it can
   fail.
5. Alembic warned that `prepend_sys_path` needs a `path_separator` setting in its newer versions.
6. The docs said "no migrations yet" in three places; and `dev_roadmap.md` decision 7 still said the full test run is at
   `0.20.0` (it moved to `0.20.4`, see the plan).

### Solutions
1. Split the function: `seed.rebuild_schema(engine)` only touches tables (this is what is tested, on in-memory SQLite);
   `seed()` still removes the files and inserts the data, and was **not** run. Its change is two lines, covered by the
   rebuild test.
2. As above.
3. The baseline's downgrade drops the six enum types on PostgreSQL; a test compiles the downgrade for PostgreSQL and checks
   each `DROP TYPE`. **Not run on a real PostgreSQL** (Docker, `0.18.0`).
4. Added a test that removes a column behind Alembic's back and requires the comparison to report it.
5. Added `path_separator = os`.
6. Updated `docs/backend.md`. The roadmap's decision 7 is corrected in the appended Corrections below.

**What was checked.** 9 new tests; 38 passing together with the database smoke and PostgreSQL-DDL files. **8 injected bugs,
all caught** (baseline first): a model column with no migration, an index lost, an index no longer unique, the vector
extension missing, an enum type missing from the downgrade, a table missing from the downgrade, the seed keeping the old
version row, and the environment ignoring a supplied connection. The real command line was also run: `alembic upgrade head`
on a SQLite file made 20 tables (19 plus Alembic's) with version `0001`; `alembic upgrade head --sql` for PostgreSQL printed
the vector extension and `VECTOR(384)`. **Not done:** a run on a real PostgreSQL; the full suite (`0.20.4`).

### Next steps
`0.20.1`: add `user_id` (and the unique `(user_id, topic)` for memory) in the first real migration, with existing rows
given to the first account, and test the upgrade on a database that already holds data.

---

## 0.20.1 Ownership columns

**Date:** 2026-12-21 | **Status:** done, tested, committed locally (not pushed) as `v0.20.1`

### Plan
The first real migration (`0002`). Nothing in the app reads the new columns yet (that is `0.20.2`), so this step changes
the database and the models and must leave every existing behaviour alone.

- **New column `user_id`** (foreign key to `users.id`, `ON DELETE CASCADE`, indexed, **nullable**) on `quizzes`, `mistakes`,
  `learning_profiles`, `tutor_sessions`, `code_submissions`, `agent_runs`, `documents`, **`document_chunks`** (copied from
  the document, so retrieval can filter without a join, as the RAG research advises) and `questions`.
  On `questions` NULL means "part of the shared library", and a question made from a user's document gets that user.
- **Not owned (shared library):** `courses`, `weeks`, `coding_questions`, `evaluation_*`. Child rows (`quiz_questions`,
  `tutor_turns`, `agent_steps`) belong to their parent and need no column of their own.
- **One mixin** (`models/ownership.py`) declares the column once, so no model can spell it differently.
- **Memory:** `learning_profiles.topic` stops being globally unique; the rule becomes unique `(user_id, topic)`.
- **Existing rows:** the migration gives them to the first account (lowest `id`) if one exists. If no account exists yet
  they stay NULL, and **the first registration claims them** (the first account is the owner, and until now there was one
  implicit user). Questions are never claimed, except those made from a document that is claimed.
- **Why nullable:** legacy rows and the shared library need it. The price is that a row created without an owner is not
  rejected by the database; `0.20.2` therefore makes every repository take the user, and a test checks created rows are
  owned.
- **Downgrade** removes the columns and puts the old unique topic back (it would fail if two users now share a topic; the
  migration says so instead of failing in the middle).

**Files affected.** `models/ownership.py`, nine models, `migrations/versions/0002_*.py`, `auth_service.register` plus a
repository function that claims unowned rows, tests.

**Expected outcome.** Upgrade on a database made by `0001` and holding quizzes, mistakes and a document with chunks:
everything has the first user's id, the library questions are still NULL, and the app's quiz flow still works.

**How it will be tested.** A migration test on seeded data (with and without a user), the guard test, cascade and unique
tests, the claim-on-first-registration test, a run of the integration tests for quizzes, mistakes, topics and documents
to prove nothing else moved, injected bugs.

### Problems
1. **The 0.20.0 "adopt an old database" test became false**: `create_all` now builds the new schema, so stamping that as
   `0001` and upgrading tried to create `user_id` twice. The test had been written for a world that no longer exists.
2. **SQLite batch rebuilds fail with foreign keys on.** Adding a column and a constraint makes Alembic copy the table, drop
   the old one and rename; with enforcement on, the drop fails when another table points at it (`FOREIGN KEY constraint
   failed`). It showed up only when the tests moved to data.
3. **Offline mode (`--sql`) cannot read data.** My first backfill asked the database for the first user id, which returns
   nothing when the script is only printed, so the PostgreSQL script test crashed.
4. **Unnamed constraints cannot be dropped portably.** Autogenerate warned that the downgrade would fail.
5. **The test for "topic is unique in PostgreSQL" encoded the old rule** and failed, correctly, when the rule changed.
6. My own test data inserted a mistake before the quiz it pointed to (a test bug, not a product one).
7. **Two of 13 injected bugs were not caught.** Both ("claim and migration also touch the shared library") turned out to be
   equivalent: without a source document the subquery returns NULL, so the row is unchanged.

### Solutions
1. The adoption test now builds a database as the old tooling left it (the `0001` tables, no version table), stamps and
   upgrades it, and checks nothing is lost; a second test adopts a current `create_all` database by stamping `head`.
2. `env.py` switches foreign-key enforcement off for the rebuild and runs `PRAGMA foreign_key_check` afterwards, failing
   if a row is now orphaned (the procedure in Alembic's own documentation). Not needed on PostgreSQL.
3. The backfill is one statement per table with `(SELECT MIN(id) FROM users)` inside, which works printed or run; the
   downgrade's clash check is skipped when printed.
4. A naming convention on `Base.metadata` (`fk_`, `uq_`, `pk_`, `ix_`) and explicit names in the migration. The `0001` names
   were left as the databases gave them.
5. Rewrote the test for the new rule (`UNIQUE (user_id, topic)`), and added a PostgreSQL DDL test that every owned table
   cascades from `users`.
6. Fixed the test.
7. Tried the realistic variants (give the library to the first user directly); both are caught.

**Decision recorded:** `user_id` stays nullable. Making it required would need an owner for the shared library and for
rows from before accounts. The risk (a row created without an owner) is handled in `0.20.2`, where every repository
function takes the user.

**What was checked.** 19 new tests (schema 12, data migration 4, adoption by the first account 3), the guard from
`0.20.0` (now 10), and the PostgreSQL DDL tests (26); the **whole integration folder plus the model and schema unit tests:
220 passing**. 13 injected bugs plus 2 realistic variants: all caught except the 2 equivalent ones. Upgrade, downgrade and
upgrade again keeps the data. **Not done:** a run on a real PostgreSQL (Docker); the full suite (`0.20.4`).

### Next steps
`0.20.2`: put the user on every private route and into every repository call, redirect the app to sign-in, and prove with
two users that nothing leaks.

---

## 0.20.2 Private routes and scoped queries

**Date:** 2026-12-21 | **Status:** done, tested, committed locally (not pushed) as `v0.20.2`

### Plan
**Rule:** every route except sign-in/register and the health check requires a signed-in user, and every query for private
data filters by that user inside the repository. A user id is always a **required** argument (no default), so forgetting
it is a type error, not a leak. The id comes from the session cookie on the server, never from the request body.
Someone else's row answers **404, not 403**, so its existence is not revealed.

| Area | Routes | Scoping |
| --- | --- | --- |
| Quizzes, results | create, get, submit, results, review, generate-questions | quiz by `(id, user_id)`; new quizzes and generated questions get the owner; questions offered = shared library + own |
| Mistakes, memory | notebook, practice, memory profile | attempts, profiles and mistakes of the user; profile unique per `(user_id, topic)` |
| Dashboard, history, progress, topics | dashboard, history, progress, topics, overview | only the user's quizzes; question counts = visible questions |
| Documents, RAG | upload, list, get, delete, search, study chat | document by `(id, user_id)`; **`document_chunks.user_id` filter inside the vector query**; chunks inherit the owner |
| Tutor, Quiz agent, agent chat | sessions, answer, hint, agent chat and runs | sessions and runs owned; the chunks they read are the user's |
| Coding | submit, submissions | submissions owned; the problems themselves are shared |
| Courses, coding problems, tool list | read-only library | sign-in required, no scoping |
| Evaluation | run, runs | sign-in required, runs over the caller's own material |

**Frontend:** a `RequireAuth` wrapper around every page inside the layout: a visitor is sent to `/login?next=<page>`; while
the first `/me` is loading a neutral screen shows (no flash of the app); an API answer of 401 (session ended in another
tab, 14 days passed) signs the app out and sends the user to sign-in instead of showing a raw error. `/login` and
`/register` stay public.

**Tests:**
1. **A route inventory test** walks `app.routes`: every path must be either in a short, named public list or answer 401 to an
   anonymous call. A new route added without protection fails the build.
2. **Two-user tests** per resource: B gets 404 for A's quiz, results, review, document, tutor session, submission list and
   cannot submit A's quiz; B's lists, dashboard, history, progress, mistakes, memory and topics show none of A's data; B's
   search and study chat never return A's chunks; B cannot create a tutor session from A's documents; generated questions
   from A's document are not offered to B, while the shared library is offered to both.
3. All existing integration tests keep their meaning: the shared `client` fixture is now signed in as a default user; the
   auth and ownership files use an anonymous client.

**Not in this step:** quiz titles/archiving (`0.20.3`), user admin (`0.20.4`), Postgres row-level security (needs a server).

**Files affected.** Seven repositories, ten services, `rag/*`, `agents/*`, `tools/default_tools.py`, `evaluation/runner.py`,
all route files, `main.py`, `tests/integration/conftest.py` and the tests that build data; frontend `App.tsx`, `services/api.ts`,
a `RequireAuth` component and their tests.

### Problems
1. **The existing tests assumed an open app.** 27 failed at the first run: a shared `client` with no session, fakes with the
   old `retrieve` signature, documents created without an owner, and a test that said "the rest of the app is still public".
2. **The first leak tests could not catch two real bugs** (found by injecting them): a dashboard that offers *someone else's*
   unfinished quiz, and an upload that forgets the owner. No test had an unfinished quiz or a real upload from two people.
3. **The vector query cannot run on SQLite** (`<=>` is pgvector's), so the owner filter on retrieval could only be inspected
   as text, never run against rows.
4. **`POST /api/auth/logout` is not public**: it answers 401 to a visitor. My first public list had it as a harmless 204.
5. **A `beforeEach` that returned the mock** (`beforeEach(() => getMe.mockReset()...)`) made vitest treat the mock as a
   teardown function and call it, which hung for 10 s and threw. An arrow body with braces fixed it.
6. **"The server did not answer" looked like "you are signed out".** Before this step any failure of `/me` left a visitor
   signed out, which was harmless when everything was public; with a gate it would have sent a person to a sign-in page
   that cannot work either.
7. **A 401 from the sign-in calls is a normal answer** ("wrong password"), not an ended session; a naive interceptor would
   sign the user out in the middle of typing their password.
8. **My live-check helper script** (outside the repository) seeded quizzes through the API without signing in and crashed.
9. **Still open, recorded:** the first account adopts the old data; the evaluation run *history* is shared diagnostics;
   a deliberately unauthenticated `GET /api/health` is the only open data route; row-level security is not in place (needs
   PostgreSQL); an injected bug "handler left behind after unmount" is not caught because it has no visible effect.

### Solutions
1. The shared `client` fixture is now **signed in as a real default user with a real session cookie**; `bare_client` is an
   anonymous browser, and the auth and ownership test files use it. Fakes and fixtures got the new signatures and owners.
2. Added a test with an unfinished quiz and one with a real PDF upload by one user and a read by another; both bugs are now
   caught, and a third ("chunks do not inherit the owner") too.
3. `owned_chunks(user_id, course_id)` holds the owner filter alone and the similarity query is built on top of it; tests
   run `owned_chunks` against real rows, and the compiled PostgreSQL text is checked to contain the same filter.
4. The list is now exactly register, login and health; a test requires every name on it to exist and not answer 401.
5. Fixed; the lesson is in the testing notes.
6. A new state, `unavailable`, for no answer or a 5xx: `RequireAuth` shows "Can’t reach StudyForge" with **Try again** and does
   not redirect. Only a 401 means signed out. This also showed up for real in the browser while the API was starting.
7. The interceptor ignores `/auth/*`, passes the original error on so each page still shows its own message, and does nothing
   when no handler is registered.
8. The script registers a demo account first and the quizzes belong to it.

**What was checked.** Backend: the integration and unit folders, **504 passing**, including **61 new tests**: a route-by-route
inventory (every route is private unless on a 3-item list) and two-user tests for quizzes, results, review, practice,
history, dashboard, progress, mistakes, memory (same topic, two people), documents, retrieval, study chat, agent chat and
runs, generated questions (library shared, own questions private), tutor, coding, and "the owner comes from the session,
never from the request body". **22 injected bugs**; 2 were missed at first, the tests above were added, and all are caught.
Frontend: `tsc`, lint, **23 new tests** (the gate 6, the interceptor 14, the provider 3) and the updated route table
tests; 14 injected bugs, 13 caught, the 14th is the harmless one above.

**Live in the browser against the real API (SQLite):** the unreachable-server screen appeared by itself while the API was
still starting, and **Try again** then sent the visitor to `/login?next=%2Fprogress`; a new account (a second person) landed on
Progress showing 0 quizzes, and direct requests for the first account's quiz, result and review answered 404 while its
history, mistakes and dashboard were empty; after the session was ended from outside (`logout-all`), clicking *Topics* sent
the page to `/login?next=%2Ftopics`; signing in as the first account brought back its 3 quizzes and quiz 1 answered 200.
**Not done:** a check in dark mode or at desktop width of the new "Can’t reach" screen (seen only at phone width); the full
suite (`0.20.4`); PostgreSQL.

### Next steps
`0.20.3`: quiz titles, a "My quizzes" list with search and filters, rename, archive, delete, retake.

---

## 0.20.3 Manage my quizzes (API)

**Date:** 2026-12-21 to 2026-12-22 | **Status:** done, tested, committed locally (not pushed) as `v0.20.3`

### Plan
The plan of 2026-12-21 had one step for quiz management. The History page is large and has its own tests, so it is split:
this step is the API, `0.20.4` is the page, and user management moves to `0.20.5` (with the full test run).

- **Migration `0003`:** `quizzes.title` (nullable, 120 characters) and `quizzes.archived_at` (nullable time; NULL means active).
- **List (existing `GET /api/history`, no second list endpoint):** new `q` (case-insensitive search in title and topic) and
  `archived` (`exclude` default, `only`, `include`) filters; items gain `title`, `display_title` (title, else topic, else
  "Mixed quiz") and `archived`.
- **`PATCH /api/quizzes/{id}`** `{title?, archived?}`: rename (spaces collapsed, 1 to 120 characters, or `null`/empty to
  clear) and archive or restore.
- **`DELETE /api/quizzes/{id}`** removes the quiz, its answers and the mistake-log rows that point at it. Cumulative topic
  memory (`learning_profiles`) is left alone on purpose: it is a record of practice, not of one quiz. The open-mistakes
  notebook is derived from quiz answers, so a deleted quiz's questions leave it.
- **`POST /api/quizzes/{id}/retake`** creates a new unfinished quiz with the same questions, in a new random order, and the
  same settings and title ("Retake" is not added to the title; the list already shows the date).
- **`POST /api/quizzes/bulk`** `{ids, action: archive | restore | delete}` acts only on the caller's own quizzes, returns
  `{affected, skipped}`; ids that belong to someone else or do not exist count as skipped and reveal nothing.
- **Statistics:** archiving only hides a quiz from the default list. It still counts in progress, streak and memory.
  Deleting removes it from progress, the streak and the mistakes notebook.
- **Ownership:** every route uses the same scoped repositories and answers 404 for another user's quiz.

**Files affected.** `models/quiz.py`, `migrations/versions/0003_*.py`, `schemas/quiz.py` and `schemas/dashboard.py`,
`repositories/quiz_repository.py`, `repositories/dashboard_repository.py`, `services/quiz_service.py`,
`services/dashboard_service.py`, `api/routes/quizzes.py` and `dashboard.py`, tests.

**How it will be tested.** Migration upgrade and downgrade with data; the guard test; API tests for every action and every
refusal; two-user tests for each new route (added to the route inventory automatically); delete with mistakes, answers and
dependants (foreign keys on); injected bugs.

### Problems
1. **A hand-built object in an old unit test** (`QuizHistoryItem` in `test_dashboard_service.py`) failed as soon as the item gained
   three required fields. Expected; recorded because the cheap fix (making the fields optional) would have hidden a real
   contract change.
2. **Three injected bugs were not caught at first:** retake not reshuffling (no test could see an order that is random),
   a title losing to the topic when a quiz has both (no test had both), and a search that is case sensitive. SQLite's `LIKE`
   already ignores case for ASCII, so that last bug is invisible on the test database and real on PostgreSQL.
3. **A search for `%` or `_` would have matched everything** if typed into a `LIKE` unescaped.
4. **Deleting a quiz has side effects on other tables:** the mistake log points at quizzes without a cascade, and the open-
   mistakes notebook is derived from answers. A delete that only removed the quiz would fail on the foreign key (or leave
   orphans on a database without enforcement).
5. **What archive means was a choice that needs saying:** I read it as "hide from the list", not "pretend it never
   happened", so statistics still count archived quizzes while the resume suggestion does not offer an archived one.
6. **Not done here (by design):** the page (`0.20.4`); an "undo" for delete (a deleted quiz is gone; the page will ask first);
   quiz sharing between users.

### Solutions
1. Updated the test's object with the new fields.
2. A test makes the shuffle predictable (reversal) and requires the new order; a test with a title and a topic; and a test
   that compiles the list query for PostgreSQL and requires `lower(...) LIKE ... ESCAPE`. The query was split into
   `history_query(...)` so its SQL can be read without a server.
3. The needle escapes `\`, `%` and `_`, and the query uses `ESCAPE`; tests search for `50%`, `%` and `_`.
4. `delete_quizzes` removes the mistake-log rows first and then the quiz (answers cascade); topic memory is deliberately kept
   (it records practice, not one quiz), and a test checks the profile numbers did not change and the notebook emptied.
5. Written into the plan above and the API docs; two tests cover it (counts stay; resume ignores archived).

**What was checked.** 31 new backend tests (30 in `test_quiz_management.py`, 1 for migration `0003`) and 4 routes added
automatically to the route inventory; the whole integration and unit folders: **539 passing**. 19 injected bugs: 16 caught
at once, the other 3 are above and are caught now. **Not done:** a run on PostgreSQL; the frontend (next step).

### Next steps
`0.20.4`: the History page gets search, an archived view, row actions (rename, archive, delete, retake) and bulk select.

---

## 0.20.4 Manage my quizzes (app)

**Date:** 2026-12-22 | **Status:** done, tag `v0.20.4`

### Plan
The History page becomes the place to manage quizzes, using the API of `0.20.3`.

- **Types and API calls:** `title`, `display_title`, `archived` on a history item; `title` on a quiz; `getHistory` gains `q` and
  `archived`; new calls for rename, archive/restore, delete, retake and bulk.
- **Toolbar:** a search box (waits 300 ms after typing, so it does not ask the server on every key), an Active / Archived /
  All selector next to the existing status and topic filters.
- **Each quiz:** its display title, an "Archived" chip when it is, and actions: Review or Resume, **Retake** (same
  questions, new order: calls the API and opens the new quiz), **Similar quiz** (the old Retake link to the pre-filled
  setup, renamed because "Retake" now means the same questions), **Rename** (inline: Enter saves, Escape cancels), Archive or
  Restore, **Delete** (asks "Delete this quiz? This cannot be undone." first).
- **Selecting:** a checkbox per quiz, "Select all on this page", and a bar with Archive / Restore / Delete (asks first) / Clear.
  The selection is cleared when the filters change and pruned to what is on screen.
- **No cross-interaction surprises:** one action at a time (every action button is disabled while one runs, so a double
  click cannot delete twice or retake twice); a slow list answer for old filters is still ignored (existing rule, now also
  for search and the archive selector); after an action the first page is fetched again and the old "load more" in flight
  is ignored; archiving offers **Undo**; a failed action shows an alert and leaves the list as it was.
- **Not in this step:** drag and drop, sorting by score, keyboard shortcuts for the list.

**Files affected.** `types/Dashboard.ts`, `types/Quiz.ts`, `services/dashboardApi.ts`, `services/quizApi.ts`,
`lib/useDebounced.ts`, `pages/History/History.tsx` and a new `QuizRow.tsx`, their tests, `lib/csv.ts` tests and
`Home.test.tsx` (fixtures gain the new fields).

**How it will be tested.** Updated History tests plus new ones per action and per failure; the contrast and accessibility
sweeps; injected bugs (double submit, stale answers, selection leaks); a live check in the browser against the real API.

### Done
History page: search (waits 300 ms after typing), Active / Archived / Active and archived selector, per-row Review or
Resume, Retake, Similar quiz, inline Rename, Archive / Restore, Delete with a question first; a checkbox per row,
"Select all on this page" and a bar for Archive / Restore / Delete selected; a status line after each action with
Undo after archiving. New: `QuizRow.tsx`, `lib/useDebounced.ts`.

### Problems
1. **Prettier's defaults rewrote my files.** I ran `prettier --write` on four files without checking the repository's
   style (no semicolons, single quotes, 120 columns); it added semicolons and double quotes, which made my first
   mutation patterns stop matching. Fixed by re-running with the repository's options. The same slip had been made in
   `App.tsx` at `0.20.2` and committed (HEAD still has semicolons and double quotes there); I left it alone in this
   step so the commit stays about one thing, and it is listed under Next steps.
2. **The contrast guard failed twice:** a `text-stone-400` search icon (2.5:1) and `text-red-800` / `text-emerald-800`
   on a light background, which the dark theme turns pale (2.0:1). Used `stone-500`, `red-700`, `emerald-700` (the
   shades the project already uses for such text) and kept `red-800` only as a background under white text.
3. **"Retake" changed meaning.** It used to be a link to a pre-filled setup page; the API now has a real retake (same
   questions, new order). The old link is renamed "Similar quiz" so nothing silently changes what the button does.
4. **A wrong empty message, found in the browser, not by a test.** After archiving every quiz the page said "You have
   not taken a quiz yet.". The first version of the tests did not look at this case. The message is now "You have no
   quizzes to show here yet." with a hint to choose Archived, shown only in the default view.
5. **28 injected bugs; 7 were not caught at first.** Five were real gaps and are closed with tests: bulk acts on the
   whole page instead of the selection, Undo offered after a restore or delete, the list key ignoring the search or the
   archive view (a late answer for the old view could replace the new one), and a "load more" surviving a reload.
   Two were the same rule guarded twice (`run()` refuses a second call, and the buttons are disabled); removing either
   alone changes nothing a user can see, removing both is caught.
6. A browser click by element reference once missed its target after the page scrolled (nothing happened); clicking
   by the coordinates in a fresh screenshot worked. Not an app problem.

### Solutions / what was checked
- Targeted tests: 33 more in `History.test.tsx` (58 in the file) and 4 for `useDebounced`; the 203 related frontend
  tests pass (including the contrast and accessibility sweeps and `App.test.tsx`); `tsc`, lint and the build are clean.
- Live check against the real API (SQLite): rename, archive and Undo, search (one request for the whole word, case
  ignored), Retake (a new unfinished quiz with the same title opened; it appears as In progress and has no Retake),
  delete with the question (the server then answers 404 for it), select all and bulk archive, the archive view with
  Restore, and the dark theme. The pane was small (about 280 px wide), so this was the small-screen layout; I did not
  look at a wide desktop layout.
- Not done: no end-to-end test of a very long title in the row; the CSV export still lists the topic, not the title.

### Next steps
`0.20.5`: the owner manages accounts (list, disable, enable, change role, never the last owner), the evaluation run
history becomes admin-only, and the full backend and frontend test run. Small chore to schedule: reformat `App.tsx`
to the repository's style in a commit of its own.

---

## 0.20.5 Manage users (API)

**Date:** 2026-12-22 | **Status:** done, tag `v0.20.5`

### Plan
The first account is the owner (`role = admin`). Today nothing lets the owner see who has an account, switch one off, or
hand over the role. This step adds that, as an API (the page is `0.20.6`, like `0.20.3` and `0.20.4`). This also splits the
old `0.20.5`: the full test run moves to the end of `0.20.6`, when the database block is really finished.

- **Migration `0004`:** `users.is_active`, true or false, not null, existing accounts stay active.
- **A switched-off account:** cannot sign in, and its sessions end at once. The sign-in order matters: a wrong password
  still answers 401 "Incorrect email or password." (a stranger must not learn that an account exists and is off); only
  the right password gets 403 "This account has been turned off. Ask the owner to turn it back on." A session that
  somehow survives is refused too (checked when a session is looked up, not only when it is created).
- **`require_admin`:** 401 for a visitor, 403 for a signed-in non-owner.
- **Routes (owner only):** `GET /api/admin/users?limit&offset` (total and items: id, email, name, role, active,
  created, last sign-in; never the hash, failures or lock) and `PATCH /api/admin/users/{id}` with `role` and/or
  `is_active` (a missing field is left alone). No delete in this step: it would cascade to all of a person's data.
- **Rules:** nobody changes their own role or active flag (409, "Ask another owner to change your own account.");
  there must always be at least one active owner (409); an unknown id is 404; the same value again is fine (no error,
  no change). Disabling ends that user's sessions. The owner sees account facts only, never another person's quizzes,
  documents or answers (they stay private, decision 3).
- **Evaluation run history** (`GET /api/evaluation/runs`) becomes owner-only, as planned in `0.20.2`. Starting a run
  stays open to any signed-in user (it uses their own documents).
- **Known limit, written down now:** two owners disabling each other at the very same moment could both pass the
  "one active owner" check (no row lock; SQLite has no `FOR UPDATE`). It needs two owners acting within milliseconds;
  noted for the PostgreSQL step.

**Files affected.** `models/user.py`, `migrations/versions/0004_user_is_active.py`, `schemas/auth.py` (or a new
`schemas/admin.py`), `repositories/user_repository.py`, `services/auth_service.py`, a new `services/user_admin_service.py`,
`api/dependencies.py`, a new `api/routes/admin_users.py`, `main.py`, `api/routes/evaluation.py`, their tests, docs.

**How it will be tested.** A new `test_user_admin.py` (access for visitor, user and owner on every admin route; the
list never shows secrets; role and active changes; sign-in and session behaviour of a switched-off account; the
last-owner and self-change rules; an unknown id; evaluation runs 403 / 200), the route inventory test (picks up the new
routes), the migration guard, a `0003 -> 0004` test; then injected bugs.

### Done
Migration `0004` (`users.is_active`), `require_admin`, `GET /api/admin/users` and `PATCH /api/admin/users/{id}`, the sign-in
and session behaviour of a switched-off account, and an owner-only evaluation run history. New: `schemas/admin.py`,
`services/user_admin_service.py`, `api/routes/admin_users.py`, `tests/integration/test_user_admin.py`.

### Problems
1. **The plan changed while coding (recorded, not hidden).** The plan said nobody may change their own role or active
   flag. With that rule the "last owner" rule can never fire through the API (a caller who is an active owner is always a
   second active owner), so it would have been dead code that no test could keep honest. I dropped the self-protection and kept the one rule
   that matters: the last active owner cannot be demoted or switched off, by anyone. It also allows a useful thing, handing
   over by demoting yourself once another owner exists. The plan text above is left as written.
2. **A test I wrote could pass for the wrong reason.** `client` and `owner_client` are the same browser object, so a test
   using both depended on which fixture signed in last. Rewritten to use one signed-in browser.
3. **A test hit the real PostgreSQL** (connection refused) because it did not request the fixture that points the app at the
   test database. A mistake in the test, not the app; fixed by asking for the fixture.
4. **An existing test broke on purpose:** `test_agents_flow` read the evaluation run history as an ordinary user. It now
   makes the signed-in person an owner first, and a new test pins that an ordinary user gets 403.
5. **Injected bugs: 27 distinct; 2 first showed as "missed".** One was my own bad mutation (the replacement text was the same
   as the original), redone properly and caught. The other was real: without `ORDER BY` SQLite still returns rows in insert
   order, so the paging tests passed, but PostgreSQL does not promise an order and pages could repeat or skip accounts. Closed
   with a test that looks at the SQL sent.

### Solutions / what was checked
- 39 new tests in `test_user_admin.py` plus 2 routes picked up by the route inventory (41 new); the integration and unit
  folders together 580 passing on a clean checkout of the commit (539 before this step).
- The guard that compares the models with the migrations passed, so `0004` matches the model; a `0003 -> 0004` test
  checks existing accounts stay active and that the downgrade removes only the column.
- Same-answer check: a wrong password and an unknown email give the same 401 body also for an account that is switched off;
  only the right password learns it is off.
- Not done: no real PostgreSQL run (Docker is still blocked), so the migration and the `ORDER BY` were checked on SQLite and in
  the SQL text only; the "two owners at once" race is documented, not prevented; no page yet (that is `0.20.6`).

### Next steps
`0.20.6`: a Users page for owners (list, switch off and on, make owner, with the safeguards explained in plain words), a
link to it only for owners, then **the full test run** (backend and frontend) that closes the database block.

---

## 0.20.6 Manage users (app) and the full test run

**Date:** 2026-12-22 | **Status:** done, tag `v0.20.6`

### Plan
A page for owners to use what `0.20.5` added, then the full test run that closes the database block.

- **Page `/admin/users` ("Accounts"):** one card per account: name, email, an "Owner" or "Member" chip, an "Off" chip when
  switched off, "You" on your own row, the join date and last sign-in. Actions per row: **Make owner / Make member** and
  **Turn off / Turn on**. Making a member of an owner, and turning an account off, ask first in plain words ("They will be
  signed out everywhere and cannot sign in until you turn it back on."); on your own row the question says what you lose
  ("You will lose owner access" / "You will be signed out"). Turning on and making an owner need no question.
- **Safeguards stay on the server** (the last active owner, 404, 403); the page shows the server's own message when it
  refuses, and never pretends a change happened. One action at a time (every button disabled while one runs); the list is
  fetched again afterwards and a late answer for an older list is ignored; "Load more" for more than 50 accounts.
- **After changing your own account** the app asks the server who you are again (you may have lost owner access or been
  signed out), so the page cannot show stale powers.
- **Who sees it:** a link "Manage accounts" in the account menu, only for owners; a member who types the address gets
  "Only an owner can manage accounts." without a request being sent. The command palette is a fixed list, so it gets no
  entry (an owner-only entry would show to everyone).
- **Sign-in message for a switched-off account:** the server's 403 text is shown on the sign-in page (test only; no change
  to the page is expected).
- **Full test run:** the whole backend suite, the whole frontend suite, type-check, lint and build, on a clean checkout.
  The new row in `docs/testing.md` replaces the "801 plus N added" ledger with one number.

**Files affected.** `types/Admin.ts`, `services/adminApi.ts`, `pages/Admin/Users.tsx` (+ a row component), `App.tsx`,
`components/layout/UserMenu.tsx`, `navigation.ts` (page title), tests, docs.

**How it will be tested.** Page tests (member sees the notice and no request; list; every action; the questions; the
server's refusal; stale answers; double clicks; own-account refresh); menu tests (link only for owners); an injected-bug
round; a live check in the browser against the real API; then the full run.

### Done
`/admin/users` ("Accounts") with `AccountRow`, `services/adminApi.ts`, `types/Admin.ts`, the owner-only "Manage accounts" link in
the account menu, the page title, the route. Naming differs slightly from the plan: the files are `pages/Admin/Accounts.tsx`
and `AccountRow.tsx`, because a page called `Users` would clash with the `Users` icon.

### Problems
1. **Lint refused my first loading code** (`react-hooks`: state set synchronously inside an effect). Split into `fetchFirst`
   (sets state only when an answer arrives, safe in an effect) and `reload` (also resets the "load more" state, called after a change).
2. **Prettier reformatted `navigation.ts` completely** (38 changed lines for a one-line change). Restored the file and
   re-applied only my line. Same lesson as `0.20.4`: never run a formatter over a file I only mean to touch in one place.
3. **A vacuous test of mine.** "Does not touch the page when the answer arrives after leaving" passed whether or not the
   cleanup ran (React no longer warns about that), so it proved nothing. Removed the test and the cleanup line it was guarding.
4. **Injected bugs: about 30 distinct; 5 were missed at first.** Closed: own change also reloading the list (assertion added), the
   Turn on button not disabled while busy (a second test), and the two busy guards (the run guard and the buttons) each
   alone are redundant; removing both is caught. Misses that were my own bad patterns (code reformatted so the text did not
   match) were redone with the real text.
5. **The live check found a wrong label:** registered members showed "Never signed in" although registering signs a
   person in. Registering now sets the first sign-in time (1 backend test; the "refused sign-in leaves no sign-in time"
   test now compares with the value before).
6. **The full run found two things no targeted run could:**
   - four sign-in and register tests timed out (3 to 5 s against the 5 s default) only when all 43 files ran at once; they pass
     alone in 1 to 3 s. Fixed in the tests (no delay between keystrokes; a pasted long password) and the per-test limit is 15 s;
   - the running ledger was 10 tests short of the real count (see `docs/testing.md`).

### Solutions / what was checked
- 20 page tests + 2 menu + 1 sign-in message + 1 route + 1 title (25 frontend), 1 backend; type-check, lint, build and the
  contrast and accessibility sweeps clean.
- **The full run, on a clean checkout:** `pytest tests`: **628 passed** (all folders); `vitest run`: **631 passed**, 43 files; `tsc`, lint
  and `vite build` clean. Total **1259**.
- Live against the real API (SQLite): the owner list; the only owner refused when demoting themselves (server's own words);
  turning Sam off ended Sam's session at once (401) and sign-in then answered 403 for the right password and the usual 401
  for a wrong one or an unknown email; handing over (made Ana an owner, then demoted myself): the page immediately told me it
  is for owners and the server agreed (role user, owner route 403). Dark theme, small screen.
- Not done: no look at a wide desktop layout; no real PostgreSQL run (Docker still blocked); the Accounts list has no search
  (fine for a personal tool, noted for later); "two owners acting at the same instant" is documented, not prevented.

### Next steps
`0.21.0`: skill levels, backend (an Elo-style rating per topic shown as five levels, a skippable placement quiz of about 8
adaptive questions, choosing a level by hand, level-up rules). Also pending as small chores: reformat `App.tsx` to the
repository style in its own commit; the 0.18.0 Docker and PostgreSQL live test once the owner has cleared the Docker lock.

---

## 0.21.0 Skill levels (backend)

**Date:** 2026-12-22 | **Status:** done, tag `v0.21.0`

### Plan
Decision 10 (roadmap): an Elo-style rating per topic, shown as five levels, a short skippable placement quiz, and a level the
person can also choose by hand. This step is the backend; the app is `0.21.1`. Nothing outside the skill code changes
behaviour yet (the tutor and question generation start using the level in `0.22.1`).

**The rating (pure functions, no database).**
- Items are rated by their label: easy 900, medium 1050, hard 1200. A person starts at 1000. Expected score
  `1 / (1 + 10^((item - person) / 400))`; update `rating += K * (result - expected)`, K = 32 for the first 20 answers on a
  topic, then 16; the rating stays between 600 and 1600.
- Five levels by rating: Beginner (below 1050), Developing (1050), Competent (1150), Advanced (1250), Expert (1350).
  Starting rating when a level is chosen by hand or placed: 1000, 1100, 1200, 1300, 1400.
- **Honest limit:** item ratings come from the easy / medium / hard label, not from data, so a rating is an estimate. Two rules
  keep it from being silly: Advanced and Expert also need at least 3 correct *hard* answers on that topic, and the level
  never moves by more than one step at a time.

**When the level changes.**
- **Up, automatically:** when the rating is in a higher band, at least 5 answers have been given at the current level, and the
  hard-question rule above holds. One step, then the 5-answer count starts again. Each step writes an event (topic, from, to)
  that the app can show as a level-up moment once.
- **Down, never automatically.** When the rating has been more than 50 below the level's lower edge for 10 or more answers, the
  topic reports a *suggested* lower level; only the person can accept it (by choosing a level).
- **By hand:** the person can set any topic to any level (the topic must exist in the question bank, so junk names cannot create
  rows), and set an overall starting level used for topics with no answers yet. A hand-chosen level is never lowered by the
  app; it can still rise by the up rule, and that is reported as an event, not done silently.

**Placement quiz.** About 8 questions chosen one at a time to be near the current estimate (start 1050; K 48, 40, 32, 28,
24, 20, 16, 16), preferring topics not yet asked. Server-side state (`placement_runs`) so a refresh resumes it and finishing
cannot be applied twice. Answers are never sent with a question. At the end: the overall starting level is set from the
estimate (**capped at Advanced**: Expert has to be earned by practice), topics that had no rating get one from it, ratings that
already exist from practice are left alone. It can be skipped (the choice is remembered, so the app does not ask again), and
done again later.

**Data (migration `0005`, four tables, all owned by a user, all in the ownership guard):** `skill_levels` (user, topic, rating,
answers, hard_correct, level, answers_at_level, source = practice / placement / manual; unique per user and topic),
`skill_profiles` (one row per user: starting level, placement status), `skill_events`, `placement_runs`.

**Routes (all private, scoped to the caller; someone else's run is 404):** `GET /api/skills` (overall, placement state, every
topic with level, progress to the next, suggestion, unseen events), `PUT /api/skills/topics/{topic}`, `PUT /api/skills/overall`,
`POST /api/skills/placement` (start or resume), `POST /api/skills/placement/{id}/answer`, `POST /api/skills/placement/skip`,
`POST /api/skills/events/seen`. Submitting a quiz records every answered question into the ratings inside the same
transaction as the quiz.

**Files affected.** New: `services/skill_rating.py`, `services/skill_service.py`, `repositories/skill_repository.py`,
`models/skill.py`, `schemas/skill.py`, `api/routes/skills.py`, migration `0005`. Changed: `services/quiz_service.py`,
`repositories/ownership_repository.py` (the owned-table list), `main.py`, `models/__init__.py`, docs.

**How it will be tested.** Unit tests for the maths (expected score, K, bounds, level edges, promotion and suggestion rules);
integration tests for each route, a two-user leak test, the quiz-to-rating link, placement (adaptive choice, resume, finish once,
cap, skip, no answers leaked), the migration guard and a `0004 -> 0005` test; then injected bugs.

**Not in this step:** any screen (`0.21.1`), using the level in answers or questions (`0.22.1`), notifications about level-ups
(`0.25.0`), calibrating item ratings from real answers (noted for later: needs data).

### Done
`services/skill_rating.py` (the maths), `skill_service.py`, `skill_repository.py`, `models/skill.py`, `schemas/skill.py`,
`api/routes/skills.py`, migration `0005`, and the link from `submit_quiz`. Details and numbers are in `docs/backend.md`.

### Problems
1. **A design weakness found by reading my own code, before any test failed.** The placement question on the person's screen was
   recomputed from the estimate on every call, so questions added or removed meanwhile (a document upload, say) could turn the
   one they were looking at into "not the current question". Now the offered question is stored on the run
   (`placement_runs.current_question_id`, added to `0005` before release), validated against what the person can see, and replaced
   only if it has gone. Two tests pin it.
2. **Two test mistakes of mine:** a GET cannot carry a JSON body; and I edited the run's estimate behind the server's back and
   then answered a question that the server (correctly) no longer considered current.
3. **Injected bugs: about 80; 9 were missed at first and are closed.** Real gaps: one person's answer touching another person's
   row on the same topic; a hand-chosen level not replacing the "practice" label; a question of someone else being served if it
   was somehow stored on a run; no test that early placement questions cover different topics; the exact first estimate step;
   the per-topic counts on the result and on placement-created rows; topic names in the result; and an in-place edit of the JSON
   column (my first mutation for that was dead code, so it was redone properly). One "miss" was a control mutation with the same
   text, as intended.
4. **A test-count surprise explained rather than guessed:** the suite grew by 125, not the 117 I added by hand, because 8 more tests run
   once per owned table and there are four new tables.

### Solutions / what was checked
- 46 unit tests (every rule at its exact edge, including that a chosen level's start rating belongs to that level) and 64
  integration tests (quiz to rating, the level rules, choosing by hand, the whole placement flow including resume, one-time
  finishing, the Expert cap, skip, and privacy between two people).
- A migration test `0004 -> 0005` (data kept, tables removed again) and the existing guard that the models and migrations agree.
- The whole backend suite on a clean checkout of the commit: **753 passed**.
- Not done: no screen yet (`0.21.1`); the tutor and question generation do not use the level yet (`0.22.1`); no real PostgreSQL run;
  the item ratings are labels, not calibrated.

### Next steps
`0.21.1`: the app side: a first-time prompt (take the placement quiz, skip, or choose a level), the placement flow, a level picker
per topic, a level badge, a "suggested level" notice and a level-up moment.

---

## 0.21.1 Skill levels (app)
**Date:** 2026-12-22 | **Status:** done, tag `v0.21.1`

### Plan
Screens for the `0.21.0` API. Nothing here changes the backend.

**What the person gets**
1. **A page "My levels" (`/skills`)**: the overall (starting) level with a picker; every topic with a level badge, a progress bar to the
   next level, how many answers it rests on, and a level picker; a "suggested level" notice per topic (accept, or keep) when the API sends one.
   A card for the placement quiz: take it, retake it, or (before it is done) skip.
2. **The placement quiz (`/skills/placement`)**: an intro (what it is, about 8 questions, no marks shown while answering, you can skip), one
   question at a time with a step counter, resume after a refresh (the server remembers the question), and a result (level, correct count
   per topic, link to the page and to a quiz). A skip button on every step.
3. **A first-time prompt on Home**: only while the placement state is "not started" and the person has questions to be tested on; three
   choices: take the placement quiz, choose a level myself, skip. "Skip" is remembered on the server, so the prompt does not come back.
4. **A level-up moment**: unseen level-ups appear once on Home and on the results page right after a quiz; "Got it" marks them seen.
5. **A level badge** component (name plus five pips) used on the page, on Home and in the result; a link "My levels" in the sidebar group "Track",
   in the command palette and the page title.

**Decisions**
- Native `<select>` for choosing a level (works with keyboard, screen readers and the phone), saved when changed; one save at a time, an
  error line when it fails; no optimistic change, the shown level is always what the server said.
- The level colours reuse the existing accent chips (stone, sky, teal, violet, amber) so the contrast guard and the dark theme keep working;
  the level is always also written in words (never colour alone).
- The progress bar is a `role="progressbar"` with a text label; motion is the existing `animate-rise` only (the motion block is `0.23`).
- A single `useSkills` hook loads `GET /api/skills` once per page; Home and Results fail silently (no levels is not an error there).
- Dismissing a "suggested level" is kept in the page only: the server has no memory for it and the suggestion is harmless.

**Tests planned:** the API service; the badge; the page (load, change a level, error, suggestion accept/keep, placement card states, empty
bank); the placement flow (intro, resume, answer, error 409, result, skip); the Home prompt (shown only when it should be, three choices,
hidden afterwards); the level-up notice (shown once, marks seen, failure keeps it); route/nav/palette/title entries; then injected bugs and a
live browser check on the SQLite scratch server (desktop, phone width, dark theme).

### Done
The levels page and the placement quiz, the Home prompt and level-up notice, a level badge and picker, `skillApi.ts`, `useSkills`, a
route, a sidebar link ("My levels", in "Track"), palette commands and page titles. Documented in `docs/frontend.md`.

### Problems
1. **A real layout bug that only the live check found.** On a phone, each topic row was wider than the screen: the level picker was cut
   off and the page scrolled sideways. The component tests cannot see layout (jsdom has none). Fixed by letting the badge and picker wrap
   and capping their width; re-measured in the browser (`scrollWidth` equals the viewport, nothing sticks out). There is no automated test for
   it; the fix is recorded here instead.
2. **Injected bugs: 54 tried, 9 missed at first, all closed.** Gaps: how many pips a badge fills; a button not disabled while it saves
   (the level-up "Got it", the Home prompt, starting and answering the placement quiz: a double press would have sent twice); the
   placement progress bar measured against a fixed 8 instead of the quiz length (my first test used a total of 8, so it could not tell; a
   second test with a total of 4 fixed that); the page title for `/skills/placement`; and two texts that depend on where a level came from.
3. **My mutation script crashed on a Windows text-encoding error** (my script, not the app); the source was restored by its `finally`, and I
   fixed the script and ran everything again. Two patterns no longer matched after Prettier and were rewritten.
4. **Tests I had to update because I changed what they list:** the sidebar order (two tests), the Home "Jump to" links, the palette's
   "every command is a real page".
5. A mid-edit trap: a quote style change by Prettier (`it("keeps...` with an apostrophe) made one of my own edit anchors miss; the edit failed
   loudly, nothing was half-applied.

### Solutions / what was checked
- **100 more tests in the frontend suite than at `0.20.6` (631 to 731)**: 83 in six new files (service 5, badge 8, notice 7, prompt 13,
  levels page 27, placement 23) and 17 added to existing files (Home 4, Results 3, page titles 3, and 7 checks that run once for each
  new page or palette command: route opens, section colour, and so on). Four existing lists were updated (sidebar order twice, Home links,
  the palette's list of real pages).
- Whole suites on a clean checkout of the commit: frontend `vitest run` **731 passed (49 files)**, `tsc`, lint and the production build
  clean. The backend is unchanged since `0.21.0` (753 passed there).
- Live, on the real API over SQLite: the Home prompt, the whole placement quiz (8 questions across 5 topics, a result), the levels
  page, choosing a level by hand ("chosen by you", progress back to mid-band), phone width, dark theme; no console errors apart from the
  two 401s before sign-in. The contrast guard and the accessibility test cover the new pages' colours and landmarks.
- Not checked live: the level-up moment (it needs a rise of level, which needs five answers at a level and, from Advanced up, hard
  ones; it is covered by the tests only), and the suggested-lower-level notice (same reason). No real PostgreSQL run.
- One thing worth knowing: the progress bar is based on the rating, while a level-up also needs five answers at the level, so a topic can
  show 99% and still wait for one more answer. The text says "of the way to the next level"; it does not promise the next answer.

### Next steps
`0.22.0`: the provider-neutral LLM client over `httpx` (off by default; needs a key in `.env`; a notice in Settings that passages of
documents leave the machine; a fake transport for every test), then `0.22.1` (level-aware answers and questions) and `0.22.2` (the
personal study plan).

---

## 0.22.0 LLM client and private RAG
**Date:** 2026-12-23 | **Status:** done

### Plan
The first real model call, for the Study page and the Assistant's "explain" answers. Everything keeps working without it.

**Decisions**
1. **Anthropic Messages API over `httpx`, no SDK** (the owner's choice). Request shape checked against the current docs:
   `anthropic-version: 2026-10-21` (that version rejects `temperature`/`top_p`/`top_k`, so none are sent), thinking left at its default,
   `output_config.effort`, server-side refusal fallbacks (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`) on models
   that allow them. A small interface sits in front of it, so another provider could be added later.
2. **Off by default, and two switches.** The server needs `LLM_ENABLED=true` and `ANTHROPIC_API_KEY` in `backend/.env` (the owner's
   step; the key is never typed into the app). **And each person must turn "AI answers" on for their own account in Settings** (a new
   `users.ai_enabled`, default off), because it is *their* document text that leaves the machine. The second switch goes beyond what was
   approved (a warning in Settings); it is stricter, so I added it and will say so.
3. **Model** `claude-opus-5-6` (`LLM_MODEL` changes it). Note: earlier planning notes named Claude Haiku 4.5, which is far cheaper; the
   owner can set it with one line.
4. **Caps** (a paid call on the owner's key): question up to 2000 characters; `top_k` 1 to 10 (**today both are unbounded**); at most
   24000 characters of passages, whole passages only, never cut in the middle; output cap 16000 tokens; 90 s timeout; 50 requests per
   person per UTC day, counted in a new table `llm_usage` with the tokens used.
5. **Never an error page.** Off, not opted in, over the limit, timeout, HTTP error, refusal or an empty answer: the person gets today's
   "closest passage" answer plus one plain sentence saying why. The key and document text are never logged or returned.
6. **Passages are untrusted data.** They go in the user turn; the system prompt says not to follow instructions inside them.
7. Retrieval is already filtered by owner (`0.20.2`); this step adds a leak test on the request that would be sent.
8. `httpx` moves from `requirements-dev.txt` to `requirements.txt` (same version): it is now needed at run time.

**Database:** migration `0006` adds `users.ai_enabled` and `llm_usage`. **API:** `GET/PUT /api/ai`; the study response gains
`used_llm` and `notice`. **App:** an "AI answers" card in Settings with the privacy warning; the Study page says how the answer was made.

**Tests planned:** a fake transport only (a test fixture makes any real network call fail); the request body and headers; every
failure path; the limits at their edges; consent; the two-person leak test; migration; route inventory; app tests; injected bugs.

**Not in this step:** retries, streaming, level-aware answers and question generation (`0.22.1`), the study plan (`0.22.2`).
**The real call is not verified until the owner runs it with a key.**

### Problems and solutions
- **A badly pasted key could have been written to the log.** A key holding a non-ASCII character (a curly quote) raised an
  uncaught `UnicodeEncodeError` whose text quotes the key. It is now caught and dropped, reported as "key not accepted";
  surrounding spaces and newlines are stripped. Found on review, then pinned by tests.
- **An injected bug showed one person's request could count against everyone** and no test noticed, because the only
  two-person test used a limit of 1. A per-person counting test was added.
- **Other gaps found by injected bugs:** no test that a request is counted before the call (a crash mid-call would have been
  free), and none that the card is on the Settings page. Both added.
- **Two injected bugs changed nothing observable** and were left: `continue` for `break` when fitting passages (the running
  total already stops later ones), and reading `text` from thinking blocks (real ones have none).
- The test-harness script crashed printing a test name on the Windows console encoding; the source file was already restored
  by its `finally`. Rerun with UTF-8 output.
- The first full backend run had one expected failure: the old test asserted the stub's model name.
- **A crash in sign-in during the live check, traced to the scratch server.** `resolve_session` found a session with no user.
  The browser-check server shares one in-memory SQLite connection between request threads. 1500 concurrent requests on it gave
  11 errors (500) and 10 false sign-outs (401); with a connection per request, 1500 of 1500 succeeded. No app code changed.
  Not repeated on PostgreSQL.

### Tests
836 backend (+83) and 747 frontend (+16) = 1583. No test can reach the network: an autouse fixture switches the model off,
clears the key and refuses any call. 59 bugs injected; 5 first went unnoticed, 3 were closed by tests, 2 change nothing.
Live check in the built-in browser on the real API over SQLite, with vector search faked (owner filter real) and a **fake**
model: the Settings card both ways, switching on and off, a model-written answer, the Assistant, dark theme, a 375 px
screen. In a 263 px pane (narrower than any phone) the page scrolls sideways; not changed here.

### Not verified
No call to the real Anthropic API (no key). Nothing run on PostgreSQL (Docker still blocked), so migration `0006` has run on
SQLite only.

### Next steps
- Owner: put a key in `backend/.env`, set `LLM_ENABLED=true`, run `alembic upgrade head`, switch AI answers on, ask one
  question. Set a spend limit in the Claude Console: the per-person limit does not cap the total.
- `0.22.1`: answers and questions at the person's level. `0.22.2`: the study plan.
- Later: retries, streaming, an owner-wide usage view.

---

## 0.22.1 Level-aware answers and questions
**Date:** 2026-12-23 | **Status:** in progress

### Plan
The skill level (0.21.x) starts to change what a person gets: explanations, practice questions and the tutor.

**Decisions**
1. **Which level:** the topic's own if it has been rated, else the overall level (mean of rated topics, else the chosen
   starting level), else none. With no level everything behaves as before.
2. **Level to difficulty:** Beginner easy, Developing medium, Competent and above **hard**. Competent gets hard because reaching
   Advanced needs correct hard answers, so anything less would leave them stuck. Used whenever no difficulty is chosen: the
   generator's new default "My level", the Assistant without a difficulty word, and the start of a tutor session.
3. **Difficulty has to mean something.** Today "hard" is only a label on the same fill-in-the-gap question, and skill ratings
   trust the label. The wrong options are now picked by resemblance to the answer: unlike it for easy, like it for hard, any
   for medium. This is a heuristic, not a measure of difficulty.
4. **Explanations at level:** one instruction added to the system prompt (Study page and Assistant). The level name is sent to
   Anthropic with the passages; the Settings warning says so, and now names questions and explanations too.
5. **Model-written questions** when the person has AI answers on: one request per batch or tutor turn, JSON held to a schema
   (`output_config.format`), then checked here (four different options, a correct one, a real passage). Anything that fails
   falls back to fill-in-the-gap questions, with a sentence saying why. Each request counts against the daily limit.
6. **Tutor:** with AI on, the model explains the passage at the person's level and writes the question and hint; the original
   passage stays one click away. Migration `0007` adds `tutor_turns.hint` and `tutor_turns.source_passage`. A model call takes
   seconds, so the next turn is made **before** anything is saved, and the answer is then claimed with one conditional update,
   so a failed call cannot leave a session stuck and two submits cannot both count.
7. **Bounds:** generation takes 1 to 20 questions and a topic of up to 120 characters (both unbounded today).

**Tests planned:** the level and difficulty rules; the distractor choice; the request with a schema; every bad model reply;
fallbacks and notices; the tutor's claim; migration; app tests; injected bugs; live check with a fake model.

**Not in this step:** the study plan (`0.22.2`); tutor answers counting towards skill levels (they do not today); streaming.
**The real call is still unverified: no key has been added.**

**Status: done.** The plan above was built as written.

**Problems and solutions**

| Problem | Solution |
| --- | --- |
| The first backend run had 2 failures: hand-made fakes in the older orchestrator and response tests lacked the new fields | added the fields; no app change |
| The new migration test failed: it gave SQLite a date as text | gave it a `datetime`; the mistake was in the test |
| The backend suite took about 105 s instead of the usual 30 s | importing FastAPI alone took 2.3 s on this machine at the time; no stray processes. No code cause found |
| Injected bugs, gap 1: the difficulty could be dropped before the fill-in-the-gap builder without any test noticing (the generator, and then the tutor) | tests record the difficulty each question was built for |
| Gap 2: the topic could be left out of the level lookup, because the test's overall level gave the same difficulty | the test now uses levels where the two differ |
| Gap 3: a passage used by the model could be used again for a fill-in question | the test now checks the three source pages differ |
| Gap 4: the context limit for question writing was untested | a test with a small limit |
| Gap 5: a wrong tutor answer need not reset the count of right ones | a right, wrong, right test |

**Tests:** 929 backend and 756 frontend (93 and 9 new); type check, lint and build clean. 64 injected bugs, all caught after
closing the 5 gaps.

**Checked in the browser** (SQLite, a fake model, 375px, light and dark): the Settings warning and switch, "My level" giving
easy to a Beginner, the written-by line and the partial notice, a tutor turn with its hint, the original passage and the next
turn closed again, and "for your level (Beginner)" on the Study page. **Not checked:** the real API (no key), and PostgreSQL.

**Next steps:** `0.22.2`, the personal study plan. Owner: add a key to try the real model.

---

## 0.22.2 Personal study plan

**Status:** done. Planned and built 2026-12-24.

**What:** a list of what to study today, worked out from the person's own results, on a new `/plan` page and on Home.

**Research** (web search summaries, not full papers): planners described online mostly weight weak topics and bring failed ones
back sooner. [Anki's FAQ](https://faqs.ankiweb.net/what-spaced-repetition-algorithm) and the
[spaced-repetition benchmark](https://expertium.github.io/Benchmark.html) cover SM-2 and FSRS, which keep state for every
single card.

**Architectures compared**

| Option | For | Against | Choice |
| --- | --- | --- | --- |
| Worked out from existing data on each request | always matches the data; no migration; easy to test and explain | the list moves as work is done; nothing to tick off by hand | **chosen** |
| A stored plan per day | stable, tickable | a new table kept in step with quizzes and mistakes | no |
| A language model writes the plan | natural wording | not repeatable, costs a request, sends the learning history away | no |
| FSRS or SM-2 per question | better recall prediction for flashcards | needs per-card state; this app practises by topic | no |
| Fixed review boxes per topic (Leitner style) | a few lines, explainable | coarse | **chosen** |

**Decisions**
1. **Review boxes**, rebuilt from submitted quizzes. A day counts as passed for a topic with at least 70% right (the weak-topic
   threshold). Box = passed days in a row, ending at the latest. It comes back after 1, 2, 4, 7 or 14 days (box 0 to 4+).
2. **Today, at most 4 tasks, in this order:** the unfinished quiz; open mistakes; due topics (failed last time first, then
   lowest score, then most overdue); one topic never practised (lowest known level first); uploading notes if there are none.
   Nothing due means nothing invented: the page says so and when the next review is.
3. **Difficulty** follows the topic's level (`0.22.1`), and is left out of the link when the topic has no question at that
   difficulty, which would otherwise give an empty quiz.
4. **Home:** the "Your next step" box becomes "Today" with the first 3 tasks, so two different suggestions cannot appear
   side by side. If the plan cannot be loaded, the old next step shows.
5. Each task says why it is there. Days are UTC, as on the dashboard. `GET /api/plan`, private like every other route.

**Not in this step:** an exam date or time budget (`1.3.0`), model-written wording, notifications.

**Tests planned:** the box and due-date rules and the task order as pure functions; the route with two people; the links
against a real quiz; the page, the Home box and its fallback; injected bugs; a browser check.

**Problems and solutions**

| Problem | Solution |
| --- | --- |
| A new route was added to `main.py` without its import | caught at the first import; added |
| One plan test expected no level after a quiz | a quiz rates its topic, so the level is right; the test was wrong |
| The contrast guard failed: the check icon's green was too light | a darker shade |
| Injected bug not noticed: the "failed first" part of the sort could be removed | it did nothing, since sorting by score already puts failed topics first; removed from the code |
| 5 more unnoticed: exactly 70% in a reason; order by date (the test names happened to sort the same way); a negative "due in"; a topic's own level and the overall one in the plan | a test or a better test for each |
| Live check: sign-in bounced back with a 500 and a 401 | the scratch server shared one SQLite connection, a known fault of it; Home now makes three requests at once. Given a file database with a connection per request, neither came back |
| With one task, "See the whole plan" sat beside the Start button | on its own line |
| **Open:** on the clean checkout of the feature commit, the first frontend run had 1 failure of 773. The output was filtered and the test's name was lost | not reproduced in 10 further runs there (3 of them with the backend suite running alongside). Cause unknown, not fixed. Keep the full output of clean-checkout runs from now on |

**Tests:** 968 backend and 773 frontend (39 and 17 new); type check, lint and build clean. 45 injected bugs, all caught or
explained above.

**Checked in the browser** (SQLite, desktop and 375px, light and dark): the Today box, the plan page with its practised-today
and coming-up lists, no sideways scroll. **Not checked:** PostgreSQL. A review task was not clicked through in the browser
(nothing was due on the day); a test makes a real quiz from a plan link.

**Next steps:** `0.23.0`, the motion system, then `0.23.1`, an interaction audit.


---

## 0.23.0 Motion system

**Status:** done. Planned and built 2026-12-25.

**What:** consistent animation when the person does something, all off under "reduce motion".

**Research** (web search summaries; versions not checked against release notes)

| Option | For | Against | Choice |
| --- | --- | --- | --- |
| Plain CSS keyframes and transitions | no dependency; cannot leave the app half way between states | no closing animations without extra JavaScript | **chosen** |
| [Motion](https://motion.dev/blog/do-you-still-need-framer-motion) (framer-motion) | closing and layout animations | a new dependency of roughly 50 to 60 kB | no |
| [View Transitions API](https://web.dev/blog/same-document-view-transitions-are-now-baseline-newly-available) | animates between pages | React Router needs its data router for it; a transition in progress cannot be interrupted | no |

The earlier timing research (roadmap) stands: 100 to 150 ms for presses, 150 to 250 ms for menus, about 500 ms at most for
feedback; animate transform and opacity; honour `prefers-reduced-motion`.

**Decisions**
1. Shared durations and one easing curve as CSS variables. Every animation sits inside
   `@media (prefers-reduced-motion: no-preference)`, so asking for less motion gets none.
2. **Press:** buttons shrink slightly. **Pages:** a short fade on a new path. **Lists:** rows arrive one after another.
3. **Dialogs and menus** animate in. They still close at once: delaying removal would leave a moment where focus and clicks
   land on something that is going away.
4. **Feedback:** in the Tutor the right answer pulses and a wrong choice shakes; colour and words already say it. A level-up
   gets a small burst. Score ring, accuracy bars and the daily goal ring fill up.
5. **Found while reading:** `animate-rise` keeps its last frame (`both`). A kept transform can hold `position: fixed`
   children inside the animated box and keeps a stacking layer. It changes to `backwards`, and no animation may keep its end.

**Not in this step:** closing animations, sounds, an in-app motion switch. The wider interaction audit is `0.23.1`.

**Tests planned:** a check over the stylesheet (everything behind the media query, nothing kept after the end, only cheap
properties, no unused or undefined class); the feedback classes; injected bugs; a browser check that the animations run.

### Problems
1. **The press effect lost clicks.** Decision 2 said buttons shrink. In the browser, a real click 4 px inside the left edge
   of a Tutor answer did nothing: pressing shrank the button by 9 px a side, so the release landed outside it. No
   component test could have shown this.
2. **The first stylesheet check had a hole.** It looked only at `animation` and `transition`, so moving the press rule
   outside the reduced-motion block went unnoticed (the one injected bug that survived).
3. **The test machine has Windows animation effects turned off,** so the browser asks for reduced motion and showed no
   animation at all. That is the intended behaviour, but it hides the work from anyone with the same setting.

### Solutions
1. Pressing now only dims (`opacity: 0.75`), for everyone, as nothing moves. A check allows only `opacity` under
   `:active` and rejects `active:scale-*` and similar classes. The same click registered afterwards.
2. The check now covers transforms too.
3. For the browser check the two media queries were flipped in the page, not in the code. Fade, rise, pop, shake, pulse,
   burst and celebrate all ran, none were left running, no transform stayed behind, and there was no sideways scroll at
   375 px.

**Checks:** 784 frontend tests, types, lint and build clean; 19 injected bugs, 1 gap closed. The `opacity` press replaces
the unused `--motion-fast` duration. Not checked: how the animations look to the eye (checked by name and end state), the
phone menu's slide, the confirmation boxes, the ring and bar fills on a real page.

**Behaviour change:** the page is rebuilt when only an address parameter changes (`/quiz/1` to `/quiz/2`), which the app
itself never does; the browser's back and forward can.

### Next steps
- `0.23.1` interaction audit. One item already known: the card lift on hover (since `0.17.0`) moves a card 2 px away from a
  pointer resting on its bottom edge.

---

## 0.23.1 Interaction audit

**Status:** done. Planned and built 2026-12-25.

**What:** find and fix faults that appear when the app is used quickly or in an unusual order.

**Found by reading the code** (each to be reproduced by a failing test before it is fixed)

| # | Fault | Planned fix |
| --- | --- | --- |
| 1 | Leaving a page while it waits for the server does not stop it: the answer later jumps you to a quiz or results (quiz setup, retake, practise mistakes, exam submit and load, placement skip) | a navigate that does nothing once its page is gone |
| 2 | A tutor hint that arrives late is shown under the next question | ignore a hint asked for another question |
| 3 | On the last exam question "Next" turns into "Submit Exam" in the same place, so a double click can hand the exam in | the button opens the review panel; the panel's submit ignores a repeated click |
| 4 | A to D and F still answer the exam behind the menu or the search box | no shortcuts while a dialog or menu is open |
| 5 | Clicking blank space in a dialog drops focus, and Escape stops working | keep focus inside the dialog |
| 6 | The account menu stays open under the search box, and one Escape closes both | close the menu when focus leaves it |
| 7 | Deleting a document takes one click, has no error message and can be sent twice | ask first, one request at a time, say when it fails |
| 8 | Confirmation boxes drop keyboard focus; a double click may land on "Yes"; "sign out everywhere" can be sent twice | focus the safe button, give focus back on cancel, ignore repeated clicks, one request at a time |
| 9 | A new page opens scrolled to where the last one was; pages shift sideways when a scrollbar appears; a lifted card can flicker under a resting pointer | scroll to the top on a new page (not on back), reserve the scrollbar's space, keep the card's hover area |

**Behaviour change:** handing in an exam always shows the review panel, even with everything answered. Until now that case
handed in at once.

**Not in this step:** exam answers are still lost if you leave the page (needs a decision about saving them); Home content
pushing down as it loads belongs to the `0.24.0` dashboard; the page behind a dialog can still be scrolled.

**Tests planned:** one failing test per fault first, injected bugs, a browser check for what a component test cannot see
(double click on a confirmation, hover, scroll).

### Problems
All nine faults in the table were reproduced: 32 tests failed on the old code, each for the fault it names. The tutor one
had a second symptom: the next question's hint button stayed on "Thinking…". Found while fixing:

1. **A browser double click lands on "Keep it",** so guarding only "Yes" left the question opening and shutting at once.
2. **The bulk delete focus worked by accident.** React reused the "Delete selected" button as "Keep them"; the injected
   bugs that removed the focus code survived.
3. **A "give focus back" flag could fire later** and take focus from a checkbox or from another question.
4. **Documents' "Delete" button stays mounted,** so `autoFocus` did not run again when it was kept.
5. Six injected bugs survived the first tests (also: no strict-mode test for the new hook, no late-error test, no keyboard
   confirm test, and the scroll test never changed only the query after going back).

### Solutions
`hooks/usePageNavigate.ts` and `lib/clicks.ts` are new; `docs/frontend.md` has the rules that came out of this. Both
answers to a question ignore a repeated click, the button sets are keyed, and the flag is cleared once used. Two guards
that only repeated `disabled` were removed.

**Checks:** 822 frontend tests, types, lint and build clean; 50 injected bugs, all caught after 6 gaps were closed. In a
browser: a real double click on "Delete" leaves the question open and deletes nothing; a double click on "Submit Exam"
opens the panel and hands nothing in; after a click on a dialog's blank space Escape still closes it and focus returns;
a card stays lifted with the pointer in the strip it left; new pages open at the top with a constant width. The double
click from "Next" into "Submit Exam" did not happen in the browser at the size tried (the button moved), so only the
component test covers it. Not tried in a browser: touch screens, where a double tap may not be counted as two clicks.

### Next steps
- Open, needs a decision: exam answers are lost on leaving the page, and the timer starts again on return.
- Home content still moves as it loads (`0.24.0` dashboard). After a row is deleted, focus goes to the page.

---

## 0.23.2 Keep exam answers

**Status:** done. Planned and built 2026-12-25. Found by the `0.23.1` audit; the owner asked for it the same day.

**What:** leaving an exam part-way and coming back keeps the answers, flags, place and remaining time.

**How**

| Question | Choice | Why |
| --- | --- | --- |
| Where to keep it | the browser (`localStorage`), one entry per quiz | survives closing the tab; no server change. Saving on the server would also follow you to another device, but needs a new endpoint and a write on every answer |
| When the clock starts | the first time the exam is opened in this browser | the server's `started_at` is when the quiz was created; counting from it would expire every old unfinished quiz the moment it is resumed |
| Time ran out while away | say so and offer "Hand in"; answers are frozen | handing in counts blank questions as wrong in your levels and mistakes, so it should not happen just by opening the page |
| Time runs out while on the page | hand in, as before | unchanged |

An entry is used only if the quiz's `started_at` matches, and it is removed once the quiz is handed in.

**Limits:** another browser or device starts with no answers and a new clock. The limit is not enforced by the server,
before or after this change.

**Tests planned:** the stored entry (wrong quiz, damaged, blocked storage, junk values), then the exam page: come back,
clock, time up while away, cleared after handing in and kept after a failed hand-in.

### Problems
1. The exam tests all use quiz 7, so once answers were stored they leaked between tests; storage is now cleared first.
2. One injected bug survived: with the timer started at zero, the exam handed itself in, but the test moved the clock
   before the timer existed, so it never saw it.
3. The `0.23.1` audit had missed one confirmation, "Reset my preferences" in Settings: no focus, and a double click
   could answer it.
4. A sentence belonging to this step went into the commit for that fix. It had not been pushed, and was taken out again.

### Solutions
`lib/examDraft.ts` checks every stored value; `Quiz.tsx` restores it and shows the "time ran out" screen. The Settings
question was fixed in its own commit.

**Checks:** 26 injected bugs, all caught after 1 gap was closed. In a browser: two answers and a flag were still there
after leaving through the sidebar, with the clock further on (14:56, then 14:46); with the end time moved into the past
the page showed the screen instead of handing in; "Hand in" gave the score and removed the entry.

### Next steps
`0.24.0`. Old entries for quizzes that are never finished stay in the browser; each is a few hundred bytes.


---

## 0.24.0 Personal dashboard

**Status:** done. Planned and built 2026-12-25.

**What:** write your own welcome note on Home; show, hide and reorder the Home widgets; saved on the account, so it
follows you to another browser. Home also stops moving while it loads (left over from `0.23.1`).

**Research:** dashboards store a layout either as one JSON value or as a row per widget
([Tuxboard](https://github.com/jdanylko/Tuxboard/wiki/Architecture-(back-end)/075ca12a8f648cb727ace10aaa703a421085b82d)
uses tables and copies a default layout to each new user). For reordering, WCAG 2.2 requires a way that needs no
dragging, and Move up / Move down buttons satisfy it
([dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements),
[technique G219](https://www.w3.org/WAI/WCAG22/Techniques/general/G219)).

| Question | Choice | Why |
| --- | --- | --- |
| Storage | a `user_preferences` table, one row per person, the layout as a JSON list of `{id, visible}` | six widgets, always read and written together, never queried one by one; message settings (`0.25.0`) can join the row. `users` stays about the account |
| Adding or removing widgets later | reconcile when reading: unknown ids dropped, missing ones added at the end, shown | no data migration when the set changes |
| Junk in the JSON | the API accepts known ids only, no repeats; reading tolerates anything | |
| Reordering | Move up / Move down buttons, no drag and drop | meets WCAG without a new dependency |
| Saving | one Save button for the note and the layout; Cancel throws the edit away | no race between quick clicks |
| Layout on the page | a single flow, top to bottom; small cards sit side by side | every move changes what you see. **The default look changes:** Recent quizzes spans the width, with the three small cards in a row under it |

Widgets: your numbers, recent quizzes, daily goal, last 14 days, your material, jump to. The banner stays on top.

**Loading:** the widgets appear once the numbers, the layout and the levels have answered (or failed), so nothing
rearranges; the banner holds its space while the plan loads. If the layout cannot be read, the default is shown and
customising is off, so a save cannot overwrite the stored one.

**API:** `GET` and `PUT /api/preferences/dashboard`. Migration `0008`; an existing database needs `alembic upgrade head`.

**Tests planned:** reading and writing per person, validation, reconciling, the migration, then the Home page: order,
hidden widgets, the editor, save and cancel, failures, and the note shown as plain text.

### Problems
1. Half of an emoji (a lone surrogate, only possible in a hand-made request) crashed the save with a 500.
2. After Save, focus went back to the Customise button a tick late, because the redraw did not come from a click.
3. Two injected bugs first survived: no stored value that was neither a list nor a string was tested, and one injection
   was written so that it changed nothing.
4. The injection runner hit its time limit in the middle of an injection, so it did not restore the file. The missing
   line was put back; the runner checks every original is present once before it starts.
5. The first clean-checkout run failed once, in a `0.21.1` test that checked the screen before the redraw that follows
   a save. It now waits for it, as do the new dashboard tests that had the same shape.

### Solutions
The note drops what the database cannot store. A layout effect moves focus in the same step as the redraw. A test was
added and the bad injection rewritten.

**Checks:** 45 injected bugs, all caught. In a browser on a demo database: moves kept focus and were announced; the
saved note, order and hidden card survived a reload; the standard layout shows recent quizzes across with three cards in
a row; no sideways scrolling at 320 and 1280 px; layout shift while loading 0.038, all of it in the banner as the note and
plan arrive (the cards do not move). Not checked: PostgreSQL (still blocked), and Move buttons with a real screen reader.

### Next steps
- Found, not fixed (older than this step): the same half-character in a display name gives a 500 from `/api/auth/me`;
  other free-text fields were not checked.
- `0.25.0` message centre; its settings can join `user_preferences`.

## 0.24.1 Text the server cannot store

**Status:** done. Planned and built 2026-12-25.

**What:** fix the 500 noted under `0.24.0`. JSON can carry half of a surrogate pair (half an emoji), which cannot be
encoded as UTF-8, so the database (or the search tokenizer) raises when it gets there.

**Found before planning:** not only the display name. On the in-memory database, 14 text fields answered with a crash:
email (register and sign-in), display name (register and profile), avatar colour, quiz title and topic (create, rename,
generate), study question, agent message, tutor topic, code submission and document search. A first run of the probe was
wrong: it skipped the test database fixture and only showed that PostgreSQL is not running.

| Question | Choice | Why |
| --- | --- | --- |
| Where to check | once, a dependency on the whole app that looks at every parsed JSON body | a check per field is 14 places today and the next new field forgets it |
| Drop the character or refuse the request | refuse with 422 and one plain sentence | silently changing text is wrong for passwords and code; no browser user types half an emoji |
| NUL character | refused the same way | PostgreSQL cannot store it in text (SQLite can, so tests would not show it) |
| The welcome note's own clean-up (`0.24.0`) | removed: the note is refused like every other text | one rule |
| Multipart upload | left alone | its text parts are decoded from bytes, which cannot produce half a pair; the two form fields are numbers |

**Tests planned (failing first):** every JSON route refuses both characters, walked from the application so a new route
is covered; object keys and nested values; a whole emoji and ordinary text still pass; a rejected request changes nothing.

### Problems
1. The first probe for other fields ran against the real database settings, not the test database, so its crashes were
   connection errors. The second shared one session across requests. Only the run on the test fixtures counts.
2. The tests were written with the fix close behind and not watched failing first. Afterwards the fix was taken out:
   55 of the 65 tests of that run failed.
3. One injected bug first survived: nothing sent an unreadable body to a route that reads no body.

### Solutions
`app/api/text_guard.py`, registered once on the application. A test was added for the unreadable body.

**Checks:** 10 injected bugs, all caught. Full backend suite on a clean checkout: 1055 passed. The frontend has not
changed since `v0.24.0` (867 passed there), so it was not run again. Not checked: PostgreSQL (still blocked), and a
running server with a browser (no screen changed; the tests drive the application itself).

### Next steps
- `0.25.0` message centre.
- Text taken out of an uploaded PDF was not checked for the same characters.

## 0.25.0 Message centre

**Status:** done 2026-12-25.

**What:** a bell in the header with an unread count, a Messages page, mark as read, and a switch for each kind of
message: daily goal reached, mistakes waiting, level up.

**Research** (search summaries, not full pages): notification systems either copy a message to each reader when
something happens or assemble the list when it is read, and keep read state per reader; a muted kind is best not written
at all ([fan-out strategies](https://sharief007.github.io/dev-docs/design-concepts/specialized/notification-fanout/),
[in-app notification centre](https://www.techinterview.org/post/3233471820/lld-notification-center/),
[inbox design](https://www.suprsend.com/post/in-app-notification-system-design)). For the bell, the count belongs in the
button's name with the visible badge hidden from screen readers
([eBay badge](https://opensource.ebay.com/evo-web/components/badge/accessibility)), and unread must not be shown by
colour alone ([PatternFly badge](https://www.patternfly.org/components/badge/accessibility)).

| Question | Choice | Why |
| --- | --- | --- |
| Where messages come from | written when a quiz is handed in, stored in a `messages` table | that is the only thing that changes levels, the goal count or mistakes; there is one reader, so there is nothing to fan out; computing on read would rewrite history when the goal changes |
| Duplicates | unique `(user_id, dedupe_key)`: one per level up, one goal and one mistakes message a day | handing in twice, or two tabs, cannot double a message |
| If writing one fails | written after the quiz is saved, each in its own transaction | a message must never lose a hand-in |
| Muted kinds | not written | nothing to filter later |
| Read state | `read_at` on the row; "mark all" only up to the newest message the page showed | a message that arrives meanwhile is not swallowed |
| Level up and the Home celebration | reading the message counts as "Got it", and "Got it" reads the message | no badge for something already acknowledged |
| Inbox | a page at `/messages`; the bell is a link | no new popup, so no new focus, Escape or stacking cases |
| Freshness | the count is asked for on a page change, when the window gets focus and after a hand-in; no polling | messages only come from your own actions |
| Daily goal | **moves from the browser to the account** (`user_preferences.daily_goal`); a goal saved in the browser is carried over once | the server must know it to say it was reached; it also follows you to another browser |
| Days | UTC, as the dashboard already counts them | one definition of "today" |

**Data:** migration `0009`: table `messages`; `user_preferences` gains `daily_goal` and three switches, all on.

**API:** `GET /api/messages`, `GET /api/messages/unread`, `POST /api/messages/{id}/read`, `POST /api/messages/read-all`,
`GET` and `PATCH /api/messages/settings`, `GET` and `PUT /api/preferences/goal`.

**Tests planned:** each kind, its duplicates and its switch; a failing message leaves the quiz handed in; two people;
read, read all, the level link both ways; migration; then the bell, the page (empty, error, marking, focus), the settings
switches, the goal carried over and saved in order, and the older count arriving late.

### Problems

1. **Dark mode: the current page was dark green on near-black** (the bell on `/messages`, and already before this
   release the current tab of the mobile bottom bar). Dark mode recolours `.text-leaf-800`, but
   `aria-[current=page]:text-leaf-800` is a class of its own, and the contrast check reads only plain classes. Seen in
   the browser.
2. **At 320 px the header had no room for a fourth button:** the account button ran past the edge of the screen.
3. **A new daily goal could be read back as the old one:** change it on Home, open Settings at once, and the read
   overtook the save. Found reviewing the diff.
4. **Five injected faults passed the tests:** yesterday's quizzes counting towards today's goal; a second goal message
   stopped only by the unique key; "mistakes waiting" after an all-right quiz; no rollback after a write the database
   refused; and Home showing its cards before the goal had arrived.
5. **A test from `0.21.1` was flaky:** "goes away after Got it" looked for the card without waiting. It failed once in
   the fault runner with its output shown; an earlier baseline failure there printed nothing, so its cause is not known.
6. **Mistakes in my own tests and tools:** wrong column names in the migration test; a `beforeEach` that returned the
   mock, which Vitest then called as a teardown; a daily-goal test that failed the first save before the second click
   existed; a fault runner started with a time limit shorter than the run (stopped, no file left changed) that could not
   print non-ASCII output.

### Solutions

1. A dark rule for each variant in use, and `test/darkVariants.test.ts`, which fails when one has none (own commit).
2. The theme button is hidden below 360 px; the theme is still in Settings.
3. Reading the goal waits for the saves still on their way.
4. A test for each of the five; all five faults are now caught.
5. The test waits for the card to leave (own commit).

### Checks

- 51 faults injected one at a time (26 backend, 25 frontend): 46 caught at first, the other 5 after the new tests.
- In a browser against the real API on SQLite, with a demo account: a quiz handed in showed 3 unread; "Got it" on
  Results took it to 2; mark one and mark all, with focus landing on the link and then the count line; dark theme;
  320 px; the goal and a switch kept after a reload, and the goal on Home.
- Clean checkout of the committed code: 1109 backend and 917 frontend tests passed, with type check, lint and build.
- **Not checked:** PostgreSQL (the migration and the message writes have run on SQLite only), a screen reader, and two
  tabs handing in at the same moment (the unique key is what guards that).

### Next steps

`alembic upgrade head` on an existing database. Next in the roadmap: `0.26.0`, the release candidate.


## 0.26.0 Release candidate

**Status:** done (2026-12-25).

**What:** no new feature. Make what is there ready for `1.0.0`: an accessibility pass over every page, a loading, empty
and failed state wherever data is asked for, a performance check, documents that match the code, and a full test run.

**Found by reading every page and by measuring (before any change):**

| Area | Finding |
| --- | --- |
| Accessibility | every page is titled "StudyForge"; no skip link; focus is lost after a link inside a page is followed; the tutor's chosen option and the exam's question squares tell their state by colour only; week groups have a label tied to nothing; the score chart has no name and its axis text is too pale |
| Failed states | no error boundary (a crash leaves a white page); most pages say "could not load" with no way to try again; Results and Quiz show a bare line with no heading or way back |
| Empty or false states | Documents says "No documents uploaded yet" while loading and after a failure; with no course on the server, Ask on Study does nothing and says nothing; Coding with no problems is blank; Progress with no quizzes shows "0%"; Accounts shows "Showing 0 of 0" under its error |
| Performance, backend | database statements per read are the same with 5 and with 200 finished quizzes (no query per row); slowest read about 110 ms on SQLite. No change planned |
| Performance, app | one script of 517.85 kB (151.94 kB compressed), over Vite's warning limit |
| Documents | old test counts and layer lists in `README.md`, `docs/backend.md`, `docs/frontend.md`; roadmap status and "not pushed" line out of date |

**Research** (search summaries, not full pages): a client-side page change announces nothing by itself, so update the
title and tell assistive technology, and move focus to the new page
([BBC routing](https://bbc.github.io/gel/foundations/routing),
[Helsinki SPA notes](https://saavutettavuusmalli.hel.fi/toteutus-ja-ohjelmistotestaus/single-page-applications-spas-notes-on-accessibility/),
[Nuxt](https://nuxt.com/docs/4.x/guide/best-practices/accessibility)), without announcing so much that it gets in the way
([Orange](https://a11y-guidelines.orange.com/en/articles/single-page-app/)). Titles are a Level A rule
([WCAG 2.4.2](https://www.w3.org/WAI/WCAG22/Understanding/page-titled)). A lazy page that fails to download needs an
error boundary and a reload, because React keeps the failed import
([react#14254](https://github.com/facebook/react/issues/14254),
[Sentry](https://sentry.io/answers/failed-to-fetch-dynamically-imported-module-in-react)).

**Choices:**

| Question | Choice | Why |
| --- | --- | --- |
| Where does focus go on a page change? | to the page's main area, only if focus was left nowhere | a link in the sidebar keeps focus, as users expect; a link inside the old page no longer drops it |
| How is the change announced? | the title changes and a hidden polite line says it | titles alone are not read out after a client-side change |
| Smaller download | load each page when first opened; Home and Sign in stay in the first download | no new dependency |
| Automatic reload after a failed download? | no, a "Reload" button | an automatic reload can loop |
| Failed loads | one shared component with "Try again" | the same look and behaviour everywhere |
| An accessibility checker library? | not added; own checks in the existing guard | a new dependency needs approval |

**Affected:** `frontend/src` (App, layout, pages, a few components, `index.css`, tests), `README.md`,
`docs/backend.md`, `docs/frontend.md`, `docs/testing.md`, `dev_roadmap.md`. No database, API or dependency change.

**Tests planned:** every route has its own title, one level-1 heading and named controls, buttons and links; no repeated
ids and no reference to a missing one; skip link; focus and announcement on a page change; each new failed and empty
state, with "Try again" succeeding; a crashing page keeps the shell; the full suite on a clean checkout.

**Not in scope:** trying with a real screen reader, PostgreSQL (still blocked), and tagging `1.0.0`.

**Done:** as planned. Pages are titled and announced, a skip link leads to the content, pages load on demand behind an
error boundary (first script 517.85 kB to 392.81 kB, 151.94 to 124.79 kB compressed, no size warning), every failed
load offers "Try again", the empty and loading states say what is true, state shown in colour is also said, and
`README.md`, `docs/backend.md` and `docs/frontend.md` were brought up to the code. No database, API or dependency
change.

### Problems

1. Loading pages on demand broke two app tests: the first visit to a page showed "Loading the page…" first.
2. The first screen-reader fix added `role="status"` regions, and tests that look for the one status on a page failed.
3. Better names and roles are a change: the exam's question squares, the reset question and the tutor's load error no
   longer matched their old tests.
4. Eight new tests passed alone and failed when all files ran together: each draws the whole app, which then takes
   longer than the one second Testing Library waits.
5. **Mistakes in my own tests:** a check for "0%" found another panel's figure; two "not while loading" tests looked
   before the page had drawn anything, so they could not have failed.
6. The sweep over all pages passed on its first run, which on its own proves nothing.

### Solutions

1. The tests load every page first and wait for the notice to go.
2. Hidden or persistent `aria-live="polite"` regions, which are announced the same way without adding a status region.
3. The tests were updated to the new names and roles.
4. The files that draw the whole app wait up to five seconds.
5. The check looks for the exact figure; the server stand-in can now hold a request unanswered, so the page is looked at
   while it really is waiting.
6. Faults were injected into it (no tab title, a field with no label, a button with no name, a reference to a missing
   id): all four fail it.

### Checks

- 12 faults injected one at a time, all caught.
- In a browser against the real API on SQLite, with a demo account: the skip link shows on focus and moves focus to the
  content; a page change renames the tab, is announced and leaves focus on the navigation link. With the API stopped,
  sixteen pages at 320 px in dark mode each kept their heading, said what failed with "Try again", and did not scroll
  sideways. "Try again" itself was checked by the tests, not in the browser.
- Clean checkout of the committed code: 1109 backend and 999 frontend tests passed, with type check,
  lint and build.
- **Not checked:** a real screen reader, PostgreSQL, the real language model, and the reload button after a real failed
  download (a test covers the error boundary).

### Next steps

`1.0.0`. Its completion criteria still need the live test on PostgreSQL, which is blocked on the Docker lock (see
`0.18.0`), so the owner decides whether to clear it first or to release with that written down as untested.

---

## 0.27.0 Security

**Date:** 2026-12-26 | **Status:** done

### Plan
The owner asked for a security step before `1.0.0`: plan how to resist attacks, state the restrictions and the
requirements behind them, document them, then build them. The design is [docs/security.md](docs/security.md):
fifteen gaps found by reading the code (G1 to G15) and twenty requirements (SR-1 to SR-20).

Order of work, each part with tests that fail before the fix:

1. **Request guard** (new `backend/app/security/`): headers, host names, origin of changing requests, body size.
2. **Limits and accounts:** an in-memory rate limiter; registration switch; password rules; session cap; lock at 20.
3. **Files and fields:** upload checks and processing off the main loop; plain failure messages; bounds on fields.
4. **Money, code and configuration:** server-wide AI limit; code runs for owners only; production checks; database
   on this computer only; security log.
5. **Dependencies:** upgrade the packages with advisories that can be reached, add the check script.
6. **App and documents:** the new rules in the forms, a Content-Security-Policy in the build, README files.

**Affected:** backend (`main`, `config`, routes, services, schemas, requirements), `docker-compose.yml`, frontend
(register, profile, documents, coding, quiz setup, `vite.config.ts`), documentation. No database change and no new
package: versions of installed packages move, and FastAPI stays below `0.142`, which would add `opentelemetry-api`.

**Behaviour that changes:** new passwords need 12 characters; only owners run code; an account locks after 20 wrong
passwords, not 5; an upload over 20 MB is refused.

**Testing:** this step touches every request, so the whole suite runs on a clean checkout at the end.

### Done
- `backend/app/security/`: request guard and response headers in front of every route, rate limiter, production
  configuration check, security log. `api/limits.py` puts a limit on a route.
- Passwords from 12 characters with a block list; 5 wrong passwords per address and account in 15 minutes; lock at 20;
  10 sessions; registration can be closed.
- Upload checks (name, PDF start, size, pages, text, count), processing off the main loop, plain failure messages,
  bounds on request fields, characters the database cannot hold removed from PDF text.
- Code runs for owners only; a server-wide daily AI limit; the sample database listens on this computer only.
- Upgraded FastAPI, Starlette, pypdf, python-multipart, python-dotenv, Pillow, certifi, filelock and Axios;
  `scripts/check_dependencies.py`.
- App: the server's limits in the forms, the server's reason for a refused upload, the owner-only note on Coding, a
  Content-Security-Policy written into the build and headers for `vite preview`.
- [docs/security.md](docs/security.md) brought up to date, and `frontend/README.md` written: it was still the Vite
  template from the day the project was created. README and the reference documents updated.

### Problems and solutions
- **The route-protection test silently stopped protecting.** The newer FastAPI keeps included routers as objects, so
  walking `app.routes` found one route and passed. Only the test that names the public routes failed. It now uses
  `iter_route_contexts`, and a new test counts the routes against the OpenAPI list.
- **First full run after building: 12 failures.** One was a real miss (a quiz topic had no maximum length), one a
  mistake in my new test (`Course` has no `code`), the rest intended changes of behaviour whose tests were updated.
  Four further errors came from my own pytest flag (`-p no:logging` removes `caplog`).
- **A very large upload showed "Is the backend running?"** in the browser: the server cuts it off while it is still
  being sent. The app now words the size message itself.
- **The guard held a whole upload in memory** to measure it (up to about 21 MB each). It now counts the bytes as they
  stream past.
- **Four broken defences went unnoticed by the tests** (per-address limit, password-change limit, declared size, size
  of the whole upload request), because another layer masked them. Four tests added; all 17 injected faults are caught.
- **Opening the app from another computer would have refused every save,** found on review. The proxy rewrote `Host`
  to `localhost:8000`, so for a browser on plain HTTP (no `Sec-Fetch-Site`) `Origin` never matched, and
  `ALLOWED_HOSTS` had no effect through it. The proxy now keeps `Host` (`changeOrigin: false`); checked through the
  running proxy: the app 401 (reaches sign-in), an unlisted address 400, another website 403.
- **The sign-up tests used an 11-character password** and failed under the new rule. Updated.
- **Advisories:** PyPI packages and Axios had published ones, the PDF reader the most. Reachable ones were upgraded;
  16 that need something the app does not do are listed with reasons (security.md section 9).

### Checks
Backend 1214 passed; front end 1003 passed; `tsc`, lint and build clean; `npm audit` none; the OSV check none
unaccepted; `docker compose config` shows the database bound to `127.0.0.1`. In a browser on the built app: no policy
violations on any page, an injected script and an outside request blocked, a forged request from another port refused,
a real PDF read by the new reader. The clean-checkout run is recorded in [docs/testing.md](docs/testing.md).

**Not verified:** PostgreSQL (Docker is still blocked), the real language model, a screen reader, and no one other than
the author has tried to break in.

### Next steps
`1.0.0`. It needs the owner's decision on PostgreSQL: clear the Docker lock and verify first, or release with it
stated as untested. Later: a second factor, password reset, a child process for reading PDFs, a container for code.

---

## Corrections (appended; earlier entries are left as written)

- **`0.19.2`:** the entry says "342 related tests passing". That was before the last test (the account-menu sync test)
  was added. The count on the clean checkout of the tagged commit is **343** (19 files). Also, "63 passing" there is the
  auth, password and response-schema files only; with the PostgreSQL-DDL and smoke files the backend run was **92**.
- **`restriction.md` and commit style:** commits from `0.17.0` follow Conventional Commits (`feat:`, `docs:` ...).
  Earlier commits used the `vX.Y.Z: ...` style the owner asked for in the first stages; they are not rewritten.
- **`dev_roadmap.md` decision 7** says the whole suite runs at `0.20.0`. Per the plan of 2026-12-21 it runs at `0.20.4`
  (end of the database block). `0.20.0` only adds the migration tooling and had no new feature to justify a full run.
- **`0.20.1`:** the entry says "220 passing" for the integration folder plus model unit tests; the clean checkout of the tagged commit
  showed **221** (two PostgreSQL DDL tests were added after I had counted once). `docs/testing.md` for `v0.20.1` says 220.
