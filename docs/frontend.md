# Frontend

React + TypeScript, built with Vite. This document describes what is actually implemented today
(Phase 1 MVP + Phase 2 question database + Phase 3 document pipeline + Phase 4 RAG + Phase 5 Quiz
Agent + Phase 6 Tutor Agent + Phase 7 Personalised Memory + Phase 9 Assistant + Phase 10 Coding, plus a
design pass and a Progress page — see [roadmap.md](roadmap.md) for the full long-term plan, and [progress.md](progress.md)
for the phase-by-phase build log). Stage 8 (evaluation) has no UI.

## Stack

- **React 19** + **TypeScript** — UI
- **Vite** — dev server and build (proxies `/api/*` to the backend on port 8000, see
  `vite.config.ts`)
- **React Router** — client-side routing, plus a persistent sidebar shell (see Design system)
- **Tailwind CSS v4** (via `@tailwindcss/vite`, no `tailwind.config.js` needed) — styling, with a
  custom `leaf` green color scale defined in `index.css`
- **lucide-react** — icon set used throughout the sidebar and page headers
- **Axios** — HTTP client, wrapped in `services/api.ts`

## Design system

The UI uses a green/botanical theme rather than Tailwind's default palette:

- **Colors**: a custom `leaf` scale (`leaf-50`..`leaf-900`, defined via Tailwind v4's `@theme` in
  `index.css`) for brand/interactive elements (buttons, active nav state, links), paired with
  Tailwind's built-in `stone` scale for neutrals (warmer than `slate`, to read as "earthy" rather
  than "corporate gray"). `emerald` is kept only for semantic success feedback (a correct quiz
  answer) so it stays visually distinct from `leaf` brand actions.
- **Layout**: a persistent left sidebar (`components/layout/Layout.tsx`) with the logo, nav
  links with icons, and a soft leaf decoration at its foot — replacing the earlier top-nav-only
  shell once there were enough pages to justify a dashboard-style shell. Below the `md` Tailwind
  breakpoint the sidebar is replaced by a horizontally-scrollable top bar with the same nav items
  (`hidden md:flex` / `md:hidden`), since a fixed sidebar doesn't fit a phone-width viewport.
- **Decoration**: `components/common/LeafDecoration.tsx` — a hand-drawn SVG (radial wash +
  layered leaf silhouettes + vein strokes, all using the `leaf` CSS variables so it stays in sync
  with the palette) used sparingly: the sidebar footer and the Home page hero's two corners.
  `corner="bottom-left" | "top-right"` just rotates the same artwork 180° rather than drawing it
  twice.

## Motion (0.23.0)

All of it is in `index.css`, as plain CSS. Durations are `--motion-base` (200 ms) and `--motion-slow` (450 ms).

| Class | Used for |
| --- | --- |
| `motion-page` | a new page fades in (keyed by the path in `Layout.tsx`, so a query-string change does not replay it) |
| `motion-fade`, `motion-pop`, `motion-sheet` | dialog backdrops; dialogs, confirmations and menus; the phone menu |
| `motion-stagger` | list rows arrive one after another (the delay stops growing at the ninth) |
| `motion-right`, `motion-wrong` | the Tutor's answer buttons |
| `motion-celebrate`, `motion-burst` | the level-up notice (`components/ui/Burst.tsx`, decoration only) |
| `motion-grow`, `motion-draw`, `motion-ring` | accuracy bars, score ring, daily goal ring |

Rules, checked by `test/motion.test.ts`:

- Anything that moves is inside `@media (prefers-reduced-motion: no-preference)`. On Windows that preference follows
  *Settings, Accessibility, Visual effects, Animation effects*: with it off, the app does not animate.
- No animation keeps its last frame: a kept transform traps `position: fixed` children.
- Pressing a button only dims it. A button that shrinks loses clicks near its edge.
- Keyframes use `transform`, `opacity` and `stroke-dashoffset` only, and nothing runs longer than 700 ms.
- Dialogs close at once; there are no closing animations.

## Interaction rules (0.23.1)

Follow these when adding a page or a dialog.

- **After waiting for the server, navigate with `usePageNavigate`,** not `useNavigate`: it does nothing once the page has
  been left, so a slow answer cannot pull someone back.
