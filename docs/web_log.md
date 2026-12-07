# Web Log

Version history of the StudyForge web interface: what changed, what was hard, how it was solved.
Newest first. The style itself (tokens, pages, flows, charts) lives in [web_design.md](web_design.md);
how versions map to git tags and commits is in [versions.md](versions.md).

**Rules:** versions start at `0.1.0` and every web improvement bumps the number (`0.1.1`, `0.1.2`, ...).
Each web version is a git tag `web-v0.1.x`. Update this file in the same commit as the web change.

**Adding an entry** (copy this shape):

```markdown
## 0.1.x - Short title (YYYY-MM-DD)
Tag `web-v0.1.x` | Commit `abc1234` | Ships with `v0.N` | Verified: <how, or "type-check only">
### Main change
- ...
### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
```

---

## Next candidates

Nothing is in progress. The prioritized backlog (screenshots once Docker runs, a consistent radius and
width scale, shared `Button`/`Card` components, chart distortion, accessibility audit) is in
[web_design.md](web_design.md) section 9; each item becomes a numbered web version when it ships.

---

## 0.1.19 - A Topics page (2026-12-07)

Tag `web-v0.1.19` | Commit: the one this tag points at (also `v0.16.2`) | Ships with `v0.16.2` | Verified: **targeted** (see [testing.md](testing.md)): 9 new tests, and the 156 tests related to the changed files pass; `tsc`, `oxlint`, build; 13 injected bugs, all caught first time; checked in the browser against the real API (desktop, dark mode at 375 px, and a click-through to a pre-filled quiz)

### Main change
- A **Topics** page at `/topics` (sidebar group "Practice", a card on Home, and a palette command) that answers "what is in
  each topic?": the number of questions, how many are easy, medium and hard (zeros shown), which week teaches it,
  how many were made from your own documents, and a **"What it asks"** list of sample questions.
- It also shows **your accuracy** for each topic (from the Progress data), and links to practise the topic, or only its
  easy, medium or hard questions (a link only appears for a level that has questions). The links pre-fill Quiz Setup.
- It is the in-app side of the new [topics.md](topics.md), which breaks the project's one-line description into small topics.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| **A wrong claim I nearly shipped:** the accuracy comes from a second request. If it failed, every topic would have said "Not practised yet", which is false for a topic the student has practised | "Unknown" and "none yet" are different states: the accuracy is `null` until it arrives (and for good if it fails), and a card says nothing in that case. A test makes the request fail and checks the words never appear; an injected bug that treats unknown as unpractised is caught |
| Samples could leak answers | The endpoint sends the question text only, and a backend test checks the response contains no answer or explanation (see [backend.md](backend.md)) |
| A topic with no easy, medium or hard questions | The backend sends `0`, never a missing key, so the page always draws three counts, and only links to levels that have questions |
| My first tests failed: they looked up a card before the data had loaded | A test bug, not a page bug: the helper now waits for the card to exist |
| **The targeted run earned its keep:** it ran Home's tests because the page imports the same navigation, and one failed: Home's "Jump to" list now has a Topics card | Updated that one expectation. A full run was not needed to find it, which is the point of `vitest related` |
| The real API showed accuracy as `84.6%`, with a decimal, where my test data had whole numbers | Not a bug: Progress and the Assistant print the value as the server sends it, so Topics matches them |
| The new API call is mocked in every page test, so a wrong URL would pass them all | A one-test file for the call, like the other API modules have; an injected wrong URL is caught |

---

## 0.1.18 - Every page has a heading for screen readers (2026-12-07)

Tag `web-v0.1.18` | Commit: the one this tag points at (also `v0.15.4`) | Ships with `v0.15.4` | Verified: 406 frontend tests, `tsc`, `oxlint`, 8 injected bugs, all caught; a debug pass over every page in the browser (see below)

### Main change
- The exam page and the results page now have a **level-1 heading**, visually hidden so the layout does not change:
  "Quiz: <topic>" (or "Quiz") and "Quiz results". Every other page already had a visible one.
- A new sweep test checks that each page it renders has **exactly one** level-1 heading.

### The debug pass
An exploratory pass over all 14 routes against the real API (SQLite), at 375 px and at desktop width:

| Check | Result |
| --- | --- |
| Horizontal overflow at 375 px (every route, including a quiz, a result and a path that is not a page) | None |
| Failed requests while walking every page | None; every call returned 200 (each is made twice in development because React StrictMode runs effects twice, which does not happen in the production build) |
| React warnings in the console | None |
| Headings on every page | **Two pages had no level-1 heading** (below) |

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| **Bug:** `/quiz/:id` had no heading of any kind and `/results/:id` started at level 2, so a screen-reader user moving by headings found nothing to land on | A hidden `h1` (`sr-only`) on each. Tests: the topic in the exam heading, the plain "Quiz" fallback when a quiz has no single topic, one level-1 heading on Results |
| A one-off check would not stop the next page from forgetting | The accessibility sweep (it already renders eight pages for the form-control check) now also asserts one level-1 heading per page. Mutations: a level-2 heading, a second level-1 heading, a removed heading were all caught |
| **Latent test gap:** the sweep's mock of the coding API did not have the new past-attempts call (0.1.17), and the sweep still passed, because the page quietly shows "could not load" when a call throws | Added the call to the mock. The lesson is the same as before: a passing test can be passing for a reason that is not the one you meant |

