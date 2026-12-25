# StudyForge

A study platform that turns your lecture material into practice: timed quizzes, a tutor that works through your own
documents, a study plan that follows your level, and a record of what you still get wrong.

React 19 and TypeScript on the front, FastAPI and SQLAlchemy on the back, PostgreSQL with pgvector for storage.
[docs/topics.md](docs/topics.md) explains each part in turn: what it is, what it works on and what it does not do.

<img width="560" height="420" alt="image" src="https://github.com/user-attachments/assets/dd7b757c-4d2e-47f9-a3d9-16c93d7400c9" />

## Status: `v0.27.0`, release candidate for `1.0.0`

Everything below is built and covered by tests: 1214 backend and 1003 frontend at the last full run (see
[docs/testing.md](docs/testing.md)). `0.27.0` was the security step. Four things have **not** been verified, and `1.0.0`
should not be called done without knowing that:

- **It has never run on PostgreSQL.** The tests run real SQL on SQLite. pgvector search, the real embedding model and
  native enum and JSON behaviour are untested. Docker Desktop will not start on the development machine
  ([details](docs/docker-desktop-setup.md)).
- **The language model has never been called for real.** It is optional and off by default.
- **No screen reader has been used on it.** Accessibility is checked by automated tests and by keyboard in a browser.
- **Nobody else has tried to break into it.** The defences are tested by their author only.

## What it does

**Accounts.** Register and sign in; the session is a cookie that scripts cannot read, and passwords are hashed with
scrypt; a new one needs 12 characters. Your quizzes, documents, levels, plan and messages are yours alone. The first account registered is the owner,
who can see the list of accounts, turn one off and change roles, but not read anyone's work.

**Practise.**

- Timed exams filtered by week, topic and difficulty, with flagging, a review before handing in and keyboard shortcuts.
  Leaving an unfinished exam and coming back keeps your answers and the clock.
- Results with every answer explained, a history you can search, rename, archive, retake and export to CSV, and a
  notebook of the questions you last got wrong with a button that quizzes you on them.

**Learn from your own material.**

- Upload PDFs (up to 20 MB and 500 pages); they are read, split, embedded on your machine and made searchable.
- **Study** answers a question from the closest passages and shows the prompt it built. **Tutor** explains a passage,
  asks a question, gives hints and adjusts the difficulty. The **Quiz Agent** turns documents into new questions.
  **Assistant** takes a request in plain words and picks one of them, showing each step it took.

**Know where you are.**

- A level for each topic (five steps, from a rating that moves with your answers), found by a short placement quiz you
  may skip, or chosen by hand.
- A **study plan**: the unfinished quiz, open mistakes, topics due for review and one new topic, each with its reason.
- Progress charts, weak and strong topics, a daily goal, a message centre (goal reached, mistakes waiting, level ups)
  and a Home page you can rearrange.

**Using it.** Light and dark themes, a layout that works from 320 px, `Ctrl` or `Cmd` + `K` to go anywhere, motion that
stops when your system asks for less, and pages that say when something could not be loaded and offer to try again.

