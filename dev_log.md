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

**Date:** 2026-12-20 | **Status:** planned (not coded yet)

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