---

## 0.1.17 - Past attempts on the Coding page (2026-12-07)

Tag `web-v0.1.17` | Commit: the one this tag points at (also `v0.15.3`) | Ships with `v0.15.3` | Verified: 395 frontend tests, `tsc`, `oxlint`, 15 injected bugs, all caught in the end (12 in the first run; the 3 that slipped through led to new tests); checked in the browser against the real API with code execution on (a wrong run, a right run, switching problems)

### Main change
- Under each Coding problem, a **Past attempts** panel lists the student's earlier runs of it, newest first: Passed, Failed,
  Error or Timed out, "N of M tests", and the date. It refreshes as soon as a new run finishes. The backend endpoint
  (`GET /api/coding/questions/{id}/submissions`) has existed since stage 8, but nothing in the web app used it, so a
  student could not see their progress on a problem after leaving the page.
- Three states are told apart: still loading, "No attempts yet", and "Could not load your past attempts" (an alert; the
  editor and Run button keep working).

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| Attempts belong to one problem, and answers can come back out of order: a slow list for problem 1 could land under problem 2, and a run that finishes after the student switched could reload the wrong problem's list | The same counter pattern the page already uses for problems and runs (`historyRef`): every load gets a number and an older answer is ignored, for successes and for failures. A run only reloads the list if it is still the current run (switching problems cancels it), so it cannot replace another problem's list |
| The old problem's list must not linger while the next one loads | Starting a load clears the list and the failure flag, so the panel shows "Loading attempts…" instead of someone else's rows |
| The first mutation run **missed three** cases: a stale *failure* applied late, the old list staying on screen while the next loads, and a failure flag that survived a successful load | One test each (a slow rejected list for the problem just left; a pending list for the next problem with the old rows checked absent; a failed list followed by a successful problem with the alert checked gone). All 15 mutants are now caught |
| My mutation script could say "all caught" for the wrong reason | A broken test file (a lost backslash in a heredoc) failed every run, so every mutant looked "caught". The script now runs the suite once first and stops if the baseline does not pass |
| Git on this machine checks files out with CRLF line endings, so my multi-line mutation patterns found nothing in some files ("NOT APPLIED") | The script converts the patterns to the file's own line endings, and reports any pattern it could not apply as a miss instead of skipping it |

---

## 0.1.16 - A "Page not found" page (2026-12-07)

Tag `web-v0.1.16` | Commit: the one this tag points at (also `v0.15.2`) | Ships with `v0.15.2` | Verified: 382 frontend tests, `tsc`, `oxlint`, 11 injected bugs, all caught; checked in the browser at `/typo`

### Main change
- A path that matches no page now shows **"Page not found"** inside the normal layout: the sidebar, the top bar and
  the search button are still there, the page names the path that was asked for, and there is a "Go to Home" link.
- The top-bar title now matches **whole path segments**, so `/historyx` is no longer titled "History".

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| **Bug (found by the route test in 0.1.15):** an unknown URL such as `/typo`, `/settings/extra` or a bare `/quiz` rendered a completely blank screen: no layout, no message, no way back. It had been that way since the first version, because the router had no catch-all | Added a `*` route **inside** the layout route, so the layout still wraps it. The route test now renders four unknown paths and checks the heading, the sidebar, and that the Home link sits in the page body. Mutations: removing the route, and moving it outside the layout, were both caught |
| **Bug (found while writing the tests):** the top-bar title used `startsWith`, so `/historyx`, `/settingsfoo` and `/tutoring` were titled "History", "Settings" and "Tutor" | `isUnder(path, prefix)`: the path is the prefix itself or sits below it (`prefix/`). Test rows pin `/historyx`, `/settingsfoo`, `/tutoring` and `/results` (no id) to the neutral title, and `/quiz/setupx` to "Exam" (it is a quiz id). Four mutations (the old `startsWith` in both lists, a lost exact match, a lost "below it" match, a doubled slash) were all caught |
| A blank page cannot be found by a test that only looks at pages that exist | The earlier route test goes through the sidebar and palette; this one deliberately asks for pages that do not exist |

---

## 0.1.15 - A Settings page (2026-12-07)

Tag `web-v0.1.15` | Commit: the one this tag points at (also `v0.15.1`) | Ships with `v0.15.1` | Verified: 368 frontend tests, `tsc`, `oxlint`, 31 injected bugs, all caught in the end (29 of the first 30 caught; the one miss led to a new route test); checked in the browser against the real API on SQLite (light, dark, system, live OS change, goal limits, reset, 375 px width)

### Main change
- **A Settings page** at `/settings` (sidebar group "Preferences", and a command in the palette):
  - **Appearance**: Light, Dark, or **Match my system**. "System" is a real choice now, not just the default, and it
    follows the operating system **live**: switch your OS to dark while the page is open and the page switches too.
  - **Daily goal**: the same 1 to 10 goal as the ring on Home, with a minus and a plus button.
  - **Keyboard shortcuts**: the list of keys the app listens for, so they can be found without reading the code.
  - **Reset my preferences**: puts the theme back to "system" and the goal back to 1, behind a confirmation. It only
    touches those two settings; quizzes and mistakes are not touched.
