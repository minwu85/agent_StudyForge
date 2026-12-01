"""Source grounding (roadmap section 19): is a generated question actually supported by the material?

A cloze question is grounded when filling its blank with the stated answer reproduces a sentence
that appears in the source text. For the current local cloze generator this holds by construction,
so the score should be 1.0; the check exists to catch a future LLM generator that paraphrases or
invents facts, and to guard the cloze generator against regressions.
"""

from collections.abc import Iterable, Sequence

from app.evaluation.metrics import rate

BLANK = "_____"


def _normalize(text: str) -> str:
    return " ".join(text.lower().split())


def fill_blank(question_text: str, answer: str) -> str:
    return question_text.replace(BLANK, answer, 1)


def is_grounded(question_text: str, answer: str, source_texts: Iterable[str]) -> bool:
    if BLANK not in question_text:
        return False
    filled = _normalize(fill_blank(question_text, answer))
    return any(filled in _normalize(source) for source in source_texts)


def grounding_rate(items: Sequence[tuple[str, str]], source_texts: Sequence[str]) -> float:
    """items are (question_text, answer) pairs; the rate is the share found in `source_texts`."""
    grounded = sum(1 for question_text, answer in items if is_grounded(question_text, answer, source_texts))
    return rate(grounded, len(items))
