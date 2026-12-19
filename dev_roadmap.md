# Development Roadmap: towards 1.0.0 and 2.0.0

The architecture, planned features, module responsibilities, dependencies and progress for each major milestone.
Rules come from [restriction.md](restriction.md) (kept local, not committed). The step-by-step history, with the
problems met and how they were solved, is in [dev_log.md](dev_log.md). Older documents ([docs/](docs/)) describe
the system as built up to `0.16.2` and stay as they are.

**Status (2026-12-20):** `0.19.2` is the last released version (local only, not pushed). Stage 17 (look and feel) and the
accounts steps `0.19.0` to `0.19.2` are done; `0.18.0` (Docker) is open and blocked on the owner; `0.20.0` is next.

## 1. Where we start (`0.16.2`)

A working study platform: question bank by course, week, topic and difficulty; timed quizzes with server-side
scoring; document upload, local embeddings and retrieval; quiz, tutor and coding agents behind an orchestrator; a
learning memory; a dashboard, history, mistakes, progress and topics pages; light and dark themes; an accessibility
and contrast test guard. React 19 + TypeScript + Vite + Tailwind v4 on the front, FastAPI + SQLAlchemy on the back
(PostgreSQL + pgvector in production, SQLite in tests). 801 tests at the last full run (`0.15.4`) plus 14 added since.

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

1. **No new dependencies.** [restriction.md](restriction.md) requires approval for any. Everything below is built
   with what is already installed: password hashing with `hashlib.scrypt`, tokens with `secrets`, charts as SVG, icons
   from `lucide-react`. Where a library would be easier (an email sender, an LLM SDK) it is listed under
   "Needs approval" in section 6 and is **not** added.
2. **"Customise message" is read as three things:** a personal welcome note on the dashboard that the user writes;
   dashboard widgets the user can show, hide and reorder; and a message centre (notifications) with settings for which
   messages they want. If "message" meant something else (chat between users, say), say so before `0.21.0`.
3. **What is per user and what is shared.** Per user: quizzes and answers, mistakes, learning memory, tutor sessions,
   coding submissions, preferences, notifications. Shared (the library): courses, weeks, questions and uploaded
   documents. This keeps the question bank useful to everyone and keeps one person's history out of another's.
4. **Sessions are cookies, not browser storage.** An HttpOnly, SameSite=Lax cookie cannot be read by injected script,
   which a token in `localStorage` can. To be confirmed against the dev proxy in the `0.19.0` plan.
5. **Local only for now.** Work is committed locally and **not pushed** until the owner says so. `restriction.md` is
   not committed.
6. **Commit messages** use Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`), written
   under the owner's Git identity only. Tags stay `v0.N.P`, one per released step.
7. **Testing stays proportional** ([docs/testing.md](docs/testing.md)): targeted tests per step, the whole suite at
   `0.20.0`, `0.30`-style milestones and the release gates `1.0.0` and `2.0.0`.
8. **Gamification is opt-in and gentle.** Research (below) shows streaks and points raise engagement but can crowd
   out the wish to learn and add pressure. Streaks stay, but nothing punishes a missed day, and badges (`2.0.0`) can be
   switched off.

## 3. Research that shaped the plan

| Question | Finding | Used for |
| --- | --- | --- |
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
| `0.20.0` | Data belongs to a user | `user_id` on quizzes, mistakes, memory, tutor and coding data; every private route requires a user and the app redirects to sign-in; **full test run** (milestone) | planned |
| `0.21.0` | Personal dashboard | the user's own welcome note; show, hide and reorder dashboard widgets; saved on the server | planned |
| `0.22.0` | Message centre | notifications (goal reached, mistakes waiting, streak milestones) with a bell, an inbox, mark as read, and settings for what to receive | planned |
| `0.23.0` | Release candidate | accessibility sweep of the new pages, empty and error states everywhere, performance check, docs rewritten; **full test run** | planned |
| `1.0.0` | Release | the completion criteria below, tagged | planned |

**Dependencies.** None new. PostgreSQL + pgvector via Docker for `0.18.0`; the owner's go-ahead for anything in
section 6.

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
| `1.7.0` | optional real LLM for answers and question generation | planned, **needs approval** |
| `2.0.0` | release gate for this milestone | planned |

**Needs approval (not added, not started).** A language-model SDK and API key (`1.7.0`; costs money and sends text to
a provider); an email sender, needed for "forgot my password" (until then a password can only be changed while signed
in, or reset by the owner); any charting or UI library, if ever wanted.

**Completion criteria for `2.0.0`.** An owner can add, edit and retire a question and see every user without touching
the database; export then import returns the same data; the planner and analytics are tested on seeded data; with no
API key the whole app still works; the full suite passes on PostgreSQL.

## 7. Rules this roadmap keeps ([restriction.md](restriction.md))

Inspect, document, plan, implement, test, update documentation, review, commit. Documentation of a step is written
before its code. Mistakes are recorded in [dev_log.md](dev_log.md), never removed. Nothing is pushed while the owner
says "local only". Nothing is committed under an AI identity.