- The theme now lives in one shared place (`ThemeProvider`, rendered by `Layout`), so the top-bar toggle and the
  Settings radios can never disagree.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| The theme hook kept its own state in each component that called it, so a second place to change the theme (Settings) would have shown a stale choice until a reload | Moved the state into a context provider (`useThemeState` in the provider, `useTheme` reads it). `Layout` is split into a provider and a `Shell`. A test renders both the Settings radios and the top-bar toggle and checks one changes the other |
| "Follow the system" only read the system once, at load | The provider listens to the `prefers-color-scheme` change event and removes the listener on unmount. Tests drive a fake `matchMedia` that switches theme and count the listeners; in the browser I flipped the emulated colour scheme and the page followed with no reload |
| "System" must mean "nothing saved", or a later OS change would be ignored | Choosing system **removes** the saved value instead of saving the word "system"; `storedChoice` reads a missing or junk value as system |
| Reset must not be a trap | It asks first ("Reset your preferences?", Yes or Cancel), and a mutation that made Cancel reset anyway, one that wiped *all* storage, and one that skipped the confirmation were all caught |
| Does every link in the sidebar and the palette actually open a page? Nothing tested the route table | New `App.test.tsx` renders every sidebar link and palette command with the backend silenced and checks the page body is not empty. **It found the missing-route mutation had slipped through**: removing the `/settings` route failed no test until this existed. `App` now exports `AppRoutes` (the routes without a router) so a test can choose its own router |
| **Bug found while writing that test:** a path that matches no page (say `/typo`) rendered a completely blank screen, with no sidebar and no way back | Not fixed in this step (it is a separate fix with its own history): see 0.1.16 |

---

## 0.1.14 - Readable text, visible focus, trapped dialogs (2026-12-07)

Tag `web-v0.1.14` | Commit: the one this tag points at (also `v0.15`) | Ships with `v0.15` | Verified: 319 frontend tests, `tsc`, `oxlint`, 20 injected bugs, all caught in the end (18 in the first run, of which 4 slipped through and led to new tests; 2 more were added after the scanner was extracted); focus ring checked in the browser

### Main change
- **An automated contrast check** (`src/test/contrast.test.ts`). It reads Tailwind's own colour file and `index.css`,
  finds every class string in the app that sets a text colour, works out the background it sits on, and checks WCAG AA
  (4.5:1, or 3:1 for large text) in **both** the light and the dark theme. It found real problems on its first run
  (below), which are fixed here.
- **A visible keyboard focus ring** on every control (`:focus-visible`, leaf green; lighter in dark mode). A mouse click
  does not show it.
- **Dialogs trap Tab**: in the review dialog and the command palette, Tab and Shift+Tab wrap inside the dialog
  instead of leaving it for the page behind (`lib/focusTrap.ts`).
- `@types/node` is now a declared dev dependency (the contrast test reads the CSS files from disk).

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| "Faint text" had been on the backlog since 0.1.7 with no way to find it all | The test finds it for me. **Real failures on the first run:** `text-stone-400` was **2.5:1** on white in 19 places (and 3.7:1 in dark mode); the green "Submit" buttons were white on `emerald-600` at **3.7:1**; the "scanned page(s) skipped" note was `amber-600` at **3.1:1**; and in dark mode the `leaf-600` icons were **3.4:1** |
| Fixing the findings | Faint text is now `stone-500` (4.8:1); the Submit buttons are `emerald-700` (white on it is 5.5:1) with an `emerald-800` hover; the note is `amber-700`; in dark mode `.text-leaf-600` is overridden to a lighter green, leaving green *buttons* alone |
| The test itself could be wrong | The colour maths is pinned to published WCAG values (`#777` on white is 4.48:1, `#767676` is 4.54:1, pure red 4:1, pure blue 8.59:1, `#333` 12.63:1). Mutation checks found my first tests missed a swapped red/blue weight and a wrong gamma knee, so those reference values were added |
| The class scanner was embedded in the test and untestable | Extracted to `test/classScan.ts` with its own tests. A mutation showed its "ignore `hover:` classes" filter was dead code (the patterns already start at `text-`), so the filter was removed instead of tested |
| Importing the CSS with `?raw` returned an empty string under Vitest (`css: false`) | Read the two CSS files with `node:fs`; added `@types/node` and `"node"` to `tsconfig.app.json` types |
| Review dialog and palette let Tab escape to the page behind (backlog 21) | `trapTab` wraps from the last control to the first and back, pulls stray focus in, skips disabled buttons, and does nothing for other keys; 6 unit tests plus one in each dialog; 6 mutations caught |

---

## 0.1.13 - Dark mode and a sticky sidebar (2026-12-04)

Tag `web-v0.1.13` | Commit: the one this tag points at (also `v0.14.4`) | Ships with `v0.14.4` | Verified: 296 frontend tests, `tsc`, `oxlint`, build, 5 injected bugs caught; looked at in the browser against the real API on SQLite (Home, Mistakes, the exam with the review panel, Results, History, Documents, and Home at 375 px with no horizontal scroll)

