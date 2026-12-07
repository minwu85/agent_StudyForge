# Web Style Guide & Page Map

The permanent record of how StudyForge looks, how its pages connect, and how its charts are drawn.
Every change to the interface updates this file and adds an entry to [web_log.md](web_log.md).

| | |
| --- | --- |
| **Current web version** | `0.1.19` (baseline `0.1.0`, the green "leaf" design pass) |
| **Stack** | React 19, TypeScript, Vite, Tailwind CSS v4 (`@theme` tokens in `frontend/src/index.css`), lucide-react |
| **Version history** | [web_log.md](web_log.md) and [versions.md](versions.md) |
| **Overall plan** | [plan.md](plan.md) |

## 1. Design intent

A calm, light, botanical study space: soft greens on warm neutrals, generous white cards, a leaf motif
used sparingly. The reference mood-boards (an LMS dashboard with sidebar navigation, a community
platform with card layouts, and green watercolor leaf artwork) set the direction; the artwork itself
was **not** copied, because those were AI-generated images with garbled text. The leaf motif is an
original hand-drawn SVG (`LeafDecoration`).

Principles in practice:

1. **Green means "this app"; emerald means "correct".** Brand and interactive elements use the `leaf`
   scale; only right/wrong feedback uses `emerald`/`red`, so a green button is never confused with a correct answer.
2. **Honest states.** Stubbed features say so on screen (amber banner on Study, text on the Quiz Agent
   panel); empty charts say "No completed quizzes yet", not a blank box.
3. **One page, one job**, with a persistent sidebar so every page is one click away.
4. **No dependency for simple visuals.** Charts are hand-rolled SVG and CSS.

## 2. Tokens

### Color

Defined once in `index.css` and used as Tailwind classes (`bg-leaf-600`, `text-leaf-800`, ...).

| Token | Hex | Used for | Uses in code |
| --- | --- | --- | --- |
| `leaf-50` | `#f4f7f0` | soft panels: Quiz Agent panel, tutor explanation, selected week chip | 8 |
| `leaf-100` | `#e5edd9` | icon badges, active nav item, difficulty pill, sidebar divider | 6 |
| `leaf-200` | `#cbdcb6` | panel borders, trend-chart area fill | 5 |
| `leaf-300` | `#a9c78c` | card hover border, answered number in quiz grid, decoration wash | 4 |
| `leaf-400` | `#86ae66` | decoration only | 1 |
| `leaf-500` | `#679349` | selected borders, accuracy-bar fill | 6 |
| `leaf-600` | `#4f7838` | primary buttons, brand mark, chart line, score number | 21 |
| `leaf-700` | `#3f5f2e` | primary hover, chart points, panel headings, Quiz Agent button | 19 |
| `leaf-800` | `#344d27` | active nav text, pill text | 5 |
| `leaf-900` | `#2b4021` | reserved, unused so far | 0 |

Neutrals use Tailwind's built-in `stone` (warmer than `slate`): page background `stone-50`, surfaces
`white`, borders `stone-200`/`stone-300`, body text `stone-900`, secondary text `stone-500`/`stone-600`,
placeholders and empty states `stone-400`.

| Meaning | Classes | Where |
| --- | --- | --- |
| Correct / strong | `emerald-50/500/600/700` | correct option, "Submit Exam", strong-topic percentages |
| Wrong / error / weak | `red-50/400/600` | wrong option, error text, weak-topic percentages |
| Caution / hint / stub | `amber-50/200/700` | flagged question, tutor hint, "no LLM connected" banner |

### Dark mode (0.1.13)

`[data-theme='dark']` on the page root (set before first paint by a script in `index.html`, then by `useTheme`)
redefines the colour scales in `index.css`, so components keep using the same classes:

| Scale | Dark values | Why |
| --- | --- | --- |
| `stone-50` to `stone-900` | `#0c0a09`, `#292524`, `#3a3532`, `#4d4743`, `#78716c`, `#a8a29e`, `#d6d3d1`, `#e7e5e4`, `#f5f5f4`, `#fafaf9` | the scale runs from near-black to near-white, so `text-stone-900` is light and `bg-stone-50` is the page |
| `leaf-50` to `leaf-400` | dark green tints (`#1b2616` to `#5a7f43`) | soft panels and borders stay green but dark; `leaf-500` to `leaf-900` are unchanged |
| `red`, `amber`, `emerald` 50 to 200 | dark tints | alert and pill backgrounds |
| `red-600/700`, `amber-600/700/800` | light shades | their text uses are readable; neither is used as a button background |

Overrides by class (because one colour is used both as text and as a solid button): `.bg-white` becomes the card
surface `#1c1917`; `.hover:bg-stone-50` is `#292524`; `.bg-stone-900` and `.bg-stone-800` are black (code blocks, the
Search button); the modal overlay is black at 60%; `.text-leaf-700/800/900` become `#b7d29b`; `.text-emerald-700`
becomes `#6ee7b7`. `text-white` on green buttons is untouched. **Since 0.1.14 contrast is measured, not judged:** a test
(`src/test/contrast.test.ts`) reads this file and Tailwind's colour file, finds every text-colour class in the app and
checks WCAG AA (4.5:1, or 3:1 for large text) against its background in **both** themes. Muted text is `stone-500`
(4.8:1 on white), never `stone-400`; green buttons that carry white text are `emerald-700` (5.5:1); and in dark mode
`.text-leaf-600` is lightened to `#8fb66d` (while leaving green *buttons* alone).

