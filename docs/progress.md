# Build Progress

A running log of what's actually been built, phase by phase, against the plan in
[roadmap.md](roadmap.md). Each entry says what was added, the key files, and how it was
verified. For current-state architecture docs (not a log), see [backend.md](backend.md) and
[frontend.md](frontend.md). Stage N is project version `0.N` (a git tag per stage) — see
[versions.md](versions.md) for the commit map and how to compare before/after, [plan.md](plan.md)
for the overall plan, and [web_log.md](web_log.md) for the web UI's own version history.

| Version | Phase | Name | Status |
| --- | --- | --- | --- |
| `v0.1` | 1 | Basic Quiz Platform | ✅ Done |
| `v0.2` | 2 | Question Database | ✅ Done |
| `v0.3` | 3 | Document Pipeline | ✅ Done |
| `v0.4` | 4 | RAG | ⚠️ Done (generation stubbed) |
| `v0.5` | 5 | Quiz Agent | 🔶 Code complete, not yet integration-tested (Docker Desktop blocked — root cause found, see below) |
| `v0.6` | 6 | Tutor Agent | 🔶 Code complete, not yet integration-tested (Docker Desktop blocked — root cause found, see below) |
| `v0.7` | 7 | Personalised Memory | 🔶 Code complete, not yet integration-tested (Docker Desktop blocked — root cause found, see below) |
| `v0.7.1` | 7 (patch) | Register tutor/memory models so their tables are created | ✅ Fixed, regression test added |
| `v0.8` | 8 | Automatic Evaluation | 🔶 Built; 116 unit tests pass; runner not yet run against a database |
| `v0.9` | 9 | Advanced Agent Infrastructure | 🔶 Built; 196 tests pass; Assistant page checked against a mock backend; never run against a database |
| `v0.10` | 10 | Optional Coding Sandbox | 🔶 Built, off by default; 253 tests pass; runner proven on this machine; never run against a database |
| `v0.11` | 11 (beyond the roadmap) | Database-backed integration tests | ✅ 74 tests on SQLite; found and fixed 4 real bugs in stages 3, 5, 6 and 7; not Postgres |
| `v0.12` | 12 (beyond the roadmap) | Frontend tests | ✅ 98 frontend tests (425 in all); found and fixed 5 classes of real bug in the exam timer and four pages; web `0.1.7` |
| `v0.13` | 13 (beyond the roadmap) | Dashboard, history, richer results, keyboard navigation | ✅ 2 new endpoints, 3 new/rebuilt pages, command palette; 583 tests (359 backend, 224 frontend), mutation-checked; checked in a browser against the real API on SQLite; web `0.1.8` |
| `v0.14` | 14 (beyond the roadmap), step 1 | Mistakes notebook | ✅ 2 endpoints, the Mistakes page; 36 backend and 23 frontend tests; web `0.1.9` |
| `v0.14.1` | 14, step 2 | Exam review panel | ✅ replaces `confirm()` with a dialog listing unanswered and flagged questions; 12 tests; web `0.1.10` |
| `v0.14.2` | 14, step 3 | Daily goal | ✅ ring on Home, goal kept in the browser; 16 tests; web `0.1.11` |
| `v0.14.3` | 14, step 4 | CSV export of history | ✅ every matching quiz, formula-safe, UTF-8 BOM; 13 tests; web `0.1.12` |
| `v0.14.4` | 14, step 5 | Dark mode, sticky sidebar | ✅ scale-redefining CSS, system default, remembered; 8 tests; web `0.1.13`. Stage 14 total: 691 tests (395 backend, 296 frontend) |
| `v0.15` | 15 (beyond the roadmap), step 1 | Readable text, visible focus, trapped dialogs | ✅ an automated WCAG contrast check in both themes, a focus ring, Tab trapped in dialogs; 23 tests; web `0.1.14` |
| `v0.15.1` | 15, step 2 | Settings page | ✅ theme (light, dark, follows the system live), daily goal, shortcuts, confirmed reset; 49 tests; web `0.1.15` |
| `v0.15.2` | 15, step 3 | "Page not found" | ✅ an unknown URL used to be a blank screen; 14 tests; web `0.1.16` |
| `v0.15.3` | 15, step 4 | Past attempts on Coding | ✅ uses the stage 8 endpoint the web app never called; 13 tests; web `0.1.17` |
| `v0.15.4` | 15, step 5 | Headings for screen readers, and a debug pass | ✅ two pages had no level-1 heading; 11 tests; web `0.1.18`. Stage 15 total: 801 tests (395 backend, 406 frontend) |
| `v0.16` | 16 (beyond the roadmap), step 1 | Testing policy and the topic breakdown | ✅ docs only: [testing.md](testing.md) and [topics.md](topics.md) |
| `v0.16.1` | 16, step 2 | Topic overview endpoint | ✅ `GET /api/questions/topics/overview`; 5 backend tests, targeted |
| `v0.16.2` | 16, step 3 | Topics page | ✅ what each topic holds, your accuracy, practice links; 9 frontend tests, targeted; web `0.1.19`. Stage 16: 801 tests at the last full run (`v0.15.4`) plus 14 added since |

> **Reading the statuses above after stage 11:** where a row says a stage was "never run against a database", that
> was true when it was written. Since `v0.11` every stage's database code has run against real SQL on **SQLite**
> (which found four bugs). What is still unverified is **Postgres** itself (pgvector search, the real embedding
> model, native enum/JSON behaviour), because Docker is blocked.

---

## Phase 1 — Basic Quiz Platform ✅

A complete, working quiz app with no AI: React frontend, FastAPI backend, PostgreSQL, no agents
or document upload yet.

**Built:**
- FastAPI backend with a layered `routes → services → repositories → models` structure
- `Question` / `Quiz` / `QuizQuestion` tables, server-side scoring (frontend never sees correct
  answers until after submit)
- `POST /api/quizzes`, `GET /api/quizzes/{id}`, `POST /api/quizzes/{id}/submit`,
  `GET /api/results/{id}`, `GET /api/results/{id}/review`
- React pages: Home, QuizSetup, Quiz (timer, flagging, question nav, auto/manual submit),
  Results (score + inline answer review)
- PostgreSQL via Docker Compose; seed script with 32 hand-written sample questions across 5
  topics

**Verified:** full quiz flow (create → answer → flag → timed submit → score → review) tested via
`curl` and end-to-end in the browser pane.

**Docs written:** [backend.md](backend.md), [frontend.md](frontend.md),
[docker-desktop-setup.md](docker-desktop-setup.md), root [README.md](../README.md).

---

## Phase 2 — Question Database ✅

Added the `Course → Week → Question` structure the roadmap's Phase 2 calls for, plus
week-based filtering on top of the existing topic/difficulty filters.

**Built:**
- `Course` and `Week` models; `Question` gained `course_id` and `week_id` foreign keys (kept its
  existing free-text `topic` tag alongside them — week is "when", topic is "what")
- `GET /api/courses`, `GET /api/courses/{id}/weeks` (with per-week question counts and available
  difficulties)
- `question_repository.random_questions` gained a `week_ids` filter; `Quiz` now records which
  `week_ids` (plus topic/difficulty) were used to build it
- `QuizSetup` page: week checkbox grid (multi-select) above the topic/difficulty dropdowns, with
  a live "up to N available" count
- `seed.py` rewritten to create 1 course, 5 weeks, and assign all 32 questions to the matching
  week (mapped 1:1 from the original topics)

**Known limitation (accepted, documented):** no migrations yet — `seed.py` drops and recreates
all tables on every run. Fine for a single-developer local project pre-launch; revisit once
there's real data worth preserving across schema changes.

**Verified:** week-only filtering, week+topic combos, and the full exam flow re-tested via
`curl` and in the browser pane after a clean reseed.

---

## Phase 3 — Document Pipeline ✅