### Main change
- **Dark mode**: a sun/moon button in the top bar (and the mobile bar). Until the student chooses, the page follows the
  operating system; the choice is then kept in this browser. A small script in `index.html` sets the theme before the
  first paint, so a dark page never flashes white.
- **The sidebar stays in view** while the page scrolls (it used to scroll away with the content).
- The page title is now "StudyForge" instead of "frontend".
- New files: `lib/theme.ts`, `hooks/useTheme.ts`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| About 400 colour classes across every page are written for a light background, and rewriting them one by one invites mistakes | Dark mode redefines the **scales** instead: under `[data-theme='dark']` the `stone` scale runs from near-white to near-black (so `text-stone-900` is light and `bg-stone-50` is dark) and the tinted `leaf`, `red`, `amber` and `emerald` backgrounds become dark tints. No component changed |
| A few colours are used both as text and as a button background (`leaf-700`, `emerald-700`, `stone-800`), so flipping the scale would break one use | Those are overridden by class: text versions become light, while solid buttons keep their colour and white text |
| `bg-white` is the card colour everywhere, and `text-white` sits on green buttons | `bg-white` is overridden to a dark surface; `text-white` is left alone |
| The modal overlay used `stone-900` at 40%, which the flipped scale would turn into a white wash | Overridden to black at 60% |
| Whether it actually looks right cannot be proven by tests | Opened the real pages in the browser pane: cards, chips, the review dialog and the score ring all read well; the Documents "Search" button turns black on a dark page, which is readable and was accepted |
| A flash of the wrong theme on load | Inline script before React; the React hook reads the same rule, and a test covers it |
| Two toggle buttons (desktop top bar and mobile bar) | One shared state in `Layout`, so they can never disagree; a test flips from the second one |
| Contrast was not measured | Not done in this version; text colours were chosen from the existing scale (`stone-500` becomes `#a8a29e` on a near-black card) and are on the backlog for an automated contrast check |

---

## 0.1.12 - Export history to CSV (2026-12-04)

Tag `web-v0.1.12` | Commit: the one this tag points at (also `v0.14.3`) | Ships with `v0.14.3` | Verified: 288 frontend tests, `tsc`, `oxlint`, 10 injected bugs caught; the download captured in the browser against the real API on SQLite (file name, byte-order mark, header and all eight rows)

### Main change
- **Export CSV** button on History. It downloads `studyforge-history.csv` with every quiz that matches the current
  filters (not only the ten on screen): quiz id, topic, difficulty, questions, status, correct, score, started,
  completed and seconds taken. Opens cleanly in Excel or Sheets (UTF-8 with a byte-order mark).
- New file: `lib/csv.ts`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| The page only holds the first ten quizzes, but an export should be complete | The button fetches pages of 100 (the backend's limit) until it has the reported total, with the same filters as the list |
| A server that returns fewer rows than it promised would loop forever | The loop stops on an empty page; a test serves "50 in total" but only two rows |
| A topic comes from document or user input, and a spreadsheet will run a cell that starts with `=` as a formula | `csvCell` prefixes such text with an apostrophe (negative numbers are left alone), and quotes cells with commas, quotes or line breaks the standard way |
| Excel misreads UTF-8 without a byte-order mark | The file starts with one; the test reads the raw bytes, because `Blob.text()` quietly strips it (my first assertion passed for the wrong reason, then failed, and the failure explained it) |
| The mutation script's first run reported a pattern "not applied" for the BOM line | The source held a literal invisible BOM character instead of the `\uFEFF` escape, which also made the line easy to break by accident; replaced with the escape, and the mutation is now caught |
| A "do not start twice" guard in the export looked right but was dead code, because the button is disabled while exporting | Removed it, and kept the disabled button, which the test covers |

---

## 0.1.11 - Daily goal (2026-12-04)

Tag `web-v0.1.11` | Commit: the one this tag points at (also `v0.14.2`) | Ships with `v0.14.2` | Verified: 275 frontend tests, `tsc`, `oxlint`, 8 injected bugs caught (4 more tests were added after the first run missed 3); the card checked in the browser against the real API on SQLite at desktop and 375 px

### Main change
- **Today's goal** card on Home: a ring showing quizzes finished today against a goal (default 1 a day, adjustable
  from 1 to 10 with minus and plus buttons), a sentence ("2 more quizzes to go today." / "Goal reached. Well done."),
  and the goal itself. The goal is kept in this browser (`localStorage`), because there are no accounts to attach it to.
- "Today" is the last day of the dashboard's 14-day activity list, so the goal and the activity strip can never disagree.
- New files: `components/dashboard/DailyGoal.tsx`, `lib/dailyGoal.ts`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| A goal needs somewhere to live, and there is no user model | `localStorage`, with the limits documented on the card's behaviour: per browser, not per person |
| Storage can be blocked (private mode) or hold junk from an older version | Reads fall back to the default for blocked storage, non-numbers and out-of-range values; writes swallow the error and the goal lasts until the page closes. Each case has a test |
| The ring is decoration; colour alone must not carry the meaning | The number "done/goal" is always inside the ring and the sentence says what is left; the ring only turns emerald when the goal is reached |
| In the third of the page column the first layout squeezed the sentence into four narrow lines | Seen in the browser, then rebuilt: ring and a one-line sentence on top, the goal and its buttons on their own row below, and the message shortened |
| The mutation check missed three things: "reached" at exactly the goal, the upper limit of 10, and an empty topic sent by the Mistakes API | Added a test for exactly-on-goal, pinned 1 and 10 as literals (the test compared the limit to itself), and a Mistakes API test file; all caught on a second run |

