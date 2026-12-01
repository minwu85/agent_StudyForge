"""Batch-level quality scores for generated questions (roadmap section 19, "Rule-based evaluation").

`agents.evaluation_agent` judges one candidate; this module scores a whole batch, so a weak
generator shows up as a number instead of an impression: how many pass, whether questions repeat,
and whether the correct answer always sits in the same slot.
"""

from collections import Counter
from dataclasses import dataclass, field

from app.agents.evaluation_agent import evaluate_generated_question
from app.evaluation.metrics import rate


@dataclass
class QuestionItem:
    question_text: str
    options: list[str]
    correct_answer: str


@dataclass
class QuestionBatchScores:
    total: int
    valid: int
    validity_rate: float
    unique_rate: float
    # share of questions whose correct answer is in the most common slot; 0.25 is ideal for 4 options
    max_position_share: float
    failure_reasons: dict[str, int] = field(default_factory=dict)


def _normalize(text: str) -> str:
    return " ".join(text.lower().split())


def evaluate_question_batch(items: list[QuestionItem]) -> QuestionBatchScores:
    reasons: Counter[str] = Counter()
    valid = 0
    positions: Counter[int] = Counter()

    for item in items:
        result = evaluate_generated_question(item.question_text, item.options, item.correct_answer)
        if result.is_valid:
            valid += 1
            positions[item.options.index(item.correct_answer)] += 1
        else:
            reasons[result.reason or "unknown"] += 1

    distinct = len({_normalize(item.question_text) for item in items})
    return QuestionBatchScores(
        total=len(items),
        valid=valid,
        validity_rate=rate(valid, len(items)),
        unique_rate=rate(distinct, len(items)),
        max_position_share=rate(max(positions.values()), valid) if positions else 0.0,
        failure_reasons=dict(reasons),
    )