Users can upload a PDF and it becomes searchable — the roadmap's stated Phase 3 goal — without
yet wiring that search into an LLM for synthesized answers (that's Phase 4, RAG).

**Technology choices (asked, not assumed):**
- Embeddings: **local sentence-transformers** (`all-MiniLM-L6-v2`, 384 dims), not a paid API —
  zero cost, no key, works offline
- Vector storage: **pgvector extension on the existing Postgres**, not a separate vector DB —
  one database to run, one place to query relational + vector data together
- OCR: **stubbed, not implemented** — the pipeline detects and gracefully skips scanned/image
  pages (counted in `pages_needing_ocr`) rather than crashing; the actual OCR engine is a
  documented extension point (`app/ocr/processor.py`) filled in once there's a real scanned
  document to validate against

**Built:**
- `Document` / `DocumentChunk` models; `docker-compose.yml` switched to the
  `pgvector/pgvector:pg16` image so the `vector` extension is available
- Ingestion pipeline (`app/rag/`): `extractor.py` (pypdf, per-page) → `chunking.py` (~800 char
  word-boundary chunks, ~150 char overlap, one page per chunk) → `embeddings.py`
  (lazily-loaded, cached sentence-transformers model) → `vector_store.py` (pgvector cosine
  distance search)
- `POST /api/documents/upload` (multipart, runs the pipeline synchronously),
  `GET /api/documents`, `GET/DELETE /api/documents/{id}`, `POST /api/documents/search`
  (raw semantic search, no LLM)
- Uploaded files stored on local disk at `backend/storage/documents/` (gitignored)
- New `/documents` page: upload form (week optional), document list with status/page/chunk
  counts, and a search box showing matched chunks with a similarity percentage

**Known limitations (accepted, documented):**
- Processing is synchronous inside the upload request — fine for lecture-slide-sized PDFs,
  would need a background task queue for much larger files
- OCR is a stub, not implemented (see above)
- `seed.py` now also clears `storage/documents/` on every reset, to keep the filesystem in sync
  with the (recreated) `documents` table

**Verified:** hand-crafted a minimal text-based test PDF (no external tooling available in this
environment), uploaded it via `curl` and confirmed extraction/chunking/embedding all ran
correctly (`status: ready`, correct page/chunk counts); ran a semantic search query and confirmed
it returned the right chunk with a sensible similarity score; repeated the same upload → search →
delete flow through the actual `/documents` UI in the browser pane and confirmed the list and
search results render correctly and stay in sync after delete.

---

## Phase 4 — RAG ⚠️ (generation stubbed)

Wires document search into the "Question → Retriever → LLM → Grounded answer" pipeline the
roadmap describes — with the LLM call itself deliberately left as a stub, by explicit choice, not
oversight.

**Decision (asked, not assumed):** offered a choice between wiring up a real Claude API call now
(cost + API key required) or building the full retrieval/prompt plumbing with generation stubbed,
swappable later. Chose the stub — Claude Haiku 4.5 was named as the target model for when it's
wired up for real, but no API call happens yet and no key is required.

**Built:**
- `rag/retriever.py`: the shared "question → ranked chunks" entry point. `vector_store.py` stayed
  as the low-level pgvector query; `document_service.search_chunks` (Phase 3's raw search
  endpoint) was refactored to call the new retriever too, removing duplicated embed+search+map
  logic that existed in both places
- `prompts/study_prompts.py`: a real, structured prompt (ROLE/TASK/CONTEXT/CONSTRAINTS/OUTPUT
  FORMAT per the roadmap's prompt-engineering guidance) that numbers and cites each retrieved
  chunk with its source document and page
- `rag/generation.py`: the one stubbed function — `generate_answer` returns the closest matching
  chunk verbatim, clearly labeled as not model-generated, instead of calling an LLM
- `POST /api/study/chat`: returns the question, the (stub) answer, which sources were used, *and*
  the exact prompt that would be sent to a real LLM — so the whole pipeline is inspectable even
  without generation
- New `/study` page: ask a question, see the answer, sources with similarity scores, and a
  collapsible view of the full constructed prompt; an amber banner (driven by checking
  `response.model.startsWith('stub')`) is honest about generation not being connected yet

**Known limitation (accepted, documented):** `generate_answer` doesn't call an LLM. Swapping in
Claude Haiku 4.5 is scoped to be a small, isolated change — edit one function's body to call
`client.messages.create(...)` with the already-built prompt — with no changes needed anywhere
else (retriever, prompt builder, route, schemas, or frontend).

**Verified:** uploaded a test PDF, asked `/study/chat` a question via `curl` and confirmed
retrieval found the right chunk, the constructed prompt was correctly structured with proper
citations, and the response's `model` field honestly reported the stub; repeated the same
question through the actual `/study` UI in the browser pane and confirmed the answer, sources,
stub banner, and expandable prompt view all render correctly.

---

## Phase 5 — Quiz Agent 🔶 (code complete, not yet integration-tested)

Wires the roadmap's "Quiz Agent → RAG → Generate question → Evaluation Agent → Valid? →
Store/Regenerate" pipeline (section 5.2) into a real, callable endpoint — students can turn their
own uploaded documents into new practice questions, not just search or ask about them.

**Decision (consistent with Phase 3/4's choices):** no LLM call for generation here either — same
reasoning as Phase 4 (no API key/cost yet). Unlike Phase 4's stub, which just echoes a retrieved
passage back, this one builds genuinely gradeable multiple-choice questions with a local
heuristic (cloze/fill-in-the-blank: pick a distinctive term from a retrieved sentence, blank it,
draw distractors from other terms in the same document set) — so the full pipeline, including the
*real* rule-based evaluation step, has real work to do end-to-end.

**Built:**
- `app/agents/` — new package, matching the roadmap's structure:
  - `evaluation_agent.py`: `evaluate_generated_question` — rule-based checks only (four distinct
    non-empty options, correct answer must be one of them, question must contain a blank, minimum
    length). This is the roadmap's "Rule-based evaluation" layer (section 19); the "LLM
    evaluation" layer (ambiguity, quality, difficulty) is out of scope until a model is connected.
  - `quiz_agent.py`: `generate_questions` — selects `READY` document chunks for the requested
    course/weeks, builds a cloze-question candidate per chunk (`_build_cloze_question`, the
    stubbed "generation" step), runs each through the evaluation agent, and returns accepted
    `Question` rows plus a list of rejected candidates with reasons
- `Question.source_document_id` — new nullable FK to `documents`, set only on Quiz Agent-generated
  questions; hand-seeded questions leave it `NULL`. No other Question field changed, so generated
  questions are ordinary rows that immediately work with existing quiz creation, filtering, and
  scoring — no separate "AI question" code path
- `POST /api/quizzes/generate-questions`: `{course_id, week_ids?, topic?, difficulty,
  question_count}` → `{requested, accepted[], rejected[]}`
- QuizSetup page gained a "Quiz Agent" panel above the manual quiz form: pick difficulty/count/an
  optional topic label, reuses the same week checkboxes as the form below, generate, see accepted
  questions' text plus a collapsible "why rejected" list per candidate, then use the manual form
  below (now showing updated counts) to build a quiz that includes them

**Known limitation (accepted, documented):** the cloze heuristic is intentionally simple — it
doesn't understand meaning, so question quality varies with how well a given sentence's key term
reads as a fill-in-the-blank. This is fine for demonstrating the full agent pipeline
(retrieval → generation → evaluation → storage) without cost; swapping in a real LLM later only
touches `_build_cloze_question`'s body, same pattern as Phase 4's `generate_answer`.

**Verification status:** the FastAPI app imports cleanly with the new route registered
(`POST /api/quizzes/generate-questions`), and the frontend type-checks clean end-to-end, but this
phase has **not yet been exercised against a live database** — Docker Desktop repeatedly failed to
finish starting its WSL backend in this environment (see
[docker-desktop-setup.md](docker-desktop-setup.md)'s troubleshooting section), so the
upload-a-PDF → generate → verify-in-browser walkthrough used for every earlier phase couldn't be
completed yet. This is flagged here deliberately rather than glossed over — treat Phase 5 as
"code complete, integration-unverified" until this section is updated with real results.

---

## Phase 6 — Tutor Agent 🔶 (code complete, not yet integration-tested)

Builds the roadmap's Tutor Agent loop (section 5.3: explain → question → evaluate → hint → next
question → adjust difficulty) and its adaptive-difficulty example (section 9), on top of Phase 5's
material rather than duplicating it.

**Decision:** no new generation stub needed — the Tutor Agent doesn't call a model at all, even a
stubbed one. It reuses Phase 5's cloze-question building block as-is (`quiz_agent._select_chunks`,
`_build_cloze_question`) and layers genuinely real, rule-based logic on top: a turn's "explanation"
is the student's own unmodified document text (nothing generated), the follow-up question is the
same cloze mechanism Quiz Agent uses, answer-checking is a plain equality comparison, and
difficulty adaptation is a deterministic streak-based rule — all real, none of it an LLM stand-in.

**Built:**
- `app/models/tutor.py`: `TutorSession` (course/weeks/topic, current `difficulty`, correct/incorrect
  streak counters, running score, `used_chunk_ids` so a session never repeats a passage, `status`
  active/ended) and `TutorTurn` (one explain+question step: explanation text, the four options,
  correct answer, difficulty *at the time*, student's answer once given, `hint_used`)
- `app/agents/tutor_agent.py`: `generate_turn` (picks an unused chunk, reuses Quiz Agent's cloze
  builder + evaluation agent), `adapt_difficulty` (2-in-a-row correct → step up; 2-in-a-row
  incorrect → step down; resets both streaks on a change — roadmap section 9's example, implemented
  literally), `build_hint` (masks all but the first/last letter of the answer)
- `app/services/tutor_service.py` + `app/repositories/tutor_repository.py`: session lifecycle —
  `create_session` (first turn), `submit_answer` (score, adapt difficulty, generate the next turn or
  end the session), `get_hint`
- `POST /api/tutor/sessions`, `GET /api/tutor/sessions/{id}`, `POST .../answer`, `POST .../hint`
- New `/tutor` page: pick weeks → start a session → read the passage → answer a 4-option question
  (optionally request a hint first) → immediate inline feedback (correct option highlighted green,
  a wrong pick highlighted red, matching the Quiz Results review convention) → Continue reveals the
  next turn, which the backend already generated alongside the answer response → a "Session
  complete" screen once the selected weeks' material is exhausted
- Nav: a new "Tutor" sidebar/top-bar entry (`GraduationCap` icon) and Home page quick-link card

**Known limitation (accepted, documented):** difficulty is tracked and surfaced honestly, and does
gate the label written onto each turn, but doesn't yet change *which* chunk or sentence gets
selected — there's no way to judge "this passage is harder than that one" without an LLM. Same
"real pipeline, stubbed intelligence" tradeoff as Phases 4 and 5; see backend.md's Tutor Agent
section for the exact reasoning.

**Verification status:** same as Phase 5 — the backend imports cleanly with all four new routes
registered, and the frontend type-checks clean, but this hasn't been walked through against a live
database/browser yet for the same Docker Desktop startup reason. Update this section with real
results (uploaded PDF → session → answer → difficulty change → hint → session end, verified via
`curl` and in the browser) once Docker is confirmed running.

---

## Phase 7 — Personalised Memory 🔶 (code complete, not yet integration-tested)

Builds the roadmap's "structured learning memory" (section 8): not a chat log, but per-topic
stats that persist across quizzes and drive a concrete recommendation — the first phase in this
project that needed **no stub at all**, LLM or otherwise. It's pure aggregation and a threshold
rule, genuinely complete as real logic, not a placeholder for future intelligence.

**Built:**
- `app/models/memory.py`: `LearningProfile` (one row per topic: attempts, correct,
  `recommended_difficulty`) and `Mistake` (one row per wrong answer, for a "recent mistakes"
  review list — roadmap's "Previous Mistakes")
- `app/services/memory_service.py`: `record_quiz_result` updates the relevant topics' profiles
  and logs mistakes every time a quiz is submitted (called from `quiz_service.submit_quiz`, in the
  same DB session/transaction so it commits atomically with the quiz save — no separate write);
  `get_memory_profile` splits topics into weak (<70% accuracy) / strong (≥70%), sorted so the
  weakest topic leads, and builds a one-line recommendation in the roadmap's own voice ("Focus on
  X first. Complete 10 medium-difficulty questions.")
- Difficulty recommendation rule: <60% accuracy → easy, 60-70% → medium, ≥70% → hard — plain
  thresholds, no learning/ML, consistent with every other "adaptive" mechanism in this project so
  far (Tutor Agent's streak rule is the same spirit)
- `GET /api/memory/profile`
- Progress page gained a "Learning memory" section: weak/strong topic lists, the recommendation
  with a "Practice this topic" button, and a recent-mistakes list. The button deep-links to
  `/quiz/setup?topic=...&difficulty=...`; QuizSetup now reads those query params to pre-fill its
  form — this is the roadmap's "adapt future quizzes" instruction, implemented as a one-click
  shortcut rather than automatic silent behavior, so the student stays in control of what they
  practice next

**Known limitation (accepted, documented):** there's still no real user/auth system anywhere in
this project, so "personalised" memory here means one global profile across all completed
quizzes, the same scope `GET /api/progress` already has — not per-student. Tutor Agent sessions
also don't feed this memory yet, because tutor turns aren't tagged with a `Question.topic` the way
quiz questions are (a turn comes from whatever chunk the agent picks, not a topic-scoped question
bank) — only quiz submissions update `LearningProfile` for now.

**Verification status:** same as Phases 5 and 6 — backend imports cleanly with the new route
registered, frontend type-checks clean, but not yet exercised against a live database. See the
Docker Desktop note below for why, and what's needed to unblock it.

---

## v0.7.1 — Patch: tutor and memory tables were never created ✅

A bug in stages 6 and 7 found **without a database**, by asking "what does `seed.py` actually
create?" while planning stage 8.

**Problem.** `seed.py` builds the schema with `Base.metadata.create_all`, which only knows about
models that have been *imported*. `app/models/__init__.py` listed course, document, question and
quiz models, but the v0.6 `tutor` models and the v0.7 `memory` models were never added. On a
freshly seeded database the tables `tutor_sessions`, `tutor_turns`, `learning_profiles` and
`mistakes` would not exist. Consequences, none of which any earlier check could see:
- `POST /api/tutor/sessions` would fail ("relation does not exist");
- worse, v0.7 made `quiz_service.submit_quiz` call `memory_service.record_quiz_result`, which writes
  `learning_profiles` / `mistakes` — so **submitting a quiz would return a 500**, breaking the
  oldest feature in the app. The import check and `tsc` both passed, because the code is
  syntactically fine; only a live run (blocked by Docker) or this kind of audit exposes it.

**Solution.**
1. Wrote a regression test first (`backend/tests/unit/test_model_registry.py`): import exactly what
   `seed.py` imports, then assert all 11 expected tables are on `Base.metadata`. Ran it against the
   unfixed code and it failed naming exactly the four missing tables.
2. Registered `LearningProfile`, `Mistake`, `TutorSession`, `TutorSessionStatus` and `TutorTurn` in
   `app/models/__init__.py` (with a docstring saying every model module must be imported there).
3. Re-ran: 1 passed; the app still imports with all routes registered.

**Why a patch version.** The fix is one small commit tagged `v0.7.1`, so
`git diff v0.7 v0.7.1` shows precisely what was wrong and nothing else.

**What this does and doesn't prove.** The tables will now be *created*. It does not prove the tutor,
memory or quiz-agent code works against Postgres — that still needs Docker (see below).

**Lesson recorded for later stages.** Any new `models/*.py` must be added to
`app/models/__init__.py`; the registry test fails loudly if the expected-table list and the imports
drift apart, so adding a model means adding it to both.

---

## Phase 8 — Automatic Evaluation 🔶 (logic tested; runner not yet run against a database)

The roadmap's evaluation framework (section 19, Phase 8): measure question quality, grounding and
retrieval quality, measure the agents, and store the numbers. It also adds the project's first
automated test suite, because an evaluation framework with no tests of its own would be a poor
argument for trusting anything.

**Built:**
- `app/evaluation/`: `metrics.py` (rate, mean, hit@k, reciprocal rank), `question_evaluator.py`
  (batch validity, uniqueness, answer-position balance), `grounding_evaluator.py` (is a question's
  filled-in sentence really in the source?), `retrieval_evaluator.py` (self-retrieval hit@1, hit@5,
  MRR), and `runner.py` (the one module that touches the database and embedding model).
- `EvaluationRun` / `EvaluationMetric` tables, `POST /api/evaluation/run` and
  `GET /api/evaluation/runs`: nine named metrics per run, stored so runs can be compared over time.
- `backend/tests/unit/`: **116 tests**, no database needed (details in [backend.md](backend.md#running-tests)).

**Problems and solutions:**

| Problem | Solution |
| --- | --- |
| Planning this stage ("what does `seed.py` create?") exposed a bug in stages 6 and 7: the tutor and memory tables were never registered, so quiz submission would 500 on a fresh database | Fixed first, on its own, as `v0.7.1`, with a regression test that failed before the fix and passes after (see the section above). Applied the lesson at once: the new evaluation models were registered in `app/models/__init__.py` and added to that test in the same change |
| No database is available (Docker blocked), yet an evaluation suite needs data | Split the stage in two: pure scoring functions that take plain values, and a thin runner that fetches real data. The pure part is fully tested; the runner is tested with its dependencies (chunk selection, retriever) replaced by fakes |
| There are no labelled "question, correct passage" pairs to measure retrieval against | Self-retrieval: use a sentence from a stored chunk as the query and check that the retriever returns that chunk. It shows the index can find what is in it, not that real student questions are answered well; chunk overlap can rank a neighbour first, which is left in on purpose |
| Two metrics (`quiz.validity_rate`, `quiz.grounding_rate`) are 1.0 by construction for the local cloze generator, so they look meaningless | Documented as regression guards today and real measurements once an LLM writes the questions. Added `quiz.answer_position_max_share`, which does move: a generator that always put the answer in slot A would score 1.0 on it |
| All 116 tests passed on the first run, which proves nothing about whether they can fail | Mutation check: injected three bugs (tutor always stores letter A, quiz agent shifts the letter, difficulty never steps down). Each was caught by exactly the test written for it, then the code was restored |
| Running an evaluation must not change what students are quizzed on | The Quiz Agent's candidates are scored and discarded; nothing is written to the question bank |
| Answer correctness (Phase 8's list) lives in `submit_quiz` / `submit_answer`, which need a database | Left as a stated gap rather than refactoring working code blind; to be covered once Docker runs |

**Known limitations (accepted, documented):** no UI for the metrics yet (so no web version change this
stage); LLM-judged quality and citation correctness wait for a real model; the endpoint has never run
against Postgres and the embedding model.

**Verification status:** 116 unit tests pass, the evaluation routes register, and the mutation check
above was done. The runner and endpoint have only run against fakes, so treat stage 8 as "logic tested,
integration unverified", the same honest label as stages 5 to 7.

---

## Phase 9 — Advanced Agent Infrastructure 🔶 (logic and UI tested with fakes; never run against a database)

The roadmap's agent platform (sections 20, 22, 26): an **orchestrator** that decides which agent a request
is for, a **tool registry** the agents call through, and an **agent run log** of every step. Until now each
agent was wired directly to its own page and endpoint; there was nothing that took "a request in plain words"
and routed it.

**Built:**
- `app/tools/registry.py` + `default_tools.py`: a `ToolRegistry` of five named tools (`search_knowledge`,
  `compose_answer`, `generate_questions`, `start_tutor_session`, `get_weak_topics`). Every call is timed and
  recorded as a step on the run's trace.
- `app/agents/orchestrator.py`: rule-based intent detection (study / quiz / tutor / progress / unknown), quiz
  parameter parsing ("5 hard questions"), and one handler per intent that calls tools through the registry.
- `AgentRun` / `AgentStep` tables and `POST /api/agent/chat`, `GET /api/agent/runs`, `GET /api/agent/tools`.
- New **Assistant** page (`/assistant`, web `0.1.5`): type a request, see the reply from the agent that handled it,
  and open "How this was handled" to see the classify / route / tool steps with timings.
- Tests: `tests/evaluation/test_intent_routing.py` (43 labelled phrasings, 100% required) and unit tests for
  the registry, orchestrator, service and API response schemas. Suite total: **196 tests**.

**Problems and solutions:**

| Problem | Solution |
| --- | --- |
| No LLM to understand what a request means | Ordered keyword rules (tutor, then quiz, then progress, then study, else unknown). Deterministic, free and testable. Held to a labelled table of 43 phrasings that must stay 100% correct; new misroutes are added there first |
| The routing's limits would be easy to forget | Probed and pinned them as tests: "Explain how to make questions harder" routes to *quiz* (it says "make ... questions"), "I need to understand heaps" routes to *unknown* (a statement, not a question), and `Week 3` in a request is ignored. If routing improves, those tests fail and say to promote the phrasing |
| The orchestrator needs a database and services, which makes it untestable here | Tools are passed in through a registry built per request; only `default_tools.py` touches the database. Tests give the orchestrator a fake registry |
| A service failure ("no processed documents" is an HTTP 404 inside a tool) must not turn the chat into a 500 | The registry wraps any tool exception into a `ToolError` (using the exception's `.detail`), logs a *failed* step, and the orchestrator returns a friendly "I couldn't complete that" with run status `failed` |
| I wrote two step shapes for one thing (`order` in the live reply, `step_order` in the stored run) before any client existed | Collapsed to one `AgentStepPublic` (`step_order`) before the frontend was written |
| Earlier stages' API responses have never run, so a response-schema mismatch would only show up live (as a 500) | Contract tests build the same ORM objects and dataclasses the services build and push them through the real response models (quiz-agent, tutor, answer, evaluation, agent run). All passed; no bug found. One also asserts a tutor turn never exposes `correct_answer` while unanswered |
| All tests passed on the first run | Mutation check: swapped the routing priority, made the tutor schema leak `correct_answer`, and made the registry log a failed call as ok. Each was caught by the intended test; files restored byte-for-byte |
| No database to try the page against | A throwaway mock backend served **real** `orchestrator.handle` output through the **real** `AgentChatResponse` schema with canned tools, so the page was checked against true payload shapes: all four agents, the unknown and failed cases, mobile width, and backend-offline |
| Looking at the real page showed the study reply said "No LLM is connected yet" twice (the reply itself, then my amber banner) | Removed the banner; the reply is self-explanatory, and a real LLM's answer would never have shown it anyway |
| Lesson from `v0.7.1` | The new models were registered in `app/models/__init__.py` and added to the registry test in the same change |

**Not built / limits (accepted, documented):** the roadmap's Exam and Analytics agents (progress is answered
from the learning memory), "skills", an LLM fallback for ambiguous requests, scoping a request to a week ("Week 3"
is ignored), and memory across messages (each message is independent). The assistant page keeps its
conversation only until refresh; the run log is stored but has no page yet.

**Verification status:** 196 tests pass, the three agent routes register, `tsc` is clean, and the Assistant page
was exercised against the mock backend. The run-log **write** (`agent_service` to Postgres) and the real tools
(retrieval, tutor session, memory) have only run against fakes. The same honest label as stages 5 to 8.

---

## Phase 10 — Optional Coding Sandbox 🔶 (runner proven on this machine; never run against a database)

The roadmap's optional last stage: a programming-question mode. Write a function in a code editor, submit it,
run it against tests, evaluate, and get feedback. It is the first stage that **executes code written by the
user**, so most of the effort went into containing it and proving the containment, not into the feature.

**Built:**
- `app/sandbox/runner.py`: runs one Python script in a child process with a time limit, an output cap, a scrubbed
  environment, closed stdin, and the whole process tree killed on timeout.
- `app/sandbox/judge.py`: syntax-checks, then runs a fixed harness that calls the student's function on each test
  case and writes results to a file; `feedback.py` turns the outcome into a plain-English explanation (rule-based,
  the roadmap's "AI feedback" step with no LLM); `samples.py` holds four seed problems.
- `CodingQuestion` / `CodeSubmission` tables; `GET /api/coding/status`, `/questions`, `/questions/{id}`,
  `POST /questions/{id}/submit`, `GET /questions/{id}/submissions`. **Off by default**: submitting returns 403 until
  `CODE_EXECUTION_ENABLED=true` is set in `backend/.env`.
- New **Coding** page (`/coding`, web `0.1.6`): problem list, prompt and two example tests, a monospace editor, "Run
  tests", and a result panel with a status pill, per-test rows and the feedback.
- Tests: **57 new, 253 total**.

**Problems and solutions:**

| Problem | Solution |
| --- | --- |
| Running a student's code is a real security risk, and the proper fix (a locked-down Docker container) isn't available because Docker is blocked | Built a deliberately modest runner and said so in its docstring and in a threat-model table in [backend.md](backend.md#coding-sandbox-phase-10). The feature is opt-in (default off); a disabled submit is refused with a 403 *before* the database or the judge is touched, and a test makes either of those explode if reached |
| "Contained" is only a claim until it's demonstrated | Tests start real child processes and show: an infinite loop is killed at the limit, runaway output is cut off and the process stopped, the child can't read the backend's environment variables, stdin is closed so `input()` can't hang, and a child process the script spawned does not survive a timeout |
| Those tests could pass without protecting anything | Mutation check, five breaks: child inherits the environment, timeout kills only the parent, hidden cases shown like visible ones, the enabled check removed, the output cap no longer stops the process. Each was caught by exactly its own test; files restored byte-for-byte |
| A student's `print` could corrupt the results the harness reports | The harness writes results to a file, not stdout, and saves after every case. If the code hangs, the judge still knows which case it was stuck on and says so |
| Python's isolated mode (`-I`, used so the child ignores `PYTHON*` variables) also drops the script's folder from `sys.path`, which would break `import solution` | The harness puts its own folder on `sys.path` first; the judge tests cover this path end to end |
| Hidden tests would be pointless if their inputs or answers leaked through the response or the feedback | The service masks hidden cases to just pass/fail; feedback for a hidden failure never shows values. A test uses distinctive secret numbers and asserts they appear nowhere in the response or feedback |
| Seed problems with wrong test cases would fail correct solutions | Every sample runs a reference solution through the real judge, and the untouched starter code must fail, so a student has to write something |
| One of my own tests failed on a correct solution | The test, not the product, was wrong: its hidden case claimed `987654 → 123456789`, but a correct `double` returns `1975308`. Fixed the expectation |
| Looking at the real page showed a syntax-error result listing "Fail … returned null (expected 6)" for tests that never ran | Added a `ran` flag from the judge through the service and API to the page, which now says "Not run"; tests cover syntax error, timeout (case 1 ran, the rest didn't) and the success case |
| Program output on Windows had stray `\r` characters (`debug [1, 2]\r`), visible in the page | Normalised `\r\n` to `\n` in the runner, with a test |
| **My own tooling misled me:** the shell collapsed doubled backslashes in my commands, so the "revert the fix" step for that last test silently did nothing and the test appeared to pass without the fix | I noticed because a test passing *without* its fix proves nothing. Rebuilt the pattern from `chr(92)`, confirmed the fix was really removed, and saw it fail without the fix and pass with it. The five earlier mutations were unaffected: each visibly made its test fail |
| The tree-kill mutation deliberately leaves a child process running; a first process search counted four survivors | The search command's own text matched itself. Re-ran it restricted to real Python processes: zero, and the real runner never leaks. Two orphans from the mutation were killed |
| Lesson from `v0.7.1` | Both new models were registered in `app/models/__init__.py` and added to the registry test in the same change |

**Known limitations (accepted, documented):** it is not a security boundary (see the threat model): no memory limit, no
network block, same user and file access as the backend, results file could be forged by a determined student, and a
grandchild process that outlives a normally-exiting parent isn't killed. Python only; feedback is rule-based; the
editor is a plain textarea (no highlighting or line numbers); submission history exists in the API but has no page.

**Verification status:** 253 tests pass, `tsc` is clean, and the page was exercised against a mock backend that runs the
**real** grading code and real schemas (correct, wrong, hidden-only failure, syntax error, infinite loop, `print`
output, the switched-off state, 375 px width, backend offline). Saving submissions and seeding the problems have
never run against Postgres (Docker blocked), so the stage is labelled like stages 5 to 9.

---

## Stage 11 — Database-backed integration tests (beyond the roadmap) ✅ (4 real bugs found and fixed)

The roadmap ends at stage 10, so there was no stage 11 to build. What the project needed was evidence that its
database-touching code runs at all: six stages had only ever run against fakes because Docker is blocked.
`v0.7.1` had already shown that this hides real bugs. Rather than add a feature, this stage runs the **real**
repositories, services and API routes against a real SQL database.

**Built:**
- `backend/tests/integration/`: in-memory **SQLite** with foreign keys switched on (SQLite ignores them by default;
  Postgres does not), the pgvector column mapped to a blob so the real models can be created, and FastAPI's test
  client with `get_db` pointed at it. Only the vector search itself is faked, in the few tests that reach it.
- 74 integration tests: quiz flow through scoring, review, progress and the learning memory; a full adaptive tutor
  session; the Quiz Agent; the orchestrator across every intent; evaluation runs; coding submissions; document upload
  (real PDF parsing and chunking), listing, fetching and deleting; Study; the seed's real insertion logic; and 23
  checks of the SQL compiled for the **PostgreSQL** dialect.
- Small refactors to make that possible: `seed.populate(db)` (the script's behaviour is unchanged) and
  `vector_store.build_search_statement` (so the pgvector query can be inspected without running it).
- Suite total: **327 tests** (253 unit + 74 integration).

**Four bugs it found, none visible to the 253 unit tests or to `tsc`:**

| Bug | Symptom on a real database | Cause and fix |
| --- | --- | --- |
| 1. Learning memory: first answered question of a new topic | `TypeError: NoneType + int`, so **quiz submission returned a 500** | A new `LearningProfile` has `attempts = None` until flushed; column defaults only apply at flush. Fixed together with bug 2 |
| 2. Learning memory: two questions on the same topic in one quiz | `UNIQUE constraint failed: learning_profiles.topic`, again a 500 | Autoflush is off, so the second lookup couldn't see the first, still-pending row and inserted a duplicate. **One fix for both:** `db.flush()` right after adding the profile (it applies the defaults and makes the row visible) |
| 3. Starting a tutor session | `NOT NULL constraint failed: tutor_turns.difficulty_at_time`, so **no tutor session could ever start** | `create_session` stamped `session.difficulty` onto the first turn before the session was flushed, so it was `None`. The starting state is now set explicitly |
| 4. Deleting a document that has generated questions | `FOREIGN KEY constraint failed`, so **Phase 3's delete broke after v0.5** | `questions.source_document_id` had no delete rule. Now `ON DELETE SET NULL`: the generated questions survive with the link cleared |

Bugs 1, 2 and 3 are the same mistake in different places: reading a value that only exists after a flush. The unit
tests couldn't see it because their fake objects had their starting values written in by hand (a fake profile
started at `attempts=0`), which is exactly the assumption that was wrong.

**Problems and solutions:**

| Problem | Solution |
| --- | --- |
| No Postgres to run against, and no roadmap stage left to build | Chose the closest real substitute: real code, real SQL, SQLite, foreign keys enforced; clearly labelled as not Postgres |
| The seed script was hard-wired to the global Postgres engine, so tests couldn't run its real insertion logic | Split out `populate(db)`; the integration tests now seed through the same code the script uses |
| I suspected a second bug behind the first (duplicate rows) but wasn't sure | Applied only the first fix and ran the tests: `UNIQUE constraint failed` appeared, confirming it before any claim was written down |
| All the new tests passed immediately after the fixes, which proves nothing about whether they can fail | Reverted each fix in turn with a script and confirmed its own tests fail (5, 7 and 1 failures), then restored the files byte-for-byte |
| That mutation check showed my first memory fix was partly **redundant**: the explicit starting values changed nothing once `flush()` was there | Removed the dead code and rewrote the comment to say what the flush really does; re-ran the check against the simplified code and all three fixes are proven |
| **My own tooling slip, again:** I patched the mutation script through the shell, the doubled backslashes collapsed (the trap documented in [backend.md](backend.md#running-tests)) and the script broke | Rewrote it with the file-writing tool instead of the shell; the second run applied, caught and restored every mutation |
| SQLite can't confirm the real Postgres DDL, or that the vector query still uses `<=>` | Compile every table and the vector query for the PostgreSQL dialect and inspect them: `VECTOR(384)`, `ON DELETE SET NULL`, the unique topic index, JSON columns, `<=>` with the course filter |
| A changed foreign-key rule doesn't apply to a database that already exists (there are no migrations) | Documented: re-run `python -m app.database.seed` to recreate the tables (it already drops and rebuilds everything) |

**Still not verified (be clear about this):** anything only Postgres can show: pgvector similarity search actually
executing, the real embedding model, native enum and JSON behaviour, concurrent requests, and the full upload with
real embeddings. SQLite is looser about types than Postgres, so a pass here is strong evidence, not proof. The
live test (planned tag `v0.16.3` now; it has been renamed each time a stage took the next number) is still the real
finish line, but it should now find far less.

---

## Stage 12 — Frontend tests (beyond the roadmap) ✅ (5 classes of real bug found and fixed)

Stage 11 gave the backend real evidence; the frontend had only `tsc` and a few manual browser checks. This stage
adds a test setup (Vitest, jsdom, Testing Library, `user-event`) and 98 tests of the pages and the exam timer, with
the API modules mocked. Details of the setup and the table of test files are in [frontend.md](frontend.md#tests-stage-12).

**Built:** `npm test` (98 tests, a few seconds, no backend), one test file per page that has behaviour, a hook test
for `useTimer`, a layout test, and a sweep that checks every form control on six pages has an accessible name.
Backend tests are unchanged at 327; the project now has **425 tests**.

**Five classes of bug the tests found, all fixed:**

| Bug | What a student would have seen | Cause and fix |
| --- | --- | --- |
| 1. Exam timer counted ticks, not time | Browsers throttle timers in a background tab, so a student could switch tabs and get **more time than the limit** | `useTimer` decremented once per `setInterval` tick. Now it fixes a wall-clock **deadline** when it starts and re-reads the clock every 250 ms and when the tab becomes visible; `onExpire` fires exactly once |
| 2. A failed submit wiped the exam | If the network dropped at the moment of submitting, the page was replaced by "Could not load this quiz" and **every answer was lost** | One `error` state served both loading and submitting. Split into `loadError` (full page) and `submitError` (inline alert, answers kept, retry allowed) |
| 3. Late responses overwrote newer state (Coding) | Pick problem A, then B quickly: **A's slow response replaced B's code**. Or run tests, switch problem: the old result appeared on the new one | Request tokens (`selectionRef`, `runRef`): a response is applied only if it is still the latest request; switching problems also clears the "running" state |
| 4. Quiz Setup could not be submitted in two cases | Arriving from a link with an unknown topic left the select empty; a default of 10 questions when fewer existed **blocked creating the quiz** | An unknown topic now falls back to "Any topic"; the question count is clamped to what exists, and the clamped value is what is shown and sent |
| 5. Unnamed form controls | A screen reader announced "edit text" for Quiz Setup's fields: **seven labels were not linked** to their inputs, and the Documents, Study and Assistant boxes had only a placeholder | `htmlFor`/`id` pairs and `aria-label`s; the sweep test now fails if a control loses its name |

**Problems and solutions:**

| Problem | Solution |
| --- | --- |
| The timer needs time to pass, and a single big jump inside one `act()` batches updates so it ticks only once | Fake timers advanced in 250 ms steps, each in its own `act()` |
| Passing tests prove nothing if they cannot fail | Each fix was reverted in turn with a script and its tests were confirmed to fail; files were restored byte-for-byte and compared |
| **My own tooling slip, a third time:** the Bash tool collapsed doubled backslashes in a patch script, so a "revert" matched nothing and a test passed without its fix | Confirm the number of replacements before and after every mutation; use the file tools or `chr(92)`; recorded in memory |
| Several of my own tests were wrong, not the product: inconsistent fixture data, ambiguous text matchers (a topic named twice on screen), a wrong argument format | Fixed the tests; none changed product code |
| `npm audit` reported 5 high-severity advisories | They were already in the lockfile before this stage (not from the new packages). `npm audit fix` raised Vite and react-router-dom to patched versions; audit now reports 0, and the tests plus a production build still pass |
| Whether the new Quiz Setup fixes work in a real browser, not just jsdom | Ran the dev server against a throwaway mock backend and drove the page: unknown topic, clamped count, and the payload actually sent |
| No linter was mentioned in the frontend docs | Corrected: `oxlint` was configured all along; it now runs with the tests and the build as the routine checks |

**Not covered, be clear:** the tests mock the API, so they don't prove the backend and the frontend agree on a
response's shape; there are no end-to-end browser tests; no automated visual or contrast checks; the code editor is
still a plain textarea; and the Postgres gap from stage 11 is unchanged.

---

## Stage 13 — A real dashboard, quiz history, richer results and keyboard navigation (beyond the roadmap) ✅

**The request:** "the frontend layout is too basic, add more features and useful functions". Honest diagnosis of
what "basic" meant: Home was a static welcome card with eight link boxes (it knew nothing about the student); a
finished quiz could only be found again by remembering its URL (there was no history); the Results page was a
number and a long list; the sidebar was a flat list of eight links; and nothing could be done from the keyboard.
Every feature below is built on data the platform already stores, with no new tables and no LLM.

**Built (backend, +32 tests):**
- `GET /api/dashboard`: totals, average and best score, a **day streak**, quizzes in the last 7 days, questions in
  the bank, ready documents, the unfinished quiz (if any), the five most recent quizzes, a 14-day activity strip,
  and one rule-based **next step** (resume an unfinished quiz, else upload notes, else a first quiz, else practise
  the weakest topic, else keep going).
- `GET /api/history?status=&topic=&limit=&offset=`: every quiz, newest first, with score, time taken, and the total
  so the page can say "Showing 10 of 23".
- The decisions (`compute_streak`, `build_activity`, `choose_next_step`) are pure functions with their own unit tests.

**Built (frontend, +126 tests, web `0.1.8`):**
- **Home is a dashboard**: greeting, the next-step card, four stat tiles, recent quizzes, the activity strip, and a
  "Jump to" grid that still works when the backend is down.
- **History page** (`/history`): filter by status and topic, Review / Retake (pre-fills Quiz Setup with the same
  topic and difficulty) / Resume, and "Load more".
- **Results page**: score ring and message, a by-topic breakdown (weakest first), a "Practice <weakest topic>" button,
  and a review you can filter to **Wrong / Flagged / Unanswered**. The review now loads with the page.
- **Exam**: keyboard shortcuts (A to D answer, arrow keys move, F flags), a progress bar, a flagged count.
- **Shell**: sidebar grouped as Learn / Practice / Track, a top bar with the page title, and a **command palette**
  (Ctrl or Cmd + K): type "pdf" and it finds "Upload a document".

**Problems and solutions:**

| Problem | Solution |
| --- | --- |
| "Add more features" is open-ended, and features with no data behind them would just be decoration | Chose only features the existing data can support honestly, and wrote the rule for each (the next-step order, what counts as a streak) down before coding it |
| A streak that resets at midnight punishes a student who simply has not studied *yet today* | The streak stays alive if yesterday had a quiz; it is 0 only after a whole day is missed. Days are UTC calendar days (documented), and `today` is a parameter so tests can fix it |
| Every new backend test passed first time, which proves nothing | Injected 12 bugs one at a time (wrong streak rule, offset ignored, total counting the page, filter ignored, and so on): **11 were caught and one slipped through**, the 7-day boundary. Added a test for exactly 6 and 7 days ago; now 12 of 12 are caught |
| Same check on the frontend: 20 bugs injected, **3 slipped through** | (1) The "late Load more" guard was never exercised: another guard already covered the easy case, and the real hole is *A, then B, then back to A* while the old request is still in flight, so I wrote that scenario. (2) Nothing showed that the old list is hidden while a new filter loads. (3) Nothing proved that exam shortcuts leave a text box alone. All three now have tests; 20 of 20 caught |
| `oxlint` flagged `setState` inside an effect in the first History page (the project is warning-free) | Redesigned instead of silencing it: results are stored with the filter they belong to, and "loading" is *derived* (no result yet for the current filter) rather than set |
| A response for a filter the student has already left could overwrite the list, or a failed "Load more" could blame the new filter | Results carry their filter key and are shown only for that key; "Load more" has its own request token; each has a test that resolves a slow promise after the student moved on |
| Several of my own tests were wrong, not the product: a label lookup that returned the wrong ancestor, a focus test that remounted the button it was checking | Fixed the tests; the stat tiles also gained `role="group"` with their label, which helps screen-reader users as well |
| Whether it works with real data, not just fixtures | Ran the **real** API on in-memory SQLite, seeded through the real endpoints (six quizzes over a week, one with a skipped and a flagged question, one unfinished) and used the pages in the browser: streak 4, the filters, Results counts matching the data, shortcuts, the palette, and no horizontal scroll at 375 px |
| Looking at the screenshots showed grey hint text that is too faint | Raised the informational text in the new components from `stone-400` to `stone-500`. The rest of the app still has faint text (see the backlog) |
| My mutation script crashed reading Windows output as cp1252 | Read it as UTF-8 with replacement; recorded as another reminder that the tooling needs the same care as the code |

**Not covered, be clear:** the new endpoints have run on SQLite, not Postgres; the activity strip and streak use UTC
days; the command palette is a go-to box, not a global content search; there is no dark mode and no browser-level
end-to-end test; History shows quizzes only (tutor sessions and coding submissions have no history page yet).

---

## Stage 14 — Mistakes notebook, review panel, daily goal, CSV export, dark mode (beyond the roadmap) ✅

**The request:** the same as stage 13, repeated: "the frontend layout is too basic, add more features and useful
functions", plus a new rule for the history itself: **commit first, then push, and break a stage into small
versions (`0.14.1`, `0.14.2`, ...) so a mistake can be found by comparing before and after.** So this stage is
five commits, each with its own tag and its own docs, instead of one.

| Tag | Web tag | Step | Tests added | Total tests |
| --- | --- | --- | --- | --- |
| `v0.14` | `web-v0.1.9` | Mistakes notebook (backend + page + Home link) | 36 backend, 23 frontend | 395 backend + 247 frontend |
| `v0.14.1` | `web-v0.1.10` | Exam review panel | 12 | 259 frontend |
| `v0.14.2` | `web-v0.1.11` | Daily goal | 16 | 275 frontend |
| `v0.14.3` | `web-v0.1.12` | History CSV export | 13 | 288 frontend |
| `v0.14.4` | `web-v0.1.13` | Dark mode and sticky sidebar | 8 | 296 frontend |

Compare any two steps with `git diff v0.14.1 v0.14.2` (see [versions.md](versions.md)). Each commit was checked on a
clean checkout of exactly that commit (type-check, lint, the whole test suite), not just in my working folder.

**Built:**
- **Mistakes notebook** (`GET /api/mistakes`, `POST /api/mistakes/practice`, the `/mistakes` page). A question is an *open
  mistake* while the student's most recent graded answer to it was wrong; answering it correctly later closes it,
  getting it wrong again re-opens it. It is derived from stored answers, so there is no new table. "Practice N
  questions" builds an ordinary quiz from them. The dashboard counts them and can suggest reviewing them.
- **Review panel**: "Submit Exam" opens a dialog listing what is unanswered and what is flagged, each a jump button,
  instead of the browser's `confirm()`.
- **Daily goal**: a ring on Home for today's quizzes against a goal of 1 to 10, kept in this browser.
- **CSV export** of the whole filtered history, safe to open in a spreadsheet.
- **Dark mode** that follows the system until chosen, plus a sidebar that stays in view.

**Problems and solutions:**

| Problem | Solution |
| --- | --- |
| "Wrong" needs a definition before a notebook can exist: wrong once, or wrong now? | Wrong *now*: the latest graded answer decides. A skipped question counts (it was submitted blank), a never-submitted one does not, and an unfinished quiz contributes nothing because answers are graded only at submit. Written in the code's docstring and in [backend.md](backend.md) before the tests |
| The mutation checks found a bug that was not a bug: an "unfinished quiz" status filter that could never change a result | An equivalent mutant: no test can fail without it, so the dead condition was **removed** instead of tested. The same happened twice in the frontend (a double-click guard on a button that is already disabled) |
| First frontend mutation run: 7 of 43 injected bugs not caught or not applied | Real gaps: "goal reached" at exactly the goal, the upper limit of 10 (the test compared the limit to itself), and an empty topic sent by the Mistakes API; tests added. Two patterns were "not applied" because the source held a literal invisible BOM character, which was replaced with the `\uFEFF` escape. Second run: all caught |
| My first BOM test passed for the wrong reason | `Blob.text()` strips the byte-order mark, so the assertion now reads the raw bytes |
| Adding the review panel broke five existing exam tests that relied on `confirm()` | Rewrote them around the panel instead of keeping a hidden code path for the old behaviour |
| Dark mode touches ~400 colour classes | Redefined the colour *scales* under `[data-theme='dark']` so no component changed; the few colours used both as text and as a button background are overridden by class. Checked by eye in the browser on several pages, since tests cannot see colour |
| The first daily-goal card squeezed its sentence into four lines in a one-third column | Only visible in the browser; rebuilt the layout (ring + one line, then the goal and buttons below) |
| I measured the test count of the first two steps in a tree that already held the later steps, so the commit messages said 293 and 305 when the truth was 247 and 259 | Caught by checking each commit in a clean worktree; the two **unpushed** commits and their tags were corrected before anything was pushed. Since then every step is verified on a clean checkout before it is tagged |
| Browser check of the real thing | Ran the real API on in-memory SQLite with seeded quizzes: the practice flow end to end (Mistakes → exam → review panel → results), the CSV download captured and read byte by byte, dark mode on six pages, and 375 px with no horizontal scroll |

**Not covered, be clear:** nothing has run on Postgres; the daily goal and the theme live in `localStorage` (per
browser, not per person); dark mode has no automated contrast check and its look is judged by eye; days are UTC
calendar days; the palette is still a go-to box, not a content search; tutor sessions and coding submissions have no
history page.

---

## Stage 15 — Accessibility, a Settings page, a 404, Coding history, and a debug pass (beyond the roadmap) ✅

**The request:** "do the same thing, document process (problem + solution), then next stage, **also add test and
debug if problem find**." So this stage is built the way stage 14 was (small tagged steps, each checked on a clean
checkout of exactly that commit), and every step is tested and then attacked with injected bugs. The debug part
paid off twice: the route test found a blank page, and the debug pass found two pages without a heading.

| Tag | Web tag | Step | Tests added | Total tests |
| --- | --- | --- | --- | --- |
| `v0.15` | `web-v0.1.14` | Readable text, visible focus, trapped dialogs | 23 | 319 frontend |
| `v0.15.1` | `web-v0.1.15` | Settings page | 49 | 368 frontend |
| `v0.15.2` | `web-v0.1.16` | "Page not found" page | 14 | 382 frontend |
| `v0.15.3` | `web-v0.1.17` | Past attempts on the Coding page | 13 | 395 frontend |
| `v0.15.4` | `web-v0.1.18` | Headings for screen readers, and the debug pass | 11 | 406 frontend |

Compare any two steps with `git diff v0.15.1 v0.15.2` (see [versions.md](versions.md)). The backend is unchanged in
this stage: 395 tests, so 801 in all.

**Built:**
- **A contrast check that runs as a test.** It reads Tailwind's own colour file and `index.css`, finds every
  text-colour class in the app, works out the background it sits on, and checks WCAG AA in both the light and the dark
  theme. Its first run found real failures (faint grey text at 2.5:1 in 19 places, white-on-green buttons at 3.7:1),
  all fixed.
- **A visible focus ring** for keyboard users, and **Tab trapped inside dialogs** (the review panel and the command
  palette).
- **A Settings page**: light, dark or follow the system **live**, the daily goal, the keyboard shortcuts, and a
  confirmed reset. The theme state moved into one shared provider so the top-bar toggle and Settings never disagree.
- **A "Page not found" page** inside the normal layout.
- **Past attempts** under each Coding problem, from an endpoint that had existed since stage 8.
- **A level-1 heading on every page**, with a test that keeps it that way.

**Problems and solutions:**

| Problem | Solution |
| --- | --- |
| "Faint text" had sat on the backlog since web 0.1.7 with no way to find all of it | The contrast test finds it. Fixed: grey 400 to 500 in 19 places, the green Submit buttons to a darker green, an amber note, and the dark-mode leaf icons |
| My first mutation run of the contrast test missed a swapped red/blue weight and a wrong gamma knee in the colour maths | Added published WCAG reference values (`#777` on white is 4.48:1, `#767676` is 4.54:1, pure red 4:1, pure blue 8.59:1). A "hover: filter" mutant was equivalent (dead code), so the filter was removed instead of tested |
| Importing the CSS with `?raw` gave an empty string under Vitest | Read the two CSS files from disk with `node:fs`; added `@types/node` |
| The theme hook kept separate state per caller, so a second place to change the theme would go stale | One `ThemeProvider` context. A test renders the Settings radios and the top-bar toggle together and checks they stay in step |
| "Follow the system" only read the system once | The provider listens for the system change and removes the listener on unmount. Confirmed in the browser by flipping the emulated colour scheme: the page followed with no reload |
| Nothing tested the route table: removing the `/settings` route failed no test | `App.test.tsx` renders every sidebar link and palette command. **While writing it I found a real bug: an unknown URL rendered a completely blank screen**, with no layout and no way back (there had never been a catch-all route). Fixed with a Not-found page inside the layout |
| The top-bar title matched path prefixes, so `/historyx` was titled "History" | Titles match whole path segments; test rows pin the near-misses |
| The Coding history could show one problem's list under another, or a late failure under a good list | A counter per load (the pattern the page already used for runs): an older answer is ignored, for successes and failures. The first mutation run missed three such cases and each got a test |
| **My own mutation tooling gave a false "all caught":** a lost backslash in a heredoc broke a test file, every mutant then failed, and the script said none had survived | The script now runs the suite first and stops if the baseline fails. It also adapts its patterns to the file's own line endings (Git checks files out with CRLF here) and counts a pattern it could not apply as a miss |
| A passing test can pass for the wrong reason: the accessibility sweep kept passing after the coding mock lost a call, because the page quietly shows "could not load" | Added the call to the mock and noted the lesson in [web_log.md](web_log.md) 0.1.18 |
| The debug pass | 14 routes against the real API at 375 px and desktop: no horizontal overflow, no failed request, no React warning. It did find that the exam and results pages had no level-1 heading; both now have a hidden one and the sweep checks every page |

**Not covered, be clear:** nothing has run on Postgres; the theme, the daily goal and now the reset live in
`localStorage` (per browser, not per person); the contrast check sees class names, not pixels, so a colour set by
inline style or an image is invisible to it; the dark-mode look is still judged by eye; days are UTC; the palette is
a go-to box, not a content search; tutor sessions still have no history page; loading states are still the plain word
"Loading" (skeleton blocks stay on the backlog).

---

## Docker Desktop blocker (Phases 5-10 integration testing)

Every session since the Phase 5 build attempted to start Docker Desktop for integration testing
and failed. What looked at first like ordinary first-run slowness (documented in
[docker-desktop-setup.md](docker-desktop-setup.md)) turned out, after checking
`%LOCALAPPDATA%\Docker\log\host\monitor.log`, to be a specific, reproducible root cause:

```
starting services: initializing Ingest server: listening on unix://.../Docker/run/sailor-ingest.sock:
rename ... sailor-ingest.sock sailor-ingest.sock.stale: The file cannot be accessed by the system.
```

A leftover `sailor-ingest.sock.stale` file from a previous unclean shutdown blocks the rename
Docker Desktop performs on every startup, so it exits immediately, every time, with no dialog to
click through. Normal file deletion (`Remove-Item`, even with Docker fully quit) fails on the
stale file with the identical error — a wedged AF_UNIX socket handle that a plain file-system
operation can't clear. The fix is a Windows restart (see
[docker-desktop-setup.md](docker-desktop-setup.md)'s troubleshooting table for the full writeup);
that's outside what this session can do on its own, so Phases 5-7 remain code-complete but
integration-unverified until that happens and this section gets updated with real results.

---

## Design pass — green/botanical theme, sidebar shell, Progress page

Not a numbered roadmap phase — a visual redesign requested directly, using reference mockups
(dashboard-with-sidebar layouts, and separate watercolor leaf/floral corner artwork) as style
guides, plus one new page (`Progress`, which the roadmap's frontend structure names but no phase
had built yet).

**Built:**
- A custom `leaf` green Tailwind color scale (`index.css`, via Tailwind v4's `@theme`), replacing
  `indigo` for brand/interactive elements across every existing page; `stone` (warmer gray)
  replaced `slate` for neutrals. `emerald` was kept, deliberately, only for correct/incorrect quiz
  feedback, so brand color and semantic success color stay visually distinct
- `components/common/LeafDecoration.tsx` — an original hand-drawn SVG (radial wash + layered leaf
  silhouettes + veins, in the `leaf` palette) inspired by the reference watercolor images, not a
  reuse of them — those were AI-generated mood-board images, not licensed assets to embed
- `components/layout/Layout.tsx` rewritten from a simple top nav into a persistent left sidebar
  (logo, icon+label nav via `lucide-react`, active-route highlighting, a `LeafDecoration` at its
  foot) with a responsive fallback to a horizontal top bar below the `md` breakpoint
- New `/progress` page + `GET /api/progress`: total quizzes, average score, a score-over-time
  line/area chart, and accuracy-by-topic bars — both charts hand-rolled (SVG / CSS width%) rather
  than adding a charting library, since the data is simple enough not to justify one
- Home page redesigned with a leaf-decorated hero and a quick-link card grid to every other page

**Known limitation (accepted, documented):** `GET /api/progress` aggregates across all completed
quizzes with no course filter — `Quiz` has no direct course foreign key today, and there's only
one course in the seed data, so adding that filter now would be speculative (see backend.md's
Progress aggregation section for the exact join that would be needed later).

**Verified:** full type-check clean; walked every page (Home, Documents, Study, Progress,
QuizSetup, Quiz, Results) in the browser pane at both a mobile-width and a 1280px desktop
viewport to confirm the sidebar/top-bar responsive switch and color theme render correctly;
generated sample completed quizzes via `curl` to confirm the Progress page's charts render real
aggregated data, not just an empty state. Hit and fixed one real bug along the way: adding
`lucide-react` while the Vite dev server was already running left a stale dependency
pre-bundle cache, causing an "Invalid hook call" runtime error on client-side navigation — fixed
by clearing `node_modules/.vite` and restarting the dev server (a fresh browser tab was also
needed, since the open tab had cached the broken module graph).

---

## Stage 16 — A testing policy, and the wide topic broken into small ones (beyond the roadmap) ✅

**The request:** do the same (document the process as problem and solution, then the next stage, with tests and
debugging), but **test in proportion** (only the new feature and what is next to it, the whole suite only at a
milestone such as `v0.20`, or in a stage that adds no function), and **break the wide description** "AI-generated
quizzes, exam simulations, and a personalised tutor" **into smaller topics**: what each one is, what content it works
on, what it is for, and how it works behind the scenes.

| Tag | Web tag | Step | Tests added | Kind of test run |
| --- | --- | --- | --- | --- |
| `v0.16` | none | The testing policy ([testing.md](testing.md)) and the breakdown ([topics.md](topics.md)) | 0 | docs only; the new Mermaid diagram renders |
| `v0.16.1` | none | `GET /api/questions/topics/overview` | 5 backend | targeted: the new file, plus the quiz-flow and response-schema tests (21 passing) |
| `v0.16.2` | `web-v0.1.19` | The Topics page | 9 frontend | targeted: the 156 tests related to the changed files, plus the contrast and accessibility guards |

**Built:**
- **[topics.md](topics.md):** 15 small topics, each with *what it is*, *what content it works on*, *what it is for*
  and *behind the scenes*, a mind map, and an honest "What AI means here" (there is no LLM yet; the real parts are the
  local embeddings and the pgvector search).
- **[testing.md](testing.md):** the policy, and a ledger that states exactly what was run.
- **A topic overview in the app:** an endpoint and a **Topics** page showing, for every topic, the question count, the
  easy/medium/hard mix, the weeks that teach it, a few sample questions, your own accuracy, and links to practise it.

**Problems and solutions:**

| Problem | Solution |
| --- | --- |
| Every step re-ran 800+ tests, so a 20-line change cost minutes and added dozens of tests | `vitest related` runs the test files that import the changed files; the backend runs the touched module's tests. Whole-suite runs are kept for milestones and for stages with no new function. A step now adds roughly 3 to 10 tests |
| A smaller test run could silently hide a regression | It did not: the targeted run of the Topics step pulled in Home's tests (they share `navigation.ts`), and one failed because Home now has a Topics card. Two guards read source *text*, so `related` cannot see them; the policy names them and each UI step runs them |
| A total quoted in the docs could go stale when the whole suite no longer runs | The docs say "801 at the last full run, plus 14 added since" and the ledger lists each step |
| **A wrong claim I nearly shipped:** if the accuracy request failed, every topic would have said "Not practised yet" | Unknown and "none yet" are different states (`undefined` and `null`); a test makes the request fail and checks the words never appear |
| A sample list could leak answers | The endpoint sends question text only; a backend test checks the response has no answer or explanation |
| My first Topics tests failed: they looked for a card before the data had loaded | A helper that waits for the card |
| A test for the new API call would have been missing: every page test mocks it, so a wrong URL passes them all | A one-test file for the call; an injected wrong URL is caught |
| A previous check on a clean checkout needs a different test list now | Taken from `git diff --name-only <previous tag> <this commit>`, then `vitest related`; run for each step |

**Checks:** both new code steps were attacked with injected bugs (11 in the endpoint, 13 in the page), all caught
first time, after a baseline run proved the tests passed before anything was changed. The Topics page was also looked
at in the browser against the real API on SQLite (desktop, dark mode at 375 px, and a click-through to a pre-filled
quiz).

**Not covered, be clear:** nothing has run on Postgres; the topic label is free text on a question, so a typo makes a
new topic; the full suite has not run since `v0.15.4` and next runs at `v0.20`; accuracy decimals appear as the server
sends them, like the other pages.
