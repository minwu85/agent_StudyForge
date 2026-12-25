# Testing policy

How much testing a step gets, and when the whole suite runs. This policy starts in **stage 16 (`v0.16`)**. Before
it, every step ran the entire suite (801 tests by `v0.15.4`) and a small change often came with dozens of new tests.
That was safe but out of proportion: a 20-line feature does not need to re-prove the other 800 tests.

## The rule in one line

**Test what the step adds and what sits next to it. Run everything only at milestones, or in a stage that adds no new
function.**

## What every step does

| Check | Scope | Why it is always run |
| --- | --- | --- |
| Type-check (`npx tsc -b`) | whole frontend | types cross files, and it takes a few seconds |
| Lint (`npm run lint`) | whole frontend | same |
| Production build (`npm run build`) | whole frontend | catches an import that only breaks when bundled; under a second |
| **Targeted tests** | only the tests that can be affected (below) | the real check of the step |
| New tests | only for what the step adds, plus the behaviour right next to it | see "How many tests to write" |
| Injected-bug check | the step's own key behaviours | proves the new tests can fail |
| Browser look | only if something visible changed | tests cannot see layout |

### Which tests are "targeted"

- **Frontend:** `npx vitest related --run <the changed source files>` runs every test file that imports a changed
  file, directly or through other files. Shared code (`api.ts`, `format.ts`, `theme.ts`, `navigation.ts`) is imported by
  many tests, so a change there automatically pulls in more tests, which is the intent. Add the step's new test files.
  Two guards read the *text* of the source rather than importing it, so `related` cannot see them: **run
  `src/test/contrast.test.ts` and `src/test/accessibility.test.tsx` whenever a step touches component classes or adds a
  page.**
- **Backend:** the test files of the module that changed (`pytest tests/integration/test_quiz_flow.py -k topics`), plus
  `tests/unit/test_response_schemas.py` when a response model changes. No other test file is run.
- **Clean checkout:** the commit is still checked on a clean `git worktree` before it is tagged, with the same
  targeted set: take the files from `git diff --name-only <previous tag> <this commit>`.

## When the whole suite runs

1. **At milestone versions: `v0.20`, `v0.30`, and every tenth stage after.** These are the full re-checks; each one
   records the new full total in the table below.
2. **In a stage that adds no new function**, such as hardening, a refactor, a dependency upgrade or a change to a
   shared stylesheet or route table. If nothing new is being built, a full run is the cheapest way to see what else
   moved.
3. **Whenever a targeted run fails in a way that points outside the step**, or a step edits something almost
   everything imports.

Anything else gets the targeted set only.

## How many tests to write

- A small feature gets a handful of tests, roughly **3 to 10**: its main behaviour, its empty, loading and failed
  states if it has them, and any rule that is easy to get wrong (a limit, an order, a stale response).
- Do **not** re-test existing behaviour that the step did not touch.
- Every test must be able to fail. The injected-bug check stays, but proportionally: **one injected bug per
  behaviour that matters (about 5 to 10 per step)**, not one per line. Run the suite once before injecting anything and
  stop if that baseline fails, or every injected bug looks "caught". Apply the patterns to the file's own line endings
  (this machine checks files out with CRLF) and count a pattern that did not apply as a miss.

## Test counts in the docs

Because the full suite no longer runs every step, a total could silently go stale. So the docs say exactly what was
run:

> **N tests at the last full run (`vX`), plus M added since (run in their own step, not re-run in full).**

The ledger:

| Version | Kind of run | Backend | Frontend | Total | Note |
| --- | --- | --- | --- | --- | --- |
| `v0.15.4` | **full** | 395 | 406 | **801** | last full run before the policy |
| `v0.16` | docs only | n/a | n/a | n/a | this policy and [topics.md](topics.md); no code |
| `v0.16.1` | targeted | +5 | n/a | 801 + 5 | the topic overview endpoint: `test_topics_flow.py` (5), plus `test_quiz_flow.py` and `test_response_schemas.py` re-run (21 in all, passing) |
| `v0.16.2` | targeted | n/a | +9 | 801 + 5 + 9 | the Topics page: `Topics.test.tsx` (8) and `quizApi.test.ts` (1); the 156 tests related to the changed files (the Layout, Home, App, contrast and accessibility tests among them) re-run and pass. One existing expectation (Home's section links) was updated |
| `v0.17.0` | targeted | n/a | +5 | 801 + 19 added since | the new shell: 5 Layout tests (bottom bar, More menu); contrast and accessibility re-run; 139 related tests passing |
| `v0.17.1` | targeted | n/a | +5 | + 24 | Home redesign: 4 Home tests and 1 for the contrast guard's new `[--on:...]` marker; 88 related passing |
| `v0.17.2` | targeted | n/a | +28 | + 52 | shared page header: `PageHeader` 15, one route test per page 11, Progress 2; 222 related passing |
| `v0.19.0` | targeted | +49 | n/a | + 101 | accounts API: 17 unit and 32 integration; with the schema, PostgreSQL-DDL and smoke tests 83 passing |
| `v0.19.1` | targeted | n/a | +67 | + 168 | sign in and register, session provider, account menu; 187 related passing |
| `v0.19.2` | targeted | +9 | +20 | + 197 | profile: 41 tests in the auth file (92 passing with the related backend files); 343 related frontend passing |
| `v0.20.0` | targeted | +9 | n/a | + 206 | Alembic baseline and guard: 9 tests; with the smoke and PostgreSQL-DDL files 38 passing; 8 injected bugs, all caught |
| `v0.20.1` | targeted | +19 | n/a | + 225 | ownership: schema 12, data migration 4, adoption 3; the integration folder and model unit tests 221 passing on the clean checkout (first counted as 220); 13 injected bugs (2 equivalent) caught |
| `v0.20.2` | targeted | +61 | +23 | + 309 | private routes: 61 backend (route inventory + two-user tests; the integration and unit folders together: 504 passing) and 23 frontend (sign-in gate 6, 401 interceptor 14, session provider 3); 22 backend and 14 frontend injected bugs: two gaps found and closed, one harmless miss (see dev_log) |
| `v0.20.3` | targeted | +35 | n/a | + 344 | quiz management API: 30 in `test_quiz_management.py`, 1 migration test, 4 routes added to the route inventory; the whole integration and unit folders 539 passing; 19 injected bugs, 3 gaps found and closed |
| `v0.20.4` | targeted | n/a | +37 | + 381 | quiz management in the app: 33 more in `History.test.tsx` (search, archive view, every row action, bulk, double clicks, stale answers, empty message) and 4 for `useDebounced`; 203 related frontend tests passing (clean checkout); 28 injected bugs, 5 gaps found and closed, 2 redundant guards (caught together) |
| `v0.20.5` | targeted | +41 | n/a | + 422 | accounts API: 39 in `test_user_admin.py` (access, list, roles, switching off and on, last owner, evaluation history, migration) and 2 routes added to the route inventory; the whole integration and unit folders 580 passing on a clean checkout; 27 injected bugs, 1 gap found and closed |
| `v0.20.6` | targeted, then **full** | +1 | +25 | | the Accounts page: 20 in `Accounts.test.tsx`, 2 menu, 1 sign-in message, 1 route, 1 page title; and 1 backend test (registering counts as the first sign-in) |
| `v0.20.6` | **full** | 628 | 631 | **1259** | the full run that closes the database block, on a clean checkout: `pytest tests` (all folders) and `vitest run` (43 files), plus `tsc`, lint and the build, all clean |
| `v0.21.0` | targeted | +125 | n/a | 1259 + 125 | skill levels: 46 unit (the maths) and 64 integration (`test_skills_flow.py`), 7 skill routes added to the route inventory, 8 that run once per owned table (4 new tables); the whole backend suite 753 passing on a clean checkout; about 80 injected bugs, 9 gaps found and closed |
| `v0.21.1` | targeted, then the whole frontend on a clean checkout | n/a | +100 | 753 backend + 731 frontend = **1484** | the levels screens: 83 in six new files (service 5, badge 8, notice 7, prompt 13, levels page 27, placement 23) and 17 in existing files (Home 4, Results 3, titles 3, 7 per-page checks); 54 injected bugs, 9 gaps closed; live check on the real API (found a phone-width overflow that no component test can see); `tsc`, lint and build clean |
| `v0.22.0` | targeted while building, then both suites on a clean checkout | +83 | +16 | 836 backend + 747 frontend = **1583** | the language model: the request and every kind of reply, the two switches, limits at their edges, every failure, usage counts, a two-person leak test on the bytes sent, migration `0006`; the Settings card and the Study page; 59 injected bugs, 3 gaps closed, 2 with no observable effect; no test can reach the network; live check with a fake model; **the real API has not been called** |
| `v0.22.1` | targeted while building, then both suites on a clean checkout | +93 | +9 | 929 backend + 756 frontend = **1685** | level and difficulty rules, the wrong-option choice, the request with a schema, every kind of bad model reply, fallbacks and notices, the limit, consent and a two-person leak test, tutor double submit and crash, migration `0007`, bounds; generator, tutor, Study and Settings screens; 64 injected bugs, 5 gaps closed; live check with a fake model; **the real API has not been called** |
| `v0.22.2` | targeted while building, then both suites on a clean checkout | +39 | +17 | 968 backend + 773 frontend = **1741** | study plan: review boxes and due dates, task order and cap, links that make a real quiz, two people; the plan page, the Home box and its fallback; 45 injected bugs, 5 gaps closed and 1 redundant sort key removed; live check on a file database |
| `v0.23.0` | targeted while building, then both suites on a clean checkout | +0 | +11 | 968 backend + 784 frontend = **1752** | motion system: nine rules over the stylesheet (reduced motion, no kept frames, cheap properties, classes used and defined match, press only dims), Tutor feedback classes, the level-up burst, the page fade; 19 injected bugs, 1 gap closed; live check found a click lost to the press effect, fixed; no test can see an animation run |
| `v0.23.1` | a failing test per fault first, then both suites on a clean checkout | +0 | +38 | 968 backend + 822 frontend = **1790** | interaction audit: leaving while the server is awaited, a late hint, double clicks into the exam hand-in and confirmations, shortcuts behind dialogs, focus in and out of dialogs and menus, deleting a document, scrolling; 50 injected bugs, 6 gaps closed; browser check with real double clicks, hover and scrolling |
| `v0.23.2` | failing tests first, then both suites on a clean checkout | +0 | +26 | 968 backend + 848 frontend = **1816** | keeping an unfinished exam: stored values, clock, time up while away, hand-in; the Settings reset question; 26 injected bugs, 1 gap closed; browser check of leaving, returning and an expired clock |
| `v0.24.0` | failing tests first, then both suites on a clean checkout | +30 | +19 | 998 backend + 867 frontend = **1865** | the arranged dashboard: per person, validation, reconciling, migration, order and hidden cards, the editor, save, cancel and failures; 45 injected bugs; browser check of saving, reload and widths |
| `v0.24.1` | tests, then the whole backend suite on a clean checkout | +57 | +0 | 1055 backend + 867 frontend (unchanged since `v0.24.0`) = **1922** | text the database cannot hold: every writing route walked from the application, the fields that crashed, where it can hide, ordinary text and emoji; 10 injected bugs, 1 gap closed |
| `v0.25.0` | targeted while building, then both suites on a clean checkout | +54 | +50 | 1109 backend + 917 frontend = **2026** | message centre: each kind, its duplicates and switch, a write that fails, two people, reading and "Got it" both ways, migration; bell, inbox, switches, the goal on the account; 51 injected faults, 5 gaps closed; browser check |
| `v0.26.0` | targeted while building, then **full** on a clean checkout | 1109 | 999 | **2108** | release candidate: page titles and focus, pages on demand, error boundary, failed and empty states; a sweep of every page and of every failed load; 12 injected faults, all caught; browser check; `tsc`, lint and build clean |
| `v0.27.0` | targeted while building, then **full** on a clean checkout | 1214 | 1003 | **2217** | security: each requirement over HTTP, the limiter, the configuration check, the new form rules; 17 injected faults (4 unnoticed at first, tests added, then all caught); built app in a browser under its Content-Security-Policy; `npm audit` and the OSV check; `tsc`, lint and build clean |
| `v1.0.0` | **full** (planned) | | | | the release gate |

**The full run corrected the ledger.** Adding up the rows since `v0.15.4` predicted 801 + 422 + 26 = 1249; the full run counted
1259, so the running tally had undercounted by 10. I did not trace the 10 to particular steps; the lesson is that a
running tally drifts, which is what the policy of a full run at each milestone is for. From here the tally restarts at 1259.

**The full run also found a flaw the targeted runs could not.** With all 43 frontend files running at once on a 24-thread
machine, four sign-in and register tests that take 1 to 3 s alone passed the 5 s limit and failed (typing 129 characters
one key at a time was the worst). Fixed in the tests: no delay between keystrokes and a pasted long password; and the
per-test limit is now 15 s (`vite.config.ts`). The slowest test still takes about 6 s with everything running, so the limit is a margin, not decoration.

The table is updated in the same commit as each step, and the figures in the README quote this
form until the next full run replaces them with one number.

## What did not change

- Commit first, then push; small tagged steps; each step is its own commit, tag and `web_log.md` entry.
- Nothing is committed or pushed under Claude's identity.
- A bug found while testing is fixed and written up (problem and solution), not hidden.
- Postgres is still unverified, so no claim is made about it. See [docker-desktop-setup.md](docker-desktop-setup.md).