---

## 0.1.10 - Review before you hand in (2026-12-04)

Tag `web-v0.1.10` | Commit: the one this tag points at (also `v0.14.1`) | Ships with `v0.14.1` | Verified: 259 frontend tests, `tsc`, `oxlint`, 13 injected bugs caught; used in the browser against the real API on SQLite (opened from the header with answers and a flag set, submitted with six unanswered, then the results)

### Main change
- **Review panel** in the exam. "Submit Exam" (and a new **Review & submit** button in the header, usable on any
  question) opens a dialog: "X of Y answered, K flagged", a list of unanswered questions and a list of flagged ones,
  each number a button that jumps to that question, then **Back to exam** or **Submit now / Submit with N unanswered**.
- If every question is answered and nothing is flagged, "Submit Exam" still hands in at once: the panel only appears
  when there is something to double-check.
- The browser `confirm()` box is gone.
- New file: `components/quiz/ReviewPanel.tsx`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| `window.confirm` could only say "3 unanswered", not which ones, and it cannot be styled or tested like the rest of the page | A real dialog (`role="dialog"`, `aria-modal`) with jump buttons |
| Exam shortcuts (A to D, arrows, F) would still fire behind an open dialog and change an answer unseen | The shortcut listener is not attached while the panel is open; a test presses `b`, `f` and an arrow with the panel open and checks nothing moved |
| Keyboard users must not lose their place | Focus moves to "Back to exam" when the panel opens and returns to whatever had it when it closes; Escape closes it (and does not leak to anything else) |
| A failed submit would leave the error hidden behind the dialog | The panel closes on failure, the alert shows, and the answers are still there (the existing guarantee) |
| Five existing Quiz tests depended on `confirm()` | Rewritten around the panel; the confirm spies are gone. 4 new page tests and 8 panel tests were added |
| Whether a flagged-but-fully-answered exam should skip the panel | It does not: flags mean "I wanted to look again", so the panel opens. A mutation that ignored flags was caught by a test written for exactly this |

---

## 0.1.9 - Mistakes notebook (2026-12-04)

Tag `web-v0.1.9` | Commit: the one this tag points at (also `v0.14`) | Ships with `v0.14` | Verified: 247 frontend tests, `tsc`, `oxlint`, build clean; the page used in the browser against the real API on SQLite (filter, practice quiz, back to the list); not Postgres

### Main change
- **New Mistakes page** (`/mistakes`, sidebar "Mistakes" under Practice, palette command "Practice my mistakes"): every
  question the student last got wrong, with their answer, the correct answer and the explanation, topic chips with
  counts, and one button, **Practice N questions**, that builds a quiz from them (up to 10).
- **Home** shows "Mistakes to review" (a link to the page) and the "Your next step" card can now say "Review your
  mistakes".
- New files: `pages/Mistakes`, `services/mistakesApi`, `types/Mistakes`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| A mistake list that only grows becomes a guilt pile | A question leaves the list the moment its latest answer is right (the backend rule), and the page says so under the heading |
| The topic chips must not vanish while a new topic loads, but the list must not show the wrong topic | Chips come from the latest response; the list is stored with its topic and shown only for the current one (same pattern as History) |
| Starting a practice quiz can fail after the click | The button shows "Starting..." and is disabled; a failure shows an inline alert and leaves the list and the button usable |
| A skipped question has no "your answer" | It says "You left this one blank last time." instead of printing a letter that was never chosen |
| A guard against double clicks looked sensible but was dead code (the button is already disabled, and a stale closure would defeat the guard anyway); the mutation check showed no test could fail without it | Removed it rather than keep code nothing can verify |
| An empty topic would send `?topic=` to the API | `getMistakes` leaves the parameter out unless a topic is chosen; a test pins it |

---

## 0.1.8 - A real Home, History, richer Results, keyboard navigation (2026-12-04)

Tag `web-v0.1.8` | Commit: the one this tag points at (also `v0.13`) | Ships with `v0.13` | Verified: 224 frontend tests (20 injected bugs, all caught), `tsc`, `oxlint`, build clean; every new page used in the browser pane against the real API on SQLite (including 375 px); not Postgres

### Main change
- **Home became a dashboard**: greeting, a "Your next step" card, stat tiles (day streak, quizzes this week, average
  and best score), recent quizzes, a 14-day activity strip, material counts, and the old "Jump to" links.
- **New History page** (`/history`, sidebar "History"): filter by status and topic; Review, Retake (pre-filled) or
  Resume per quiz; Load more.
- **Results**: score ring and message, by-topic breakdown, "Practice <weakest topic>", and a review you can filter to
  Wrong, Flagged or Unanswered. The review loads with the page instead of behind a button.
