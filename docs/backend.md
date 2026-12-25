# Backend

FastAPI + SQLAlchemy + PostgreSQL. This document describes what is actually implemented today
(Phase 1 MVP + Phase 2 question database + Phase 3 document pipeline + Phase 4 RAG + Phase 5 Quiz
Agent + Phase 6 Tutor Agent + Phase 7 Personalised Memory + Phase 8 Automatic Evaluation + Phase 9
Agent Infrastructure + Phase 10 Coding Sandbox — see [roadmap.md](roadmap.md) for the full long-term plan, and
[progress.md](progress.md) for the phase-by-phase build log).

## Stack

- **FastAPI** — HTTP API and request validation
- **SQLAlchemy 2.0** (declarative, typed `Mapped[...]` models) — ORM
- **PostgreSQL 16 + pgvector** (via Docker, image `pgvector/pgvector:pg16`) — relational data and
  chunk embeddings in one database
- **psycopg 3** — Postgres driver
- **Pydantic v2** (`pydantic-settings`) — request/response schemas and config
- **pypdf** — PDF text extraction (pure Python, no system dependency)
- **sentence-transformers** (`all-MiniLM-L6-v2`, 384 dims) — local, free embedding model; no API
  key, runs on CPU

## Layering

Requests flow through four layers, each with one job:

```text
api/routes/*.py    → HTTP concerns only: parse request, call a service, return its result
services/*.py       → business logic: orchestrates repositories, raises HTTPException on
                      invalid states (e.g. submitting an already-completed quiz)
repositories/*.py   → the only files that write SQLAlchemy queries
models/*.py         → SQLAlchemy table definitions
schemas/*.py        → Pydantic request/response shapes (never the same class as a model)
```

Routes never touch the database directly, and repositories never contain business rules — that
keeps the routing layer thin and the business logic testable without spinning up FastAPI.

## Folder structure (implemented so far)

```text
backend/
├── app/
│   ├── main.py                  FastAPI app, CORS, router registration
│   ├── config.py                Settings (reads backend/.env)
│   ├── api/
│   │   ├── dependencies.py      get_db, get_current_user (makes a route private), require_admin (owner only, 0.20.5)
│   │   └── routes/
│   │       ├── admin_users.py   GET /api/admin/users, PATCH /api/admin/users/{id} (owners only, 0.20.5)
│   │       ├── agent.py         POST /api/agent/chat, GET /api/agent/runs, GET /api/agent/tools
│   │       ├── coding.py        GET /api/coding/status|questions(/{id}|/{id}/submissions), POST /api/coding/questions/{id}/submit
│   │       ├── courses.py       GET /api/courses, GET /api/courses/{id}/weeks
│   │       ├── documents.py     POST /api/documents/upload, GET/DELETE /api/documents(/{id}), POST /api/documents/search
│   │       ├── evaluation.py    POST /api/evaluation/run, GET /api/evaluation/runs (owners only since 0.20.5)
│   │       ├── memory.py        GET /api/memory/profile
│   │       ├── progress.py      GET /api/progress
│   │       ├── questions.py     GET /api/questions/topics
│   │       ├── quizzes.py       POST/GET /api/quizzes, POST /api/quizzes/{id}/submit, POST /api/quizzes/generate-questions
│   │       ├── results.py       GET /api/results/{id}, GET /api/results/{id}/review
│   │       ├── skills.py        GET /api/skills, PUT /api/skills/topics/{topic}|overall, POST /api/skills/events/seen, POST /api/skills/placement(/skip|/{id}/answer) (0.21.0)
│   │       ├── study.py         POST /api/study/chat
│   │       └── tutor.py         POST /api/tutor/sessions, GET /api/tutor/sessions/{id}, POST .../answer, POST .../hint
│   ├── sandbox/
│   │   ├── runner.py            run_python: child process with time limit, output cap, scrubbed env (NOT a security boundary)
│   │   ├── judge.py             judge: syntax check, fixed harness, per-case results read from a file
│   │   ├── feedback.py          build_feedback: rule-based explanation (no LLM); hidden cases never revealed
│   │   └── samples.py           four seed coding problems + VISIBLE_CASE_COUNT
│   ├── tools/
│   │   ├── registry.py          ToolRegistry, Tool, ToolError, RunTrace/StepRecord (timed, logged calls)
│   │   └── default_tools.py     the five tools, bound to one DB session
│   ├── agents/
│   │   ├── orchestrator.py      classify_intent, extract_quiz_params, handle (routes to an agent via tools)
│   │   ├── quiz_agent.py        generate_questions: RAG chunks → cloze question candidates (stub, see
│   │   │                          Phase 5 section below) → evaluation_agent → accepted Question rows
│   │   ├── evaluation_agent.py  evaluate_generated_question: rule-based checks (no LLM needed)
│   │   └── tutor_agent.py       generate_turn (reuses quiz_agent's chunk selection + cloze stub),
│   │                              adapt_difficulty, build_hint — see Phase 6 section below
│   ├── services/
│   │   ├── coding_service.py    grade (pure), submit (guarded by CODE_EXECUTION_ENABLED), to_public
│   │   ├── agent_service.py     chat (orchestrate, then store the run and its steps), list_runs, list_tools
│   │   ├── document_service.py  upload_document (save file + run pipeline), list/get/delete, search_chunks
│   │   ├── evaluation_service.py run_evaluation (runs the suite, stores metrics), list_runs
│   │   ├── memory_service.py    record_quiz_result (called from quiz_service.submit_quiz), get_memory_profile
│   │   ├── progress_service.py  get_progress: aggregates completed quizzes into trend + per-topic accuracy
│   │   ├── dashboard_service.py get_dashboard (streak, week count, next step, activity), list_history; pure decision functions
│   │   ├── mistake_service.py   open_mistake_states (pure), list_open_mistakes, count_open_mistakes, create_practice_quiz
│   │   ├── quiz_service.py      create_quiz, get_quiz, submit_quiz, generate_questions (Quiz Agent entry point)
│   │   ├── result_service.py    result_summary, review (read-only, post-submission)
│   │   ├── study_service.py     ask: retrieve → build prompt → generate → assemble response
│   │   └── tutor_service.py     create_session, get_session, submit_answer, get_hint (Tutor Agent entry point)
│   ├── rag/
│   │   ├── extractor.py         extract_pdf_pages: per-page text via pypdf, flags scanned pages
│   │   ├── chunking.py          chunk_pages: ~800-char word-boundary chunks with ~150-char overlap
│   │   ├── embeddings.py        embed_texts/embed_query via a lazily-loaded sentence-transformers model
│   │   ├── vector_store.py      save_chunks, search_chunks (pgvector cosine distance) — low-level;
│   │   │                          build_search_statement builds the query separately so tests can inspect its SQL
│   │   ├── retriever.py         retrieve: embeds a question, calls vector_store, returns
│   │   │                          RetrievedChunk objects — the shared retrieval entry point used by
│   │   │                          both document search and the study endpoint
│   │   ├── generation.py        generate_answer — deliberately stubbed (see Phase 4 section below)
│   │   └── pipeline.py          process_document: orchestrates extract → chunk → embed → store
│   ├── ocr/
│   │   └── processor.py         page_needs_ocr (heuristic); extract_text_from_image is a documented
│   │                             stub (raises NotImplementedError) — the Phase 3 OCR extension point
│   ├── prompts/
│   │   └── study_prompts.py     build_study_prompt: ROLE/TASK/CONTEXT/CONSTRAINTS/OUTPUT FORMAT
│   ├── repositories/
│   │   ├── coding_repository.py     list_questions, get_question, save_submission, list_submissions
│   │   ├── agent_repository.py      save, list_recent (runs with their steps)
│   │   ├── course_repository.py     list_courses, get_by_id
│   │   ├── week_repository.py       list_weeks_with_counts
│   │   ├── document_repository.py   save, get_by_id, list_documents, delete
│   │   ├── evaluation_repository.py save, list_recent (runs with their metrics)
│   │   ├── memory_repository.py     get_or_create_profile, list_profiles, add_mistake, list_recent_mistakes
│   │   ├── progress_repository.py   completed_quizzes, topic_correctness_rows
│   │   ├── dashboard_repository.py  list_quizzes (filter + page), latest_in_progress, completion_times, counts
│   │   ├── mistake_repository.py    graded_attempts (every graded answer with its quiz's completion time)
│   │   ├── question_repository.py   list_topics, random_questions (topic/difficulty/week_ids), save_all
│   │   ├── quiz_repository.py       save, get_by_id (with eager-loaded questions)
│   │   └── tutor_repository.py      save, get_by_id (with eager-loaded turns), save_turn
│   ├── models/
│   │   ├── coding.py            CodingQuestion (JSON test cases), CodeSubmission
│   │   ├── agent.py             AgentRun, AgentStep
│   │   ├── course.py            Course, Week
│   │   ├── document.py          Document, DocumentStatus, DocumentChunk (with a pgvector column)
│   │   ├── evaluation.py        EvaluationRun, EvaluationMetric
│   │   ├── memory.py            LearningProfile (per topic), Mistake
│   │   ├── skill.py             SkillLevel, SkillProfile, SkillEvent, PlacementRun (0.21.0)
│   │   ├── question.py          Question (incl. nullable source_document_id), Difficulty, AnswerOption
│   │   ├── quiz.py              Quiz, QuizQuestion, QuizStatus
│   │   └── tutor.py             TutorSession, TutorSessionStatus, TutorTurn
│   ├── schemas/
│   │   ├── coding.py             CodingQuestionPublic (examples only), CodeSubmitRequest, CaseResultPublic, CodeSubmissionPublic
│   │   ├── agent.py              AgentChatRequest, AgentChatResponse, AgentStepPublic, AgentRunPublic, ToolPublic
│   │   ├── course.py            CoursePublic, WeekSummary
│   │   ├── document.py          DocumentPublic, ChunkSearchRequest, ChunkSearchResult
│   │   ├── evaluation.py         EvaluationRunRequest, EvaluationRunPublic, EvaluationMetricPublic
│   │   ├── memory.py             TopicMemory, MistakePublic, MemoryProfileResponse
│   │   ├── question.py          QuestionPublic (no answer), QuestionWithAnswer, TopicSummary
│   │   ├── quiz.py               QuizCreateRequest, QuizPublic, QuizSubmitRequest,
│   │   │                          QuestionGenerationRequest, QuestionGenerationResponse
│   │   ├── progress.py           ProgressSummary, ScoreTrendPoint, TopicAccuracy
│   │   ├── result.py             ResultSummary, ReviewResponse
│   │   ├── study.py              StudyChatRequest, StudyChatResponse, SourceExcerpt
│   │   └── tutor.py              TutorSessionCreateRequest, TutorSessionPublic, TutorTurnPublic,
│   │                               TutorAnswerRequest, TutorAnswerResponse, TutorHintResponse
│   ├── evaluation/
│   │   ├── metrics.py           rate, mean, hit_at_k, reciprocal_rank
│   │   ├── question_evaluator.py  evaluate_question_batch: validity, uniqueness, answer-position balance
│   │   ├── grounding_evaluator.py is_grounded / grounding_rate: is the question supported by the source?
│   │   ├── retrieval_evaluator.py self-retrieval cases + hit@1 / hit@k / MRR
│   │   └── runner.py            run_evaluation: the only evaluation module that touches the DB/embeddings
│   └── database/
│       ├── connection.py        SQLAlchemy engine/session, Base, get_db dependency
│       └── seed.py              seed(): resets schema + storage, then populate(db): 1 course, 5 weeks, 32 questions,
│                                  4 coding problems (populate takes any session, so tests use it too)
├── tests/
│   ├── conftest.py              fake document chunks shared by the unit tests
│   ├── unit/                    pytest suite, logic with fakes (see "Running tests")
│   ├── integration/             real code and SQL against in-memory SQLite (stage 11); not Postgres
│   └── evaluation/              labelled-routing accuracy test for the orchestrator
├── storage/documents/           uploaded PDFs on local disk, gitignored (not committed)
├── pytest.ini
├── requirements.txt
└── requirements-dev.txt         requirements.txt + pytest + httpx
```

