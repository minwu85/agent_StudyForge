"""Quiz Agent (roadmap section 5.2): RAG -> generate question -> Evaluation Agent -> store.

Two ways to write a question. With AI answers on (0.22.1) the language model writes them (`question_writer`). Otherwise,
and for anything the model does not deliver, they are cloze ("fill in the blank") questions built on this server: take a
distinctive term from a sentence of the person's material, blank it, and draw the wrong options from other terms in the
same documents. Every candidate passes the rule-based `evaluation_agent` before it is stored.
"""

import random
import re
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.agents import question_writer
from app.agents.evaluation_agent import evaluate_generated_question
from app.llm.client import LlmError
from app.models.document import Document, DocumentChunk, DocumentStatus
from app.models.question import AnswerOption, Difficulty, Question
from app.services import ai_service

MIN_SENTENCE_LENGTH = 40
DISTRACTOR_COUNT = 3

_STOPWORDS = {
    "about", "after", "again", "also", "before", "being", "between", "could", "during",
    "either", "every", "first", "however", "into", "other", "should", "since",
    "still", "their", "there", "these", "this", "those", "through", "under", "using",
    "which", "while", "with", "within", "without", "would", "your",
}
_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+")
_WORD_RE = re.compile(r"[A-Za-z][A-Za-z\-]{3,}")


@dataclass
class RejectedCandidate:
    document_filename: str
    page_number: int | None
    reason: str


@dataclass
class QuizGenerationResult:
    requested: int
    questions: list[Question] = field(default_factory=list)
    rejected: list[RejectedCandidate] = field(default_factory=list)
    written_by: str | None = None  # the model that wrote any of them
    model_count: int = 0  # how many of `questions` it wrote; they come first
    notice: str | None = None


def _candidate_terms(text: str) -> list[str]:
    seen: set[str] = set()
    terms: list[str] = []
    for match in _WORD_RE.finditer(text):
        word = match.group()
        lower = word.lower()
        if lower in _STOPWORDS or lower in seen:
            continue
        seen.add(lower)
        terms.append(word)
    return terms


def _resemblance(answer: str, other: str) -> float:
    """How easily `other` could be mistaken for `answer`: a shared start or ending, and a similar length."""
    a, b = answer.lower(), other.lower()
    start = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
    end = next((i for i, (x, y) in enumerate(zip(a[::-1], b[::-1])) if x != y), min(len(a), len(b)))
    return min(start, 4) + min(end, 4) - abs(len(a) - len(b)) / 2


def _pick_distractors(answer: str, pool: list[str], difficulty: Difficulty) -> list[str]:
    """The wrong options are what make a gap easy or hard: unlike the answer, like it, or (medium) any."""
    if difficulty == Difficulty.MEDIUM:
        return random.sample(pool, DISTRACTOR_COUNT)
    shuffled = random.sample(pool, len(pool))  # so that equally good choices vary
    shuffled.sort(key=lambda word: _resemblance(answer, word), reverse=difficulty == Difficulty.HARD)
    return shuffled[:DISTRACTOR_COUNT]


def _build_cloze_question(
    chunk: DocumentChunk, term_pool: list[str], difficulty: Difficulty = Difficulty.MEDIUM
) -> tuple[str, list[str], str] | None:
    """A fill-in-the-gap question from one passage: (question_text, options, correct_answer)."""
    sentences = [s.strip() for s in _SENTENCE_SPLIT.split(chunk.content) if len(s.strip()) >= MIN_SENTENCE_LENGTH]
    random.shuffle(sentences)

    for sentence in sentences:
        terms_in_sentence = _candidate_terms(sentence)
        if not terms_in_sentence:
            continue
        answer = max(terms_in_sentence, key=len)

        distractor_pool = list(dict.fromkeys(t for t in term_pool if t.lower() != answer.lower()))
        if len(distractor_pool) < DISTRACTOR_COUNT:
            continue
        distractors = _pick_distractors(answer, distractor_pool, difficulty)

        blanked = re.sub(rf"\b{re.escape(answer)}\b", "_____", sentence, count=1)
        if "_____" not in blanked:
            continue

        options = distractors + [answer]
        random.shuffle(options)
        return blanked, options, answer

    return None