### Focus (0.1.14)

Every control shows a 2 px leaf-green outline (`:focus-visible`, 2 px offset) for keyboard users and none for a mouse
click; in dark mode the outline is the lighter `#8fb66d`. Dialogs (the review panel and the command palette) also
**trap Tab**: it wraps from the last control to the first and back (`lib/focusTrap.ts`).

### Typography

System sans-serif (Tailwind's default stack); **no web font is loaded** (`index.html` has no font links).

| Role | Classes |
| --- | --- |
| Page title | `text-2xl font-bold text-stone-900` (Home hero: `text-3xl`) |
| Section title | `text-lg font-semibold` (Documents) or `text-sm font-semibold text-stone-700` (Progress cards) |
| Body | base / `text-sm` |
| Caption, helper | `text-xs text-stone-500` |
| Eyebrow | `text-sm uppercase tracking-wide text-stone-500` |
| Big number | `text-5xl font-bold text-leaf-600` (score), `text-3xl font-bold` (stats) |
| Monospace | `font-mono` (exam timer, tutor hint) |

### Shape and space

| Token | Use | Count in code |
| --- | --- | --- |
| `rounded-md` | inputs, small buttons, option rows | 29 |
| `rounded-lg` | cards, primary buttons | 18 |
| `rounded-xl` | newer panels (Progress, Home cards, Quiz Agent panel) | 8 |
| `rounded-2xl` | Home hero | 1 |
| `rounded-full` | pills, bar tracks | 3 |

Shell spacing: main area `px-4 py-8 md:px-10`, content centered at `max-w-5xl`, top padding `pt-28` on
mobile to clear the fixed top bar, `md:pt-10` on desktop. Cards use `p-5` (most), `p-6` (question
cards), `p-8` (score card). Shadows are nearly absent (one `hover:shadow-sm`); depth comes from borders.

## 3. Components

| Component | Look | Defined in |
| --- | --- | --- |
| Primary button | `bg-leaf-600 text-white font-medium rounded-lg`, hover `leaf-700`, `disabled:opacity-50` | repeated per page |
| Secondary button | `border border-stone-300 rounded-md hover:bg-stone-50` | Results, Quiz |
| Dark button | `bg-stone-800 text-white rounded-md` | Documents search |
| Text link button | `text-xs/text-sm text-stone-500 underline` | Study prompt toggle, Tutor hint |
| Inputs / selects | `rounded-md border border-stone-300 px-3 py-2` | repeated per page |
| Week chip | checkbox in a bordered row; selected `border-leaf-500 bg-leaf-50` | Quiz Setup, Tutor start |
| Pill | `rounded-full bg-leaf-100 text-leaf-800 px-3 py-1` (difficulty); status pill per document state | Tutor, Documents |
| Card | `rounded-lg/xl border border-stone-200 bg-white p-5` | everywhere |
| Callout | tinted bg + border: leaf (info/agent), amber (caution/stub) | Quiz Agent, Study, Progress |
| Option row | full-width row; states: idle, selected (`leaf`), correct (`emerald`), wrong (`red`) | Quiz, Tutor |
| Message bubble | `bg-leaf-600 text-white rounded-lg px-4 py-2`, right-aligned, max 85 percent wide | Assistant |
| Agent badge | `rounded-full bg-leaf-100 text-leaf-800 text-xs px-3 py-1` naming the agent that answered | Assistant |
| Run log | `<details>` with `text-xs text-stone-500`; one line per step, failed steps in `red-600` | Assistant |
| Example chip | `rounded-full border border-leaf-200 bg-leaf-50 text-xs text-leaf-800`, fills and sends a sample request | Assistant |
| Code editor | `<textarea>` as code: `bg-stone-900 text-stone-100 font-mono text-sm rounded-lg p-4`, focus ring `leaf-500`; Tab indents, Shift+Tab leaves | Coding |
| Result pill | `rounded-full border text-xs`: passed `emerald-50/700`, failed and error `red-50/700`, timed out `amber-50/700` | Coding |
| Test row | label (`Pass` emerald, `Fail` red, `Not run` stone-400) then the call in `font-mono text-xs`; label text, never color alone | Coding |
| Warning note | `rounded-xl border-amber-200 bg-amber-50 text-amber-800`, `role="note"`, for a switched-off or risky feature | Coding |
| Nav item | icon + label; active `bg-leaf-100 text-leaf-800`, idle `text-stone-600` hover `stone-100` | `Layout.tsx` |
| Icon badge | `h-10 w-10 rounded-lg bg-leaf-100 text-leaf-700` | Home cards |
| `LeafDecoration` | SVG wash + leaf silhouettes, `corner="bottom-left" \| "top-right"` (rotated 180 degrees), `aria-hidden` | sidebar foot, Home hero |

Only `Layout`, `LeafDecoration` and the two chart components are shared components; buttons, cards and
inputs are repeated class strings (see the backlog in section 9).

## 4. Layout

Desktop (`md` and up, 768 px):

```text
+---------------+--------------------------------------------------+
| [leaf] StudyForge                                                |
|               |                                                  |
|  > Home       | Home                         [ Search  Ctrl K ]  |  top bar (0.1.8)
|  LEARN        |--------------------------------------------------|
|    Assistant  |     page content                                 |
|    Documents  |     max-w-5xl, centered, bg stone-50             |
|    Study      |                                                  |
|    Tutor      |                                                  |
|  PRACTICE     |                                                  |
|    Quiz       |                                                  |
|    Coding     |                                                  |
|  TRACK        |                                                  |
|    History    |                                                  |
|    Progress   |                                                  |
|  (leaf art)   |                                                  |
+---------------+--------------------------------------------------+
  w-60, white, right border leaf-100; group headings are small
  uppercase labels, not links; the top bar is sticky and shows the
  page title (Exam and Results get their own titles)
```

**Command palette (0.1.8).** Ctrl or Cmd + K (or the Search button) opens a centered box over a dimmed backdrop:
a search field, then a list of pages and actions. Arrow keys move (wrapping), Enter goes, Escape or a click
outside closes, and focus returns to where it was. Every word typed must match the label or its keywords, so
"pdf" finds "Upload a document". Commands live in `components/layout/navigation.ts` next to the sidebar groups.

Mobile (below 768 px): the sidebar is replaced by a fixed top bar.

```text
+----------------------------------+
| [leaf] StudyForge                |   fixed, white, bottom border
| [leaf] StudyForge      [Search]  |   Search opens the palette
| Home  Assistant  Documents  ...  |   horizontal scroll, flat links
+----------------------------------+
|  page content  (pt-28)           |
```

## 5. Site map

```mermaid
flowchart LR
    Home["/ Home"] --> Assistant["/assistant"]
    Home --> Documents["/documents"]
    Home --> Study["/study"]
    Home --> Tutor["/tutor"]
    Home --> QuizSetup["/quiz/setup"]
    Home --> Coding["/coding"]
    Home --> Progress["/progress"]
    Home --> History["/history"]
    Home --> Mistakes["/mistakes"]
    Home --> Settings["/settings"]
    Home --> Topics["/topics"]
    Topics -->|"Practice a topic or one level"| QuizSetup
    Home -->|"Your next step: review"| Mistakes
    Mistakes -->|"Practice N questions"| Quiz
    Home -->|"Your next step"| Quiz
    History -->|"Review"| Results
    History -->|"Retake (pre-filled)"| QuizSetup
    History -->|"Resume"| Quiz
    Assistant -->|"Open the Tutor page"| Tutor
    Assistant -->|"Build a quiz, Practice a topic"| QuizSetup
    QuizSetup -->|"Start Exam"| Quiz["/quiz/:quizId"]
    Quiz -->|"Submit"| Results["/results/:quizId"]
    Results -->|"Take Another Quiz, Practice the weakest topic"| QuizSetup
    Progress -->|"Practice this topic"| QuizSetup
```

The sidebar links to Home, Assistant, Documents, Study, Tutor, Topics, Quiz Setup, Mistakes, Coding, History, Progress and Settings from every
page (and the palette reaches all of them from the keyboard); the arrows above are the in-page journeys. An unknown path shows "Page not found" with a link back to Home; it is a safety net, so it is not drawn.

## 6. Pages

| Route | Page | Since | Width | Data |
| --- | --- | --- | --- | --- |
| `/` | Home | 0.1.0 (dashboard 0.1.8, goal 0.1.11) | `5xl` | `GET /api/dashboard` |
| `/history` | History | 0.1.8 (export 0.1.12) | `5xl` | `GET /api/history`, `/api/questions/topics` |
| `/mistakes` | Mistakes | 0.1.9 | `5xl` | `GET /api/mistakes`, `POST /api/mistakes/practice` |
| `/topics` | Topics | 0.1.19 | `3xl` | `GET /api/questions/topics/overview`, `/api/progress` (accuracy) |
| `/settings` | Settings | 0.1.15 | `2xl` | none: theme and daily goal in `localStorage` |
| any other path | Page not found | 0.1.16 | `xl` | none |
| `/assistant` | Assistant | 0.1.5 | `2xl` | courses, `POST /api/agent/chat` |
| `/coding` | Coding | 0.1.6 (past attempts 0.1.17) | `5xl`, two columns from `md` | `/api/coding/status`, `/questions`, `/questions/{id}`, `POST .../submit`, `GET .../submissions` |
| `/documents` | Documents | 0.1.0 | `2xl` | courses, weeks, documents, upload, delete, search |
| `/study` | Study | 0.1.0 | `2xl` | `POST /api/study/chat` |
| `/tutor` | Tutor | 0.1.2 (inline errors 0.1.4) | `lg` start / `2xl` session | courses, weeks, `/api/tutor/sessions...` |
| `/quiz/setup` | Quiz Setup | 0.1.0 (agent panel 0.1.1, URL pre-fill 0.1.3) | `lg` | topics, courses, weeks, generate-questions, create quiz |
| `/quiz/:id` | Quiz | 0.1.0 (review panel 0.1.10, hidden heading 0.1.18) | `5xl` | get quiz, submit |
| `/results/:id` | Results | 0.1.0 (ring, topics and filters 0.1.8, hidden heading 0.1.18) | `5xl` | result summary, review |
| `/progress` | Progress | 0.1.0 (memory 0.1.3) | `5xl` | `/api/progress`, `/api/memory/profile` |

### Home
Since 0.1.8 a dashboard. Hero card (white, `rounded-2xl`, a `LeafDecoration` in two opposite corners) with a
time-of-day greeting, the title and a **"Your next step"** card (a leaf-tinted panel with one suggestion and a
"Go" button; it comes from the backend's rules). Below: four stat tiles (day streak, quizzes this week, average
score, best score; a dash instead of `0%` before any quiz), then two columns: **Recent quizzes** (score pills,
each a link to its results) beside the **Last 14 days** strip (one square per day, four shades of leaf) and a
**Your material** card (now including "Mistakes to review", a link). Since 0.1.11 a **Today's goal** card sits above the strip: a 72 px ring with `done/goal` inside, a sentence ("2 more quizzes to go today." or "Goal reached. Well done."), and a row with the goal and minus/plus buttons (1 to 10, kept in the browser). Last, a "Jump to" grid of all nine sections. If the dashboard call fails the page keeps
the hero's "Start a New Quiz" button and the Jump-to grid and shows an amber alert.

Score colours (`lib/format.ts`): 70 and above emerald, 40 to 69 amber, below 40 red; the number is always shown,
so colour is never the only signal.

### History
Heading, a "Show" select (All, Completed, In progress) and a "Topic" select (hidden if topics can't load), and
"Showing N of M". One white card per quiz: topic (or "Mixed topics"), date, size, difficulty, time taken, a score
pill with "x of y correct" or an amber "In progress" pill; then **Review** and **Retake** (completed) or
**Resume** (unfinished). "Load more" at the bottom. Empty states differ: "You have not taken a quiz yet" versus
"No quizzes match these filters". Since 0.1.12 an **Export CSV** button sits beside "Showing N of M" (hidden when there is nothing to export); it fetches every quiz matching the filters and downloads `studyforge-history.csv`.

### Mistakes
Heading and one line of explanation ("Answer one correctly in a later quiz and it leaves this list"), topic chips (`All (n)` and one per topic, `aria-pressed`, shown with `role="group"`), a leaf-tinted bar with "N questions to review" and the **Practice N questions** button (up to ten; "Starting..." while it works), then one white card per question: topic pill, difficulty, "Wrong once" or "Wrong N times, last on <date>", the question, "Your last answer" in red (or "You left this one blank last time"), "Correct answer" in emerald and the explanation. Empty state: "Nothing to review. Nicely done." (or "No open mistakes in <topic>") with a Take a quiz button. Errors are inline alerts and never replace the list.

### Topics (0.1.19)
One column, `max-w-3xl`: the heading, one line of explanation, then one white card per topic.

```text
Topics
What the question bank covers, topic by topic ...

+ Machine Learning ----------------------- Your accuracy [85%] over 20 answers +
|  6 questions, 2 made from your documents                                     |
|  [Easy 2] [Medium 3] [Hard 1]                                                |
|  Taught in Week 2: Supervised Learning; Week 3: ...                          |
|  > What it asks                       (a list of sample question texts)      |
|  [ Practice Machine Learning ]   Easy only   Medium only   Hard only         |
+------------------------------------------------------------------------------+
```

The difficulty chips always show all three levels (a zero is muted text), and a "... only" link exists only for a level
that has questions. A topic never practised says "Not practised yet"; if the accuracy cannot be loaded, the card says
nothing about it rather than claim that. Every link opens Quiz Setup pre-filled (`?topic=&difficulty=`).

### Settings (0.1.15)
One column, `max-w-2xl`, four cards on `bg-white`:

```text
Settings
Kept in this browser only. There are no accounts yet, so nothing is sent anywhere.

+ Appearance ----------------------------------------------+
|  ( ) Light              Always light                     |
|  ( ) Dark               Always dark                      |
|  (o) Match my system    Follows your OS, even while open |
+ Daily goal ----------------------------------------------+
|  [-]   3 quizzes a day   [+]       (1 to 10)             |
+ Keyboard shortcuts --------------------------------------+
|  Ctrl or Cmd + K   Open the command palette ...          |
|  A, B, C, D        Answer the current exam question      |
+ Reset ----------------------------------------------------+
|  [ Reset my preferences ]  ->  Reset your preferences?    |
|                                [Yes, reset] [Cancel]      |
+----------------------------------------------------------+
```

"Match my system" stores nothing, so the page follows the operating system and changes with it live. The theme state
is one shared provider, so the top-bar toggle and these radios are always in step. Reset puts the theme back to
"system" and the goal back to 1 after a confirmation; it touches nothing else.

### Page not found (0.1.16)
Any path that is not a page renders inside the normal layout (sidebar, top bar, search): an `h1` "Page not found", the
path that was asked for in a code chip, a green "Go to Home" button and a hint to press Ctrl K. Before 0.1.16 the
screen was blank.

### Assistant
A conversation, newest at the bottom, then the input. Each exchange is a right-aligned green message
bubble followed by a white card: an agent badge, the reply, extras for that agent, and a collapsed
"How this was handled" list of the run's steps.

```text
                                        [ Quiz me with 3 hard questions ]   <- leaf-600 bubble, right
+--------------------------------------------------------------+
| (Quiz Agent)                                    <- leaf-100 pill
| Generated 2 of 3 hard question(s) from your material ...
|  - A binary heap stores elements in an _____ so ...
|  Build a quiz with these questions                <- leaf-700 link
|  > How this was handled (run #3)                  <- details, xs, stone-500
|      1. classify - classify_intent - 0 ms - intent=quiz
|      2. route - quiz_agent - 0 ms - routed to quiz_agent
|      3. tool - generate_questions - 41 ms - course_id=1, difficulty='hard', count=3
+--------------------------------------------------------------+
[ Ask in plain words...                         ] [ Send ]
 (Explain how a binary heap works) (Quiz me ...) (Teach me ...) (What are my weakest topics?)
```

Extras by agent: Study shows source lines (file, page, match %); Quiz lists the generated questions and
links to Quiz Setup; Tutor links to `/tutor`; Learning memory shows weak (red) and strong (emerald) topics and a
"Practice <topic>" link. A failed run shows its reply in `red-600` and the failed step in red. Errors
(backend offline) are an inline alert above the conversation, which stays on screen.

### Documents
Upload card (week select, file input, full-width primary button) then the document list; each row shows
filename, page and chunk counts, an amber note when scanned pages were skipped (OCR not implemented), the
error text if processing `failed`, a status pill (`pending`, `processing`, `ready`, `failed`) and a quiet
"Delete" link. Below, "Search your material": input plus dark button, results as cards with filename, page and a
similarity percentage.

### Study
One input and an "Ask" button. After an answer: an amber banner while generation is stubbed, the answer
card, a Sources list (filename, page, match %), and a link that reveals the exact prompt in a dark `pre`.

### Tutor
Three screens in one route: **start** (explainer, week chips, Start button), **session**, **complete**.

```text
Question 3 - 2/2 correct                       [ Difficulty: Medium ]
+--------------------------------------------------------------+
| Explanation - lecture.pdf, page 4          (leaf-50 panel)    |
| ...the passage from your own document...                      |
+--------------------------------------------------------------+
+--------------------------------------------------------------+
| The _____ is used to ...                                      |
|  [ A. ... ]   [ B. ... ]   [ C. ... ]   [ D. ... ]            |
|  Hint: h__p                                                   |
|  [ Submit answer ]   Get a hint                               |
+--------------------------------------------------------------+
after submitting: option turns green (correct) / red (wrong), message,
"Difficulty increased to Hard...", and a Continue button
```

Errors (backend offline, a failed hint or answer) appear as an inline `text-sm text-red-600` message
(`role="alert"`) at the top of the current screen; the rest of the page stays usable (since 0.1.4).

### Coding
Two columns from `md` up (problem list on the left, work area on the right); stacked on a phone.

```text
+------------------+--------------------------------------------------------+
| (Sum of even)  <- selected: leaf-500 border, leaf-50      Sum of even numbers
|  Easy            | Write sum_even(numbers) that returns the sum of ...      |
| (Palindrome)     | Examples                                                 |
|  Medium          |   sum_even([1,2,3,4]) -> 6                               |
| (FizzBuzz)       |   sum_even([]) -> 0                                      |
| (Reverse words)  +--------------------------------------------------------+
|                  | Your code            [dark editor, monospace, 12 rows]   |
|                  |  def sum_even(numbers):                                  |
|                  |      ...                                                 |
|                  | [ Run tests ]  Reset to starter code   Tab indents ...    |
|                  +--------------------------------------------------------+
|                  | (Failed)  2 of 5 tests passed          41 ms             |
|                  | 2 of 5 tests passed. Test 1: for input [[1,2,3,4]] ...   |
|                  |  Fail  sum_even([1,2,3,4]) returned 10 (expected 6)      |
|                  |  Pass  sum_even([]) returned 0                           |
|                  |  Fail  Hidden test 3                                     |
|                  |  > Program output                                        |
+------------------+--------------------------------------------------------+
```

If the backend has code execution switched off, an amber note at the top explains how to enable it and the Run
button is disabled. A syntax error or a hang shows every test that never executed as "Not run" rather than as a
failure. Errors (backend offline) are an inline alert; the code and previous result stay on screen.

Since 0.1.17 a **Past attempts** card sits under the result: one row per earlier run of this problem, newest first (a
status pill, "N of M tests", the date). It says "Loading attempts…", "No attempts yet" or an alert if the list
cannot be loaded, and it reloads after every finished run.

### Quiz Setup
Top: the **Quiz Agent panel** (leaf-50 card: difficulty, how many, optional topic label, "Generate
questions from my documents", then the accepted questions and a collapsible list of rejected
candidates). Below: the manual quiz form (week chips, topic, difficulty, question count with "up to N
available", time limit, "Start Exam"). `?topic=` and `?difficulty=` pre-fill the form.

### Quiz
Top row: "Question N of M, K answered" and the countdown (turns red at 60 s or less). A numbered grid
(current = solid leaf, answered = leaf-50, flagged = amber ring). One question card with a Flag button and
radio rows; Previous / Next, and "Submit Exam" (emerald) on the last question. Since 0.1.8: a thin progress bar
(answered of total), "N flagged" beside the counts, and a one-line keyboard hint (A to D answer, arrow keys move,
F flags). Since 0.1.10 a **Review & submit** button in the header opens the **review dialog** (`role="dialog"`, centred card on a dimmed backdrop): "Ready to hand in?", "X of Y answered, K flagged", an Unanswered list and a Flagged list of numbered jump buttons, then **Back to exam** and **Submit now** or **Submit with N unanswered**. "Submit Exam" opens it only when something is unanswered or flagged.

### Results
Since 0.1.8: a centered card with a **score ring** (an SVG arc coloured by band, with the number in the middle),
the correct count, a one-line message for the band and the time taken, and the buttons "Take Another Quiz",
"Practice <weakest topic>" (only if some topic was not perfect) and "All quizzes". Under it a **By topic** card
(bars, weakest first), then the **Review** with filter chips: All, Wrong, Flagged and Unanswered, each with its
count and `aria-pressed`. A wrong answer is one that was answered and not correct; a skipped question is only
"Unanswered". The review loads with the page; if only the review fails the score stays and an alert appears.

### Progress
Two stat cards, the score-over-time chart, accuracy by topic, then (once there is data) the **Learning
memory** panel and a "Recent mistakes" card. See the chart specs in section 8.

## 7. User flows

### The learning loop

```mermaid
flowchart TD
    A["Upload lecture PDFs on Documents"] --> B["Study: ask a question"]
    A --> C["Tutor: read a passage, answer, get feedback"]
    A --> D["Quiz Setup: generate questions with the Quiz Agent"]
    D --> E["Quiz: take a timed exam"]
    E --> F["Results: score and review"]
    F --> G["Progress: charts and Learning memory"]
    G -->|"Practice this topic"| H["Quiz Setup pre-filled with the weakest topic"]
    H --> E
    AS["Assistant: ask in plain words"] --> B
    AS --> C
    AS --> D
    AS --> G
```

### Finding things from the keyboard (0.1.8)

```mermaid
flowchart TD
    K["Ctrl or Cmd + K, or the Search button"] --> P["Palette opens, search box focused"]
    P --> T["Type: every word must match a label or keyword"]
    T --> A["Arrow keys move, wrapping at both ends"]
    A --> E{"Enter, click, or Escape?"}
    E -->|"Enter or click"| G["Go to the page, palette closes"]
    E -->|"Escape or backdrop"| C["Closes, focus returns to where it was"]
```

### Handing in an exam (0.1.10)

```mermaid
flowchart TD
    S["Submit Exam, or Review & submit in the header"] --> Q{"Anything unanswered or flagged?"}
    Q -->|"No, and it was Submit Exam"| H["Hand in at once"]
    Q -->|"Yes, or the header button"| P["Review dialog: counts, unanswered list, flagged list"]
    P -->|"Number button"| J["Jump to that question, dialog closes"]
    P -->|"Back to exam or Escape"| B["Dialog closes, nothing changed"]
    P -->|"Submit now or Submit with N unanswered"| H
    H -->|"Fails"| E["Dialog closes, alert shown, every answer still there"]
    H -->|"Works"| R["Results"]
```

### Fixing mistakes (0.1.9)

```mermaid
flowchart TD
    Q["Quiz: answer a question wrongly"] --> M["Mistakes: it appears, with your answer and the right one"]
    M -->|"Practice N questions"| X["A normal quiz made from those questions"]
    X -->|"Answer correctly"| C["It leaves the list"]
    X -->|"Answer wrongly again"| M
```

### Tutor session

```mermaid
stateDiagram-v2
    [*] --> Start
    Start --> Reading : session created
    Reading --> Reading : get a hint
    Reading --> Feedback : submit answer
    Feedback --> Reading : Continue, next turn
    Feedback --> Complete : no material left
    Complete --> Start : start another session
    Complete --> [*]
```

### Quiz Agent panel

```mermaid
flowchart TD
    A["Pick weeks below, then difficulty, count, optional topic label"] --> B["Click Generate questions"]
    B --> C["Button shows Generating..."]
    C --> D{"Request succeeded?"}
    D -->|"no"| E["Red message: check the weeks have processed documents"]
    D -->|"yes"| F["Summary: N of M accepted, R rejected"]
    F --> G["List of accepted questions"]
    F --> H["Collapsible reasons for rejected candidates"]
    G --> I["Topic and week counts refresh in the form below"]
    I --> J["Start Exam with the new questions included"]
```

### From a quiz to a recommendation

```mermaid
sequenceDiagram
    actor S as Student
    participant Q as Quiz page
    participant API as FastAPI
    participant M as memory_service
    participant P as Progress page
    S->>Q: Submit Exam
    Q->>API: POST submit quiz
    API->>M: record_quiz_result
    M-->>API: profiles and mistakes updated
    API-->>Q: scored quiz
    S->>P: open Progress
    P->>API: GET memory profile
    API-->>P: weak, strong, recommendation, mistakes
    S->>P: click Practice this topic
    P->>S: Quiz Setup opens with topic and difficulty pre-filled
```

### Asking the Assistant

```mermaid
sequenceDiagram
    actor S as Student
    participant A as Assistant page
    participant API as FastAPI
    participant O as orchestrator
    participant T as ToolRegistry
    S->>A: types a request or taps an example chip
    A->>API: POST agent chat
    API->>O: handle message
    O->>O: classify intent, then route to an agent
    O->>T: call tools by name
    T-->>O: results, each call logged as a step
    O-->>API: reply, data, steps
    API-->>A: run id, agent, reply, steps
    A->>S: message bubble, agent badge, reply, extras
    S->>A: opens How this was handled
    A->>S: classify, route and tool steps with timings
```

### Running code on the Coding page

```mermaid
stateDiagram-v2
    [*] --> Checking
    Checking --> Disabled : status enabled is false
    Checking --> Editing : status enabled is true
    Disabled --> Disabled : Run button stays disabled
    Editing --> Running : Run tests
    Running --> Passed : all tests pass
    Running --> Failed : some tests fail
    Running --> Error : syntax error, crash or too much output
    Running --> TimedOut : stopped at the time limit
    Running --> Editing : backend unreachable, inline alert
    Passed --> Editing : edit and run again
    Failed --> Editing : edit and run again
    Error --> Editing : edit and run again
    TimedOut --> Editing : edit and run again
```

## 8. Charts

All charts are hand-rolled (SVG or CSS), use one hue (`leaf`) for data and neutrals for scaffolding,
print the number next to the mark, and show a sentence when there is no data.

### Score over time (`components/progress/ScoreTrendChart.tsx`)

One point per completed quiz in completion order; y is score percent.

```text
100 |
 75 |                 o----o
 50 |         o------/
 25 |   o----/
  0 +------------------------------
      quiz 1   2    3    4   ...
```

| Property | Value |
| --- | --- |
| Canvas | `viewBox 0 0 600 180`, padding 24, rendered `w-full h-44` |
| Gridlines | at 0, 25, 50, 75, 100; `stone-200`, 1 px; labels 9 px `stone-400` |
| Area | `leaf-200` at 0.4 opacity |
| Line | `leaf-600`, 2.5 px, rounded joins |
| Points | radius 3.5, `leaf-700` |
| One point | centered horizontally |
| Empty | "No completed quizzes yet." |

### Accuracy by topic (`components/progress/TopicAccuracyBars.tsx`)

```text
Databases                         80% (5)
[##########################.......]
```

| Property | Value |
| --- | --- |
| Row | topic name left (`stone-700`); right `pct%` (`stone-500`) and attempts in parentheses (`stone-400`) |
| Track | `h-2 rounded-full bg-stone-100` |
| Fill | `bg-leaf-500`, width = accuracy clamped to 2 to 100 percent |
| Spacing | `space-y-3` |
| Empty | "No answered questions yet." |

The bars are not colored by threshold; weak versus strong is shown in the Learning memory panel instead.

### Learning memory (Progress panel)

A `leaf-50` card with a recommendation line and a "Practice this topic" button; two columns of
topic names with percentages, weak in `red-600`, strong in `emerald-700`; below it a plain list of the
10 most recent mistakes ("picked B, correct was C"). Weak means under 70 percent accuracy.

## 9. Known gaps and improvement backlog

Honest list of what is not good enough yet, in rough priority order. Items are scheduled into web
versions in [web_log.md](web_log.md).

| # | Gap | Evidence | Idea |
| --- | --- | --- | --- |
| 1 | No screenshots of the real pages in the docs | Docker blocks the backend, so pages can't load data | capture each page once Docker runs; store in `docs/screenshots/` |
| 2 | Radius and width scales are inconsistent | five radius values; page widths `lg`, `2xl`, `5xl` | pick a scale, apply it page by page |
| 3 | No shared `Button`, `Card`, `Input` components | same class strings repeated on every page | extract after the scale is fixed |
| 4 | Trend chart stretches | `preserveAspectRatio="none"` can turn point circles into ovals | size the viewBox from the container |
| 5 | Duplicate SVG id | each `LeafDecoration` defines `id="leafWash"`, and a page can show three | use `useId()` |
| 6 | Accessibility only partly done | **done in 0.1.7:** every form control on six pages has an accessible name (a test enforces it). **0.1.8:** palette and stat tiles have proper roles. **0.1.14:** visible focus rings, an automated contrast check in both themes, and Tab trapped in dialogs. **0.1.18:** every page has exactly one level-1 heading (a test enforces it). **Still open:** Tutor answers are buttons, not a radio group; the contrast check reads class names, not pixels | group the Tutor options; add a real screen-reader pass |
| 7 | Loading states are plain text | "Loading..." paragraphs; **still open after stage 15** | skeleton blocks |
| 8 | Dark mode is judged by eye | **done in 0.1.13:** a toggle and scale-redefining CSS (see section 2). **Contrast measured in 0.1.14** (a test, both themes). **Still open:** a few class overrides exist because one colour serves as text and as a button | give surfaces and text their own tokens |
| 9 | Charts have no hover detail | numbers only | tooltips |
| 10 | Small-screen check incomplete | verified at one mobile width and 1280 px only (the Assistant was also checked at 375 px) | test at 375 px on every page |
| 11 | Assistant conversation is lost on refresh | held in component state; the run log is stored by the backend but nothing reads it back | load recent runs from `GET /api/agent/runs` |
| 12 | Assistant has never shown a real answer from a live backend | checked only against a mock serving real orchestrator output | re-check once Docker runs, and screenshot it |
| 13 | No typing or progress indication beyond the button label | the Send button says "Working..." | a pending message bubble |
| 14 | The code editor is a bare textarea | no line numbers, syntax highlighting or error line marker; Tab is captured (Shift+Tab leaves) | consider a lightweight editor component once it is worth a dependency |
| 15 | Coding submission history has no page | **done in 0.1.17:** a Past attempts card under each problem. The list shows the outcome only, not the code that was submitted | store and show the submitted code so a student can reopen an old attempt |
| 16 | The Coding page has never run against a real backend | checked against a mock running the real grader | re-check once Docker runs, and screenshot it |
| 17 | History covers quizzes only | tutor sessions and coding submissions are stored but have no history page | add tabs once there is a reason to look back at them |
| 18 | The palette is a go-to box, not a content search | it can't find a question or a passage | could query `/api/study/chat` or the question bank later |
| 19 | The daily goal and the theme are per browser | both live in `localStorage`; there is no user model | move them to the server when accounts exist |
| 20 | CSV export is for the history only | Mistakes and Progress have no export | reuse `lib/csv.ts` |
| 21 | The review dialog does not trap Tab | **done in 0.1.14:** `trapTab` in the review dialog and the command palette | none |
| 22 | Settings are per browser and there is no server copy | the theme, the goal and the reset all live in `localStorage` | move to the server when accounts exist (same as 19) |
| 23 | Skeleton loaders were skipped in stage 15 | cosmetic, and the stage already held five steps | do with item 7 |
| 24 | Topic labels are free text | a typo on a question makes a new topic card, and the page shows them all | validate or merge labels when questions are created |

### Behaviour conventions (added in 0.1.7, enforced by tests)

- **Errors are inline.** A failed action shows a `role="alert"` message and leaves what the student has on screen
  (answers, code, session). Only a failed *initial load* may replace the page.
- **Late responses are ignored.** A response is applied only if it belongs to the latest request for that action.
- **Timers use a deadline**, not tick counts, so background tabs cannot stretch an exam.
- **Every control has a name** (`<label htmlFor>` or `aria-label`); a placeholder is not a name.
- **Shortcuts never take over typing**: they ignore text fields and Ctrl, Cmd or Alt combinations (0.1.8).
- **A pending result belongs to the filter that asked for it**, and is shown only for that filter (0.1.8, History).
- **Pages that depend on one call still show their links** if it fails (Home, 0.1.8).
- **Dialogs manage focus**: it moves in on open, returns to the opener on close, Escape closes, and page shortcuts are off while one is open (0.1.10).
- **Settings kept in `localStorage` survive blocked storage and junk values**, falling back to a default (daily goal and theme, 0.1.11 and 0.1.13).
- **Text contrast is measured**: every text colour must reach WCAG AA on its background in both themes, or the contrast test fails (0.1.14).
- **Dialogs trap Tab** as well as managing focus (0.1.14), and keyboard focus is always visible.
- **Every page has one level-1 heading**, hidden where the design shows a ring or a timer instead (0.1.18).
- **An unknown path never shows a blank screen** (0.1.16).
- **Meaning never rides on colour alone**: scores, goals and mistakes always carry a number or a word as well (0.1.8 onwards).

## 10. Keeping this file current

When the web changes:

1. Bump the web version (`0.1.x`) and add an entry to [web_log.md](web_log.md): main change,
   challenges and improvements, solutions.
2. Update the matching section here (tokens, components, page, flow or chart) and the "Current web version" row.
3. Add the tag `web-v0.1.x` on the commit and a row to the web table in [versions.md](versions.md).
4. If a page or flow changed, update the Mermaid diagram that shows it.