Folders described in the roadmap that don't exist yet (`tools/`, `memory/`, `evaluation/`,
`orchestrator.py`) are intentionally not scaffolded — they belong to later phases and would just
be empty placeholders today. `agents/` now holds three agents (Quiz, Evaluation, Tutor), but
there's still no orchestrator: each agent is called directly by the service that needs it
(`quiz_service.generate_questions` calls `agents.quiz_agent` directly, `tutor_service` calls
`agents.tutor_agent` directly, `study_service.ask` does its own retrieve → prompt → generate
without going through `agents/`). An orchestrator earns its place once there's more than one entry
point deciding *which* agent to call for a given request (Phase 9, "Advanced Agent
Infrastructure") — right now the frontend already knows which agent it wants (Study vs Quiz vs
Tutor) by which page/button the student used, so there's no ambiguous request to route.

## Data model (Phase 1 + 2)

```text
courses          weeks                    questions                      quizzes                      quiz_questions
───────          ─────                    ─────────                      ───────                      ──────────────
id                id                       id                             id                            id
name              course_id → courses.id   course_id → courses.id         topic (filter used)           quiz_id  → quizzes.id
description       week_number              week_id → weeks.id             difficulty (filter used)       question_id → questions.id
                  title                    topic                          week_ids (JSON, filter used)    question_order
                                            question_text                  question_count                  selected_answer (nullable)
                                            option_a..option_d             time_limit_minutes                is_correct (nullable)
                                            correct_answer (A-D)           status (in_progress/completed)     flagged
                                            explanation                    score (nullable)
                                            difficulty (easy/med/hard)     started_at / completed_at
                                            source_document_id (nullable,
                                              → documents.id, set for
                                              Quiz Agent-generated questions)
                                            created_at
```

A `Question` belongs to exactly one `Week` (and, denormalized for convenience, the `Course` that
week belongs to) as well as carrying a free-text `topic` tag — weeks are "when it was taught",
topic is "what it's about". A quiz can filter by any combination of `week_ids` (multi-select),
`topic`, and `difficulty`; whichever ones were used are recorded on the `Quiz` row itself so a
completed quiz still shows what filters produced it.

**Migrations (Alembic, since 0.20.0).** The schema is versioned in `backend/migrations/versions/`; `0001` is the
baseline (the tables as they were at 0.19.2). From now on a model change comes with a migration:
`alembic revision --autogenerate -m "what changed"`, read the generated file, then `alembic upgrade head`.
`alembic upgrade head --sql` prints the SQL without a server. A database made by the old `create_all` is adopted with
`alembic stamp 0001`. `python -m app.database.seed` is still the *reset* tool: it drops everything, rebuilds the schema
**through the migrations** (`seed.rebuild_schema`), clears `storage/documents/` and inserts the sample data, so it wipes
local data. `tests/integration/test_migrations.py` fails if a model and the migrations disagree. The tests' own database
is still built with `create_all` (fast), which that guard proves is equivalent.

## Document pipeline (Phase 3)

```text
POST /api/documents/upload (course_id, week_id?, file)
        ↓
document_service.upload_document
        ↓ saves the PDF to storage/documents/<uuid>.pdf, creates a Document row (status=pending)
rag.pipeline.process_document
        ↓ rag.extractor.extract_pdf_pages    — pypdf, per page
        │    a page with < 20 extracted chars is treated as scanned/image-only and SKIPPED
        │    (ocr.processor.page_needs_ocr); Document.pages_needing_ocr counts these
        ↓ rag.chunking.chunk_pages           — ~800 chars/chunk, ~150 char overlap, word-boundary
        ↓ rag.embeddings.embed_texts         — sentence-transformers, one 384-dim vector/chunk
        ↓ rag.vector_store.save_chunks       — one DocumentChunk row per chunk (content + embedding)
        ↓
Document.status = ready, page_count / chunk_count recorded
```

`document_service.upload_document` runs this whole pipeline **synchronously inside the request**
— fine for the lecture-slide-sized PDFs this was tested against, but a multi-hundred-page PDF
would block the request for a while. A background task queue (Celery, arq, or FastAPI
`BackgroundTasks` at minimum) is a natural follow-up once that's a real problem, not before.

**Search without an LLM.** `POST /api/documents/search` embeds the query text and returns the
nearest chunks by pgvector cosine distance (`DocumentChunk.embedding.cosine_distance(...)`) —
no LLM call, just retrieval. This is deliberately the same `rag.vector_store.search_chunks`
primitive that Phase 4's retriever will call; Phase 4 adds the "feed the top chunks + question to
an LLM for a grounded answer" step on top of it. Exposing raw search now proves the ingestion
pipeline actually produces *searchable* embeddings, without pulling LLM integration into Phase 3's
scope.

**OCR is a stub.** `ocr/processor.py` detects scanned pages (`page_needs_ocr`) and the pipeline
correctly skips and counts them rather than crashing or silently dropping them, but
`extract_text_from_image` deliberately raises `NotImplementedError` — no OCR engine is wired in
yet. This was a scoping decision, not an oversight: build the common case (text-based PDFs) first,
implement OCR once there's a real scanned document to validate against.

## RAG / Study endpoint (Phase 4)

```text
POST /api/study/chat ({question, course_id, top_k?})
        ↓
study_service.ask
        ↓ rag.retriever.retrieve(question, course_id)
        │    embeds the question (same model as ingestion) → rag.vector_store.search_chunks
        │    → list[RetrievedChunk] (document, page, content, similarity)
        ↓ prompts.study_prompts.build_study_prompt(question, chunks)
        │    ROLE / TASK / CONTEXT / CONSTRAINTS / OUTPUT FORMAT, with each chunk numbered [n]
        │    and labeled with its source document + page, so the model (eventually) can cite them
        ↓ services.ai_service.answer(db, user_id, question, chunks)
        │    a language model if it is switched on (below), else the closest passage, said plainly
        ↓
StudyChatResponse { question, answer, model, used_llm, notice, sources[], prompt }
```

`question` is 1 to 2000 characters and `top_k` 1 to 10. `prompt` is exactly what was, or would be, sent to a model.
`used_llm` says whether a model wrote `answer`; `notice` is one plain sentence about why none did, or what was left out.

## Language model (0.22.0)

Off by default. **Two switches, both needed**, because a call costs the owner money and sends a person's document text away:

1. The server owner sets `LLM_ENABLED=true` and `ANTHROPIC_API_KEY` in `backend/.env`, then restarts the backend. The key
   comes from the Claude Console. It goes in that file only: never in the app, in chat or in git.
2. Each person ticks **Use AI for my answers and practice questions** in Settings (`users.ai_enabled`, off for every
   existing account).

An existing database needs `alembic upgrade head` first (migrations `0006` and `0007`).

| Setting | Default | Meaning |
| --- | --- | --- |
| `LLM_MODEL` | `claude-opus-5-6` | $4 / $20 per million tokens in / out. Cheaper: `claude-sonnet-5-6` ($2 / $10), `claude-haiku-5-5` ($0.10 / $0.50). Prices as of December 2026 |
| `LLM_EFFORT` | `medium` | how hard the model thinks (`low` to `max`) |
| `LLM_MAX_OUTPUT_TOKENS` | `16000` | output cap, thinking included |
| `LLM_TIMEOUT_SECONDS` | `90` | after this the person gets the closest passage |
| `LLM_MAX_CONTEXT_CHARS` | `24000` | passages sent, best first, whole only (the first always goes) |
| `LLM_DAILY_LIMIT_PER_USER` | `50` | requests per person per UTC day; failed attempts count |

**Data retention:** `claude-opus-5-6` requires 30-day data retention at Anthropic. An organisation with zero data retention
should set `LLM_MODEL=claude-opus-5-5`.

**The request** (`app/llm/anthropic_client.py`, plain `httpx`, no SDK): `POST /v1/messages`, `anthropic-version: 2026-10-21`
(which accepts no `temperature`/`top_p`/`top_k`), the fixed instructions as `system`, the passages and question as one user
turn, `output_config.effort`. On models that support it, `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`) lets
the API retry a refused request on another model; the answer names the model that wrote it. No retries of our own, no streaming.

