# Web Style Guide & Page Map

The permanent record of how StudyForge looks, how its pages connect, and how its charts are drawn.
Every change to the interface updates this file and adds an entry to [web_log.md](web_log.md).

| | |
| --- | --- |
| **Current web version** | `0.1.4` (baseline `0.1.0`, the green "leaf" design pass) |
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
|  > Home       |     page content                                 |
|    Documents  |     max-w-5xl, centered, bg stone-50             |
|    Study      |                                                  |
|    Tutor      |                                                  |
|    Quiz       |                                                  |
|    Progress   |                                                  |
|               |                                                  |
|  (leaf art)   |                                                  |
+---------------+--------------------------------------------------+
  w-60, white, right border leaf-100
```

Mobile (below 768 px): the sidebar is replaced by a fixed top bar.

```text
+----------------------------------+
| [leaf] StudyForge                |   fixed, white, bottom border
| Home  Documents  Study  Tutor -> |   horizontal scroll
+----------------------------------+
|  page content  (pt-28)           |
```

## 5. Site map

```mermaid
flowchart LR
    Home["/ Home"] --> Documents["/documents"]
    Home --> Study["/study"]
    Home --> Tutor["/tutor"]
    Home --> QuizSetup["/quiz/setup"]
    Home --> Progress["/progress"]
    QuizSetup -->|"Start Exam"| Quiz["/quiz/:quizId"]
    Quiz -->|"Submit"| Results["/results/:quizId"]
    Results -->|"Take Another Quiz"| QuizSetup
    Progress -->|"Practice this topic"| QuizSetup
```

The sidebar links to Home, Documents, Study, Tutor, Quiz Setup and Progress from every page; the arrows
above are the in-page journeys.

## 6. Pages

| Route | Page | Since | Width | Data |
| --- | --- | --- | --- | --- |
| `/` | Home | 0.1.0 (Tutor card 0.1.2) | `5xl` | none |
| `/documents` | Documents | 0.1.0 | `2xl` | courses, weeks, documents, upload, delete, search |
| `/study` | Study | 0.1.0 | `2xl` | `POST /api/study/chat` |
| `/tutor` | Tutor | 0.1.2 (inline errors 0.1.4) | `lg` start / `2xl` session | courses, weeks, `/api/tutor/sessions...` |
| `/quiz/setup` | Quiz Setup | 0.1.0 (agent panel 0.1.1, URL pre-fill 0.1.3) | `lg` | topics, courses, weeks, generate-questions, create quiz |
| `/quiz/:id` | Quiz | 0.1.0 | `5xl` | get quiz, submit |
| `/results/:id` | Results | 0.1.0 | `5xl` | result summary, review |
| `/progress` | Progress | 0.1.0 (memory 0.1.3) | `5xl` | `/api/progress`, `/api/memory/profile` |

### Home
Hero card (white, `rounded-2xl`, a `LeafDecoration` in two opposite corners) with title, one sentence
and a "Start a New Quiz" button; below it a two-column grid of five quick-link cards (icon badge, title,
one line).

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

### Quiz Setup
Top: the **Quiz Agent panel** (leaf-50 card: difficulty, how many, optional topic label, "Generate
questions from my documents", then the accepted questions and a collapsible list of rejected
candidates). Below: the manual quiz form (week chips, topic, difficulty, question count with "up to N
available", time limit, "Start Exam"). `?topic=` and `?difficulty=` pre-fill the form.

### Quiz
Top row: "Question N of M, K answered" and the countdown (turns red at 60 s or less). A numbered grid
(current = solid leaf, answered = leaf-50, flagged = amber ring). One question card with a Flag button and
radio rows; Previous / Next, and "Submit Exam" (emerald) on the last question.

### Results
Centered score card (large percentage, correct count, time taken), "Take Another Quiz" and "Review
Answers"; the review loads on demand and shows each question with your answer, the correct one and the
explanation.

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
| 6 | Accessibility not audited | no `focus:`/`focus-visible` classes at all (browser defaults only); Tutor answers are buttons, not a radio group | audit, add visible focus rings, group options |
| 7 | Loading states are plain text | "Loading..." paragraphs | skeleton blocks |
| 8 | No dark mode | no `dark:` classes | later, tokens make it feasible |
| 9 | Charts have no hover detail | numbers only | tooltips |
| 10 | Small-screen check incomplete | verified at one mobile width and 1280 px only | test at 375 px on every page |

## 10. Keeping this file current

When the web changes:

1. Bump the web version (`0.1.x`) and add an entry to [web_log.md](web_log.md): main change,
   challenges and improvements, solutions.
2. Update the matching section here (tokens, components, page, flow or chart) and the "Current web version" row.
3. Add the tag `web-v0.1.x` on the commit and a row to the web table in [versions.md](versions.md).
4. If a page or flow changed, update the Mermaid diagram that shows it.