- **Exam**: shortcuts (A to D, arrow keys, F), a progress bar and a flagged count.
- **Shell**: sidebar grouped Learn / Practice / Track, a top bar showing the page title, and a **command palette**
  (Ctrl or Cmd + K) that finds pages and actions by name or keyword.
- New files: `pages/History`, `components/layout/{CommandPalette,navigation}`, `components/dashboard/*`,
  `components/results/ScoreRing`, `components/common/ScoreBadge`, `lib/format`, `services/dashboardApi`,
  `types/Dashboard`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| Home could not be useful while it knew nothing about the student | A single `GET /api/dashboard` call; the page still shows the quick links if it fails, with a warning, instead of going blank |
| The first History page set state inside an effect, which the linter rightly flagged | Stored each result with the filter it belongs to and derived "loading" from that; a result is only shown for its own filter, so a slow answer for an old filter can't overwrite the list |
| "Load more" could finish after the student had changed the filter | Its own request token, and a test of the awkward case (change the filter, then change it back, then the old request lands) |
| The by-topic breakdown and the review filters needed an exact definition of "wrong" | Wrong means answered and not correct; a skipped question is "Unanswered", and the two never overlap; both are tested |
| Keyboard shortcuts must not break typing or browser shortcuts | They ignore Ctrl, Cmd and Alt combinations and any text field; one test types into a real text box and another presses Ctrl+A |
| A palette needs the full keyboard contract, not just a list | `role="combobox"` with `aria-activedescendant`, wrap-around arrows, Enter, Escape, a click on the backdrop closes it, and focus returns to whatever had it before |
| One search box would be useless if it only matched labels | Each command has keywords ("pdf" finds "Upload a document"); every word typed must match |
| Stat tiles were announced as loose text | `role="group"` named by the tile's label |
| Faint grey informational text in the screenshots | Raised to `stone-500` in the new components (older pages are still in the backlog) |
| Two search buttons (top bar and mobile bar) share a name | Only one is visible at a time; tests use the first. They share one component |

---

## 0.1.7 - Tested pages: honest timer, no lost answers, no stale results, labelled fields (2026-12-02)

Tag `web-v0.1.7` | Commit: the one this tag points at (also `v0.12`) | Ships with `v0.12` | Verified: 98 frontend tests (mutation-checked), `tsc` and `oxlint` clean, production build, `npm audit` 0 advisories; Quiz Setup fixes also driven in the browser pane against a mock backend

### Main change
- No new page. The first automated tests for the frontend found bugs in the exam timer and four pages, all fixed here.
- **Exam timer** runs against a wall-clock deadline, so a throttled background tab cannot slow it.
- **Quiz**: a failed submit shows an inline alert and keeps the exam and every answer, so the student can retry.
- **Coding**: a slow response for a problem the student already left no longer overwrites the current one.
- **Quiz Setup**: an unknown topic falls back to "Any topic" and the question count never exceeds what exists.
- **Labels**: every form control now has an accessible name (Quiz Setup, Documents, Study, Assistant).

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| A tick-counting timer gives extra time when the tab is in the background | Fix a deadline at start; re-read `Date.now()` every 250 ms and on `visibilitychange`; fire `onExpire` once |
| One `error` state meant a failed submit replaced the whole exam with "Could not load this quiz" | `loadError` (full page) and `submitError` (inline `role="alert"`, answers kept, cleared on the next try) |
| Late responses overwrote newer state on the Coding page | A request counter per action; only the latest response is applied |
| Quiz Setup could be left unsubmittable (unknown topic, or a default count larger than the questions available) | Fall back to "Any topic"; clamp the count and send the clamped value |
| Seven Quiz Setup labels were not linked to their fields; three other inputs had only placeholders | `htmlFor`/`id` and `aria-label`; a sweep test fails if any control on six pages loses its name |
| Proving the fixes work in a real browser, not just jsdom | Ran the dev server against a mock backend and checked the request payload |
| The dependency audit had 5 high advisories | Already in the lockfile; `npm audit fix` updated Vite and react-router-dom; audit is at 0 |

---

## 0.1.6 - Coding page: write Python, run it against tests (2026-12-02)

Tag `web-v0.1.6` | Commit: the one this tag points at (also `v0.10`) | Ships with `v0.10` | Verified: `tsc` clean; checked in the browser pane against a mock backend that runs the real grading code (correct, wrong, hidden-only failure, syntax error, infinite loop, `print` output, switched off, 375 px, backend offline); never against a database

