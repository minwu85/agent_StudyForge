# Overall Plan

The one-page map of StudyForge: what exists, how it fits together, and what comes next. The long-term
vision is [roadmap.md](roadmap.md); the build log is [progress.md](progress.md); the stage-to-git
mapping is [versions.md](versions.md); the look of the web app is [web_design.md](web_design.md).
Diagrams are Mermaid, so GitHub renders them.

## 1. Map outline

```mermaid
mindmap
  root((StudyForge))
    Learn
      Documents upload
      Study questions
      Tutor loop
    Practice
      Quiz setup
      Timed exam
      Results and review
      Quiz Agent questions
    Know yourself
      Progress charts
      Learning memory
      Recommendations
    Platform
      FastAPI layers
      RAG pipeline
      Agents
      PostgreSQL and pgvector
    Looks
      Leaf design system
      Web log
```

## 2. How the system fits together today

```mermaid
flowchart TB
    subgraph FE["Frontend - React, TypeScript, Tailwind"]
        Pages["Pages: Home, Documents, Study, Tutor, Quiz Setup, Quiz, Results, Progress"]
    end
    subgraph BE["Backend - FastAPI"]
        Routes["api/routes - HTTP only"]
        Services["services - business rules"]
        Agents["agents - Quiz, Evaluation, Tutor"]
        RAG["rag - extract, chunk, embed, retrieve"]
        Repos["repositories - the only SQL"]
    end
    DB[("PostgreSQL + pgvector")]
    Files[("storage/documents - PDFs on disk")]

    Pages -->|"REST /api"| Routes
    Routes --> Services
    Services --> Agents
    Services --> RAG
    Services --> Repos
    Agents --> RAG
    Agents --> Repos
    RAG --> DB
    Repos --> DB
    Services --> Files
```

Two things are deliberately stubbed rather than missing by accident: **LLM generation** (the Study
answer returns the closest passage; Quiz/Tutor questions are built by a local cloze heuristic) and
**OCR** (scanned pages are detected and counted, not read). Everything around them is real.

## 3. Stage roadmap and status

```mermaid
flowchart TB
    S1["v0.1 Quiz platform"] --> S2["v0.2 Question DB"]
    S2 --> S3["v0.3 Document pipeline"]
    S3 --> S4["v0.4 RAG"]
    S4 --> S5["v0.5 Quiz Agent"]
    S5 --> S6["v0.6 Tutor Agent"]
    S6 --> S7["v0.7 Personalised memory"]
    S7 --> P["v0.7.1 Bug fix: tutor and memory tables"]
    P --> S8["v0.8 Automatic evaluation"]
    S8 --> S9["v0.9 Agent infrastructure"]
    S9 --> S10["v0.10 Coding sandbox"]
    S10 --> S11["v0.11 SQLite integration tests: 4 bugs fixed"]
    S11 --> S12["v0.12 Frontend tests: 5 bug classes fixed"]
    S12 --> S13["v0.13 Dashboard, history, shortcuts"]
    S13 --> S14["v0.14 to v0.14.4 Mistakes, review panel, goal, CSV, dark mode"]
    S14 --> S15["v0.15 to v0.15.4 Contrast check, Settings, 404, Coding history, headings"]
    S15 --> S16["v0.16 to v0.16.2 Testing policy, topic breakdown, Topics page"]
    S16 --> G{{"Fix Docker, live-test on Postgres, tag v0.16.3"}}
    G --> N["Next: decide on a real LLM, then the backlog"]

    classDef done fill:#e5edd9,stroke:#4f7838,color:#2b4021
    classDef unverified fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef planned fill:#f5f5f4,stroke:#a8a29e,color:#44403c
    class S1,S2,S3,S4,P,S11,S12,S13,S14,S15,S16 done
    class S5,S6,S7,S8,S9,S10 unverified
    class N planned
```

Green = built and verified (`v0.7.1` by a regression test, `v0.11` by SQLite integration tests, the rest live).
Amber = code complete and now run against SQLite (not Postgres). Grey = planned. After `v0.11` the amber stages'
database code has run for real on SQLite, which found four bugs; Postgres itself is still unverified.

