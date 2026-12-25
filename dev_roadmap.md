# Development Roadmap: towards 1.0.0 and 2.0.0

The architecture, planned features, module responsibilities, dependencies and progress for each major milestone.
Rules come from [restriction.md](restriction.md) (kept local, not committed). The step-by-step history, with the
problems met and how they were solved, is in [dev_log.md](dev_log.md). Older documents ([docs/](docs/)) describe
the system as built up to `0.16.2` and stay as they are.

**Status (2026-12-26):** `0.26.0`, the release candidate, is the last released version and is pushed. Before
`1.0.0` the owner added `0.27.0`, a security step, now being built. `0.18.0` (Docker and PostgreSQL) is open and
blocked on the owner.

## 1. Where we start (`0.16.2`)

A working study platform: question bank by course, week, topic and difficulty; timed quizzes with server-side
scoring; document upload, local embeddings and retrieval; quiz, tutor and coding agents behind an orchestrator; a
learning memory; a dashboard, history, mistakes, progress and topics pages; light and dark themes; an accessibility
and contrast test guard. React 19 + TypeScript + Vite + Tailwind v4 on the front, FastAPI + SQLAlchemy on the back
(PostgreSQL + pgvector in production, SQLite in tests). 2108 tests at the last full run (`0.26.0`: 1109 backend, 999 frontend).

**Known limits that this roadmap exists to fix:**