### Main change
- New **`/coding`** page with a "Coding" entry in the sidebar, the mobile top bar and the Home cards: a problem list,
  the prompt and two example tests, a monospace editor, "Run tests", and a result panel (status pill, "N of M tests
  passed", feedback, one row per test, collapsed program output).
- An amber note and a disabled Run button when the backend has code execution switched off.
- New `services/codingApi.ts` and `types/Coding.ts`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| The feature is off by default, so the page must explain itself rather than just fail | It asks `GET /api/coding/status` on load; when disabled it shows an amber `role="note"` with the exact setting to change and disables Run. Verified by running the mock both switched off and on |
| Hidden tests must not leak through the page | The page only ever receives the two example tests and pass/fail for the rest; hidden rows say "Hidden test N" with no values |
| A syntax error showed "Fail ... returned null (expected 6)" for tests that never ran (seen on the first real run of the page) | The API now says whether each test `ran`; the page shows "Not run" for those. The backend got the same fix and tests |
| Program output had stray `\r` characters from Windows line endings | Normalised in the backend runner; the page just shows what it receives |
| Writing Python in a textarea needs Tab to indent, but capturing Tab traps keyboard users | Tab inserts four spaces at the caret; Shift+Tab is left alone so focus can leave. Checked that the caret lands correctly and Shift+Tab isn't intercepted |
| Status must not rely on color alone | Test rows carry the words Pass, Fail and Not run; the result pill has a text label as well as a color |
| A run can take seconds, and a double-click would run it twice | The button shows "Running…" and is disabled for the duration (checked mid-run, against a loop that never ends) |
| The page has to survive the backend being down (the lesson from 0.1.4) | Inline `role="alert"`; the code, problem list and previous result stay on screen; confirmed with the mock stopped |
| No real editor | A plain textarea on purpose (no new dependency); line numbers, highlighting and an error-line marker are listed in [web_design.md](web_design.md) section 9 |

---

## 0.1.5 - Assistant page: ask in plain words, see how it was handled (2026-12-02)

Tag `web-v0.1.5` | Commit: the one this tag points at (also `v0.9`) | Ships with `v0.9` | Verified: `tsc` clean; all four agents, the unknown and failed cases, 375 px width and backend-offline checked in the browser pane against a mock backend serving real orchestrator output (never against a database)

### Main change
- New **`/assistant`** page and an "Assistant" entry in the sidebar, the mobile top bar and the Home cards.
- A conversation: a green message bubble, then a card with an agent badge, the reply, per-agent extras (sources,
  generated questions, a link to the Tutor, weak/strong topics with a practice link) and a collapsed
  "How this was handled" list of the run's classify / route / tool steps with timings.
- Four example chips that fill in and send a sample request.
- New `services/agentApi.ts` and `types/Agent.ts`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| The page has to show what a real `/api/agent/chat` returns, but there is no database to run the real endpoint | A throwaway mock backend ran the **real** `orchestrator.handle` and the **real** `AgentChatResponse` schema with canned tools, so every payload shape was true; the page was driven through all four agents, the unknown case, and a failed tool |
| The study reply already says "No LLM is connected yet", and my first version added an amber banner repeating it (only visible once the real page rendered) | Removed the banner; the reply is self-explanatory, and a real LLM's reply would never have triggered it |
| A failed run must not look like a successful one | The reply turns `red-600` and the failed step is red in the run log, driven by `status === 'failed'` and each step's `ok` flag |
| The page must survive the backend being down without losing the conversation (the lesson from 0.1.4) | Errors are an inline `role="alert"`; earlier exchanges stay on screen and the typed text is kept for a retry; confirmed with the mock server stopped |
| Each agent returns different `data`, and `data` is untyped on the wire | The page switches on `intent` and casts each shape in one `Extras` component; unknown intents render the reply only |
| Seven navigation items on a phone | The existing horizontal top bar scrolls; verified the Assistant is present and highlighted at 375 px with no sideways page scroll |
| The conversation is lost on refresh and the stored run log has no page | Not fixed; listed in [web_design.md](web_design.md) section 9 |

---

## 0.1.4 - Honest copy and recoverable Tutor errors (2026-12-01)

Tag `web-v0.1.4` | Commit: the one this tag points at | Ships with: no stage (web-only fix) | Verified: `tsc` clean; both pages checked in the browser pane with the backend deliberately offline

### Main change
- **Quiz Setup:** the Quiz Agent panel now says it uses the weeks selected **below** (it said "above").
- **Tutor:** errors show as an inline red message (with `role="alert"`) on whichever screen the student is on, instead of replacing the entire page; the message clears when the student retries, continues, or starts another session.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| Both bugs were invisible in normal use and only surfaced while writing the style guide: the copy contradicted the layout, and a failed hint wiped the session (fix for the "not fixed in 0.1.2" item) | Writing [web_design.md](web_design.md) forced a page-by-page read of the real layout; the log now records them so the pattern (document, then notice) is kept |
| The Tutor error path needs no backend to test: with the API offline the course call fails | Opened `/tutor` with no backend running: the title, explainer and a disabled Start button stay on screen with the red message above them (before: one red line and nothing else) |
| Checking the copy fix visually would need loaded weeks, which need the database | Checked structure instead: the panel sits above the `<form>` that holds the week chips, so "below" is true, and the text no longer contains "above" |
| A stale error would linger after a successful retry | `setError(null)` at the start of submit and hint, and in Continue and "Start another session" |

---

## 0.1.3 - Learning memory on Progress, pre-filled Quiz Setup (2026-09-29)

Tag `web-v0.1.3` | Commit `ec6e769` | Ships with `v0.7` | Verified: type-check only (backend not run, Docker blocked)

### Main change
- Progress page gains a **Learning memory** panel: a one-line recommendation with a "Practice this
  topic" button, weak and strong topic lists, and a **Recent mistakes** card.
- Quiz Setup reads `?topic=` and `?difficulty=` from the URL and pre-fills its form.
- New `services/memoryApi.ts` and `types/Memory.ts`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| The memory panel is a bonus; a failing `/api/memory/profile` must not blank the whole Progress page | Fetched separately with its own `.catch(() => undefined)`; the panel renders only when there is data |
| "Practice this topic" must land on a ready-made quiz form without shared state or a new store | Plain `<Link>` to `/quiz/setup?topic=...&difficulty=...`; `QuizSetup` seeds its state from `useSearchParams()` |
| A bad `difficulty` in the URL would put the select into an invalid state | The value is checked against `easy/medium/hard`; anything else falls back to "any" |
| Weak and strong topics need colors that don't clash with the brand green | `red-600` and `emerald-700` percentages under separate headings, so meaning never depends on color alone |
| The topic `<select>` is seeded before its options have loaded | It shows blank for a moment, then matches once topics arrive; accepted as harmless |

---

## 0.1.2 - Tutor page (2026-09-27)

Tag `web-v0.1.2` | Commit `eaeb832` | Ships with `v0.6` | Verified: type-check only (backend not run, Docker blocked)

### Main change
- New `/tutor` page with three screens in one route: start (week chips), session (explanation card,
  question, four option buttons, hint, inline feedback, Continue), and complete.
- "Tutor" entry in the sidebar and mobile top bar (`GraduationCap` icon) and a Home quick-link card.
- New `services/tutorApi.ts` and `types/Tutor.ts`.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| Deciding "difficulty increased" or "decreased" by comparing the labels as strings is wrong alphabetically ("Hard" sorts before "Medium"); caught while writing | Compare numeric ranks from a `DIFFICULTY_RANK` map |
| Feedback should appear instantly, but the next question is already generated by the same API call | Keep the answered turn on screen and show the result; **Continue** just increments `turnIndex`, so there is no second request |
| Any error replaces the whole page with one red line (`if (error) return ...`), so a failed hint loses the session | Not fixed in this version; fixed in `0.1.4` |
| Option buttons should signal right and wrong without a second page | Same colors as quiz review: correct = emerald, wrong pick = red, selected = leaf |

---

## 0.1.1 - Quiz Agent panel (2026-09-21)

Tag `web-v0.1.1` | Commit `7b7e665` | Ships with `v0.5` | Verified: type-check only (backend not run, Docker blocked)

### Main change
- Quiz Setup gains a **Quiz Agent** panel above the manual form: difficulty, count, optional topic
  label, a generate button, the accepted questions, and a collapsible list of why candidates were rejected.
- After a successful run, topic and week counts refresh so the new questions are quizzable at once.
- `generateQuestions()` added to `services/quizApi.ts`; new request/response types.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| Generation may legitimately return fewer questions than requested | Show "N of M accepted, R rejected" plus per-candidate reasons instead of an error |
| No processed documents gives a valid response with nothing accepted or rejected | Explicit empty-state sentence pointing to the Documents page |
| A feature of building a quiz doesn't deserve its own page | A panel inside Quiz Setup that reuses the same week selection |
| The panel copy says "weeks selected **above**", but the week chips are **below** it (found on 2026-12-01) | Fixed in `0.1.4` |

---

## 0.1.0 - Leaf design baseline (2026-09-19)

Tag `web-v0.1.0` | Commit `9d6f2dd` | Ships with: design pass between `v0.4` and `v0.5` | Verified: type-check, every page walked in the browser at a mobile width and 1280 px with real quiz data

### Main change
- New **`leaf` green palette** (10 shades via Tailwind v4 `@theme`) replacing `indigo`; warm `stone` neutrals replacing `slate`.
- **Sidebar shell** (icon + label navigation, active highlight, leaf artwork at its foot) that becomes a
  horizontal top bar below 768 px.
- Original hand-drawn `LeafDecoration` SVG used in the sidebar and the Home hero.
- Home redesigned: leaf-decorated hero plus quick-link cards.
- New **Progress page** with hand-rolled SVG trend chart and CSS accuracy bars, backed by `GET /api/progress`.
- `lucide-react` added for icons.

### Challenges and improvements, and solutions
| Challenge / improvement | Solution |
| --- | --- |
| The reference images were AI-generated mood-boards with garbled text, not licensed assets | Used them only as a style guide and drew an original SVG |
| Brand green and "correct answer" green would be indistinguishable | Kept `emerald` for right/wrong feedback only; everything interactive uses `leaf` |
| TypeScript error on the nav list: `end` existed on one item only | Gave every item an explicit `end: false` |
| After adding `lucide-react` while the dev server ran, navigation threw "Invalid hook call" (stale Vite pre-bundle, duplicate React) | Stopped the server, deleted `node_modules/.vite`, restarted, and opened a **fresh browser tab** (the old tab had cached the broken module graph) |
| The browser pane's default width (722 px) is under the 768 px breakpoint, so the desktop sidebar never showed | Resized the pane to 1280 x 800 to verify desktop and kept a narrow width for mobile |
| Renaming colors across five pages by hand risks misses | Bulk rename (`indigo-` to `leaf-`, `slate-` to `stone-`), then searched to confirm zero leftovers |
| A charting library for two simple charts | Hand-rolled SVG and CSS: no dependency, fully in the palette |
