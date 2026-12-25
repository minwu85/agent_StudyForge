# StudyForge, broken into small topics

The README describes StudyForge in one line: *"turns uploaded lecture material into AI-generated quizzes, exam
simulations, and a personalised tutor."* That sentence hides about fifteen separate ideas. This page pulls them apart.
Each card answers the same four questions:

- **What it is**, in one sentence.
- **What content it works on** (which material, which subject).
- **What it is for** (what a student gets out of it).
- **How it works behind the scenes** (the path through the code, the data it keeps, the rule it follows).

Each card ends with **Honest limit**: what it does not do yet. Where a part is a stand-in for a real AI model, it says
so. Nothing on this page needs an API key: a language model is optional and off by default (`0.22.0`), and the cards
describe the app without one (see [What "AI" means here](#what-ai-means-here)). The limits and defences added in
`0.27.0` are in [security.md](security.md).

```mermaid
mindmap
  root((StudyForge))
    Your material
      1 Documents in
      2 Search your notes
    Quizzes
      3 The question bank
      4 Building a quiz
      5 The exam simulation
      6 Scoring and results
      7 AI-generated questions
    Learning from the material
      8 Study questions
      9 The tutor loop
    Knowing yourself
      10 Learning memory
      11 Mistakes notebook
      12 Progress and history
    Extras
      13 The Assistant
      14 Coding practice
      15 Evaluation
```

Where each part lives in the app: `1`, `2` = **Documents**; `3`, `4` = **Topics** and **Quiz Setup**; `5`, `6` = **Quiz**
and **Results**; `7` = the "Generate" panel on Quiz Setup; `8` = **Study**; `9` = **Tutor**; `10` to `12` = **Mistakes**,
**Progress**, **History**, **Home**; `13` = **Assistant**; `14` = **Coding**; `15` = the evaluation endpoint (no page).

---

## A. Your material

### 1. Documents in

| | |
| --- | --- |
| **What it is** | Upload a lecture PDF and it becomes searchable text. |
| **Content** | Text-based PDFs, filed under a course and optionally a week. |
| **For** | Everything AI-flavoured in the app starts from *your* notes: search, study answers, generated questions and tutor sessions all read what you upload. |
| **Behind the scenes** | `POST /api/documents/upload` saves the file, then runs the pipeline **inside the request**: read each page with `pypdf` (a page with under 20 characters counts as scanned and is skipped and counted), cut the text into chunks of about 800 characters with 150 of overlap, turn every chunk into a 384-number vector with a local `sentence-transformers` model, and store one `document_chunks` row per chunk. The document goes `pending` to `ready` and records its page and chunk counts. |
| **Honest limit** | Scanned pages are detected but **not read**: OCR is a stub. Up to 20 MB, 500 pages and 100 documents per account. A long PDF makes its own request slow, because there is no background queue. |

### 2. Search your notes

| | |
| --- | --- |
| **What it is** | Type a question, get the passages of your notes that match its *meaning*, not just its words. |
| **Content** | The chunks from item 1. |
| **For** | Finding where something is in your notes, and the foundation for items 7, 8 and 9. |
| **Behind the scenes** | The query is embedded with the same model, and Postgres with `pgvector` returns the chunks with the smallest cosine distance. No language model is involved. One function (`rag/retriever.py`) turns a question into ranked chunks, and everything else calls it. |
| **Honest limit** | The vector search only exists on Postgres, which has **never run** here (Docker is blocked). Tests fake that single function. |

---

## B. Quizzes

### 3. The question bank, and its topics

| | |
| --- | --- |
| **What it is** | A table of multiple-choice questions, each with four options, one correct answer, an explanation, a **topic**, a **difficulty** and a **week**. |
| **Content** | The built-in bank has **32 questions in 5 topics** (below). Questions generated from your own PDFs (item 7) join the same table. |
| **For** | Every quiz draws from it, so the topic is the unit you practise and the unit your progress is measured in. |
| **Behind the scenes** | A topic is just a text label on a question. `GET /api/questions/topics` lists the labels with a count; the **Topics** page (stage 16) adds the difficulty mix, the weeks, sample questions and your accuracy. A question has no separate "subtopic": the week is the finer division, and in the built-in bank each topic sits in exactly one week. |
| **Honest limit** | The topics are flat (no tree), and the built-in bank is small (5 to 8 questions per topic). |

The five built-in topics:

| Topic | Week | Questions (easy / medium / hard) | What it covers |
| --- | --- | --- | --- |
| Python Basics | 1 Programming Fundamentals | 8 (4 / 3 / 1) | types and `type()`, `def`, `self`, integer division, mutable versus immutable, decorators, exceptions, `range` and indexing |
| Data Structures | 2 Data Structures & Algorithms | 7 (2 / 4 / 1) | Big-O, stacks (LIFO), binary search trees and traversals, hash-table worst case, priority queues and heaps, linked-list access |
| Databases | 3 Databases & SQL | 6 (2 / 3 / 1) | `GROUP BY` and `HAVING`, ACID, joins, primary keys, normal forms, indexes |
| Web Development | 4 Web Development | 6 (3 / 3 / 0) | HTTP status codes and methods, REST, CORS, React effects, TypeScript |
| Operating Systems | 5 Operating Systems | 5 (1 / 3 / 1) | deadlock, virtual memory, scheduling and starvation, race conditions, mutexes |

Questions generated from a student's documents get the topic the student typed, or **"Generated"** when none was given.

### 4. Building a quiz

| | |
| --- | --- |
| **What it is** | Choose what to be asked: a topic, a difficulty, some weeks, how many questions, and an optional time limit. |
| **Content** | Whatever in the bank matches. Filters combine, so "Databases, easy, week 3" is one request. |
| **For** | Targeted practice instead of a fixed paper. |
| **Behind the scenes** | `POST /api/quizzes` picks a **random sample** of the matching questions (`ORDER BY random() LIMIT n`), stores a `Quiz` plus one `QuizQuestion` row per question in a fixed order, and answers with the questions **without** their answers. If nothing matches it is a 404. Links from other pages (Results, History, Progress, Topics) just pre-fill this form through the URL (`?topic=&difficulty=`). |
| **Honest limit** | Random, not adaptive: it does not choose questions by how you have been doing (the Mistakes and Progress pages do that job by suggestion). |

### 5. The exam simulation

| | |
| --- | --- |
| **What it is** | The quiz taken like an exam: one question at a time, a countdown if there is a time limit, flags, and a review step before you hand in. |
| **Content** | The questions from item 4. |
| **For** | Practising under realistic conditions, including what to do when you are unsure or running out of time. |
| **Behind the scenes** | The browser holds your answers and flags until you submit. The countdown uses a **wall-clock deadline**, not a tick counter, so a throttled background tab cannot stretch the exam; at zero it submits once. The keys A to D answer, Left and Right move, F flags. "Review and submit" opens a dialog listing what is unanswered or flagged, each a jump button. A failed submit keeps every answer on screen so you can try again. |
| **Honest limit** | Closing the tab loses the answers given so far (only a submit stores them); History can re-open the unfinished quiz, but from a blank sheet. |

### 6. Scoring and results

| | |
| --- | --- |
| **What it is** | After you submit: a score, a per-topic breakdown, and a review of every question with the right answer and why. |
| **Content** | The quiz you just took. |
| **For** | Seeing *what* you got wrong and *why*, not just a percentage. |
| **Behind the scenes** | Marking happens **only on the server**. `submit_quiz` compares each chosen letter with the stored correct one; a blank answer is wrong; the score is the number correct. In the same database transaction it updates your learning profile (item 10), so the memory cannot be skipped or go stale. The correct answers and explanations are only ever sent by the review endpoint, after submission, so you cannot read them from the network traffic mid-exam. |
| **Honest limit** | Multiple choice only: there is no marking of written answers. |

### 7. AI-generated questions

| | |
| --- | --- |
| **What it is** | The **Quiz Agent**: turn your uploaded notes into new practice questions. |
| **Content** | Your own documents (optionally one week of them). |
| **For** | Quizzes on *your* material instead of only the built-in bank. |
| **Behind the scenes** | Take chunks from item 1; in each, pick a long sentence, blank out its longest non-stopword (`"...uses a _____ to..."`), and take three distractors from other terms found across the selected chunks. Every candidate then passes a **rule-based evaluator** (four distinct non-empty options, a valid answer, a blank, a minimum length) and only accepted ones are stored, as ordinary questions with a link back to their source document. |
| **Honest limit** | This is a heuristic **stand-in** for a language model: it makes fill-in-the-blank questions, not understanding questions, and the evaluator checks structure, not whether a question is *good*. |

---

## C. Learning from the material

### 8. Study questions

| | |
| --- | --- |
| **What it is** | Ask a question in plain words and get an answer grounded in your notes, with the sources shown. |
| **Content** | Your documents (item 1). |
| **For** | Asking the notes instead of re-reading them. |
| **Behind the scenes** | Retrieve the closest chunks (item 2), then build the exact prompt a model would receive: role, task, the numbered chunks labelled with document and page, constraints and output format. |
| **Honest limit** | The last step is a **stub**: it returns the closest passage word for word, labelled as such, and the page shows the full prompt so the whole path can be inspected. Swapping in a real model changes one function. |

### 9. The tutor loop

| | |
| --- | --- |
| **What it is** | A guided session: read a passage, answer a check question on it, get feedback, ask for a hint, move on. |
| **Content** | Your documents, one passage at a time, never repeating one in a session. |
| **For** | Learning a document in order, with immediate checking, rather than testing yourself cold. |
| **Behind the scenes** | Each turn is a chunk's own text (the explanation) plus a fill-in-the-blank question from item 7. The answer is checked by rule. **Two correct answers in a row raise the difficulty one step; two wrong in a row lower it** and the streaks reset. A hint masks all but the first and last letter of the answer (`heap` becomes `h__p`). The session ends when the passages run out. |
| **Honest limit** | The difficulty is tracked and shown, but it **does not yet change which passage or sentence is picked**: without a model there is no way to rate a sentence as harder. Tutor answers do not feed the learning memory either. |

---

## D. Knowing yourself

### 10. Learning memory

| | |
| --- | --- |
| **What it is** | A running per-topic record of how you are doing, and a recommendation of what to practise. |
| **Content** | Every quiz you submit. |
| **For** | Answering "what should I work on next?" without having to work it out. |
| **Behind the scenes** | Each submitted answer adds to that topic's `attempts` and `correct`. A topic under **70%** is *weak*, 70% or more is *strong*. The suggested difficulty is *easy* under 60%, *medium* from 60 to 70%, *hard* from 70%. The recommendation is one sentence about the weakest topic. It is plain arithmetic, so it needed no AI stand-in at all. |
| **Honest limit** | One global profile, since there are no user accounts. |

### 11. Mistakes notebook

| | |
| --- | --- |
| **What it is** | Every question you **currently** get wrong, with your answer, the right one and the explanation, and a button to practise them. |
| **Content** | The answers already stored from your quizzes. |
| **For** | Fixing specific gaps instead of re-sitting everything. |
| **Behind the scenes** | No extra table. A question is an *open mistake* while your **most recent graded answer** to it was wrong; answering it correctly later closes it, getting it wrong again re-opens it. A skipped question counts as wrong. "Practice N questions" builds an ordinary quiz from a random sample of them. |
| **Honest limit** | It knows what you got wrong, not why: there is no analysis of the kind of error. |

### 12. Progress, history and the dashboard

| | |
| --- | --- |
| **What it is** | Charts and lists of how you are doing: score over time, accuracy by topic, every past quiz, a streak and a daily goal. |
| **Content** | Completed quizzes. |
| **For** | Seeing trends, and getting back into an unfinished quiz. |
| **Behind the scenes** | Aggregation over stored quizzes, no new data. The streak counts consecutive **UTC days** with a completed quiz and stays alive until a whole day is missed. "Your next step" is the first rule that applies: resume an unfinished quiz, upload material, take a first quiz, practise the weakest topic, review mistakes, or keep going. The daily goal lives in your browser only. |
| **Honest limit** | Days are UTC, so someone far from UTC may see a quiz on the neighbouring day. |

---

## E. Extras

### 13. The Assistant

| | |
| --- | --- |
| **What it is** | One box where you type a request in plain words and the right feature handles it. |
| **Content** | Whatever the request is about: a study question, "make 5 hard questions", "start a tutor session", "what should I practise". |
| **For** | Not having to know which page to use. |
| **Behind the scenes** | An **orchestrator** classifies the message with **keyword and phrase rules** (tutor, then quiz, then progress, then a question or study phrase, otherwise unknown), calls tools through a registry (`search_knowledge`, `generate_questions`, `start_tutor_session`, `get_weak_topics`...), and stores every step of the run in `agent_runs` and `agent_steps`. 43 labelled phrasings are held at 100%. |
| **Honest limit** | Rules, not understanding: an unusual phrasing is misrouted or answered with help text. |

### 14. Coding practice

| | |
| --- | --- |
| **What it is** | Write a Python function, run it against hidden tests and get feedback. |
| **Content** | Four built-in problems. |
| **For** | Practising code, not just reading about it. |
| **Behind the scenes** | **Off by default**, because it runs the code on the backend machine, and only owner accounts may run it. When enabled the code is compiled first, then run in a child process with a time limit and an output cap; a harness calls the function per test, and a judge turns the results into passed, failed, error or timeout, with hidden tests masked. Every attempt is stored, and the page lists past attempts. |
| **Honest limit** | Not a secure sandbox: it must not be used for untrusted code or a networked backend. |

### 15. Evaluation

| | |
| --- | --- |
| **What it is** | A measurement of whether the AI-ish parts work. |
| **Content** | Your stored documents. |
| **For** | Evidence instead of a feeling. |
| **Behind the scenes** | `POST /api/evaluation/run` checks retrieval (does a sentence from a chunk find that chunk: hit@1, hit@5, MRR), question quality (validity, uniqueness, answer-position balance, is the blank filled in from the source) and tutor coverage, and stores the numbers. |
| **Honest limit** | Structure and retrieval only: no model judges whether a question is pedagogically good. |

---

## What "AI" means here

| Part | Real model or rule? |
| --- | --- |
| Turning text into vectors (items 1, 2) | **A real model**: `sentence-transformers`, running locally |
| Finding similar passages (item 2) | Real vector search, on Postgres + `pgvector` (not yet run here) |
| Writing answers (item 8) | **Stub**: returns the closest passage |
| Writing questions (items 7, 9) | **Heuristic stand-in**: fill in the blank |
| Checking questions (item 7) and answers (items 6, 9) | Rules |
| Tutor difficulty, learning memory, recommendations (items 9, 10) | Rules and arithmetic |
| Understanding the Assistant's request (item 13) | Keyword rules |

So the app has the **shape** of an AI tutor, with real retrieval underneath, and every place a language model would
plug in is isolated in one function and labelled in the interface. The plan for the real model is in
[roadmap.md](roadmap.md); the step-by-step build is in [progress.md](progress.md); the code paths are in
[backend.md](backend.md).