**When there is no answer** (off, not opted in, over the limit, timeout, HTTP error, refusal, empty or unreadable reply) the
response is the normal 200 with the closest passage and a `notice`. Logs carry the reason and HTTP status only: never the
key, the question or document text.

**Privacy and safety.** Passages come from `retriever.retrieve`, which reads only the signed-in person's chunks; a test
checks the bytes that would be sent. Text inside a document is untrusted: the system prompt says not to follow it, which
lowers the risk and does not remove it. The model has no tools, so it cannot act on anything.

**Usage** is counted in `llm_usage` (one row per person per day: requests, input and output tokens). `GET /api/ai` shows the
person their count; there is no owner-wide view yet. The limit is per person, so the total spend is bounded by
accounts × 50 requests a day: set a spend limit in the Console as well.

**Not verified:** no call has been made to the real API. The tests use a fake transport.

## Level-aware answers and questions (0.22.1)

**Which level** (`skill_service.level_for`): the topic's own if it is rated, else the overall level (mean of rated topics,
else the chosen starting level), else none.

**Which difficulty** (`skill_rating.difficulty_for`), used when none is chosen: Beginner easy, Developing medium, Competent
and above hard (reaching Advanced needs correct hard answers), no level medium. It applies to question generation
(`difficulty` omitted), the Assistant (no difficulty word) and the start of a tutor session.

**Fill-in-the-gap questions** change with difficulty through their wrong options: easy takes words unlike the answer, hard
words like it (shared start or ending, similar length), medium any three. This is a heuristic, not a measured difficulty.

**With AI answers on for the person**, `agents/question_writer.py` asks the model for JSON held to a schema
(`output_config.format`), then checks every item: four different non-empty options, a correct index, a passage that was
really sent, a question of at least 15 characters, no repeats. One request per batch (up to 20 questions) or per tutor
turn, each counted against the daily limit. Explanations on the Study page and in the Assistant get a one-line instruction
for the level.

| Situation | Result |
| --- | --- |
| Model off or not opted in | fill-in-the-gap questions, no notice |
| Model fails, refuses, sends nothing usable, or the limit is reached | fill-in-the-gap, with a `notice` saying why |
| Model writes fewer questions than asked | the rest are fill-in-the-gap, with a `notice` |

**Tutor turns** written by the model store `explanation`, the question, `hint` and `source_passage` (migration `0007`).
A hint that contains the answer is dropped. On submit, the next turn is made **before** anything is saved, then the answer
is claimed with one conditional update: a failed call leaves the question open, and of two submits only one counts (the
other gets `400`; it may still have used a request).

**Limits of this:** a model's question can be wrong or ambiguous even when it passes the checks, and it goes into the
question bank like any other. Its "hard" is what it was asked for, not a measurement, and skill ratings trust it. Tutor
answers do not count towards skill levels.

**Why `retriever.py` exists separately from `vector_store.py`.** `vector_store.search_chunks` is
the low-level pgvector query; `retriever.retrieve` is the "give me relevant material for this
question" entry point other code should call — it's what `study_service` uses, and
`document_service.search_chunks` (the raw Phase 3 search endpoint) was refactored to use it too,
so there's exactly one place that turns a question into ranked chunks.

## Quiz Agent (Phase 5)

```text
POST /api/quizzes/generate-questions ({course_id, week_ids?, topic?, difficulty, question_count})
        ↓
quiz_service.generate_questions
        ↓ agents.quiz_agent.generate_questions
        │    1. select READY DocumentChunk rows for the course (+ week_ids filter, if given)
        │    2. for each chunk: _build_cloze_question — the stubbed "generate question" step
        │       (see below) — produces (question_text, four options, correct_answer) or None
        │    3. every candidate → agents.evaluation_agent.evaluate_generated_question
        │       (rule-based: four non-empty distinct options, answer must be one of them,
        │        question must contain a blank, minimum length) → accept or reject
        │    4. stop once `question_count` are accepted, or chunks run out
        ↓ question_repository.save_all(accepted questions)
        ↓
QuestionGenerationResponse { requested, accepted[], rejected[] }
```

This is the roadmap's "Quiz Agent → RAG → Generate question → Evaluation Agent → Valid? → Store"
pipeline (section 5.2), fully wired end-to-end — retrieval, evaluation, and storage are all real.

