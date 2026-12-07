# Versions & History Map

How StudyForge's history is cut so a mistake can be found by comparing **before** and **after**.
Every roadmap stage is one commit and one annotated git tag (a big stage is cut into several, `v0.14` to `v0.14.4` and `v0.15` to `v0.15.4`, so each step can be compared on its own); the web UI has its own version track.

## The two tracks

| Track | Tag format | Rule | Where it's described |
| --- | --- | --- | --- |
| **Stage** (whole project) | `v0.N` | roadmap stage N = version `0.N` (stage 2 = `v0.2`, stage 7 = `v0.7`, stage 10 = `v0.10`) | this file, [progress.md](progress.md) |
| **Web** (UI / UX) | `web-v0.1.x` | starts at `0.1.0`; every web improvement bumps it | [web_log.md](web_log.md), [web_design.md](web_design.md) |

A web change often ships inside a stage commit (the Tutor page is both stage `v0.6` and web `0.1.2`),
so the two tags can point at the same commit. Think of `v0.N` as "what the system can do" and
`web-v0.1.x` as "how the interface looks and behaves".

## Stage track

| Version | Stage | Commit | Date | Verification |
| --- | --- | --- | --- | --- |
| `v0.1` | 1 - Basic Quiz Platform | `1e50816` (MVP built in `12ffcf7`) | 2026-09-19 | verified live (curl + browser) |
| `v0.2` | 2 - Question Database | `90e600b` | 2026-09-19 | verified live |
| `v0.3` | 3 - Document Pipeline | `7f64efd` | 2026-09-19 | verified live (test PDF) |
| `v0.4` | 4 - RAG (generation stubbed) | `84e0a06` | 2026-09-19 | verified live |
| `v0.5` | 5 - Quiz Agent | `7b7e665` | 2026-09-21 | **code complete, not live-tested** |
| `v0.6` | 6 - Tutor Agent | `eaeb832` | 2026-09-27 | **code complete, not live-tested** |
| `v0.7` | 7 - Personalised Memory | `ec6e769` | 2026-09-29 | **code complete, not live-tested** |
| `v0.7.1` | 7 - patch: tutor/memory tables were never created | `ed3b18b` | 2026-12-01 | fixed; regression test (unit, no DB) |
| `v0.8` | 8 - Automatic Evaluation | the commit tagged `v0.8` | 2026-12-01 | **logic tested (116 unit tests, mutation-checked); runner not run against a database** |
| `v0.9` | 9 - Advanced Agent Infrastructure | the commit tagged `v0.9` | 2026-12-02 | **logic and UI tested with fakes (196 unit tests, mutation-checked; page checked against a mock backend); never run against a database** |
| `v0.10` | 10 - Optional Coding Sandbox | the commit tagged `v0.10` | 2026-12-02 | **runner safety properties proven with real processes (253 unit tests, mutation-checked); page checked against a mock running the real grader; off by default; never run against a database** |
| `v0.11` | 11 - Database-backed integration tests (beyond the roadmap) | the commit tagged `v0.11` | 2026-12-02 | **74 integration tests on SQLite (327 in all, mutation-checked); found and fixed 4 real bugs; not Postgres** |
| `v0.12` | 12 - Frontend tests (beyond the roadmap) | the commit tagged `v0.12` | 2026-12-02 | **98 frontend tests (425 in all, mutation-checked); found and fixed 5 classes of real bug; API mocked, so no proof the backend and frontend agree** |
| `v0.13` | 13 - Dashboard, history, richer results, keyboard navigation (beyond the roadmap) | the commit tagged `v0.13` | 2026-12-04 | **2 new endpoints, History page, rebuilt Home and Results, exam shortcuts, command palette; 583 tests (359 backend, 224 frontend), mutation-checked; checked in a browser against the real API on SQLite; not Postgres** |
| `v0.14` | 14 - Mistakes notebook (beyond the roadmap) | the commit tagged `v0.14` | 2026-12-04 | **2 endpoints, the Mistakes page; 15 injected backend bugs caught; 395 backend + 247 frontend tests; SQLite, not Postgres** |
| `v0.14.1` | 14 - exam review panel | the commit tagged `v0.14.1` | 2026-12-04 | **frontend only; 259 frontend tests; 13 injected bugs caught; checked in the browser** |
| `v0.14.2` | 14 - daily goal | the commit tagged `v0.14.2` | 2026-12-04 | **frontend only; 275 frontend tests; checked in the browser** |
| `v0.14.3` | 14 - CSV export of history | the commit tagged `v0.14.3` | 2026-12-04 | **frontend only; 288 frontend tests; the download read byte by byte in the browser** |
| `v0.14.4` | 14 - dark mode, sticky sidebar | the commit tagged `v0.14.4` | 2026-12-04 | **frontend only; 296 frontend tests; checked by eye on six pages and at 375 px; total 691 tests (395 backend, 296 frontend)** |
| `v0.15` | 15 - contrast check, focus ring, trapped dialogs (beyond the roadmap) | the commit tagged `v0.15` | 2026-12-07 | **frontend only; 319 frontend tests; 20 injected bugs caught; real contrast failures found and fixed; focus ring checked in the browser** |
| `v0.15.1` | 15 - Settings page | the commit tagged `v0.15.1` | 2026-12-07 | **frontend only; 368 frontend tests; 31 injected bugs caught; checked in the browser, including a live system theme change and 375 px** |
| `v0.15.2` | 15 - "Page not found" | the commit tagged `v0.15.2` | 2026-12-07 | **frontend only; 382 frontend tests; fixes a blank screen on any unknown URL; 11 injected bugs caught** |
| `v0.15.3` | 15 - past attempts on Coding | the commit tagged `v0.15.3` | 2026-12-07 | **frontend only; 395 frontend tests; 15 injected bugs caught; run end to end in the browser with code execution on** |
| `v0.15.4` | 15 - headings, and a debug pass | the commit tagged `v0.15.4` | 2026-12-07 | **frontend only; 406 frontend tests; 8 injected bugs caught; total 801 tests (395 backend, 406 frontend)** |
| `v0.16` | 16 - testing policy and the topic breakdown (docs only) | the commit tagged `v0.16` | 2026-12-07 | **docs only: [testing.md](testing.md) (targeted tests per step, full suite at milestones) and [topics.md](topics.md) (the wide topic broken into 15 small ones); the new Mermaid diagram renders** |
| `v0.16.1` | 16 - topic overview endpoint | the commit tagged `v0.16.1` | 2026-12-07 | **backend only; 5 new tests, targeted (the new file plus the quiz-flow and response-schema tests: 21 passing); 11 injected bugs caught**; total 801 at the last full run plus 5 |
| `v0.16.2` | 16 - Topics page | the commit tagged `v0.16.2` | 2026-12-07 | **frontend only; 9 new tests, targeted (156 related tests passing, checked on a clean checkout); 13 injected bugs caught**; total 801 at the last full run plus 14 added since |

