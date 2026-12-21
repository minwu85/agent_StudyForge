"""Runs the evaluation suite against a course's real, stored material and returns metric rows.

This is the only evaluation module that touches the database or the embedding model; the scoring
itself lives in the pure evaluators next to it. Nothing here writes to the question bank: the Quiz
Agent's candidates are scored and discarded.
"""

from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.agents import quiz_agent, tutor_agent
from app.evaluation.grounding_evaluator import is_grounded
from app.evaluation.metrics import rate
from app.evaluation.question_evaluator import QuestionItem, evaluate_question_batch
from app.evaluation.retrieval_evaluator import build_self_retrieval_case, evaluate_retrieval
from app.models.question import AnswerOption, Difficulty
from app.rag import retriever

TOP_K = 5


class NoMaterialError(Exception):
    """The course has no processed document chunks to evaluate against."""


@dataclass
class MetricRow:
    name: str
    value: float
    detail: str | None = None


def run_evaluation(db: Session, user_id: int, course_id: int, sample_size: int = 20) -> list[MetricRow]:
    chunks = quiz_agent._select_chunks(db, user_id, course_id, None)
    if not chunks:
        raise NoMaterialError(f"course {course_id} has no processed document chunks")
    sample = chunks[:sample_size]
    rows: list[MetricRow] = []

    # Retrieval quality: can the vector search find text that is known to be in the index?
    cases = [case for case in (build_self_retrieval_case(c.content) for c in sample) if case]
    scores = evaluate_retrieval(
        cases,
        lambda query, top_k: [r.content for r in retriever.retrieve(db, query, user_id=user_id, course_id=course_id, top_k=top_k)],
        k=TOP_K,
    )
    detail = f"{scores.cases} self-retrieval cases from {len(sample)} sampled chunks"
    rows += [
        MetricRow("retrieval.hit_at_1", scores.hit_at_1, detail),
        MetricRow(f"retrieval.hit_at_{TOP_K}", scores.hit_at_k, detail),
        MetricRow("retrieval.mrr", scores.mrr, detail),
    ]

    # Quiz Agent: question quality and source grounding (candidates are scored, never saved).
    generated = quiz_agent.generate_questions(db, user_id, course_id, None, None, Difficulty.MEDIUM, sample_size)
    letters = list(AnswerOption)
    items: list[QuestionItem] = []
    grounded = 0
    for question in generated.questions:
        options = [question.option_a, question.option_b, question.option_c, question.option_d]
        answer = options[letters.index(question.correct_answer)]
        items.append(QuestionItem(question.question_text, options, answer))
        sources = [c.content for c in chunks if c.document_id == question.source_document_id]
        grounded += is_grounded(question.question_text, answer, sources)

    batch = evaluate_question_batch(items)
    candidates = len(generated.questions) + len(generated.rejected)
    batch_detail = f"{batch.total} accepted questions" if batch.total else "no questions were accepted"
    rows += [
        MetricRow("quiz.candidate_acceptance_rate", rate(len(generated.questions), candidates),
                  f"{len(generated.questions)} accepted of {candidates} candidates"),
        MetricRow("quiz.validity_rate", batch.validity_rate, batch_detail),
        MetricRow("quiz.unique_question_rate", batch.unique_rate, batch_detail),
        MetricRow("quiz.answer_position_max_share", batch.max_position_share, f"{batch_detail}; 0.25 is ideal"),
        MetricRow("quiz.grounding_rate", rate(grounded, batch.total), batch_detail),
    ]

    # Tutor Agent: how many stored chunks can actually be turned into an explain + question turn?
    used: list[int] = []
    while len(used) <= len(chunks):
        turn = tutor_agent.generate_turn(db, user_id, course_id, None, used)
        if turn is None:
            break
        used.append(turn.chunk_id)
    rows.append(MetricRow("tutor.chunk_coverage", rate(len(used), len(chunks)), f"{len(used)} usable of {len(chunks)} chunks"))

    return rows