**Without a model** (AI answers off, or the model could not be used; see
[Level-aware answers and questions](#level-aware-answers-and-questions-0221) for the model path),
`_build_cloze_question` builds a real, working multiple-choice question directly from the
student's own material with a local heuristic:

1. Split a retrieved chunk into sentences; pick one long enough to be a meaningful question.
2. Pick the longest non-stopword word in that sentence as the "answer" and blank it out
   (`"... uses a *heap* to..." → "... uses a _____ to..."`).
3. Draw three distractors from the pool of similarly-extracted terms across *all* selected
   chunks (so distractors are plausible same-domain vocabulary, not random noise), unlike the
   answer for easy, like it for hard, any for medium (`0.22.1`).

This produces genuinely gradeable cloze questions without calling a model, and it exercises the
real evaluation and storage steps.

**Evaluation is rule-based, not LLM-based** (roadmap section 19's "Rule-based evaluation" layer):
`evaluate_generated_question` checks structure only (four distinct non-empty options, a valid
correct answer, a non-trivial question). It says nothing about whether the question is
*pedagogically* good — that's the roadmap's "LLM evaluation" layer (question quality, ambiguity,
difficulty), not built: model-written questions get the same structural checks.

**Generated questions are ordinary `Question` rows** — the only difference from hand-seeded ones
is a populated `source_document_id` (nullable FK to `documents`), so accepted questions
immediately show up in normal quiz creation (`POST /api/quizzes`) via the existing
topic/difficulty/week filters; there's no separate "AI question" code path anywhere else in the
app.

## Tutor Agent (Phase 6)

```text
POST /api/tutor/sessions ({course_id, week_ids?, topic?})
        ↓ tutor_service.create_session
        ↓ agents.tutor_agent.generate_turn(course_id, week_ids, exclude_chunk_ids=[])
        │    reuses quiz_agent's _select_chunks + _build_cloze_question + evaluation_agent —
        │    a "turn" is one chunk's full, unblanked content (the explanation) plus a cloze
        │    question built from a sentence inside it (the check question)
        ↓ TutorSession created (difficulty from the person's level, `0.22.1`) with its first TutorTurn
        ↓
TutorSessionPublic { ..., turns: [ { explanation, question_text, option_a..d, ... } ] }
        (no correct_answer in the response — hidden while a turn is unanswered, same principle as
         QuestionPublic during a quiz)

POST /api/tutor/sessions/{id}/answer ({selected_answer})
        ↓ tutor_service.submit_answer
        │    1. compare selected_answer to the current turn's stored correct_answer (rule-based,
        │       no LLM — same spirit as evaluation_agent, applied to a student's answer)
        │    2. update correct_streak / incorrect_streak / questions_asked / questions_correct
        │    3. agents.tutor_agent.adapt_difficulty(difficulty, correct_streak, incorrect_streak)
        │       — 2-in-a-row correct steps difficulty up, 2-in-a-row incorrect steps it down
        │       (roadmap section 9's adaptive-learning example), resetting both streaks on a change
        │    4. generate_turn again, excluding every chunk already used this session — appends a
        │       new TutorTurn, or ends the session (status=ended) once material runs out
        ↓
TutorAnswerResponse { is_correct, correct_answer, previous_difficulty, new_difficulty,
                      difficulty_changed, session: TutorSessionPublic }

POST /api/tutor/sessions/{id}/hint
        ↓ tutor_service.get_hint → agents.tutor_agent.build_hint(answer)
        ↓ masks all but the first/last letter (e.g. "heap" → "h__p"); marks the turn hint_used
```

This is the roadmap's Tutor Agent loop (section 5.3: explain → question → evaluate → identify
misunderstanding → hint → next question → adjust difficulty), and its adaptive-difficulty example
(section 9). Without a model (see [Level-aware answers and questions](#level-aware-answers-and-questions-0221) for
turns written by one) the Tutor Agent reuses Phase 5's cloze-question builder (importing `quiz_agent._build_cloze_question` etc. directly, since both agents live in
the same `agents/` package) and adds real, rule-based logic on top: streak tracking, difficulty
adaptation, and answer checking. In such a turn the `explanation` field is the chunk's original, unmodified text.

**Why a `TutorTurn` table instead of reusing `Question`.** A turn needs fields a `Question` row
doesn't: `student_answer`/`is_correct` (per-attempt, not shareable across students the way a quiz
question bank is), `hint_used`, `turn_order`, and `difficulty_at_time` (so a session's history
shows the difficulty *as it was* for each question, even after later turns raise or lower it).
Turns aren't reused in quizzes and don't need topic/course-wide discoverability, so they don't
need to be `Question` rows — they belong to exactly one `TutorSession` and nothing else.

**Known limitation (accepted, documented):** the adaptive difficulty label doesn't actually change
*which* chunks or sentences get picked — `generate_turn` selects from the same chunk pool
regardless of the session's current difficulty (there's no notion of "this sentence is harder than
that one" without an LLM to judge it). The difficulty value is tracked and surfaced honestly, and
does correctly gate what gets written onto new `TutorTurn`/`Question` rows, but it's a label
riding along the adaptive-learning *mechanism* rather than something that changes question
selection yet — the same "real pipeline, stubbed intelligence" tradeoff as Phase 4 and 5.

## Personalised Memory (Phase 7)

```text
POST /api/quizzes/{id}/submit
        ↓ quiz_service.submit_quiz   (scores the quiz, as before)
        ↓ memory_service.record_quiz_result(db, quiz)   ← new, runs BEFORE quiz_repository.save
        │    for each answered quiz_question:
        │      profile = memory_repository.get_or_create_profile(question.topic)
        │      profile.attempts += 1; profile.correct += 1 if correct
        │      if incorrect: memory_repository.add_mistake(question_id, quiz_id, topic, selected_answer)
        │      profile.recommended_difficulty = f(profile.correct / profile.attempts)
        ↓ quiz_repository.save(db, quiz)   commits the quiz AND every profile/mistake change
        │    together, since they're all pending on the same SQLAlchemy session

GET /api/memory/profile
        ↓ memory_service.get_memory_profile
        │    split LearningProfile rows into weak (<70% accuracy) / strong (>=70%), sorted so the
        │    weakest topic is first; build one recommendation sentence from the weakest topic;
        │    attach the 10 most recent Mistake rows (joined to their Question for review)
        ↓
MemoryProfileResponse { weak_topics[], strong_topics[], recommendation, recent_mistakes[] }
```

**This phase needed no stub.** Every previous agent (Study, Quiz, Tutor) has an LLM-shaped step
standing in for a real model call. Personalised Memory doesn't — "track accuracy per topic and
recommend the weakest one" is genuinely complete as plain aggregation plus a threshold rule, with
nothing waiting on a future LLM integration. The difficulty-recommendation thresholds
(`<60%` → easy, `60-70%` → medium, `>=70%` → hard) are a deliberate, simple, documented choice —
not a placeholder for a smarter algorithm later, just *a* reasonable rule, chosen the same way
Tutor Agent's 2-in-a-row streak rule was.

**Why `record_quiz_result` runs inside `submit_quiz` instead of its own endpoint.** A learning
profile that updates on a delay, or requires a separate client call, risks going stale or being
skipped entirely if the frontend forgets to call it. Folding it into the same service function and
the same DB transaction as scoring means the memory update is a property of "a quiz was submitted",
not a separate feature a caller can forget.

**Known limitation (accepted, documented):** no real user/auth system exists anywhere in the app
(see the seed data — everything is one implicit single-user course), so this is one global memory
profile, not per-student — same scope as the existing `GET /api/progress`. Tutor Agent sessions
don't feed this memory yet either: a `TutorTurn` comes from whatever document chunk the agent
happened to pick, not a `Question.topic`-tagged bank the way quiz questions are, so there's no
clean topic label to attribute a tutor answer to. Only quiz submissions update `LearningProfile`
for now.

## Automatic Evaluation (Phase 8)

Roadmap section 19 asks for evaluation in layers. This stage builds the rule-based layer and the
RAG layer, stores the numbers, and adds the first automated test suite; the LLM-judge layer waits for a
real model.

```text
POST /api/evaluation/run ({course_id, sample_size?})
        ↓ evaluation_service.run_evaluation
        ↓ evaluation.runner.run_evaluation   (the ONLY evaluation module that touches DB / embeddings)
        │    1. retrieval   — pure evaluator: retrieval_evaluator.evaluate_retrieval
        │         a sentence from each sampled stored chunk becomes a query ("self-retrieval");
        │         did rag.retriever.retrieve return that chunk?   → hit@1, hit@5, MRR
        │    2. quiz agent  — agents.quiz_agent.generate_questions, candidates scored then DISCARDED
        │         question_evaluator.evaluate_question_batch → validity, uniqueness, answer-position balance
        │         grounding_evaluator.is_grounded           → is the filled-in sentence in the source?
        │         acceptance rate = accepted / (accepted + rejected candidates)
        │    3. tutor agent — repeat tutor_agent.generate_turn until it returns None
        │         → chunk_coverage = chunks that can become a turn / all chunks
        ↓ evaluation_repository.save   one EvaluationRun + one EvaluationMetric row per number
        ↓
EvaluationRunPublic { id, course_id, sample_size, created_at, metrics: [{name, value, detail}] }

GET /api/evaluation/runs?limit=10     most recent runs with their metrics, newest first
```

| Metric | Meaning | Good value |
| --- | --- | --- |
| `retrieval.hit_at_1`, `retrieval.hit_at_5`, `retrieval.mrr` | does vector search find text known to be indexed | close to 1.0 |
| `quiz.candidate_acceptance_rate` | share of generated candidates that pass the evaluation agent | higher is better |
| `quiz.validity_rate` | share of accepted questions that re-validate cleanly | 1.0 |
| `quiz.unique_question_rate` | distinct question texts / questions | 1.0 |
| `quiz.answer_position_max_share` | share of questions whose answer sits in the most common slot | about 0.25 (4 options) |
| `quiz.grounding_rate` | filled-in question found verbatim in its source document | 1.0 |
| `tutor.chunk_coverage` | stored chunks that can become an explain + question turn | higher is better |

**Design choices worth knowing:**
- **Pure scoring is separate from the runner.** `metrics.py` and the three evaluators are plain
  functions over plain values, so they are unit-tested with no database. `runner.py` is the thin
  glue that fetches real data and calls them; its dependencies are swapped for fakes in
  `tests/unit/test_evaluation_runner.py`.
- **Evaluation never writes to the question bank.** The Quiz Agent's candidates are scored and thrown
  away, so running an evaluation can't pollute quizzes.
- **No labelled data, so retrieval is self-retrieval.** It proves the index can find what is in it;
  it does not measure how well open-ended student questions are answered. Chunk overlap can rank a
  neighbouring chunk first, which lowers the score slightly and is left in deliberately.
- **`quiz.grounding_rate` and `quiz.validity_rate` should be 1.0 today, by construction.** The local
  cloze generator only ever blanks a word in a sentence copied from the source, and only accepted
  (already validated) questions are scored. They are regression guards now, and become real
  measurements the day an LLM generates the questions.
- **`quiz.answer_position_max_share` guards the shuffle.** A generator that always put the answer in
  slot A would score 1.0 here while looking fine question by question.

**Not covered yet (honest gaps):** answer correctness (the scoring inside `quiz_service.submit_quiz`
and `tutor_service.submit_answer` needs a database to test and has none yet), LLM-judged question quality
(ambiguity, difficulty), citation correctness in Study answers, and a UI for the metrics. The evaluation
endpoint and runner have been tested only against fakes; they have never run against Postgres and the
embedding model (Docker blocked, see [docker-desktop-setup.md](docker-desktop-setup.md)).

## Agent infrastructure (Phase 9)

Roadmap sections 20, 22 and 26: a tool layer, an orchestrator that routes a plain-words request to
the right agent, and a log of every run.

```mermaid
flowchart TB
    U["Student message"] --> API["POST /api/agent/chat"]
    API --> SVC["agent_service.chat"]
    SVC --> ORCH["orchestrator.handle"]
    ORCH -->|"classify_intent"| INT{"Intent"}
    INT -->|"study"| ST["Study handler"]
    INT -->|"quiz"| QZ["Quiz handler"]
    INT -->|"tutor"| TU["Tutor handler"]
    INT -->|"progress"| PR["Progress handler"]
    INT -->|"unknown"| HELP["Help text, no tool"]
    ST --> REG["ToolRegistry.call"]
    QZ --> REG
    TU --> REG
    PR --> REG
    REG --> TOOLS["Tools:<br/>search_knowledge, compose_answer,<br/>generate_questions,<br/>start_tutor_session, get_weak_topics"]
    REG -->|"every call becomes a step"| TRACE["RunTrace"]
    ORCH --> TRACE
    TRACE --> SVC
    SVC -->|"agent_repository.save"| DB[("agent_runs + agent_steps")]
```

```text
POST /api/agent/chat ({message, course_id})
        ↓ agent_service.chat
        │    registry = build_default_registry(db)        tools bound to this request's session
        │    result   = orchestrator.handle(message, course_id, registry, trace)
        │         step 1  classify  classify_intent   -> study | quiz | tutor | progress | unknown
        │         step 2  route     <agent name>      (or "none" for unknown)
        │         step 3+ tool      <each registry call, with duration and a short argument summary>
        │    store one AgentRun + one AgentStep per trace step (status "ok" or "failed")
        ↓
AgentChatResponse { run_id, intent, agent, status, reply, data, steps[] }

GET /api/agent/runs?limit=10   recent runs with their steps, newest first
GET /api/agent/tools           the registry's tool names and descriptions
```

| Intent | Trigger (checked in this order, first match wins) | Agent | Tools called |
| --- | --- | --- | --- |
| `tutor` | "teach me", "tutor", "walk me through", "guide me", "coach me" | `tutor_agent` | `start_tutor_session` |
| `quiz` | "quiz me", "test me", "practice questions", "mock exam", "generate / create / make / write / give me ... questions or quiz" | `quiz_agent` | `generate_questions` |
| `progress` | "progress", "weak", "strong", "how am I doing", "my score / accuracy / results / mistakes", "what should I practice", "performance" | `memory_profile` | `get_weak_topics` |
| `study` | ends with "?" or starts with explain / what / why / how / define / describe / summarise / compare / tell me / show me | `study_agent` | `search_knowledge`, `compose_answer` |
| `unknown` | anything else, including an empty message | `none` | none |

A quiz request also parses a count and difficulty out of the text ("3 hard questions"; default 5 and
medium, count clamped to 1 to 20).

**Design choices worth knowing:**
- **Rule-based routing, not an LLM.** Deterministic, free, and testable, at the price of only
  understanding phrasings it has rules for. `tests/evaluation/test_intent_routing.py` holds it to 43
  labelled phrasings (all must route correctly) and pins the known misroutes separately.
- **Tools are injected, so the orchestrator never touches the database.** `default_tools.py` is the only
  place a database session meets a tool; tests hand the orchestrator a fake registry.
- **A failing tool never becomes a 500.** `ToolRegistry.call` turns any exception (using an
  `HTTPException`'s `detail` when there is one) into a logged failed step and a `ToolError`; the
  orchestrator replies "I couldn't complete that: ..." and the run is stored with status `failed`.
- **The "Analytics Agent" does not exist.** Progress questions are answered by the learning-memory
  service through the `get_weak_topics` tool, and the run records that honestly as `memory_profile`.
- **Explanations go through `ai_service`** (`compose_answer`, 0.22.0); without a model the reply is the closest passage and says why.

**Known limits (pinned by tests or documented):** "Explain how to make questions harder" routes to *quiz*
(it contains "make ... questions"); "I need to understand heaps" routes to *unknown* (a statement, not a
question); a week named in the request ("Quiz me on week 3") is ignored and all weeks are used; each message
is independent (no memory of the conversation); `Skills` and the Exam and Analytics agents from the roadmap
are not built.

## Coding sandbox (Phase 10)

An optional programming mode: the student writes a Python function, it is run against test cases, and they get
feedback. It is the one place the backend **executes code written by the user**, so read the threat model before
turning it on.

```mermaid
flowchart TB
    S["Student submits code"] --> R["POST /api/coding/questions/id/submit"]
    R --> G{"CODE_EXECUTION_ENABLED?"}
    G -->|"no, the default"| X["403: switched off, nothing else touched"]
    G -->|"yes"| Q["load question and test cases"]
    Q --> SY{"does it compile?"}
    SY -->|"no"| E1["error: syntax, line N, no code run"]
    SY -->|"yes"| W["temp dir: solution.py, harness.py, config.json"]
    W --> C["child process: time limit, output cap, scrubbed env"]
    C --> H["harness calls the function per case and saves results.json after each"]
    H --> J["judge reads results: passed, failed, error or timeout"]
    J --> F["rule-based feedback, hidden cases masked"]
    F --> D[("code_submissions")]
```

**Switching it on:** set `CODE_EXECUTION_ENABLED=true` in `backend/.env` and restart. `CODE_TIMEOUT_SECONDS`
(default 5) and `CODE_MAX_OUTPUT_BYTES` (default 10000) tune the limits. `GET /api/coding/status` tells the page
which state it is in.

### Threat model: what it does and does not protect

| Concern | Today | Evidence |
| --- | --- | --- |
| Infinite loop or slow code | Killed at the time limit; the judge reports which case it was stuck on | `test_an_infinite_loop_is_killed_at_the_time_limit`, `test_an_infinite_loop_times_out_and_names_the_case_it_was_stuck_on` |
| Runaway output | Cut off at the cap and the process stopped | `test_runaway_output_is_cut_off_and_the_process_killed` |
| Reading the backend's secrets through environment variables | The child starts with a minimal environment (`-I`, nothing inherited) | `test_the_child_cannot_see_the_backends_environment` |
| `input()` hanging the run | stdin is closed; it raises `EOFError` | `test_stdin_is_closed_so_input_cannot_hang` |
| Leftover processes after a timeout | The whole process tree is killed (`taskkill /T` on Windows, a process group elsewhere) | `test_a_timeout_kills_child_processes_the_script_started` |
| Hidden test answers leaking | Masked in the response and never shown in feedback | `test_nothing_about_a_failing_hidden_case_reaches_the_response_or_the_feedback` |
| Running when nobody opted in | Refused with a 403 before the database or the judge is touched | `test_submitting_while_disabled_is_refused_before_anything_runs` |
| **Reading or writing files, or using the network, as the backend's user** | **Not prevented.** The child runs as the same user with the same access | none: a known gap |
| **Using lots of memory or CPU within the time limit** | **Not prevented.** There is no memory limit | none |
| **A determined student forging a pass** (their code can write the results file) | **Not prevented.** It only cheats themselves, which is fine for a single-user study tool and not for an exam | none |
| A grandchild process that outlives a normally-exiting parent | **Not killed** | none |

So it is reasonable for running your own practice code on your own computer, and **not** safe for running other
people's code or for exposing the backend on a network. The intended production runner is a locked-down container
(no network, read-only filesystem, memory and CPU limits, an unprivileged user). `runner.run_python` is the single
function to replace; Docker being unavailable on this machine is why that isn't built.

**How a problem is judged.** `judge.judge(code, function_name, cases, timeout, cap)` compiles the code in the backend
process for a friendly syntax message, then writes `solution.py`, a fixed `harness.py` and `config.json` (function
name and cases) to a temp directory and runs the harness. The harness imports the solution, calls the function once
per case, compares with `==` after a JSON round-trip (so a returned tuple equals an expected list), and rewrites
`results.json` after every case. Results go to a file rather than stdout so a student's `print` can't corrupt them.
Each case also reports `ran`, so a syntax error or a hang shows "Not run" instead of a fake failure.

**Visible and hidden cases.** The first `VISIBLE_CASE_COUNT` (2) cases are shown as examples; the rest are hidden, and
the response gives only pass/fail for them. A solution that special-cases the examples fails the hidden ones.

**Feedback is rule-based** (no LLM), the same labelled-stand-in pattern as the rest of the project. It names the first
failing visible case with its input, expected and actual values, says when a hidden test failed without revealing it,
and has its own message for syntax, load, crash, output and timeout outcomes.

**Known limits.** Python only; one function per problem; submission history is stored and available at
`GET /api/coding/questions/{id}/submissions` but has no page; saving submissions and seeding the four sample
problems have never run against Postgres (Docker blocked).

## Progress aggregation

`GET /api/progress` aggregates every *completed* `Quiz`: `score_trend` is one point per quiz
ordered by `completed_at` (for a line chart), and `topic_accuracy` groups every answered
`QuizQuestion` by its `Question.topic` and computes a correct/total ratio. It intentionally has
no `course_id` filter — `Quiz` has no direct course foreign key (a quiz is built from a
`topic`/`week_ids`/`difficulty` filter, not tied to one course row), and since only one course
exists in the seed data anyway, adding that filter now would be speculative. If multi-course
support becomes real, this is the first place that will need a join through
`QuizQuestion → Question → course_id` to scope correctly.

## Dashboard and history (stage 13)

`GET /api/dashboard` feeds the Home page and `GET /api/history` feeds the History page. Both only count data that
is already stored (quizzes, questions, documents and the learning memory); there are no new tables.

| Field | Rule |
| --- | --- |
| `total_quizzes`, `average_score_percentage`, `best_score_percentage` | completed quizzes only, reusing `progress_service`; best is `null` before the first quiz |
| `streak_days` | consecutive UTC days with at least one completed quiz, counted back from today. **If today has none yet but yesterday did, the streak is still alive** (counted from yesterday); after a whole missed day it is 0 |
| `quizzes_this_week` | completed in the last 7 days **including today** (today and the six days before) |
| `activity` | exactly 14 entries, oldest first, ending today, empty days included |
| `in_progress` | the newest unfinished quiz, or `null` |
| `recent_quizzes` | the five newest completed quizzes |
| `documents_ready`, `questions_in_bank` | counts; only documents with status `ready` count |
| `next_step` | the first rule that applies: **resume** an unfinished quiz, else **upload** (no ready documents), else **first_quiz** (none completed), else **practice_weak** (the weakest topic from the memory, link pre-filled and URL-encoded), else **keep_going** |

`GET /api/history` takes `status` (`completed` or `in_progress`), `topic`, `limit` (1 to 100, default 20) and
`offset`. It returns `{total, items}` newest first, where `total` is the count for the *filters*, not for the page,
so the client can show "Showing 10 of 23". Unfinished items have `null` score fields. Bad paging and unknown
statuses are 422.

Days are UTC calendar days because timestamps are stored in UTC, so a student far from UTC may see a quiz counted
on the neighbouring day. `compute_streak`, `build_activity` and `choose_next_step` are pure functions (`today` is a
parameter) with their own unit tests.

## Mistakes notebook (stage 14)

`GET /api/mistakes` lists the questions the student **currently** gets wrong, and `POST /api/mistakes/practice`
builds a quiz from them. There is no new table: it is derived from the answers already stored on `QuizQuestion`.

| Rule | Behaviour |
| --- | --- |
| Open mistake | the student's **most recent graded answer** to the question was wrong; answering it correctly later closes it, and getting it wrong again re-opens it |
| Skipped | a question submitted with no answer counts as wrong (`is_correct` is false), and the page says "left blank" |
| Never submitted | `is_correct` is `null`, so it never counts; an unfinished quiz contributes nothing because answers are graded only at submit |
| `times_wrong` | how many graded attempts were wrong, in total; `last_selected_answer` and `last_wrong_at` come from the latest wrong attempt |
| Order | most recently missed first |
| `?topic=` | filters `items` only: `total` and the topic counts stay for all topics so the chips do not change under the student |
| Practice | `{topic?, question_count 1..50 (default 10), time_limit_minutes?}`; picks a random sample (never more than exist) of open mistakes and creates an ordinary quiz, so it is taken, graded and counted like any other; **404** "No open mistakes to practise" when there are none |

Ordering of attempts uses the quiz's completion time, then the quiz id, so two quizzes finished in the same instant
still have a defined "latest". The dashboard gained `open_mistakes` and a `review_mistakes` next step (after
`practice_weak`, before `keep_going`). `open_mistake_states` is a pure function with its own unit tests.

## Topic overview (stage 16)

`GET /api/questions/topics/overview` answers "what is in this topic?" for the **Topics** page. It is one query (every
question joined to its week) grouped in Python, like `list_topics`; there is no new table.

| Field | Rule |
| --- | --- |
| `topic`, `question_count` | one entry per topic label, alphabetical |
| `by_difficulty` | `{easy, medium, hard}`; a level with no questions is `0`, never missing, so the client can draw all three |
| `weeks` | the distinct weeks the topic's questions sit in, in week order (the built-in bank has exactly one per topic, a topic made from uploaded material may have several) |
| `from_documents` | questions with a `source_document_id`, i.e. generated from an uploaded document; deleting the document sets that to null, so this counts only questions whose document still exists |
| `samples` | the question text of the three lowest-numbered questions, so the list is stable between calls. **Never the options, the answer or the explanation**: a student could otherwise read answers before taking a quiz |

Tested in `test_topics_flow.py` (5): the counts per difficulty, the weeks, the samples and the absence of answers, the
document count after a real generate-questions call, and a topic spread over two weeks.

## Accounts (0.19.0)

Passwords use `hashlib.scrypt` (standard library, no new dependency): a random 16-byte salt per user and `N=2^17,
r=8, p=1` (about a second per hash on the owner's machine). The cost is stored inside each hash
(`scrypt$N$r$p$salt$key`), so raising the settings later upgrades a user's hash the next time they sign in. A session is
a random 256-bit token in an `HttpOnly`, `SameSite=Lax` cookie (`sf_session`, 14 days); only its SHA-256 is stored in
`user_sessions`. After 5 wrong passwords an account is locked for 15 minutes. `get_current_user` (in
`api/dependencies.py`) makes a route private. **Since 0.20.2 every route except `GET /api/health`, `POST /api/auth/register`
and `POST /api/auth/login` requires it** (anything else answers 401), and `tests/integration/test_private_routes.py` walks
the real route table so a new route without it fails the build.
Settings (env): `PASSWORD_SCRYPT_N`, `SESSION_DAYS`, `SESSION_COOKIE_SECURE` (set to true behind HTTPS),
`LOGIN_MAX_FAILURES`, `LOGIN_LOCK_MINUTES`. Known limits are listed in [dev_log.md](../dev_log.md) under `0.19.0`.

### Managing accounts (0.20.5)

The first account is the owner (`role = admin`); an owner can make others owners. `require_admin` answers 401 to a visitor and
403 to anyone who is not an owner. Owners can list accounts (id, email, name, role, active, created, last sign-in; never the
hash, the failure count or the lock) and change `role` and `is_active` (`PATCH`, a missing or null field is left alone, the
same value twice is fine). They never see another person's quizzes, documents or answers, and there is no delete (it would
cascade to all of that person's data).

- **Switching an account off** (`users.is_active = false`, migration `0004`) ends all its sessions at once and refuses sign-in.
  The refusal is 403 "This account has been turned off…" and is given only after the right password; a wrong password or an
  unknown email still answers the same 401 as ever, so a stranger cannot find out which accounts exist. A session that is
  somehow still there is refused as well, in `resolve_session` (a second lock).
- **There must always be an active owner.** Demoting or switching off the last active owner is 409, for the caller too: an
  owner may hand over by demoting or switching off themselves when another active owner exists. An owner who is switched off does not
  count. Known limit: two owners acting on each other in the same few milliseconds could both pass the check (no row lock;
  SQLite has no `FOR UPDATE`); revisit with PostgreSQL.
- Registering signs a person in, so it also sets their last sign-in time (the owner's list would otherwise say "Never signed in" for someone who is using the app).
- The evaluation run history (`GET /api/evaluation/runs`) is owner-only; starting a run stays open to any signed-in user and
  uses their own documents.

## Study plan (0.22.2)

`services/study_plan_service.py`, worked out on each `GET /api/plan` from submitted quizzes, levels, mistakes, documents
and the unfinished quiz. No table, no migration, no model.

**Review boxes** (per topic): a UTC day is passed when at least 70% of that day's answers on the topic were right. The box
is the number of passed days in a row ending at the latest; the topic comes back after 1, 2, 4, 7 or 14 days (box 0 to 4+).

**Today's tasks, at most 4, in order:** the unfinished quiz; open mistakes; due topics (failed last time first, then lowest
score, then most overdue); one topic never practised (lowest known level first); uploading notes if there is no document.
When the list is full, the new topic keeps its place and the extra reviews wait, shown as due under `upcoming`.

A topic link carries the difficulty for the topic's level (`0.22.1`), only when the person has a question at it. A topic
with no questions left is not listed.

**Limits:** a day with a single right answer counts as passed, so the schedule is only as good as the practice behind it.
Days are UTC. Tutor answers and the coding exercises are not counted.

## Skill levels (0.21.0)

An Elo-style rating per person and topic, shown as five levels: Beginner, Developing, Competent, Advanced, Expert. The maths is
pure and lives in `services/skill_rating.py` (no database); `services/skill_service.py` applies it.

| | |
| --- | --- |
| Question ratings | by label: easy 900, medium 1050, hard 1200 (an estimate, not calibrated from data) |
| A person starts at | 1000; expected score `1 / (1 + 10^((item - person) / 400))`; `rating += K (result - expected)`; K 32 for a topic's first 20 answers, then 16; kept within 600 to 1600 |
| Levels (lowest rating) | Beginner 0, Developing 1050, Competent 1150, Advanced 1250, Expert 1350; a level chosen by hand or placed starts at 1000 / 1100 / 1200 / 1300 / 1400 |

**Every answered quiz question** moves its topic's rating (`quiz_service.submit_quiz` calls `skill_service.record_quiz` in the same
transaction as the quiz, so a failure leaves the quiz unfinished).

**Going up** is automatic: the rating must be in a higher band, at least 5 answers must have been given at the current level, and
Advanced or Expert also need 3 correct *hard* answers on that topic. One step at a time; each rise writes a `skill_events` row that
the app shows once (`POST /api/skills/events/seen` marks them). **Going down is never automatic**: after 10 answers at a level with
the rating more than 50 below its lower edge, the topic reports a `suggested_level`, and only the person can accept it. A level chosen
by hand (`PUT /api/skills/topics/{topic}`, the topic must exist in the person's question bank) is never lowered by the app, and can
still rise by the same rule.

**Starting level** (`PUT /api/skills/overall`): used for topics that have no answers yet. The **overall level** shown is the mean of
the topic levels shown (rounded half up), or the starting level when nothing is rated.

**Placement quiz** (`POST /api/skills/placement`, then `.../{id}/answer`, or `.../skip`): up to 8 questions, one at a time, each the
nearest in difficulty to the running estimate (start 1050; step 48, 40, 32, 28, 24, 20, 16, 16), a topic not yet asked winning a
tie. The state lives in `placement_runs`: a refresh resumes it, the question on screen is remembered (so questions added or removed
meanwhile do not invalidate it), only that question can be answered, and finishing can happen once. Answers are never sent with a
question. At the end the starting level is set from the estimate, **capped at Advanced**, topics with no rating get one from it
(`source = placement`), and ratings earned by practice are left alone. Skipping is remembered (`placement_status = skipped`) and the
quiz can still be taken later. Placement answers are not a quiz: they make no mistakes and no learning-memory rows.

**Tables** (migration `0005`; all owned by a user and in the ownership guard): `skill_levels` (unique per user and topic),
`skill_profiles` (one per user), `skill_events`, `placement_runs`. One person's rows are never read or changed through another's
session; another person's run id is 404.

**Known limits:** question ratings come from labels, so a rating is an estimate; the hard-answer gate and the one-step rule exist to
keep it honest. Placement picks the lowest-numbered question among equals, so two people see the same first question.

## Messages (0.25.0)

`services/message_service.after_quiz` runs after a quiz has been handed in and saved, the only thing that changes
levels, the goal count or the mistakes. It writes at most one message per level gained, one "goal reached" a day and one
"mistakes waiting" a day, each in its own transaction, so a failure is logged and the hand-in stands.

- Table `messages` (migration `0009`, owned by a user, in the ownership guard): `kind` (`level`, `goal`, `mistakes`),
  `title`, `body`, `link` (a page of the app), `dedupe_key`, `created_at`, `read_at`; unique `(user_id, dedupe_key)`.
- A kind the person switched off is not written. The switches and the daily goal are columns of `user_preferences`.
- The mistakes message is said when a quiz had a wrong answer; while it is unread it keeps the current count, a new day
  marks the older one read, and it is marked read once nothing is left to practise.
- Reading a level message marks that level up as seen on Home, and "Got it" on Home reads the message.
- "Read all" takes `up_to`, the newest id the page showed, so a message arriving meanwhile stays unread.
- A day is a UTC day, as on the dashboard.

## Who owns what (0.20.1)

Private data carries a nullable `user_id` (foreign key to `users`, `ON DELETE CASCADE`, indexed), declared once by the
`Owned` mixin in `models/ownership.py`: `quizzes`, `mistakes`, `learning_profiles`, `tutor_sessions`, `code_submissions`,
`agent_runs`, `messages`, `documents`, `document_chunks` (copied from the document so retrieval can filter without a join) and
`questions`. On `questions`, NULL means the shared library (seeded content); a question made from a user's document has
that user. Courses, weeks, coding questions and evaluation runs stay shared. A learning profile is unique per
`(user_id, topic)`, so two people can each practise "Sorting".

The column is nullable because rows from before accounts have no owner; the migration gives them to the first account if
one exists, and otherwise `auth_service.register` hands them to the first account that registers
(`ownership_repository.claim_unowned`). A row created without an owner is **not** rejected by the database, so from
0.20.2 every repository takes the user. Chosen over row-level security and schema-per-user after the comparison in
`dev_roadmap.md` section 3; RLS is planned as a second layer once PostgreSQL runs here.

**How it is enforced (0.20.2).** Each route takes `user: User = Depends(get_current_user)` and passes `user.id` down; the id
never comes from the request. Every repository function that touches private data takes `user_id` as a **required**
argument and filters on it (`Quiz.user_id == user_id`, ...), so forgetting it is a TypeError, not a leak. Someone else's
row answers **404**, not 403. Retrieval is the same: `rag/vector_store.owned_chunks(user_id, course_id)` is the single
place the chunk filter lives, and the nearest-chunks query is built on top of it. Questions use
`question_repository.visible_to(user_id)`: the shared library plus the user's own. The agent tool registry is bound to
one user when it is built (`build_default_registry(db, user_id)`), so an agent cannot act for anyone else. Evaluation runs
use the caller's own material; the run history is shared diagnostics, visible to any signed-in user (admin-only is
planned for `0.20.4`).

## Why answers are never sent to the client mid-quiz

`QuestionPublic` (used while a quiz is `in_progress`) omits `correct_answer` and `explanation`.
Only `QuestionWithAnswer` (used by `/api/results/{id}/review`, after submission) includes them.
The correctness check itself also happens server-side in `quiz_service.submit_quiz` — the
frontend never computes or trusts a score itself.

## API

Text with half of a surrogate pair (half an emoji) or a NUL cannot be stored. Any request with a JSON body that holds
either is refused with `422` and a plain sentence, checked once for every route (`app/api/text_guard.py`, 0.24.1).

| Method | Path                          | Purpose                                              |
| ------ | ----------------------------- | ----------------------------------------------------- |
| GET    | `/api/health`                 | Liveness check                                        |
| GET    | `/api/courses`                | List courses                                          |
| GET    | `/api/courses/{id}/weeks`     | Weeks for a course, with question counts + available difficulties |
| POST   | `/api/documents/upload`       | Upload a PDF (multipart: course_id, week_id?, file); runs the ingestion pipeline synchronously and returns the processed Document |
| GET    | `/api/documents`              | List documents (optional `?course_id=`)                |
| GET    | `/api/documents/{id}`         | Get one document's status/counts                        |
| DELETE | `/api/documents/{id}`         | Delete a document, its chunks (cascade), and its file on disk |
| POST   | `/api/documents/search`       | Semantic search: `{query, course_id?, top_k?}` → nearest chunks by cosine similarity, no LLM |
| GET    | `/api/questions/topics`       | Topics with question counts + available difficulties |
| GET    | `/api/questions/topics/overview` | Per topic: count, count by difficulty, the weeks it sits in, how many questions came from uploaded documents, and up to three sample question texts (stage 16) |
| POST   | `/api/quizzes`                | Create a quiz (random question selection by topic/difficulty/week_ids filters) |
| POST   | `/api/quizzes/generate-questions` | Quiz Agent: `{course_id, week_ids?, topic?, difficulty?, question_count (1 to 20)}` → questions from uploaded documents, written by the model or fill-in-the-gap, checked and stored; returns the difficulty used, `written_by`, `model_count`, `notice` |
| GET    | `/api/quizzes/{id}`           | Fetch a quiz (answers hidden until completed)         |
| PATCH  | `/api/quizzes/{id}`           | `{title?, archived?}`: rename (null or blank clears it) and archive or restore (0.20.3) |
| DELETE | `/api/quizzes/{id}`           | Delete the quiz, its answers and its mistake-log rows; topic memory is kept (0.20.3) |
| POST   | `/api/quizzes/{id}/retake`    | A new unfinished quiz with the same questions in a new order and the same settings (0.20.3) |
| POST   | `/api/quizzes/bulk`           | `{ids (1 to 200), action: archive \| restore \| delete}` → `{affected, skipped}`; other users' ids are skipped, never named (0.20.3) |
| POST   | `/api/quizzes/{id}/submit`    | Submit answers, scores server-side, marks completed   |
| GET    | `/api/results/{id}`           | Score summary                                         |
| GET    | `/api/results/{id}/review`    | Per-question breakdown with correct answers + explanations |
| POST   | `/api/study/chat`             | `{question, course_id, top_k?}` → retrieved sources + the constructed prompt + an answer (a model's, or the closest passage) |
| GET    | `/api/ai`                     | Whether AI answers are set up and switched on for you, the model, today's count and the limit (0.22.0) |
| GET    | `/api/plan`                   | Today's study plan: at most 4 tasks with reasons and links, what was practised today, when each topic comes back (0.22.2) |
| PUT    | `/api/ai`                     | `{enabled}` → your own switch; `409` when turning it on with no model set up (0.22.0) |
| POST   | `/api/tutor/sessions`         | Tutor Agent: `{course_id, week_ids?, topic?}` → starts a session with its first explanation + question |
| GET    | `/api/tutor/sessions/{id}`    | Fetch a tutor session (all turns so far, with answers hidden on the current unanswered one) |
| POST   | `/api/tutor/sessions/{id}/answer` | `{selected_answer}` → correctness, updated difficulty, and the next turn (or session end) |
| POST   | `/api/tutor/sessions/{id}/hint`   | Reveals a masked hint for the current unanswered turn                          |
| GET    | `/api/progress`               | Completed-quiz count, average score, score-over-time trend, and accuracy by topic |
| GET    | `/api/dashboard`              | Home page data: totals, streak, this week, material counts, the unfinished quiz, recent quizzes, a 14-day activity strip and one suggested next step |
| GET    | `/api/preferences/dashboard`  | Your welcome note and which Home cards show in what order; the standard layout if nothing is saved (0.24.0) |
| PUT    | `/api/preferences/dashboard`  | `{welcome_note, widgets: [{id, visible}]}`, both required; note up to 280 characters, known ids, no repeats (0.24.0). Migration `0008`: an existing database needs `alembic upgrade head` |
| GET    | `/api/preferences/goal`       | `{daily_goal}`: quizzes a day, or null if never chosen (0.25.0) |
| PUT    | `/api/preferences/goal`       | `{daily_goal}`, 1 to 10. Migration `0009`: an existing database needs `alembic upgrade head` |
| GET    | `/api/messages`               | Your newest 50 messages and the unread count (0.25.0) |
| GET    | `/api/messages/unread`        | `{unread}`, for the bell |
| POST   | `/api/messages/{id}/read`     | Mark one read; someone else's is 404 |
| POST   | `/api/messages/read-all`      | `{up_to}`: mark yours read, up to that id |
| GET    | `/api/messages/settings`      | `{goal, mistakes, level}`: which kinds you get, all on to begin with |
| PATCH  | `/api/messages/settings`      | Any of the three switches |
| GET    | `/api/history`                | Your quizzes newest first, `?status=&topic=&q=&archived=exclude\|only\|include&limit=&offset=`, with `{total, items}`; items carry `title`, `display_title` (title, else topic, else "Mixed quiz") and `archived` (0.20.3) |
| GET    | `/api/mistakes`               | Questions the student currently gets wrong, newest miss first, `?topic=`, with `{total, topics, items}` |
| POST   | `/api/mistakes/practice`      | `{topic?, question_count?, time_limit_minutes?}` → a new quiz made from open mistakes (404 when there are none) |
| POST   | `/api/auth/register`          | `{email, display_name, password}` → 201 and the user; signs in with a cookie (0.19.0) |
| POST   | `/api/auth/login`             | `{email, password}` → the user and a cookie; one message for a wrong password or unknown email; 429 after 5 failures |
| POST   | `/api/auth/logout`            | 204; ends this session and clears the cookie |
| POST   | `/api/auth/logout-all`        | `{ended}`; ends every session of the user |
| GET    | `/api/auth/me`                | the signed-in user, or 401 |
| GET    | `/api/admin/users`            | owners only: `{total, items[]}` of accounts (`?limit=` 1-200, default 50, `?offset=`), ordered by id (0.20.5) |
| PATCH  | `/api/admin/users/{id}`       | owners only: `{role?, is_active?}` → the account; 404 unknown, 409 for the last active owner; switching off ends its sessions (0.20.5) |
| PATCH  | `/api/auth/me`                | `{display_name?, avatar_colour?}` → the updated user; nothing else can be changed here (0.19.2) |
| POST   | `/api/auth/change-password`   | `{current_password, new_password}` → 204; ends the user's other sessions |
| GET    | `/api/memory/profile`         | Weak/strong topics, a practice recommendation, and recent mistakes — updated on every quiz submit |
| GET    | `/api/skills`                 | overall level, placement state, every topic with level / rating / progress / suggestion, unseen level-up events, the level legend (0.21.0) |
| PUT    | `/api/skills/topics/{topic}`  | `{level: 1-5}` choose a topic's level by hand; 404 for a topic not in the bank, 422 outside 1-5 |
| PUT    | `/api/skills/overall`         | `{level: 1-5}` the starting level for topics with no answers yet |
| POST   | `/api/skills/events/seen`     | `{marked}`; the caller's unseen level-ups are marked seen |
| POST   | `/api/skills/placement`       | start the placement quiz, or resume the unfinished one → `{id, status, answered, total, question, result}` |
| POST   | `/api/skills/placement/{id}/answer` | `{question_id, selected_answer}` → the next question, or the result when finished; 409 if it is not the current question |
| POST   | `/api/skills/placement/skip`  | remember that the person chose not to take it |
| POST   | `/api/evaluation/run`         | `{course_id, sample_size?}` → runs retrieval / quiz-agent / tutor-agent evaluation on stored material and stores the metrics |
| GET    | `/api/evaluation/runs`        | Recent evaluation runs with their metrics (`?limit=`, default 10); owners only (0.20.5) |
| POST   | `/api/agent/chat`             | Orchestrator: `{message (1-1000 chars), course_id}` → routes to an agent, returns `{run_id, intent, agent, status, reply, data, steps[]}` and stores the run |
| GET    | `/api/agent/runs`             | Recent orchestrator runs with their steps (`?limit=`, default 10) |
| GET    | `/api/agent/tools`            | The tool registry: name and description of each tool |
| GET    | `/api/coding/status`          | `{enabled}`: whether code execution is switched on |
| GET    | `/api/coding/questions`       | The coding problems (title, difficulty, function name) |
| GET    | `/api/coding/questions/{id}`  | One problem with its prompt, starter code and the two visible example tests (hidden tests are never sent) |
| POST   | `/api/coding/questions/{id}/submit` | `{code (1-20000 chars)}` → runs it against the tests; **403 unless `CODE_EXECUTION_ENABLED=true`** |
| GET    | `/api/coding/questions/{id}/submissions` | Recent submissions for a problem (status, score, feedback) |

Interactive docs: `http://localhost:8000/docs` (FastAPI's auto-generated Swagger UI) while the
server is running.

## Local setup

Prerequisite: PostgreSQL running (see the root [README](../README.md) or
[docker-desktop-setup.md](docker-desktop-setup.md) to start it via Docker Compose).

```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env        # defaults already match docker-compose.yml

python -m app.database.seed # resets the schema + inserts a sample course/weeks/questions
uvicorn app.main:app --reload --port 8000
```

> **Note on Python version:** this project targets Python 3.11–3.13. Python 3.14 is too new for
> some dependencies (`pydantic-core`) to have prebuilt wheels yet, which forces a from-source
> build that can fail without a Rust toolchain. If `pip install` tries to compile Rust/C
> extensions, switch to a 3.11–3.13 interpreter and recreate the venv.

> **Note on install size:** `sentence-transformers` pulls in PyTorch (CPU build, ~100–200MB
> download). The first document upload or search after starting the backend also downloads the
> `all-MiniLM-L6-v2` model itself (~80MB) from Hugging Face and caches it — expect that first
> request to take noticeably longer than the rest.

> **Note on the Postgres image:** this project's `docker-compose.yml` uses
> `pgvector/pgvector:pg16`, not plain `postgres:16-alpine` — the stock image doesn't ship the
> `vector` extension that document embeddings need. If you already had the old image's volume
> around, `docker compose down -v && docker compose up -d` to recreate it (destructive to local
> data, same as any `seed.py` run).

## Running tests

```bash
cd backend
venv\Scripts\activate
pip install -r requirements-dev.txt     # requirements.txt + pytest + httpx
python -m pytest -q                      # config in backend/pytest.ini (testpaths=tests, pythonpath=.)
python -m pytest tests/unit -q           # just the fast, fully-faked layer
python -m pytest tests/integration -q    # just the SQLite-backed layer
```

There are two layers, and **neither needs Postgres or Docker**:

- `backend/tests/unit/` tests logic with database and embedding calls replaced by fakes.
- `backend/tests/integration/` (stage 11) runs the real repositories, services and API routes against in-memory
  SQLite. See "Integration tests" below.

Stages 1 to 4 were verified manually via `curl` and a browser walkthrough; automated tests start at `v0.7.1` and the
suite reached **116 tests at `v0.8`, 196 at `v0.9`, 253 at `v0.10`, 327 at `v0.11`, 359 at `v0.13` and 395 at `v0.14`** (242 unit, 47 evaluation, 106 integration).
The unit tests:

| File | What it pins down |
| --- | --- |
| `test_model_registry.py` | every table is registered for `create_all` (the v0.7.1 bug) |
| `test_evaluation_agent.py` | each rule-based rejection reason |
| `test_quiz_agent.py` | cloze questions are valid and grounded (40 random seeds); the correct letter maps to the right option; week fallback and rejection reasons |
| `test_tutor_agent.py` | difficulty step up/down/cap, hint masking, unused-chunk selection, correct-letter storage |
| `test_memory_service.py` | the 60 / 70 percent thresholds, weak vs strong split and ordering, recommendation text, profile updates, mistake logging |
| `test_chunking.py` | page numbers kept, overlap carried, blank pages skipped |
| `test_evaluation_metrics.py`, `test_question_evaluator.py`, `test_grounding_evaluator.py`, `test_retrieval_evaluator.py` | the stage 8 scoring functions |
| `test_evaluation_runner.py` | the runner's metric names/values, the no-material path, and the service's 404 and storage behaviour |
| `test_tool_registry.py` | a call is logged as a numbered, timed step; failures become `ToolError` with the HTTP detail; unknown tool; log-safe argument summaries |
| `test_orchestrator.py` | each intent's route, agent and tool steps (with a fake registry); quiz parameter parsing and clamping; the unknown and failed paths |
| `test_agent_service.py` | one stored run with ordered steps; failed runs stored as `failed`; the five documented tools; message length limits |
| `test_response_schemas.py` | the API response models accept the ORM objects and dataclasses the services build (quiz agent, tutor, evaluation, agent run), and a tutor turn never exposes `correct_answer` while unanswered |
| `tests/evaluation/test_intent_routing.py` | 43 labelled phrasings must route 100% correctly; known misroutes are pinned |
| `test_sandbox_runner.py` (9) | the runner's safety claims, with real child processes: output and exit code, time limit, output cap, environment scrub, closed stdin, working directory, process-tree kill, line endings |
| `test_sandbox_judge.py` (14) | correct and wrong solutions, per-case exceptions, syntax and load errors, a hang naming its case, `print` not corrupting results, tuples equal to lists, the `ran` flag |
| `test_sandbox_feedback.py` (7) | the feedback wording per outcome, and that hidden values never appear |
| `test_coding_samples.py` (13) | each seed problem passes with a reference solution, fails with the starter code, and is well formed |
| `test_coding_service.py` (14) | hidden-case masking, the disabled guard, a real judged submission stored, request limits, and response models reading ORM objects |
| `test_dashboard_service.py` (16) | the streak rules (alive until a day is missed, stops at a gap, ignores the future), the 14-day strip, and each next-step rule in order, including a URL-encoded topic |

| `test_mistake_service.py` (20) | the open-mistake rule: latest attempt decides, a later correct answer closes it, a later wrong answer re-opens it, a skip counts, `times_wrong`, the last wrong answer, ordering by quiz time with ties and missing times, the practice sample (capped, topic-filtered, the empty case) and the dashboard's next step |

**Stage 14's check:** 15 bugs were injected into the mistakes code: the latest answer ignored (any wrong answer ever
opens a mistake), `times_wrong` never accumulating, attempts not in time order, undated attempts treated as the oldest,
the topic counts or the total following the filter, oldest miss first, the topic filter ignored in the list, practice
ignoring the topic or the size cap, practice with nothing not returning 404, ungraded answers counted, the notebook
outranking a weak topic as the next step, "1 questions", and a dashboard count stuck at 0. One more turned out to be an
*equivalent* change (an unfinished-quiz status check that could never matter, because unfinished answers are never
graded), so the dead condition was removed instead of tested. All 15 are caught.

**Stage 13's check:** 12 bugs were injected into the dashboard code (the streak rule, a streak that never stops,
an 8-day week, reversed activity, the resume rule skipped, an unencoded topic, history order, ignored offset, a
total that counted only the page, an ignored topic filter, unfinished quizzes shown as recent, unready documents
counted). **Eleven were caught at once; the 7-day boundary slipped through**, so a test for exactly 6 and 7 days ago
was added, and then all 12 were caught.

**Checking that the tests can fail.** Both new batches passed on their first run, so deliberate bugs
were injected to prove the suite notices. At `v0.8`: always-letter-A in the tutor, a shifted letter in
the quiz agent, a difficulty rule that never steps down. At `v0.9`: routing priority swapped, a tutor
schema that leaks `correct_answer`, and a registry that logs a failed call as ok. At `v0.10`, five breaks
of the sandbox's safety properties (child inherits the environment, timeout kills only the parent, hidden
cases shown, the enabled check removed, the output cap no longer stops the process). Each was caught by
exactly the test written for it, then the code was restored (for uncommitted files, from a backup,
verified byte-for-byte). Worth repeating for any new test of important logic.

**A trap when scripting these checks:** the shell used here collapses doubled backslashes, so a "revert the fix"
step involving `\\r\\n` silently did nothing and a test appeared to pass without its fix. If a mutated test still
passes, first check the mutation was actually applied (build patterns with `chr(92)` rather than typing
backslashes), then trust the result.

### Integration tests (stage 11)

`tests/integration/conftest.py` builds the harness:

| Piece | How |
| --- | --- |
| Database | in-memory SQLite (`StaticPool`), every real table created with `Base.metadata.create_all` |
| Foreign keys | `PRAGMA foreign_keys=ON` on every connection (SQLite ignores them by default; Postgres enforces them) |
| pgvector column | `@compiles(Vector, "sqlite")` maps it to a blob so the real models can be created; values round-trip |
| API | FastAPI's `TestClient` with `get_db` overridden to a session on that database |
| Data | `seed.populate(db)`, the same insertion code the seed script runs, plus a `material` fixture (a ready document with three chunks) |
| What is faked | only the vector similarity search (`retriever.retrieve` / `vector_store.search_chunks`) and the embedding model, in the few tests that reach them |

| File | What it covers |
| --- | --- |
| `test_database_smoke.py` (4) | the real seed logic, topic-to-week consistency, vector column round trip, the courses route |
| `test_quiz_flow.py` (11) | weeks and topics, filters, no answer leakage, scoring, review, double submit, **learning memory updated in the same request and accumulating across quizzes**, progress |
| `test_tutor_flow.py` (9) | start, hidden answer, hints, a full session that adapts difficulty up and ends when material runs out, chunk reuse, ended-session refusals |
| `test_agents_flow.py` (19) | Quiz Agent storage and week filtering, every orchestrator intent through the API (including a failing tool logged as failed), run listing order, evaluation runs, and the coding sandbox end to end (off by default, 403, a real judged submission, hidden cases masked) |
| `test_documents_flow.py` (8) | a real generated PDF through extraction and chunking, list/fetch/delete, a corrupt PDF stored as failed, **deleting a document keeps the questions generated from it**, search and Study wiring |
| `test_dashboard_flow.py` (16) | **stage 13:** a fresh database, ready versus failed documents, resume offered, the numbers after real submissions, the 7-day boundary (6 days in, 7 out), a streak across backdated quizzes, history order, filters, paging with the true total, bad paging rejected |
| `test_mistakes_flow.py` (16) | **stage 14:** a fresh database, a wrong answer opens a mistake, a correct retake closes it, a skip counts, repeated misses, topic filtering with unchanged totals, practice quizzes that are real quizzes (taken, graded, and closing mistakes), the 404, request limits, and the dashboard count and next step |
| `test_postgres_sql.py` (23) | every table's DDL and the vector query compiled for the **PostgreSQL** dialect: `VECTOR(384)`, `ON DELETE SET NULL`, the unique topic index, JSON columns, the `<=>` operator and the course filter |

**This is not Postgres.** SQLite is looser about types, has no pgvector, and no native enums. A pass here is strong
evidence the code runs, not proof it runs on Postgres; the compiled-SQL tests narrow that gap without closing it.
Still unverified: similarity search executing, the real embedding model, native enum/JSON behaviour, concurrency.

**Pitfall these tests exposed: column defaults only exist after a flush.** `default=...` on a column is applied when
the row is flushed, not when the object is constructed, and the session has autoflush off. So code that builds an
object and immediately reads a defaulted field (`profile.attempts += 1`, `session.difficulty`) sees `None`, and a
second lookup for a still-pending row misses it and inserts a duplicate. Either set the value explicitly when
constructing the object or `db.flush()` right after `db.add()`. Fakes in unit tests hide this, because they start with
the values filled in. Four bugs of this family were fixed at `v0.11` (see [progress.md](progress.md)).

**Changing a foreign-key rule needs a migration** (0.20.0 onwards; before it, a reseed). An existing database keeps its
old constraints until a migration changes them.

**Model registry rule.** `create_all` and Alembic's autogenerate only see
models that have been imported. Every new `models/*.py` must be imported in
`app/models/__init__.py`, or its table silently won't exist. `tests/unit/test_model_registry.py`
guards this: it lists the expected tables and fails if one is missing (it caught exactly this bug
for the tutor and memory models, fixed in `v0.7.1`, see [progress.md](progress.md)).