"Not live-tested" means the code has not run against **Postgres**, because Docker Desktop will not start on
this machine (see [docker-desktop-setup.md](docker-desktop-setup.md)). Until `v0.11` that also meant it had never
run against any database; since then the database code of every stage has run against in-memory SQLite, which
found four bugs (see [progress.md](progress.md)). When that's fixed, the live
test results are recorded as a patch version, `v0.16.3`, rather than by editing
the stage commits. (`v0.7.1` was already used for a bug found without a database; see
[progress.md](progress.md).)

The design pass (`web-v0.1.0`, commit `9d6f2dd`) sits between `v0.4` and `v0.5`; it is not a roadmap stage.

## Web track

| Version | Commit | Stage it shipped with | Change |
| --- | --- | --- | --- |
| `web-v0.1.0` | `9d6f2dd` | (design pass) | Leaf palette, sidebar shell, botanical decoration, Home, Progress page |
| `web-v0.1.1` | `7b7e665` | v0.5 | Quiz Agent panel on Quiz Setup |
| `web-v0.1.2` | `eaeb832` | v0.6 | Tutor page, nav item, Home card |
| `web-v0.1.3` | `ec6e769` | v0.7 | Learning-memory panel; Quiz Setup pre-fill from URL |
| `web-v0.1.4` | `38239e0` | (none, web-only) | Quiz Agent copy fix; Tutor errors inline instead of replacing the page |
| `web-v0.1.5` | the commit tagged `v0.9` | v0.9 | Assistant page: plain-words requests, agent badge, replies with extras, step log |
| `web-v0.1.6` | the commit tagged `v0.10` | v0.10 | Coding page: editor, run tests, per-test results, feedback, switched-off note |
| `web-v0.1.7` | the commit tagged `v0.12` | v0.12 | Tested pages: deadline timer, failed submit keeps the exam, late responses ignored, Quiz Setup fixes, labelled fields |
| `web-v0.1.8` | the commit tagged `v0.13` | v0.13 | Dashboard Home, History page, Results ring/topics/filters, exam shortcuts, grouped sidebar with top bar, command palette |
| `web-v0.1.9` | the commit tagged `v0.14` | v0.14 | Mistakes page, nav and palette entries, Home mistakes count |
| `web-v0.1.10` | the commit tagged `v0.14.1` | v0.14.1 | Review panel before handing in an exam |
| `web-v0.1.11` | the commit tagged `v0.14.2` | v0.14.2 | Daily goal card on Home |
| `web-v0.1.12` | the commit tagged `v0.14.3` | v0.14.3 | Export CSV on History |
| `web-v0.1.13` | the commit tagged `v0.14.4` | v0.14.4 | Dark mode and a sticky sidebar |
| `web-v0.1.14` | the commit tagged `v0.15` | v0.15 | Contrast check, focus ring, trapped dialogs |
| `web-v0.1.15` | the commit tagged `v0.15.1` | v0.15.1 | Settings page |
| `web-v0.1.16` | the commit tagged `v0.15.2` | v0.15.2 | "Page not found" page, whole-segment titles |
| `web-v0.1.17` | the commit tagged `v0.15.3` | v0.15.3 | Past attempts on the Coding page |
| `web-v0.1.18` | the commit tagged `v0.15.4` | v0.15.4 | A level-1 heading on every page |
| `web-v0.1.19` | the commit tagged `v0.16.2` | v0.16.2 | A Topics page |

