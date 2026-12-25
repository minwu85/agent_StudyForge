# StudyForge

Agentic AI Exam & Personalised Learning Platform — turns uploaded lecture material into
AI-generated quizzes, exam simulations, and a personalised tutor. See
[docs/roadmap.md](docs/roadmap.md) for the full long-term vision (agents, RAG, OCR, memory,
adaptive learning); this README covers what's actually built right now.

**That one line is really fifteen smaller topics.** [docs/topics.md](docs/topics.md) breaks it apart: for each
part (the question bank and its five topics, building a quiz, the exam simulation, scoring, AI-generated questions,
the tutor loop, learning memory, and so on) it says what it is, what content it works on, what it is for, how it
works behind the scenes, and what it does not do yet. [docs/testing.md](docs/testing.md) explains how much testing
each step gets and when the whole suite runs.

<img width="560" height="420" alt="image" src="https://github.com/user-attachments/assets/dd7b757c-4d2e-47f9-a3d9-16c93d7400c9" />

## Status: all ten roadmap stages built (v0.10) + database-backed tests (v0.11) + frontend tests (v0.12) + a dashboard, history and keyboard navigation (v0.13) + a mistakes notebook, review panel, daily goal, CSV export and dark mode (v0.14 to v0.14.4) + accessibility checks, a Settings page, a 404 page, Coding history and a debug pass (v0.15 to v0.15.4) + a testing policy, a topic breakdown and a Topics page (v0.16 to v0.16.2); not yet run on Postgres