| Limit | Effect | Fixed in |
| --- | --- | --- |
| The interface is plain: one green, white cards, little hierarchy, nothing invites a click | the app feels flat and "boring" (the owner's words) | `0.17.x` |
| There is no user: no `user_id` anywhere, `learning_profiles.topic` is globally unique | no login, no profile, everybody shares one history and one memory | `0.19.x` and `0.20.0` |
| Docker Desktop will not start, so nothing has run on PostgreSQL | pgvector search and the real embedding model are unverified | `0.18.0` |
| The dashboard is the same for everybody | nothing is customisable | `0.21.0` |
| There is no way to be told something (goal reached, mistakes waiting) | the app is silent | `0.22.0` |
| No admin: questions, courses and users cannot be managed from the app | "manageable" is not met | `2.0.0` |

## 2. Decisions and assumptions (change one by telling me)

1. **No new dependencies without approval.** [restriction.md](restriction.md) requires it. **Approved by the owner on 2026-12-21:**
   `alembic` (database migrations, dev/ops tool) and calling the Anthropic API **through the existing `httpx`** (no SDK).
   Everything else is still built with what is installed. Everything below is built
   with what is already installed: password hashing with `hashlib.scrypt`, tokens with `secrets`, charts as SVG, icons
   from `lucide-react`. Where a library would be easier (an email sender, an LLM SDK) it is listed under
   "Needs approval" in section 6 and is **not** added.
2. **"Customise message" is read as three things:** a personal welcome note on the dashboard that the user writes;
   dashboard widgets the user can show, hide and reorder; and a message centre (notifications) with settings for which
   messages they want. If "message" meant something else (chat between users, say), say so before `0.21.0`.
3. **What is per user and what is shared** (revised 2026-12-21, after the RAG isolation research below). Per user: quizzes
   and answers, mistakes, learning memory, tutor sessions, coding submissions, **uploaded documents and their chunks**,
   **questions generated from those documents**, skill levels, plans, preferences, notifications. Shared (the library):
   seeded courses, weeks and questions (`user_id` is NULL). A retrieval query can therefore never return another user's
   passages, and the question bank stays useful to everyone.
4. **Sessions are cookies, not browser storage.** An HttpOnly, SameSite=Lax cookie cannot be read by injected script,
   which a token in `localStorage` can. To be confirmed against the dev proxy in the `0.19.0` plan.
5. **Pushing.** Work was kept local at first; since 2026-12-22 the owner allows a plain push (never forced) of `main` and
   the tag after each verified step. `restriction.md` is not committed.
6. **Commit messages** use Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`), written
   under the owner's Git identity only. Tags stay `v0.N.P`, one per released step.
7. **Testing stays proportional** ([docs/testing.md](docs/testing.md)): targeted tests per step, the whole suite at
   `0.20.4` (end of the database block), later milestones and the release gates `1.0.0` and `2.0.0`.
8. **Gamification is opt-in and gentle.** Research (below) shows streaks and points raise engagement but can crowd
   out the wish to learn and add pressure. Streaks stay, but nothing punishes a missed day, and badges (`2.0.0`) can be
   switched off.
9. **Ownership is a `user_id` column plus a mandatory filter in the repositories** (shared tables, the default for
   this size of app), checked by two-user tests on every private route. Postgres row-level security is added later as a
   second line of defence once PostgreSQL can be run here (`0.18.0`); it cannot be verified today.
10. **Skill level is an Elo-style rating per topic, shown as five levels.** No calibration data is needed. A placement quiz
    is offered, can be skipped, and the level can also be chosen by hand. See section 3 for the research.
11. **The LLM is optional and off by default.** No key means the rules-based answers keep working. With a key, text from the
    user's own documents is sent to Anthropic; the Settings page will say so before it can be switched on.

## 3. Research that shaped the plan

| Question | Finding | Used for |
| --- | --- | --- |
| How should per-user data be separated in one database? | Shared tables with an owner column are the simplest and scale best; row-level security (RLS) adds a database-enforced filter but table owners bypass it unless `FORCE` and a non-owner role are used, and some sources call it a safety net, not the main gate; schema-per-tenant isolates more but multiplies migrations ([PlanetScale](https://planetscale.com/blog/approaches-to-tenancy-in-postgres), [AWS blog](https://aws.amazon.com/blogs/database/multi-tenant-data-isolation-with-postgresql-row-level-security/), [AWS decision matrix](https://docs.aws.amazon.com/prescriptive-guidance/latest/saas-multitenant-managed-postgresql/matrix.html), [ClickHouse](https://clickhouse.com/resources/engineering/multi-tenant-saas-postgres-architecture)). Mostly vendor blogs, not studies | decision 9: owner column + mandatory filter now, RLS later |
| How should RAG keep users apart? | Put the owner on every chunk, filter on it inside the retrieval query, take the user id from the server session (never the request body), and test for leaks; a real leak happened when an owner id was dropped between request and vector store ([Supabase](https://supabase.com/docs/guides/ai/rag-with-permissions), [Render](https://render.com/articles/multi-tenant-rag-postgresql-pgvector), [Agno example](https://docs.agno.com/examples/knowledge/advanced/per-user-isolation/pinecone-db.md)) | `document_chunks.user_id`, the filter in `rag/retriever.py`, a leak test |
| How to estimate a learner's level from few questions? | Elo and the Rasch model share a measurement model; Elo needs no calibration and updates after every answer, but lags when ability changes fast; a Bayesian 1PL is more accurate with very few items ([Pelánek](https://www.fi.muni.cz/~xpelanek/publications/CAE-elo.pdf), [Elo-informed growth model](https://arxiv.org/html/2411.07028v1), [comparison of Elo, Glicko, IRT](https://core.ac.uk/download/215464524.pdf)). Mostly simulations | decision 10: Elo per topic; placement quiz of about 8 adaptive questions; a level is only raised after enough answers, not one lucky streak |
| How should interface motion behave? | 100 to 150 ms for presses and toggles, 150 to 250 ms for menus, about 500 ms at most for feedback; ease-out for responses to a user action; animate `transform` and `opacity`; honour `prefers-reduced-motion` by removing movement; never carry meaning by motion alone ([NN/g](https://nngroup.com/articles/animation-duration), [U-Michigan](https://design-system.lib.umich.edu/visual-elements/motion), [Colorado design tokens](https://dcs.colorado.gov/ids/digital-guidelines/design-tokens/motion-interaction)). Search snippets only, numbers vary by source | `0.23.x` motion tokens |
| What do good learning dashboards have in common? | A clear hierarchy with card layouts, progress modules (success rate, learning path, statistics), and a personal start point ([Muzli 2026 dashboard roundup](https://muz.li/blog/best-dashboard-design-examples-inspirations-for-2026/), [AdminLTE LMS templates](https://adminlte.io/blog/lms-dashboard-templates/)). These are design galleries, not studies, so they inspire but do not prove | the new Home: hero with the next step, progress ring, colour-coded section tiles |
| Does gamification help? | A 2022 qualitative study of Duolingo found points, streaks and leaderboards drive engagement but can backfire and add pressure ([arXiv 2203.16175](https://arxiv.org/pdf/2203.16175)). Secondary articles say the same ([DEV Community](https://dev.to/pocket_linguist/why-duolingos-gamification-works-and-when-it-doesnt-1d4)) | decision 8 above |
| How should passwords be stored? | OWASP lists Argon2id first, then scrypt, then bcrypt; the figure given for scrypt is N=2^17, r=8, p=1 (128 MiB) ([OWASP cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)). I could not read OWASP's own table, so the numbers came from secondary pages; the cost is stored with each hash so it can be raised later | `0.18.x` accounts. Argon2id would need a new package, so scrypt (standard library) is used |
| Session guidance | The search returned nothing usable. The design follows well-known practice (random 256-bit token, only its hash stored, expiry, revoke on logout and password change) and is to be checked against OWASP's session cheat sheet when `0.19.0` is planned | `0.19.0` |

## 4. Module responsibilities (target architecture)

```text
frontend/src
  components/ui         shared look: PageHeader, Card, AccentChip, Tile, EmptyState (0.17.x)
  components/layout     shell: sidebar, top bar, mobile bar, user menu (0.17.0, 0.19.1)
  auth/                 AuthProvider, useAuth, RequireAuth, session calls (0.19.1, gating 0.20.0)
  pages/                one folder per page; Login, Register, Profile added (0.19.1, 0.19.2)
  pages/Home            dashboard: hero, widgets, message centre entry (0.17.1, 0.21.0, 0.22.0)
backend/app
  models/user.py        User, UserSession (0.19.0); UserPreference (0.21.0), Notification (0.22.0)
  services/auth_service password hashing, login throttling, sessions (0.19.0)
  api/deps.py           current_user dependency (0.19.0), required by every private route (0.20.0)
  api/routes/auth.py    register, login, logout, me, change password (0.19.0)
  api/routes/me.py      profile, preferences, notifications (0.19.2 to 0.22.0)
```

## 5. Milestone `1.0.0`: a personal, good-looking study space

**Objectives.** A student can create an account, sign in, and find a study space that looks inviting, is theirs alone
and can be arranged to their taste, running on the real database.

**Architecture.** The shell and a small set of shared UI components (stage 17); accounts as a separate backend module
that every private route depends on (stages 19 and 20); preferences and messages stored per user on the server (stages 21 and 22).

**Features and plan.** Each row is one stage; patch steps (`.1`, `.2`) are listed in [dev_log.md](dev_log.md).

| Version | Stage | Features | Progress |
| --- | --- | --- | --- |
| `0.17.x` | Look and feel v2 | design tokens (accent colours in both themes, motion that respects "reduce motion"); new sidebar, top bar and mobile bottom bar; a hero Home with the next step and goal ring; colour-coded section tiles; a shared page header on every page | **done** (`0.17.0`, `0.17.1`, `0.17.2`) |
| `0.18.0` | Docker and Postgres | restart-proof fix for the Docker lock, `docker compose up`, seed, live test of every flow on PostgreSQL, fix what it finds | **open, blocked on the owner running one command** (see dev_log) |
| `0.19.0` | Accounts API | `users`, `user_sessions`; register, login, logout, me, change password; scrypt hashes; login throttling; sessions revoked on password change. Routes are still public, so the app keeps working | **done** |
| `0.19.1` | Sign in and out in the app | login and register pages, `AuthProvider`, user menu in the top bar | **done** |
| `0.19.2` | Profile | display name, avatar colour, change password, sign out everywhere | **done** |
| `0.20.0` | Migrations | Alembic: a baseline that equals today's tables, a test that migrations and the models agree, an upgrade path for existing databases | **done** |
| `0.20.1` | Ownership columns | `user_id` on quizzes, mistakes, learning memory, tutor, coding, agent runs, documents and chunks; unique `(user_id, topic)` for memory; existing rows go to the first account | **done** |
| `0.20.2` | Private routes | every private route requires a user and filters by it; the app redirects to sign-in and handles an expired session; two-user leak tests on every route | **done** |
| `0.20.3` | Manage my quizzes (API) | quiz title, search and archive filter on the history list, rename, archive, delete, retake, bulk actions | **done** |
| `0.20.4` | Manage my quizzes (app) | the History page gains search, archived view, row actions and bulk select | **done** |
| `0.20.5` | Manage users (API) | owner can list, disable and enable accounts and change roles (never the last owner); evaluation run history is owner-only | **done** |
| `0.20.6` | Manage users (app) | an Accounts page for owners; **full test run** (milestone, moved here from `0.20.0`, then from `0.20.5` when this step was split) | **done** |
| `0.21.0` | Skill levels (backend) | Elo rating per topic, five levels, placement quiz API (skippable), choose a level by hand, level up rules | **done** |
| `0.21.1` | Skill levels (app) | first-time prompt, placement quiz flow with a skip, level picker, level badge, level-up moment | **done** |
| `0.22.0` | LLM and private RAG | provider-neutral LLM client over `httpx`, off by default, timeouts and caps; retrieval filtered by owner; a leak test; fallback when no key | **done** (the real call is not yet run: needs the owner's key) |
| `0.22.1` | Level-aware answers and questions | tutor answers grounded in the user's documents at their level; question generation at their level | **done** (the real call is not yet run) |
| `0.22.2` | Personal study plan | a plan from level, mistakes and weak topics (rules first, LLM wording optional); a plan page and a "Today" card on Home | **done** (rules only; no model wording) |
| `0.23.0` | Motion system | motion tokens (durations, easing), press, list, dialog, answer-feedback and level-up animations, all off under "reduce motion" | **done** (no closing animations) |
| `0.23.1` | Interaction audit | tests and fixes for double clicks, rapid navigation, stacked dialogs, Escape order, focus loss and layout shift | **done** |
| `0.23.2` | Keep exam answers | leaving an exam and coming back keeps answers, flags, place and remaining time | **done** |
| `0.24.0` | Personal dashboard | the user's own welcome note; show, hide and reorder dashboard widgets; saved on the server | **done** |
| `0.24.1` | Unstorable text | text the database cannot hold (half an emoji, NUL) is refused with 422 instead of crashing | **done** |
| `0.25.0` | Message centre | notifications (goal reached, mistakes waiting, level ups) with a bell, an inbox, mark as read, and settings; the daily goal moved to the account | **done** |
| `0.26.0` | Release candidate | accessibility sweep of the new pages, empty and error states everywhere, performance check, docs rewritten; **full test run** | **done** (no screen reader tried; PostgreSQL still untested) |
| `0.27.0` | Security | added by the owner on 2026-12-26: threat model and requirements ([docs/security.md](docs/security.md)); request guard, rate limits, upload checks, password rules, owner-only code runs, dependency upgrades; **full test run** | planned |
| `1.0.0` | Release | the completion criteria below, tagged | planned |

**Dependencies.** `alembic` (approved 2026-12-21); calls to the Anthropic API through the installed `httpx` (approved
the same day; an API key from the owner is needed to switch it on). PostgreSQL + pgvector via Docker for `0.18.0`.

**Completion criteria for `1.0.0`.**
1. Register, sign in, sign out and change password work, each covered by tests and tried in a browser.
2. Two users never see each other's quizzes, mistakes, memory or messages (a test proves it).
3. Every page uses the shared header and passes the contrast and accessibility guards in both themes.
4. The dashboard can be customised and the choice survives a reload and a new sign-in.
5. The full test suite passes, and the live test on PostgreSQL has run, with the result written down.
6. Every problem found on the way is in [dev_log.md](dev_log.md) with its solution or the reason it is open.

## 6. Milestone `2.0.0`: a manageable, smarter platform

**Objectives.** The platform can be run by an owner (manage content and users from the app), gives better feedback,
and can use a real language model if the owner chooses.

**Architecture.** A `role` on the user (the first account is the owner); an admin area behind a role check; the
generation seams `rag/generation.py::generate_answer` and `agents/quiz_agent.py::_build_cloze_question` swapped
behind a setting, so the rules-based version keeps working with no key.

| Version | Features | Progress |
| --- | --- | --- |
| `1.1.0` | roles and an admin area: manage courses, weeks, questions (create, edit, retire), see users | planned |
| `1.2.0` | question and document import and export (CSV, JSON), backups of the user's own data | planned |
| `1.3.0` | study planner: set an exam date, get a weekly plan from the learning memory | planned |
| `1.4.0` | analytics for the owner and for the student: time per topic, retention curve, weak-topic trend | planned |
| `1.5.0` | optional badges and weekly summary (switchable off, see decision 8) | planned |
| `1.6.0` | installable app (web manifest, offline shell) | planned |
| `1.7.0` | LLM extras beyond `0.22.x` (streaming answers, cost dashboard) | planned |
| `2.0.0` | release gate for this milestone | planned |

**Needs approval (not added, not started).** The Anthropic **SDK** (the plain `httpx` call was approved; an API key costs
money and sends text to a provider, so the owner supplies it); an email sender, needed for "forgot my password" (until then a password can only be changed while signed
in, or reset by the owner); any charting or UI library, if ever wanted.

**Completion criteria for `2.0.0`.** An owner can add, edit and retire a question and see every user without touching
the database; export then import returns the same data; the planner and analytics are tested on seeded data; with no
API key the whole app still works; the full suite passes on PostgreSQL.

## 7. Rules this roadmap keeps ([restriction.md](restriction.md))

Inspect, document, plan, implement, test, update documentation, review, commit. Documentation of a step is written
before its code. Mistakes are recorded in [dev_log.md](dev_log.md), never removed. Nothing is pushed while the owner
says "local only". Nothing is committed under an AI identity.