Later web versions are appended to [web_log.md](web_log.md) as they ship.

## Finding an error: compare before and after

```bash
# every stage and web version, in order
git log --oneline --decorate

# what did stage 5 change relative to stage 4? (files only, then full diff)
git diff v0.4 v0.5 --stat
git diff v0.4 v0.5

# only the frontend part of that change
git diff v0.4 v0.5 -- frontend/

# look at one stage on its own
git show v0.6 --stat

# look around at the old code without touching your work (detached HEAD), then come back
git switch --detach v0.4
git switch main

# "it worked in v0.4 and is broken in v0.7": let git binary-search the stages
git bisect start v0.7 v0.4      # bad first, then good
# ...test, then `git bisect good` or `git bisect bad` until it names the commit...
git bisect reset
```

To undo a bad stage, `git revert <commit>` adds a new commit that cancels it and keeps the record;
`git reset --hard v0.4` jumps back to a tag but discards later local work, so it is your call, not
something done automatically.

## Commit rules for this repository

1. **Only your identity.** Commits and tags are authored by `minwu85 <min.wu188@gmail.com>` (the
   repository's git config). Nothing is committed or pushed under Claude's identity, and no
   `Co-Authored-By: Claude` or "generated with" trailer is added.
2. **Commit first, then push; small steps.** When a stage or feature is done: update docs, commit, create the
   tag, then push the branch and the tags. A stage with several features is cut into steps (`v0.14`, `v0.14.1`,
   `v0.14.2`, ...), each its own commit and tag, and each checked on a clean checkout of that commit before it is
   tagged. Local commits that have not been pushed may be corrected; pushed ones never are.
3. **Testing is proportional (from `v0.16`).** A step runs the type-check, lint, build and the tests related to what it
   changed; the whole suite runs at milestone versions (`v0.20`, `v0.30`, ...) and in stages that add no new function.
   See [testing.md](testing.md).
4. **Docs can be their own commit** (like the one that added this file), so a docs-only change never
   hides inside a code change when you diff.
5. **Web change = web version.** Bump `web-v0.1.x`, add an entry to [web_log.md](web_log.md) in the
   same commit, and update [web_design.md](web_design.md) if tokens or pages changed.
6. **History is append-only.** Already-pushed commits are never rewritten or force-pushed. A
   misleading subject is clarified in the tag message instead of editing the commit.
7. **Commit subject format:** `vX.Y: <stage name> - <one-line summary>` for stages,
   `web-vX.Y.Z: <summary>` for web changes, `docs: <summary>` for docs-only commits.

## Known history notes

- `eaeb832` (tag `v0.6`) has the subject "debug, start phase 6 ...", but it contains the whole Tutor Agent stage.
- `ec6e769` (tag `v0.7`) has the subject "done phase 6, start phase 7 ...", but it contains the whole
  Personalised Memory stage, the Docker root-cause write-up, and the Phase 7 docs.
- Both subjects were already pushed, so they stay as they are; the annotated tags carry the accurate description
  (`git tag -n3 v0.6 v0.7`).