| Version | Stage | Status | What it adds | Exit criteria |
| --- | --- | --- | --- | --- |
| `v0.1` | Basic Quiz Platform | done | timed exam, server-side scoring, review | quiz flow works end to end |
| `v0.2` | Question Database | done | course, week, topic, difficulty filters | filters combine correctly |
| `v0.3` | Document Pipeline | done (OCR stub) | PDF to chunks to embeddings to pgvector | uploaded PDF is searchable |
| `v0.4` | RAG | done (LLM stub) | retriever, grounded prompt, Study page | answer cites retrieved sources |
| `v0.5` | Quiz Agent | built, unverified | questions generated from your documents, rule-based evaluation | generated questions are valid and quizzable |
| `v0.6` | Tutor Agent | built, unverified | explain, ask, feedback, hint, adaptive difficulty | session runs until material is exhausted |
| `v0.7` | Personalised Memory | built, unverified | per-topic profile, mistakes, recommendation, practice shortcut | recommendation updates after a quiz |
| `v0.7.1` | Patch to stage 7 | done | tutor and memory tables registered for `create_all`; first pytest test | seeded database has every table |
| `v0.8` | Automatic Evaluation | built, logic tested, runner unverified | metrics for question quality, grounding, retrieval, tutor coverage; first unit tests | metrics stored and re-runnable against a real database |
| `v0.9` | Advanced Agent Infrastructure | built, logic and UI tested with fakes, never run against a database | orchestrator, tool registry, agent run log, Assistant page; 196 tests | one request routed to the right agent, with a logged run |
| `v0.10` | Optional Coding Sandbox | built (off by default), runner proven with real processes, now also run through the API on SQLite | coding problems, a time-limited runner, a harness that judges functions against hidden tests, rule-based feedback, the Coding page; 253 tests | a submission is judged, stored and explained; **not** isolated enough for untrusted code |
| `v0.11` | Database-backed integration tests (beyond the roadmap) | done | the real repositories, services and API routes against in-memory SQLite, plus compiled Postgres SQL checks; 327 tests; found and fixed 4 real bugs | a seeded database supports every flow; Postgres still to be confirmed live |
| `v0.12` | Frontend tests (beyond the roadmap) | done | Vitest + Testing Library: 98 tests of the pages and the exam timer with the API mocked; deadline-based timer, failed submit keeps the exam, stale responses ignored, Quiz Setup fixes, labelled form controls; 425 tests in all; web `0.1.7` | `npm test` green and the tests shown to fail without each fix; API shapes still only checked by the backend's own tests |
| `v0.13` | Dashboard, history, richer results, keyboard navigation (beyond the roadmap) | done | `GET /api/dashboard` and `/api/history`; Home dashboard with streak, next step and activity strip; History page with Review / Retake / Resume; Results ring, by-topic breakdown and filters; exam shortcuts; grouped sidebar and a Ctrl/Cmd+K command palette; 583 tests; web `0.1.8` | each feature rests on stored data and has tests that were shown to fail without it; checked in a browser against the real API on SQLite |
| `v0.14` to `v0.14.4` | Mistakes notebook, review panel, daily goal, CSV export, dark mode (beyond the roadmap; five tagged steps) | done | `GET /api/mistakes` and `POST /api/mistakes/practice`; the Mistakes page; an exam review panel instead of `confirm()`; a daily goal ring; CSV export of history; dark mode and a sticky sidebar; 691 tests (395 backend, 296 frontend); web `0.1.9` to `0.1.13` | each step has tests shown to fail without it and was checked on a clean checkout of its own commit; the real API on SQLite was used in a browser |
| `v0.15` to `v0.15.4` | Accessibility, Settings, a 404, Coding history, a debug pass (beyond the roadmap; five tagged steps) | done | an automated WCAG contrast check in both themes, a focus ring, trapped dialogs; a Settings page (theme that follows the system live, daily goal, shortcuts, reset); a Page-not-found page; past attempts on Coding; a level-1 heading on every page; 801 tests (395 backend, 406 frontend); web `0.1.14` to `0.1.18` | each step has tests shown to fail without it (injected bugs) and was checked on a clean checkout and in the browser; the debug pass found a blank page on unknown URLs and two pages without a heading |
| `v0.16` to `v0.16.2` | A testing policy, the wide topic broken into 15 small ones, and a Topics page (beyond the roadmap; three tagged steps) | done | [testing.md](testing.md): targeted tests per step, the whole suite at milestones; [topics.md](topics.md); `GET /api/questions/topics/overview`; a Topics page with counts, difficulty mix, weeks, samples, your accuracy and practice links; 801 tests at the last full run (`v0.15.4`) plus 14 added since; web `0.1.19` | each code step has targeted tests shown to fail without it, and was checked on a clean checkout; the next full run is `v0.20` |

## 4. Recommended order from here

1. **Unblock Docker, then live-test on Postgres** and record the result as `v0.16.3`. `v0.11` already ran every
   stage's database code on SQLite and found four real bugs (quiz submission, tutor start and document delete were
   all broken), so the live test should now find fewer, but SQLite is not Postgres: pgvector search, the real
   embedding model and native enum/JSON behaviour are still unverified. Steps: restart Windows (see
   [docker-desktop-setup.md](docker-desktop-setup.md)), start the database, seed, upload a PDF, exercise
   generate-questions, a tutor session, a quiz that feeds the memory profile,
   `POST /api/evaluation/run`, the Assistant (one message per intent), and, with
   `CODE_EXECUTION_ENABLED=true`, a coding submission; then capture screenshots for the web log. This is the
   most valuable next step. **All ten roadmap stages now exist in code**, so there is nothing left to add that
   would be more useful than finding out whether what exists actually runs.
