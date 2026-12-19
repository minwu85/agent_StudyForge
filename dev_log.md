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

**Date:** 2026-12-20 | **Status:** planned (not coded yet)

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
_To fill in after implementation._

### Solutions
_To fill in after implementation._

### Next steps
`0.17.1`: the Home page (hero, goal ring, colour-coded section tiles).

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