def _select_chunks(db: Session, user_id: int, course_id: int, week_ids: list[int] | None) -> list[DocumentChunk]:
    query = (
        select(DocumentChunk)
        .join(Document, DocumentChunk.document_id == Document.id)
        .options(joinedload(DocumentChunk.document))
        .where(Document.user_id == user_id, Document.course_id == course_id, Document.status == DocumentStatus.READY)
    )
    if week_ids:
        query = query.where(Document.week_id.in_(week_ids))
    chunks = list(db.execute(query).unique().scalars().all())
    random.shuffle(chunks)
    return chunks


def _week_of(chunk: DocumentChunk, week_ids: list[int] | None) -> int | None:
    return chunk.document.week_id or (week_ids[0] if week_ids else None)


def generate_questions(
    db: Session,
    user_id: int,
    course_id: int,
    week_ids: list[int] | None,
    topic: str | None,
    difficulty: Difficulty,
    question_count: int,
    level: int | None = None,
) -> QuizGenerationResult:
    chunks = _select_chunks(db, user_id, course_id, week_ids)
    term_pool = list(dict.fromkeys(term for chunk in chunks for term in _candidate_terms(chunk.content)))

    result = QuizGenerationResult(requested=question_count)

    def add(chunk: DocumentChunk, text: str, options: list[str], correct_index: int, explanation: str) -> None:
        result.questions.append(
            Question(
                user_id=user_id,
                course_id=course_id,
                week_id=_week_of(chunk, week_ids),
                topic=topic or "Generated",
                question_text=text,
                option_a=options[0],
                option_b=options[1],
                option_c=options[2],
                option_d=options[3],
                correct_answer=list(AnswerOption)[correct_index],
                explanation=explanation,
                difficulty=difficulty,
                source_document_id=chunk.document_id,
            )
        )

    def source(chunk: DocumentChunk) -> str:
        page_note = f", page {chunk.page_number}" if chunk.page_number else ""
        return f'"{chunk.document.filename}"{page_note}'

    used_by_model: set[int] = set()
    usable = [chunk for chunk in chunks if _week_of(chunk, week_ids) is not None]
    if usable and ai_service.unavailable_reason(db, user_id) is None:
        passages = usable[:question_count]
        try:
            batch = question_writer.write_questions(db, user_id, passages, question_count, difficulty, level)
        except (LlmError, ai_service.DailyLimitReached) as error:
            result.notice = f"{ai_service.reason_for(error)} These are fill-in-the-gap questions made on this server instead."
        else:
            for written in batch.questions:
                chunk = passages[written.passage_index]
                used_by_model.add(chunk.id)
                why = f"{written.explanation} " if written.explanation else ""
                add(chunk, written.question, written.options, written.correct_index, f"{why}(Written by {batch.model} from {source(chunk)}.)")
            result.written_by = batch.model
            result.model_count = len(batch.questions)

    for chunk in chunks:
        if len(result.questions) >= question_count:
            break
        if chunk.id in used_by_model:
            continue

        if _week_of(chunk, week_ids) is None:
            result.rejected.append(
                RejectedCandidate(chunk.document.filename, chunk.page_number, "Document has no associated week")
            )
            continue

        built = _build_cloze_question(chunk, term_pool, difficulty)
        if built is None:
            result.rejected.append(
                RejectedCandidate(chunk.document.filename, chunk.page_number, "Could not extract a usable term and distractors")
            )
            continue

        question_text, options, answer = built
        evaluation = evaluate_generated_question(question_text, options, answer)
        if not evaluation.is_valid:
            result.rejected.append(
                RejectedCandidate(chunk.document.filename, chunk.page_number, evaluation.reason or "Rejected by evaluation agent")
            )
            continue

        add(chunk, question_text, options, options.index(answer), f"Generated from {source(chunk)}.")

    if result.model_count and len(result.questions) > result.model_count:
        result.notice = f"The model wrote {result.model_count} usable question(s); the rest are fill-in-the-gap."
    return result