**Coding practice (off by default, owners only).** Write a Python function and run it against tests. It limits time and output, but
it is **not a security boundary**: the code runs as you, on your machine. Read the
[threat model](docs/backend.md#coding-sandbox-phase-10) before turning it on.

Without a language model, the answers, tutor explanations and generated questions are made by rules on the server:
the best-matching passage, your own text and fill-in-the-gap questions.

**Not built:** OCR for scanned pages (they are detected and skipped), a container-isolated code runner, editing the
question bank from the app, password reset by email, and pages for the evaluation metrics and the agent run log. See
[dev_roadmap.md](dev_roadmap.md) for what comes next.

## Security

The server limits how fast passwords can be guessed and accounts made, refuses requests forged by other web pages,
bounds every request and upload, sends protective headers, logs refusals, and will not start in production with unsafe
settings. What it protects, the rules it enforces and what it **still does not do** (no second factor, no password
reset, the code sandbox is not a boundary) are in [docs/security.md](docs/security.md).

**Before anyone else can reach your server,** follow
[section 8 there](docs/security.md#8-before-anyone-else-can-reach-the-server). Out of the box it is set up for your own
computer: it answers only to `localhost`, and the sample database listens only on it.

## Tech stack

| Layer    | Technology |
| -------- | ---------- |
| Frontend | React 19, TypeScript, Vite, React Router, Tailwind CSS v4, lucide-react, Axios |
| Backend  | Python 3.11 to 3.13, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, pypdf, sentence-transformers |
| Database | PostgreSQL 16 + pgvector (Docker Compose) |
| Tests    | pytest (SQLite), Vitest and Testing Library |

## Quick start

**1. Start PostgreSQL** (if Docker Desktop is not installed or will not start, see
[docs/docker-desktop-setup.md](docs/docker-desktop-setup.md)):

```bash
docker compose up -d
```

**2. Start the backend** ([details](docs/backend.md#local-setup)):

```bash
cd backend
python -m venv venv
venv\Scripts\activate              # Windows; `source venv/bin/activate` on macOS and Linux
pip install -r requirements.txt    # includes PyTorch (CPU) for local embeddings, a few hundred MB
cp .env.example .env
python -m app.database.seed        # NEW database only: deletes all tables and uploaded files, then adds sample data
uvicorn app.main:app --reload --port 8000
```

Updating an older copy? Run `pip install -r requirements.txt` and `npm install` again.

Already have a database you want to keep? Skip the seed and run `alembic upgrade head` instead. A database made before
migrations existed (before `0.20.0`) needs `alembic stamp 0001` once, first.

**3. Start the frontend** ([details](docs/frontend.md#local-setup)), in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** and create an account; the first one becomes the owner. The API is at
`http://localhost:8000`, with interactive documentation at `/docs`. To open the app from another computer, start the
frontend with `npm run dev -- --host` and add this computer's name or address to `ALLOWED_HOSTS` in `backend/.env`
(that connection is plain HTTP: use it only on a network you trust).

## Tests

No PostgreSQL or Docker needed.

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest -q
```

```bash
cd frontend
npm test
```

Known advisories in the packages: `python scripts/check_dependencies.py` in `backend/`, `npm audit` in `frontend/`.

## Optional features

**AI answers** are off until `backend/.env` has `LLM_ENABLED=true` and `ANTHROPIC_API_KEY`, the backend is restarted,
and each person turns them on in Settings. Their question, passages from their documents and their skill level are then
sent to Anthropic, and the calls are billed to your key (default model `claude-opus-5-6`; `LLM_MODEL` picks a cheaper
one). [Details and limits](docs/backend.md#language-model-0220).

**The coding sandbox** is off until `backend/.env` has `CODE_EXECUTION_ENABLED=true`, and then only owners can use it.
It runs code on the machine hosting the backend with no strong isolation, so keep it to your own practice on a machine
nobody else can reach.

## Documentation

| File | What is in it |
| --- | --- |
| [dev_roadmap.md](dev_roadmap.md) | Milestones to `1.0.0` and `2.0.0`, decisions and research |
| [dev_log.md](dev_log.md) | Every step since `0.17.0`: plan, problems, solutions |
| [docs/backend.md](docs/backend.md) | Layers, data model, API, how each feature works |
| [docs/frontend.md](docs/frontend.md) | Pages, folders, shared behaviour, tests |
| [docs/security.md](docs/security.md) | Threats, requirements, settings for a real server, what is not covered |
| [frontend/README.md](frontend/README.md) | Running, checking and changing the web app |
| [docs/testing.md](docs/testing.md) | How much testing a step gets, and the ledger of runs |
| [docs/topics.md](docs/topics.md) | The system broken into topics |
| [docs/docker-desktop-setup.md](docs/docker-desktop-setup.md) | Installing and repairing Docker Desktop |

Older records, kept as they were: [docs/roadmap.md](docs/roadmap.md) (the original vision),
[docs/plan.md](docs/plan.md), [docs/progress.md](docs/progress.md), [docs/versions.md](docs/versions.md),
[docs/web_design.md](docs/web_design.md) and [docs/web_log.md](docs/web_log.md).

```text
agent_StudyForge/
├── docker-compose.yml   PostgreSQL for local development
├── backend/             FastAPI app, migrations and tests
├── frontend/            React app and tests
└── docs/
```