A working quiz app, a full RAG pipeline, three agents behind an orchestrator and tool registry, and an
evaluation framework, an optional coding sandbox and 1922 tests at the last run of each suite (`v0.24.1`: 1055 backend; `v0.24.0`: 867 frontend; see `docs/testing.md`): React frontend, FastAPI backend, PostgreSQL + pgvector. Questions belong to a course and a week; users can upload their own PDFs,
which get extracted, chunked, embedded locally, and made semantically searchable; a `/study` page
retrieves relevant material for a question and builds the exact grounded-answer prompt the
roadmap describes; the Quiz Agent turns those same uploaded documents into new practice questions;
the Tutor Agent walks through material passage-by-passage with an explain → question → feedback →
hint loop, adjusting difficulty from recent accuracy; and every completed quiz now updates a
per-topic learning profile that recommends what to practice next. Study answers can be written by a Claude model (optional,
off by default, `v0.22.0`), and with the same switch it writes practice questions and tutor explanations for your skill
level (`v0.22.1`). Without it those are fill-in-the-gap questions made on the server. Personalised Memory is plain aggregation.
**The database code of every stage now runs against real SQL on SQLite** (`v0.11`: 74 integration
tests), which found and fixed four bugs that the unit tests could not see (quiz submission, starting a tutor
session and deleting a document were all broken). **It has not yet run on Postgres**, so pgvector search,
the real embedding model and native enum/JSON behaviour are still unverified — Docker Desktop hit a real,
diagnosed startup bug in this environment (see
[docs/docker-desktop-setup.md](docs/docker-desktop-setup.md)'s troubleshooting table); see
[docs/progress.md](docs/progress.md) for the full phase-by-phase build log and current
verification status.

**Implemented:**
- Course → Week → Question data model; quiz setup filtered by any combination of weeks
  (multi-select), topic, and difficulty
- Timed exam UI: question navigator, flagging, previous/next, manual and auto-submit;
  server-side scoring; results with a per-question answer review
- **PDF upload → text extraction → chunking → local embeddings → pgvector storage**, entirely
  local/free (no API keys); a `/documents` page to upload, track processing status, and run raw
  semantic search
- **RAG retrieval + prompt construction**: a `/study` page asks a question, retrieves the most
  relevant chunks across your uploaded material, and builds a structured
  (ROLE/TASK/CONTEXT/CONSTRAINTS/OUTPUT FORMAT) grounded-answer prompt — viewable in full in the
  UI. A Claude model can write the answer from those passages (off by default, see "Optional: AI
  answers" below); without one you get the best-matching passage, and the page says so
- **Quiz Agent**: generates multiple-choice questions from your uploaded documents
  (`POST /api/quizzes/generate-questions`, and a panel on the Quiz Setup page) — real RAG
  retrieval and a real rule-based Evaluation Agent (structure/duplicate/validity checks). Questions are written by the
  model when AI answers are on, and are otherwise fill-in-the-gap; the difficulty follows your skill level unless you
  choose one; accepted questions become ordinary `Question` rows, usable in any
  quiz immediately
- **Tutor Agent**: an adaptive explain → question → feedback loop (`/tutor` page,
  `POST /api/tutor/sessions` + `.../answer` + `.../hint`) that shows a passage from your material,
  checks understanding with a Quiz Agent-style question, and raises/lowers difficulty based on
  your last two answers, starting from your skill level. With AI answers on, the model explains the passage for that
  level and the original stays one click away; otherwise the "explanation" is your own unmodified document text
- **Study plan** (`/plan` and a "Today" box on Home): the unfinished quiz, open mistakes, topics due for review and one new
  topic, each with the reason. A topic you pass comes back after longer each time. Rules only, no model
- **Personalised Memory**: every quiz submission updates a per-topic `LearningProfile` (accuracy,
  recommended difficulty) and logs wrong answers as `Mistake`s; the Progress page's new "Learning
  memory" section surfaces weak/strong topics, a one-line recommendation, and a "Practice this
  topic" button that pre-fills Quiz Setup — real aggregation and a threshold rule, no LLM involved
- **Automatic Evaluation**: `POST /api/evaluation/run` scores your stored material (retrieval
  hit@1/hit@5/MRR via self-retrieval, question validity/uniqueness/answer-position balance, source
  grounding, tutor chunk coverage) and stores the numbers; pure scoring functions are separate from the
  database-backed runner, and `python -m pytest` runs **395 tests** (242 unit, 47 evaluation, 106 integration on in-memory SQLite) with no Postgres or Docker needed; `npm test` in `frontend/` runs **406 frontend tests** (Vitest + Testing Library, API mocked, no backend needed)
- **Agent infrastructure and the Assistant**: `POST /api/agent/chat` takes a request in plain words,
  an orchestrator picks the Study, Quiz or Tutor agent (or the learning memory) with rule-based intent
  rules, calls tools through a registry, and stores a run log of every step. The `/assistant` page shows the
  reply plus "How this was handled" (classify, route and each tool call with timings). Routing is
  deterministic and tested against 43 labelled phrasings, with its known misroutes pinned; it is not an LLM
- **Coding sandbox (optional, off by default)**: a `/coding` page where you write a Python function, run it
  against tests (two shown, the rest hidden), and get rule-based feedback. The runner enforces a time limit, an
  output cap, a scrubbed environment and process-tree kill, each shown with real-process tests, but it is **not a
  security boundary**: the code runs as you, on your machine. Only turn it on for your own practice code on a
  machine nobody else can reach (see [the threat model](docs/backend.md#coding-sandbox-phase-10))
- Scanned/image-only pages are detected and skipped (not silently dropped) — OCR itself is a
  documented stub, not implemented yet
- A **Progress** page (`/progress`, backed by `GET /api/progress`) charting quizzes completed,
  average score, score over time, and accuracy by topic
- A green/botanical design system (sidebar navigation, a custom `leaf` color palette, an original
  hand-drawn leaf decoration) applied across every page
- **A real dashboard and history (stage 13)**: Home shows a day streak, this week's quizzes, average and best
  score, a 14-day activity strip, recent quizzes and one suggested next step (resume, upload, first quiz, or practise
  your weakest topic); a `/history` page lists every quiz with Review, Retake and Resume; Results has a score ring,
  a by-topic breakdown and a review you can filter to wrong, flagged or unanswered answers; the exam takes A to D,
  arrow keys and F; and **Ctrl or Cmd + K** opens a command palette that finds any page or action
- **Mistakes, review and more (stage 14, five tagged steps `v0.14` to `v0.14.4`)**: a `/mistakes` notebook of the questions
  you last got wrong, with a button that builds a practice quiz from them; the exam shows a review panel (what is
  unanswered or flagged, each a jump button) before you hand in; Home has a daily-goal ring; History exports to CSV;
  and there is a dark mode that follows your system until you choose
- **Accessibility, Settings and a debug pass (stage 15, five tagged steps `v0.15` to `v0.15.4`)**: a test that checks the
  contrast of every text colour in both themes; a visible focus ring and Tab trapped inside dialogs; a `/settings` page
  (light, dark or follow the system live, daily goal, shortcuts, reset); a "Page not found" page instead of a blank
  screen; your past attempts under each Coding problem; and a level-1 heading on every page

**Not yet built** (see [docs/roadmap.md](docs/roadmap.md) for the phased plan): questions written by a
language model, a container-isolated code runner, the roadmap's Exam and Analytics agents, an LLM fallback for ambiguous requests, LLM-judged
evaluation, pages for the evaluation metrics and the agent run log, tests that run on Postgres itself,
content-aware difficulty selection, OCR, and the coding sandbox.

## Tech stack (current)

| Layer    | Technology |
| -------- | ---------- |
| Frontend | React 19, TypeScript, Vite, React Router, Tailwind CSS v4, lucide-react, Axios |
| Backend  | Python, FastAPI, SQLAlchemy 2.0, Pydantic v2, pypdf, sentence-transformers |
| Database | PostgreSQL 16 + pgvector (via Docker Compose) |

## Project structure

```text
agent_StudyForge/
├── docker-compose.yml      PostgreSQL for local dev
├── backend/                FastAPI app — see docs/backend.md
├── frontend/                React app — see docs/frontend.md
└── docs/
    ├── backend.md           Backend architecture, data model, API reference, setup
    ├── frontend.md           Frontend architecture, page/data flow, setup
    ├── docker-desktop-setup.md   Installing & running Docker Desktop for this project
    ├── progress.md           Phase-by-phase build log (what's done, what's next)
    ├── plan.md               Overall plan: map outline, flowcharts, stage roadmap, decisions, risks
    ├── versions.md           Stage = version (v0.N), commit map, how to compare before/after
    ├── web_design.md         Web style guide: tokens, page map, user-flow flowcharts, charts
    ├── web_log.md            Versioned log of web UI changes, challenges and solutions
    └── roadmap.md            Full original project vision and phased roadmap
```

## Quick start

**1. Start PostgreSQL** (see [docs/docker-desktop-setup.md](docs/docker-desktop-setup.md) if
Docker Desktop isn't installed/running yet):

```bash
docker compose up -d
```

**2. Start the backend** (see [docs/backend.md](docs/backend.md) for details):

```bash
cd backend
python -m venv venv && venv\Scripts\activate   # Windows; use `source venv/bin/activate` on macOS/Linux
pip install -r requirements.txt   # pulls PyTorch (CPU) for local embeddings — first install is a few hundred MB
cp .env.example .env
python -m app.database.seed   # resets the schema + seeds a course/weeks/questions
uvicorn app.main:app --reload --port 8000
```

**3. Start the frontend** (see [docs/frontend.md](docs/frontend.md) for details), in a second
terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. The API is at `http://localhost:8000` (interactive docs at
`http://localhost:8000/docs`).

**Run the tests** (no Postgres or Docker needed; the integration tests use in-memory SQLite):

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest -q
```

**Optional: AI answers** are off until you put `LLM_ENABLED=true` and `ANTHROPIC_API_KEY=...` in `backend/.env` and
restart the backend, and each person then turns them on in Settings. Their question, passages from their documents and
their skill level are sent to Anthropic, and the calls are billed to your key (default model `claude-opus-5-6`; `LLM_MODEL` picks a cheaper one).
Details and limits: [docs/backend.md](docs/backend.md#language-model-0220). This has not yet been run against the real API.

**Optional: the coding sandbox** is switched off until you set `CODE_EXECUTION_ENABLED=true` in `backend/.env` and
restart the backend. Read the [threat model](docs/backend.md#coding-sandbox-phase-10) first: it runs code on the
machine hosting the backend with no strong isolation.

## Documentation

- [docs/backend.md](docs/backend.md) — layering, data model, API reference
- [docs/frontend.md](docs/frontend.md) — pages, data flow, folder structure
- [docs/docker-desktop-setup.md](docs/docker-desktop-setup.md) — Docker Desktop install/start/troubleshooting
- [docs/progress.md](docs/progress.md) — phase-by-phase build log
- [docs/plan.md](docs/plan.md) — overall plan with flowcharts, stage roadmap, decisions, risks
- [docs/versions.md](docs/versions.md) — stage = version (`v0.1`..`v0.10`), git tags, before/after recipes
- [docs/web_design.md](docs/web_design.md) — web style guide, page map, flowcharts, charts
- [docs/web_log.md](docs/web_log.md) — web UI version log (`web-v0.1.x`): changes, challenges, solutions
- [docs/roadmap.md](docs/roadmap.md) — the full agentic-AI vision and every future phase