2. ~~`v0.8` Automatic Evaluation~~ built (logic tested). Its first real job is step 1: the evaluation
   run gives the live test a set of numbers to look at, not just "it didn't crash".
3. **Decision gate: connect a real LLM?** (Claude Haiku 4.5 was named as the target.) It needs an API
   key and costs money, so it is your call. Because generation is isolated to
   `rag/generation.py::generate_answer` and `agents/quiz_agent.py::_build_cloze_question`, the swap is
   small, and the `v0.8` metrics will show whether it actually improved quality.
4. ~~`v0.9`~~ built: orchestrator, tool registry, run log and the Assistant page. Its routing is rule-based, so
   the LLM decision in step 3 would also improve it (an LLM could fall back for phrasings the rules miss).
5. ~~`v0.10`~~ built, **off by default**. Its runner is not a security boundary (see the threat model in
   [backend.md](backend.md#coding-sandbox-phase-10)); a container-based runner is the real fix and needs Docker
   working, which is one more reason step 1 comes first.

Cross-cutting backlog (no stage yet): Alembic migrations (today `seed.py` drops everything, and a changed
foreign-key rule needs a reseed), tests that run on Postgres itself (the 74 integration tests use SQLite, so pgvector
search, the real embedding model and native enum/JSON behaviour are unchecked), pages for the evaluation metrics, the agent run log and
coding submission history, real users/auth (memory and progress are one global profile), per-course filters on
progress, week-aware requests in the Assistant, the roadmap's Exam and Analytics agents, an isolated
(container) code runner, OCR, a background queue for large PDFs.

## 5. Working agreement for every stage

```mermaid
flowchart TD
    A["Plan the stage: read the roadmap, decide what is real and what is stubbed"] --> B["Build backend and frontend"]
    B --> C["Static checks: import the app, run tsc"]
    C --> D{"Docker running?"}
    D -->|"yes"| E["Live verify with curl and the browser pane"]
    D -->|"no"| F["Mark the stage 'not live-tested' honestly"]
    E --> G["Docs: progress, backend, frontend, web_log if the UI changed"]
    F --> G
    G --> H["Commit as the user, never as Claude"]
    H --> I["Tag vN, plus a web tag if the UI changed"]
    I --> J["Push branch and tags"]
    J --> K{"Bug found later?"}
    K -->|"yes"| L["git diff between tags, or git bisect; fix as a patch version"]
    K -->|"no"| M["Next stage"]
```

Standing rules, from the project owner:

- Stage N becomes version `0.N`; commit and push after each stage, one commit per stage, so history
  can be revised in pieces and an error located by looking before and after.
- All commits and pushes use the owner's identity only.
- Every web improvement is recorded in [web_log.md](web_log.md) (main change, challenges and
  improvements, solutions); style, flowcharts and charts are kept in [web_design.md](web_design.md).
- Each stage's problems and their solutions are written down in [progress.md](progress.md).
- Searching online and using agents or skills to improve content is allowed whenever it helps.

## 6. Decisions made so far

| Decision | Choice | Why | Revisit when |
| --- | --- | --- | --- |
| Database | PostgreSQL + pgvector in one container | one store for relational and vector data | scale or hosting needs change |
| Embeddings | local `all-MiniLM-L6-v2` (384 dims) | free, offline, no key | retrieval quality metrics (`v0.8`) say otherwise |
| LLM generation | stubbed | no key or cost yet | the owner approves an API key |
| OCR | stubbed | no scanned test document yet | a real scanned PDF is needed |
| Migrations | none, `seed.py` resets the schema | single developer, no data worth keeping | data must survive a schema change |
| Charts | hand-rolled SVG/CSS | data is tiny, no dependency needed | per-week or multi-course charts arrive |
| Users | none, one global profile | out of scope until much later | multi-user is wanted |

## 7. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Docker Desktop will not start | nothing can be checked against Postgres | documented root cause, restart Windows, `v0.16.3` follow-up; meanwhile `v0.11` runs everything on SQLite |
| SQLite is not Postgres | a pass on SQLite could still fail on Postgres (pgvector, native enums, stricter types) | Postgres-dialect SQL is compiled and inspected in tests; the live run is still required |
| The coding runner is not isolated | whoever can reach the backend with execution enabled can run code as the backend's user | off by default, documented threat model, "not for untrusted code or a networked backend", a container runner as the real fix |
| Stubs read as finished features | misleading demos | every stub is labelled in the UI, API response, and docs |
| Fakes hide real bugs | unit tests passed while quiz submission, tutor start and document delete were broken | 74 integration tests run the real code and SQL (`v0.11`); 98 frontend tests (`v0.12`) found timer, submit, stale-response and labelling bugs; 801 tests in all (395 backend, 406 frontend), mutation-checked |
| Rule-based routing misreads some phrasings | the Assistant sends a request to the wrong agent or says it doesn't understand | 43 labelled phrasings are held at 100%; known misroutes are pinned and documented; an LLM fallback is the real fix |
| One global profile | "personalised" is single-user only | documented limitation; multi-user is a later stage |