- **Tie a late answer to what asked for it** (the Tutor's hint is dropped if the question has changed).
- **A question before something hard to undo:** focus the safe button, give focus back to the button that asked when it
  is kept, and make both answers ignore a repeated click (`lib/clicks.ts`), because the second click of a double click
  lands on whatever appeared. Key the two sets of buttons so React never turns one into the other.
- **Dialogs** carry `tabIndex={-1}`, so a click on their blank space keeps focus, and Escape, inside.
- **Window-wide shortcuts** do nothing while a dialog or menu is open (the exam checks for one).
- **A new page starts at the top** (`Layout.tsx`); going back keeps the browser's position.
- **An unfinished exam is kept in the browser** (`lib/examDraft.ts`, `0.23.2`): answers, flags, place and end time, one
  entry per quiz, removed on hand-in. If the time ran out while away, the page asks before handing in.

## Pages

```text
/               Home         Dashboard: greeting, a suggested next step, streak and score tiles, recent quizzes,
                              a 14-day activity strip, material counts, and links to every page (stage 13)
/documents      Documents    Upload PDFs, see processing status, semantic-search across them
/assistant      Assistant    Ask in plain words; the orchestrator routes to the Study, Quiz or Tutor
                              agent or the learning memory, and shows the steps it took
/study          Study        Ask a question about your material; see the answer, how it was made, the
                              retrieved sources and the prompt (backend.md, "Language model")
/tutor          Tutor        Adaptive explain → question → feedback loop over your material, with
                              a hint button and difficulty that rises/falls with your accuracy
/progress       Progress     Quizzes completed, average score, a score-over-time chart, accuracy by
                              topic, and a Learning memory section (weak/strong topics, a practice
                              recommendation, recent mistakes)
/messages       Messages     Goals reached, mistakes waiting and level ups, newest first, with mark one or all as read;
                             reached from the bell in the header and the Track group of the sidebar (0.25.0)
/coding         Coding       Write a Python function in a plain editor, run it against tests, see per-test
                              results and feedback (needs CODE_EXECUTION_ENABLED on the backend);
                              past attempts at the problem listed below the result (stage 15)
/quiz/setup     QuizSetup    Pick weeks, topic, difficulty, question count, time limit → creates a quiz;
                              also hosts the Quiz Agent panel (generate questions from documents);
                              reads ?topic=&difficulty= query params to pre-fill from a memory recommendation
/quiz/:quizId   Quiz         Exam-taking UI: timer, question nav grid, flagging, submit
/results/:id    Results      Score ring, by-topic breakdown, a "Practice <weakest topic>" link, and a review that
                              filters to Wrong / Flagged / Unanswered (stage 13)
/history        History      Every quiz, newest first: search, filter by status, topic and archive, and manage each
                              quiz: Review / Resume, Retake (same questions), Similar quiz, Rename, Archive / Restore,
                              Delete (asks first), bulk select, Undo after archiving, Load more (stage 13, 0.20.4)
/mistakes       Mistakes     Questions you last got wrong, with your answer, the right one and the explanation;
                              topic chips; "Practice N questions" builds a quiz from them (stage 14)
(Every route below `/register` requires an account since 0.20.2: `auth/RequireAuth.tsx` sends a visitor to `/login?next=<page>`, shows a
neutral "Loading…" screen until the first `/api/auth/me` answer, and a "Can’t reach StudyForge" screen with *Try again* when the
server does not answer; a 401 from any page signs the app out via the interceptor in `services/api.ts`.)
/login          Login        Sign in (0.19.1): its own screen, outside the sidebar layout; `?next=` is followed only for paths inside the app
/register       Register     Create an account (0.19.1); the same frame as Login
/profile        Profile      Your details (name, avatar colour), change password, sign out everywhere (0.19.2); reached from the account menu
/admin/users    Accounts     Owners only (0.20.6): everyone with an account; Make owner / Make member, Turn off / Turn on;
                              reached from the account menu ("Manage accounts", shown only to owners). A member who opens
                              the address is told it is for owners and no request is sent
/skills         My levels    Levels (0.21.1): the overall starting level (a picker), the placement quiz card (take, retake, continue or skip),
                              and every topic with a level badge, a progress bar to the next level, where the level came from and a picker;
                              a "suggested lower level" notice that changes nothing unless accepted
/skills/placement Placement quiz  Levels (0.21.1): intro (about 8 questions, skippable), one question at a time with a step counter and
                              "Stop for now", resume after a refresh, and a result (level, right answers by topic)
/settings       Settings     Theme (light, dark, or follow the system live), daily goal, message switches, keyboard shortcuts, and a
                              confirmed reset of those two preferences (stage 15)
/topics         Topics       What each topic holds: counts by difficulty, weeks, sample questions, your accuracy,
                              and practice links (stage 16)
*               NotFound     Any path that is not a page: a message inside the layout and a way home (stage 15)
```

`Review` from the full roadmap is covered inline on the Results page rather than as a separate route. `History`
exists since stage 13, `Mistakes` since stage 14 and `Settings` since stage 15.

## Folder structure (implemented so far)

```text
frontend/src/
├── App.tsx                  Route definitions
├── main.tsx                 React root
├── components/
│   ├── layout/
│   │   ├── Layout.tsx             ThemeProvider around a Shell: grouped sidebar, top bar with the page title, mobile bar, Ctrl/Cmd+K handler
│   │   ├── ThemeProvider.tsx      the one shared theme state (top-bar toggle and Settings read the same choice, stage 15)
│   │   ├── CommandPalette.tsx     the keyboard-first "go to" box (only mounted while open)
│   │   └── navigation.ts          the sidebar groups, the palette's commands and keywords, titleFor, filterCommands
│   ├── skills/                    LevelBadge (name + five pips), LevelSelect (native select), LevelUpNotice ("Got it" tells the server),
│   │                              LevelPrompt (Home's first-time question), levels.ts (a colour per level) (0.21.1)
│   ├── dashboard/                 StatTile (role=group), ActivityStrip (14 labelled squares), DailyGoal (ring + goal, stage 14)
│   ├── quiz/ReviewPanel.tsx       the "Ready to hand in?" dialog: unanswered and flagged jump lists (stage 14)
│   ├── results/ScoreRing.tsx      the SVG score gauge
│   ├── common/LeafDecoration.tsx   the reusable botanical corner decoration
│   ├── common/ScoreBadge.tsx       a percentage in a pill coloured by band (number always shown)
│   └── progress/
│       ├── ScoreTrendChart.tsx     hand-rolled SVG line/area chart (no charting library)
│       └── TopicAccuracyBars.tsx   accuracy-by-topic bars (plain CSS width %, not SVG)
├── pages/
│   ├── Home/Home.tsx
│   ├── Skills/Skills.tsx, TopicLevelRow.tsx, Placement.tsx   (0.21.1)
│   ├── History/History.tsx
│   ├── Mistakes/Mistakes.tsx
│   ├── Settings/Settings.tsx
│   ├── Auth/Login.tsx, Register.tsx   (0.19.1; session state lives in src/auth/)
│   ├── Topics/Topics.tsx
│   ├── NotFound/NotFound.tsx
│   ├── Documents/Documents.tsx
│   ├── Assistant/Assistant.tsx
│   ├── Coding/Coding.tsx
│   ├── Study/Study.tsx
│   ├── Tutor/Tutor.tsx
│   ├── Progress/Progress.tsx
│   ├── QuizSetup/QuizSetup.tsx
│   ├── Quiz/Quiz.tsx
│   └── Results/Results.tsx
├── services/
│   ├── api.ts                axios instance (baseURL: /api)
│   ├── quizApi.ts            typed wrapper for quiz/question/result endpoints, incl. generateQuestions (Quiz Agent)
│   ├── courseApi.ts          typed wrapper for course/week endpoints
│   ├── documentApi.ts        typed wrapper for document upload/list/delete/search
│   ├── agentApi.ts           typed wrapper for /api/agent/chat
│   ├── codingApi.ts          typed wrapper for /api/coding (status, questions, question, submit, past submissions)
│   ├── studyApi.ts           typed wrapper for /api/study/chat
│   ├── tutorApi.ts           typed wrapper for /api/tutor/sessions (create/get/answer/hint)
│   ├── memoryApi.ts          typed wrapper for /api/memory/profile
│   ├── progressApi.ts        typed wrapper for /api/progress
│   ├── quizApi.ts (getTopicOverview, stage 16)
│   ├── dashboardApi.ts       typed wrapper for /api/dashboard and /api/history (empty filters are not sent)
│   ├── adminApi.ts           listAccounts, changeAccount: /api/admin/users (owners only, 0.20.6)
│   ├── skillApi.ts           getSkills, setTopicLevel (the topic name is made safe for a path), setOverallLevel, markEventsSeen, start/answer/skipPlacement (0.21.1)
│   └── mistakesApi.ts        typed wrapper for /api/mistakes and /api/mistakes/practice (an empty topic is not sent)
├── types/
│   ├── Question.ts
│   ├── Quiz.ts
│   ├── Result.ts             mirror the backend's Pydantic schemas field-for-field
│   ├── Course.ts
│   ├── Document.ts
│   ├── Agent.ts
│   ├── Coding.ts
│   ├── Study.ts
│   ├── Tutor.ts
│   ├── Memory.ts
│   ├── Progress.ts
│   ├── Dashboard.ts          dashboard (with open_mistakes), next step, history item
│   └── Mistakes.ts           open mistake, topic count, practice request
├── lib/
│   ├── format.ts             formatDate, formatDuration, scoreBand (70 / 40), greeting, quizSetupLink
│   ├── dailyGoal.ts          the daily quiz goal, kept on the account: load (carries an old browser value over once) and save, in order
│   ├── useDailyGoal.ts       the goal for Home and Settings: shown at once, put back if the newest save fails
│   ├── useUnreadCount.ts     the bell's number: a new page, window focus, and an announcement (messagesChanged.ts)
│   ├── focusTrap.ts          trapTab: keeps Tab inside a dialog (review dialog and command palette, stage 15)
│   ├── theme.ts              light, dark or system: the saved choice (nothing saved = system), the live system watcher; applied as data-theme on the page root
│   ├── csv.ts                csvCell (quotes, and formulas defused), historyToCsv, downloadTextFile (UTF-8 with a byte-order mark)
│   ├── useSkills.ts          loads GET /api/skills once; `failed`, `reload` (Home and Results carry on without levels) (0.21.1)
│   └── useDebounced.ts       a value that settles after it stops changing (the History search waits 300 ms)
└── hooks/
    ├── useTimer.ts            countdown hook used by the Quiz page's exam timer
    └── useTheme.ts            useThemeState (used once, by ThemeProvider) and useTheme (reads the shared theme, choice and toggle)
```

## Messages and the bell (0.25.0)

- The bell is a link, not a popup. Its name carries the number ("Messages, 2 unread"); the badge is hidden from screen
  readers and shows at most "9+". There is no polling: the number is asked for again on a new page, when the window gets
  focus, and when something announces a change (a hand-in, "Got it", a message read).
- On the page an unread message says "New" as well as looking different. After a button disappears, focus moves to
  the message's link or to the count line, unless the person has already moved on.
- Below 360 px the header's theme button is hidden to make room; the theme is still in Settings.
- Dark mode recolours some green text classes one by one, and a variant (`hover:`, `aria-[current=page]:`) is a class of
  its own: `test/darkVariants.test.ts` fails when one in use has no dark rule.

## How a quiz attempt flows through the frontend

```text
QuizSetup
  → getTopics()              on mount, populates the topic <select>
  → getCourses() → getWeeks(courseId)   on mount, populates the week checkbox grid
  → createQuiz({ topic, difficulty, week_ids, ... })   on submit → navigate(`/quiz/${quiz.id}`)

Quiz
  → getQuiz(quizId)          on mount; questions arrive WITHOUT correct answers
  → local state:             answers: Record<questionId, AnswerOption>
                              flagged: Set<questionId>
                              currentIndex: number
  → useTimer(...)             counts down time_limit_minutes*60 if set, against a wall-clock DEADLINE
                              (checked every 250 ms and on tab-visible), so a throttled background tab can't
                              slow it; auto-submits once at 0
  → submitQuiz(quizId, {...}) on manual submit (confirms first if questions are unanswered)
                              → navigate(`/results/${quiz.id}`)

  → keyboard (stage 13)       A to D answer, left/right arrows move, F flags; ignored in text fields and with
                              Ctrl/Cmd/Alt; a progress bar shows answered of total

Results
  → getResultSummary(quizId)  score, correct count, time taken (a failure here shows only an error)
  → getReview(quizId)         loaded together with the summary since stage 13; a failure here keeps the score and
                               shows an alert. Drives the by-topic breakdown and the Wrong / Flagged / Unanswered
                               filters (wrong = answered and not correct; skipped = unanswered, never both)
```

## Home, History and the shell (stage 13)

```text
Home
  → getDashboard()            GET /api/dashboard → the next-step card, four stat tiles, recent quizzes,
                               the 14-day strip, material counts. If it fails the hero keeps "Start a New
                               Quiz" and the "Jump to" grid, and an amber alert appears (the page is never blank).

Arranging Home (0.24.0)
  → getDashboardPreferences()  GET /api/preferences/dashboard → welcome note (shown in the banner as text) and the cards
        in order (lib/widgets.ts names them; small ones sit side by side). Cards appear once the numbers, the layout and
        the levels have all answered or failed, so nothing rearranges. If the layout fails, the standard one shows and
        there is no Customise button, so a save cannot overwrite the stored one.
  Customise: CustomisePanel edits a copy; Move up/down and Show per card; one Save (PUT, both parts) or Cancel.

Levels (0.21.1)
  → getSkills()               GET /api/skills   (useSkills; one load per page)
  Home: LevelUpNotice (unseen level-ups, once) and LevelPrompt (only while placement is "not started", no starting level is chosen
        and there are topics): take the placement quiz / choose a level (saves it, then skips so it is not asked again) / skip.
        If the levels cannot be loaded Home says nothing about them.
  Results: the same LevelUpNotice right after a quiz.
  My levels: setTopicLevel(topic, level) PUT /api/skills/topics/{topic}   setOverallLevel(level) PUT /api/skills/overall
        - one change at a time: every picker is disabled while one saves; the shown level is always what the server said (no optimistic change);
        - the server's own words are shown on the row (or the starting level, or the placement card) that failed, and cleared on the next save;
        - a "suggested level" is local to the page: "Keep" only hides it, "Move to" is a normal choice by hand.
  Placement: startPlacement() POST /api/skills/placement (also resumes) → answerPlacement(id, {question_id, selected_answer})
        - the answer is sent for the question on screen; while it is on its way the button is disabled (no double send);
        - a 409 ("not the current question", e.g. answered in another tab) asks the server again and shows the question it expects;
        - no marks, answers or difficulty are shown while answering; the result shows the level and right answers by topic;
        - "Skip it" (intro) is saved and leads Home; "Stop for now" (mid-quiz) just leaves, and the quiz resumes later.

Accounts (0.20.6, owners only)
  → listAccounts(50, offset)  GET /api/admin/users          → changeAccount(id, {role?, is_active?})  PATCH /api/admin/users/{id}
  → The page decides on `user.role` first: a member gets one sentence and makes no request.
    Rules that keep actions from crossing over (the same ones as History):
     - one change at a time: `apply()` refuses a second call and every button in every row is disabled while one runs;
     - taking the owner role away and turning an account off ask first, in words that say what happens (and what you lose,
       on your own row); making an owner and turning on need no question;
     - the safeguards live on the server (last active owner, unknown id); the page shows the server's own words and
       does not pretend a change happened, reload, or ask "who am I" again after a refusal;
     - after changing YOUR OWN account the app asks `/api/auth/me` again (you may have lost the role or been signed out);
       after changing someone else's only the list is fetched again;
     - a "load more" still in flight when the list is fetched again is ignored (a token per load); "Load more" never repeats a person.

History
  → getTopics()               fills the Topic filter (hidden if it fails; the list still works)
  → getHistory({status, topic, q, archived, limit: 10, offset})   GET /api/history   (empty filters are not sent;
                               archived is omitted for the default "Active" view)
  → updateQuiz / deleteQuiz / retakeQuiz / bulkQuizzes   PATCH, DELETE, POST /api/quizzes/...  (0.20.4)
  → state:                    page = { key: "status|topic|search|archive", items, total }
                               A page is shown only for the key it was fetched for, and "loading" is derived
                               (no page for the current key yet), not set from an effect. "Load more" has its own
                               request token, so a late answer for a filter the student has left is ignored.

                              Managing quizzes (0.20.4), rules that keep actions from crossing over:
                               - one action at a time: `run()` refuses a second call and every action button is
                                 disabled while one runs, so a double click cannot delete or retake twice;
                               - after an action the first page is fetched again, and a "load more" that was in flight
                                 is ignored (it belongs to the old list);
                               - the selection is cleared when a filter changes and after an action, and only counts
                                 quizzes that are on screen; bulk buttons act on the selected ids, never on the page;
                               - Delete (one or many) asks first; Archive offers Undo (a bulk restore); a failed action
                                 shows an alert, keeps the list and re-enables the buttons;
                               - Rename is a box inside the row: Enter saves, Escape or Cancel closes it without a request
                                 (Escape is stopped there so it does not also close something above), a blank name clears the title;
                               - Retake calls the API and opens the new quiz; "Similar quiz" is the old pre-filled setup link.
  → links:                    Review → /results/:id, Retake → /quiz/setup?topic=&difficulty= (only what the quiz
                               had; no invented topic), Resume → /quiz/:id

Layout
  → NAV_GROUPS                Home / Learn / Practice / Track; the mobile bar shows the same links flat
  → Ctrl or Cmd + K           toggles CommandPalette, which is mounted only while open so its search and
                               selection start fresh and focus returns to the previous element on close
```

Scoring is never computed client-side — the Quiz page only collects answers and flags; the
backend returns the authoritative score on submit.

**Course selection:** `QuizSetup` and `Documents` both fetch all courses and just use the first
one — there's no course picker in the UI yet since the seed data only creates one course. The API
(`GET /api/courses`) already supports more than one; adding a `<select>` when that becomes true
is a small, isolated change rather than a redesign.

## The Quiz Agent panel (on QuizSetup)

A card above the manual quiz form, driven by its own local state (`genDifficulty`, `genCount`,
`genTopic`, `genResult`) separate from the manual-quiz form fields:

```text
"Generate questions from my documents" button
  → generateQuestions({ course_id, week_ids: <same checkbox selection as the form below>,
                         topic: genTopic || null, difficulty: genDifficulty, question_count: genCount })
  → POST /api/quizzes/generate-questions
  → renders: "N of M requested questions accepted, R rejected"
             + the accepted questions' text
             + a collapsible list of why any candidates were rejected (per roadmap section 19 —
               even a rejection should say *why*, not just fail silently)
  → on success, re-fetches topics/weeks so the new questions' counts show up immediately in the
    manual quiz form below
```

It reuses the same week checkboxes as the manual quiz-creation form below it (selecting weeks
scopes both "which questions to build a quiz from" and "which documents to generate from"), but
has its own difficulty/count fields, since generating 5 questions at hard difficulty and then
taking a 10-question easy quiz from the resulting (mixed) bank is a reasonable, independent
workflow.

## How the Documents page works

```text
Documents
  → getCourses() → getWeeks(courseId)   on mount, populates the "week (optional)" <select>
  → getDocuments(courseId)              on mount and after every upload/delete
  → uploadDocument(courseId, weekId, file)   multipart/form-data POST; awaits the full
                                              extract→chunk→embed→store pipeline server-side
                                              before resolving (see backend.md — it's synchronous)
  → deleteDocument(documentId)          removes the doc, its chunks, and its file server-side
  → searchDocuments(query, courseId)    POST /api/documents/search; renders each match's
                                         filename, page number, and similarity as a percentage
```

There's no polling or progress bar for the upload — because processing is synchronous on the
backend today, the `Upload` button's "Uploading & processing…" state covers the whole pipeline
and the document simply appears in the list already `ready` (or `failed`, with an error message)
once the request resolves.

## How the Assistant page works

```text
Assistant
  → getCourses()                      on mount, uses the first course (same pattern as Study)
  → sendAgentMessage(message, courseId)   on Send or an example chip → POST /api/agent/chat
  → exchanges: { message, response }[]    appended; kept until the page is refreshed
  → <ExchangeView>   a right-aligned message bubble, then a card with:
        an agent badge (Study Agent / Quiz Agent / Tutor Agent / Learning memory / No agent)
        the reply text (red when response.status === 'failed')
        <Extras> chosen by response.intent:
            study    -> source lines (file, page, match %)
            quiz     -> the generated question texts + a link to /quiz/setup
            tutor    -> a link to /tutor
            progress -> weak and strong topics with percentages + "Practice <weakest>" link
        a collapsed "How this was handled (run #N)" list of the run's steps
```

The page never decides which agent to use; it only renders what `intent`, `agent`, `data` and `steps`
say. Errors are inline (`role="alert"`), the earlier conversation stays on screen, and the typed text is
kept so the student can retry. The study reply is shown as-is: when no model wrote it the reply text
itself says why, so there is no separate banner (an earlier draft had one and it repeated the sentence).

## How the Coding page works

```text
Coding
  → getCodingStatus()                  on mount: { enabled }. If false, an amber note explains how to turn it on
                                        and the Run button is disabled
  → getCodingQuestions()               the problem list; the first problem is selected automatically
  → getCodingQuestion(id)              prompt, starter code and the two visible example tests;
                                        the editor is filled with the starter code
  → submitCode(id, code)               on "Run tests" → POST /api/coding/questions/{id}/submit
                                        result: status pill, "N of M tests passed", feedback, one row per test,
                                        and the program's output in a collapsed block
```

**Rows say whether a test ran.** Each test comes back with `visible` and `ran`: a visible test shows
`fn(args) returned X (expected Y)`, a hidden one shows only Pass or Fail, and a test that never executed (syntax
error, or code stuck earlier) shows "Not run" instead of a made-up failure.

**The editor** is a plain `<textarea>` styled as code (no editor library). Tab inserts four spaces at the caret;
Shift+Tab is deliberately left alone so keyboard users can still leave the editor. Errors, including the backend's
403 text, are an inline `role="alert"`, and the code and previous result stay on screen.

## How the Study page works

```text
Study
  → getCourses()                on mount, just uses the first course (same pattern as QuizSetup)
  → askStudy(question, courseId)   on submit → POST /api/study/chat
                                    renders response.answer, response.sources (filename, page,
                                    similarity), and a collapsible <pre> showing response.prompt
```

The response says how the answer was made (0.22.0): `used_llm` adds "Written by <model> from your material. Check it
against the sources." under the answer; `notice` shows as an amber status line, with a link to Settings when no model
wrote it. The question box stops at 2000 characters.

**Levels in use (0.22.1).** Quiz Setup's generator offers "My level" (the default) and reports the difficulty used, who
wrote the questions and why some were made on the server. The Tutor marks a model-written explanation as such, keeps the
original passage in a "Show the original passage" disclosure, and shows the reason when a turn was made here instead. The
Study page adds "for your level (…)" under a model-written answer.

**Study plan (0.22.2).** `/plan` (`pages/Plan`, in the sidebar under Track) lists today's tasks with why each is there, what
was practised today and when each topic comes back. On Home, `components/plan/TodayBox` replaces the single "Your next
step" box with the first 3 tasks; if the plan cannot be loaded the old next step shows, and nothing is shown in its place
while it is loading.

**Settings, "AI answers"** (`components/settings/AiAnswers.tsx`): the person's own switch, `GET`/`PUT /api/ai`. Before it
is switched on it says that the question and passages from their documents go to Anthropic. Where the server has no model
there is no switch, except to turn off one that was left on. It is not part of "Reset my preferences".

## How the Tutor page works

```text
Tutor (before a session exists)
  → getCourses() → getWeeks(courseId)   same week checkbox pattern as QuizSetup
  → createTutorSession({ course_id, week_ids })   on "Start tutoring session"
                                                   → POST /api/tutor/sessions

Tutor (session active)
  → local state: turnIndex (which of session.turns is on screen), selectedOption, result, hint
  → turn = session.turns[turnIndex]   renders turn.explanation (the passage) above
                                       turn.question_text + four option buttons
  → submitTutorAnswer(session.id, { selected_answer })   on "Submit answer"
                                                          → POST /api/tutor/sessions/{id}/answer
                                                          → stores the response as `result` AND
                                                            replaces `session` with response.session
                                                            (which already includes the next turn,
                                                            or is status=ended if material ran out)
  → "Continue" button   increments turnIndex to reveal the next turn (already fetched — no extra
                        request), and clears result/selectedOption/hint for the fresh question
  → getTutorHint(session.id)   on "Get a hint" (only while the current turn is unanswered)
                                → POST /api/tutor/sessions/{id}/hint → renders the masked answer
```

The answer buttons double as feedback once `result` is set: the correct option turns green, and a
wrong selection turns red, using the same `is_correct`/`correct_answer` pattern as reviewing a quiz
result — just inline instead of on a separate Results page, since a tutoring session is meant to
give feedback immediately rather than at the end. A "Session complete" screen (no more turns
returned) shows the running `questions_correct`/`questions_asked` tally and offers to start again.

**Errors are inline, not page-replacing** (web 0.1.4): a single `error` string is rendered as a red
`role="alert"` line at the top of the start screen or the session screen, so a failed hint or answer
never wipes the session. It is cleared at the start of the next submit/hint, on Continue, and on "Start
another session". Earlier versions returned only the error text for the whole page; see
[web_log.md](web_log.md) for the history.

## How the Progress page works

```text
Progress
  → getProgress()   GET /api/progress → { total_quizzes, average_score_percentage,
                                           score_trend[], topic_accuracy[] }
  → <ScoreTrendChart points={score_trend} />     one point per completed quiz, in order
  → <TopicAccuracyBars data={topic_accuracy} />  one bar per topic with >=1 answered question
```

Both charts are hand-rolled (SVG for the line chart, plain divs with a CSS `width` percentage for
the bars) rather than pulling in a charting library — the data shapes are simple enough
(a handful of points, a handful of topics) that a dependency wasn't justified. If the data model
grows richer (multiple courses, per-week breakdowns, date-range filtering), revisit that call.

The page also calls `getMemoryProfile()` (`GET /api/memory/profile`, Phase 7) independently of
`getProgress()` — its own `try/catch` swallows failures silently rather than surfacing a second
error banner, since the Learning memory section is a bonus panel, not core to the page loading.
Its "Practice this topic" button is a plain `<Link to="/quiz/setup?topic=...&difficulty=...">`
using the weakest topic and its `recommended_difficulty` — no shared state or context needed, since
`QuizSetup` reads those same query params on mount via `useSearchParams()`.

## Local setup

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173, proxies /api to http://localhost:8000
```

The dev server proxy (in `vite.config.ts`) means the frontend can call relative paths like
`/api/quizzes` regardless of the backend's actual port — no `.env` or CORS config needed for
local development beyond what's already in `backend/.env.example`.

## Checks and tests

```bash
cd frontend
npx tsc -b --noEmit     # type-check (strict, noUnusedLocals, noUnusedParameters)
npm run lint            # oxlint, config in .oxlintrc.json; the project is warning-free
npm test                # vitest run: 406 tests at the last full run (v0.15.4) plus 9 added since (see docs/testing.md); no browser or backend needed
npm run build           # tsc -b && vite build: the production bundle
```

(An earlier version of this file said there was no linter. That was wrong: `oxlint` is configured in
`.oxlintrc.json`, and stage 12 added it to the routine checks.)

### Tests (stage 12)

Vitest in a jsdom environment with Testing Library and `user-event`; config is the `test` block in `vite.config.ts`
and `src/test/setup.ts`. Each test file sits next to the thing it tests. **API modules are mocked** with
`vi.mock('../../services/...')`, so a page is tested against fixtures shaped like the real responses, with no
backend. That is fast and exact about what the page does with a response; it cannot tell you whether the
backend actually sends that shape (the backend's own response-schema tests cover that side).

| File | Tests | What it pins down |
| --- | --- | --- |
| `hooks/useTimer.test.ts` | 15 | countdown, one `onExpire`, no limit, a limit arriving late, **wall-clock deadline (a throttled hidden tab can't slow the exam)**, catch-up on `visibilitychange`, unmount cleanup, latest callback; `formatSeconds` |
| `pages/Quiz/Quiz.test.tsx` | 23 | answers and flags submitted, redirect when already submitted, **a failed submit keeps the exam and answers and allows retry**, auto-submit exactly once at expiry, red timer; **stage 13:** A to D, arrows (no running off either end), F, no shortcuts with Ctrl/Cmd/Alt or in a text box, the progress bar, listener removed on unmount; **stage 14 (review panel):** no panel when everything is answered and nothing is flagged, a panel when anything is unanswered or only flagged, the header button opens it at any time, a jump button goes to that question and closes it, Back and Escape close it and answer/navigation shortcuts do nothing while it is open, a failed submit closes it so the alert shows; **stage 15:** a hidden level-1 heading naming the topic (or plain "Quiz") |
| `components/quiz/ReviewPanel.test.tsx` | 9 | the counts, separate Unanswered and Flagged jump lists, "Submit now" versus "Submit with N unanswered", the all-clear message, disabled while submitting, Back and Escape, **focus moves to "Back to exam" and returns to the opener**, Tab wraps inside the dialog |
| `lib/focusTrap.test.ts` | 6 | wraps last to first and first to last, leaves Tab alone in the middle, pulls stray focus in, skips disabled controls, an empty dialog keeps focus, other keys ignored |
| `test/contrast.test.ts`, `test/classScan.test.ts` | 8, 7 | **stage 15:** every text colour in every component is WCAG AA on its background in the light and the dark theme (the colour maths is pinned to published reference values); the class scanner reads the colours of one class string (variants ignored, opacity backgrounds, large text) |
| `pages/Tutor/Tutor.test.tsx` | 14 | start, week selection, correct and wrong feedback, difficulty up and down wording, **errors stay inline (web 0.1.4)**, hints, end of session |
| `pages/Coding/Coding.test.tsx` | 26 | disabled note, results with visible and hidden tests, **"Not run" rows**, timeout and output, Tab and Shift+Tab, reset, and **late responses are ignored**; **stage 15 (past attempts):** newest first with status and counts, the empty and loading notes, a switch asks for the new problem and drops the old list at once, a finished run reloads the list (a failed run does not), a failed list is an alert and the page still works, and a late list, a late failure, or a run that finishes after switching never touch the other problem's list |
| `services/codingApi.test.ts` | 1 | the past-attempts request goes to the right URL and returns the list as sent |
| `pages/QuizSetup/QuizSetup.test.tsx` | 12 | defaults, weeks, **pre-fill from a link, an unknown topic falls back to "Any topic", the count never exceeds what exists**, the Quiz Agent panel |
| `pages/Assistant/Assistant.test.tsx` | 11 | bubble, badge and reply, example chips, extras per agent, failed run in red, the step log, offline keeps the conversation |
| `pages/Progress/Progress.test.tsx` | 7 | stats, trend points, empty states, memory panel and its practice link, a failing memory call doesn't hide the page |
| `components/layout/Layout.test.tsx` | 29 | every page linked in order in both bars (History and Mistakes included); correct highlight; group headings are not links; the top-bar title per route; Ctrl+K and Cmd+K open the palette, a plain `k` does not, the button opens it, and picking a page goes there; **stage 14:** the theme toggle starts from the saved theme, flips, remembers the choice, and both the desktop and mobile buttons stay in step |
| `lib/theme.test.ts` | 10 | follows the system until a choice is saved, a saved choice beats the system either way round, a junk saved value is ignored, blocked storage, applying to the page root; **stage 15:** "system" is the choice when nothing is saved and choosing it forgets the saved theme, resolving a choice, the watcher reports system changes (and stops when asked), a browser without `matchMedia` |
| `pages/Settings/Settings.test.tsx` | 11 | **stage 15:** the three theme choices and the one in force, choosing each applies and remembers it, "system" follows a live OS change and stops listening on unmount, the goal buttons and their limits, the shortcut list, Reset asks first (Cancel changes nothing, Yes puts theme and goal back and touches nothing else), and the Settings radios and the top-bar toggle share one state |
| `App.test.tsx` | 36 | **stage 15:** every sidebar link and every palette command opens a page (a missing route leaves the body empty), `/settings` shows the Settings page, and a path that is not a page shows "Page not found" inside the layout (it used to be a blank screen) |
| `pages/NotFound/NotFound.test.tsx` | 3 | the heading and the path asked for, a Home link that works, the palette hint |
| `pages/Topics/Topics.test.tsx` | 8 | **stage 16:** counts, the difficulty mix with zeros, and the weeks; the documents note and the singular; sample questions behind "What it asks"; accuracy for a practised topic and "Not practised yet" for the rest; **no false "not practised" when the accuracy cannot be loaded**; the practice links (a difficulty link only where there are questions); the loading note, the failure alert and the empty state |
| `services/quizApi.test.ts` | 1 | the topic overview request goes to the right URL |
| `components/layout/CommandPalette.test.tsx` | 30 | focus, filtering by label and by keyword, every word must match, no-match message, wrap-around arrows, `aria-activedescendant`, Enter, click, Escape, backdrop, reset to the first result, **focus returns**; and the helpers (`filterCommands`, `titleFor`, every command points at a real page); **stage 15:** Tab stays in the palette, titles match whole path segments only |
| `pages/Home/Home.test.tsx` | 13 | the four tiles, dashes before any quiz, the next-step link, recent quizzes as links, the 14-day strip (labels, singular), material counts, a streak of zero, the open-mistakes count as a link to the notebook, today's quizzes (the last day of the strip) counting towards the daily goal, **links still shown and a calm alert when the backend is down** |
| `pages/History/History.test.tsx` | 25 | rows, Mixed topics, Review / Retake / Resume links, filters restart from the top, the topic filter hidden if topics fail, both empty states, Load more (appends, hides at the end, failure keeps the list and can retry), **a slow answer for an old filter is ignored, the old list is hidden while loading, and a late Load more is ignored even after going back to the same filter**; **stage 14 (Export CSV):** every matching quiz is fetched in pages of 100 (not just the ten on screen), the chosen filters apply, a server that runs out early cannot loop forever, a failed export keeps the list and the next try works, no button when there is nothing to export |
| `lib/csv.test.ts` | 8 | plain cells, quoting commas, quotes and line breaks, **text that starts with = + - or @ is defused so a spreadsheet will not run it as a formula** while negative numbers are left alone, the header and rows (empty cells for nulls, "Mixed topics"), the download's file name, byte-order mark (checked on the raw bytes) and cleanup |
| `pages/Mistakes/Mistakes.test.tsx` | 17 | **stage 14:** chips with counts, each mistake with its last answer, the right answer and the explanation, blank answers say so, singular and plural, filtering asks the server and keeps the chips, **a slow answer for an old topic is ignored and the old list is hidden while loading**, practice capped at ten and limited to the chosen topic, the button disabled while starting, a failed start keeps the list and can retry, both empty states, a load failure is an alert not the all-clear |
| `pages/Results/Results.test.tsx` | 21 | score, message per band, time, review shown at once, topic breakdown weakest first, the practice link, filter counts and each filter, the active chip, the all-correct message, correct and wrong marks, flagged label, and a failing review keeping the score; **stage 15:** a hidden level-1 heading |
| `components/dashboard/DailyGoal.test.tsx` | 6 | **stage 14:** starts at one a day, the ring fills in proportion and never runs past full, "reached" the moment the last quiz is done (not one later), raising and lowering remembered across a remount, limits of 1 and 10 |
| `lib/dailyGoal.test.ts` | n/a | the limits (pinned as literals), the account goal, the old browser value carried over once and forgotten, blocked storage, saves in order, a read that waits for them |
| `services/mistakesApi.test.ts` | 4 | an empty or missing topic is not sent, a topic is, the practice request is posted as given |
| `lib/format.test.ts`, `services/dashboardApi.test.ts` | 25, 4 | score bands at their edges, durations, dates, greetings, the Quiz Setup link; empty filters are not sent but an offset of 0 is |
| `test/accessibility.test.tsx` | 16 | **every form control on eight pages has an accessible name** (History added in stage 13, Settings in stage 15), and **each of those pages has exactly one level-1 heading** (stage 15) |

**Testing time.** A self-re-arming timer needs time to pass in small steps, each in its own `act()`, as real time
does. One big jump in a single `act()` batches the updates and lets the timer tick only once, which looks like a
bug in the code but is an artefact of the test. The timer tests therefore advance in 250 ms steps, each in its own
`act()`.

**Late responses.** When a page starts a request and the user does something else before it returns, the response
must be ignored. `Coding.tsx` uses a counter per action (`selectionRef`, `runRef`) for this; the tests resolve a
slow promise *after* the student has moved on and check nothing stale appears.

**Checking the stage 13 tests can fail.** Twenty bugs were injected one at a time (a score band edge, a late Load
more applied, the old list shown for a new filter, the wrong offset, a stale first page applied, "Wrong" including
skipped answers, the breakdown reversed, a practice link for a perfect topic, an inverted filter, shortcuts with
Ctrl, an arrow running past the last question, shortcuts in a text box, a non-wrapping palette, "any word" matching,
Cmd+K ignored, focus not returned, empty filters sent, `0%` before any quiz, "1 quizzes", and a retake link that
invents a topic). **Three slipped through** and each exposed a missing test: the late-Load-more guard (the real hole is
changing the filter and then changing it back while the old request is in flight), the old list being hidden while a
new filter loads, and shortcuts leaving a text box alone. After adding them all twenty were caught, and every
file was restored and compared.

**Checking that the tests can fail.** The four code fixes below were each reverted to their original committed
version and the matching tests failed (and the original timer also failed the Quiz page's auto-submit test); two
accessibility fixes were removed and the sweep failed on exactly those pages. Files were restored and compared.
