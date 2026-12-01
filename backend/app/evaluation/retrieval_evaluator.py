"""Retrieval quality (roadmap section 19, "RAG evaluation").

Labelled queries don't exist, so this uses *self-retrieval*: take a sentence from a stored chunk as the
query and check whether the retriever returns that same chunk. It measures whether the embedding +
vector search can find text that is definitely in the index. It is not a measure of how well
open-ended student questions are answered; overlapping chunks (the chunker overlaps ~150 chars)
can legitimately rank a neighbour first, which lowers the score a little and is left in on purpose.
"""

from collections.abc import Callable, Sequence
from dataclasses import dataclass

from app.agents.quiz_agent import _SENTENCE_SPLIT, MIN_SENTENCE_LENGTH
from app.evaluation.metrics import hit_at_k, mean, reciprocal_rank

# (query, top_k) -> ranked chunk contents, best first
RetrieveFn = Callable[[str, int], list[str]]


@dataclass
class RetrievalCase:
    query: str
    expected_content: str


@dataclass
class RetrievalScores:
    cases: int
    k: int
    hit_at_1: float
    hit_at_k: float
    mrr: float


def build_self_retrieval_case(chunk_content: str) -> RetrievalCase | None:
    sentences = [s.strip() for s in _SENTENCE_SPLIT.split(chunk_content) if len(s.strip()) >= MIN_SENTENCE_LENGTH]
    if not sentences:
        return None
    return RetrievalCase(query=sentences[0], expected_content=chunk_content)


def evaluate_retrieval(cases: Sequence[RetrievalCase], retrieve: RetrieveFn, k: int = 5) -> RetrievalScores:
    first, within_k, reciprocal = [], [], []
    for case in cases:
        ranked = retrieve(case.query, k)
        first.append(float(hit_at_k(ranked, case.expected_content, 1)))
        within_k.append(float(hit_at_k(ranked, case.expected_content, k)))
        reciprocal.append(reciprocal_rank(ranked, case.expected_content))
    return RetrievalScores(cases=len(cases), k=k, hit_at_1=mean(first), hit_at_k=mean(within_k), mrr=mean(reciprocal))
