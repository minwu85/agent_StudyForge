import pytest

from app.evaluation.retrieval_evaluator import RetrievalCase, build_self_retrieval_case, evaluate_retrieval


def test_self_retrieval_case_uses_the_first_long_sentence_as_the_query(chunks):
    case = build_self_retrieval_case(chunks[0].content)
    assert case is not None
    assert case.query == "A binary heap stores elements in an array so the smallest element is always at the root."
    assert case.expected_content == chunks[0].content


def test_no_case_when_no_sentence_is_long_enough():
    assert build_self_retrieval_case("Short. Tiny.") is None


def test_scores_for_a_perfect_a_second_place_and_a_missed_retrieval():
    cases = [RetrievalCase(f"q{i}", f"doc{i}") for i in range(3)]
    ranking = {
        "q0": ["doc0", "x", "y"],  # first
        "q1": ["x", "doc1", "y"],  # second
        "q2": ["x", "y", "z"],  # missed
    }

    scores = evaluate_retrieval(cases, lambda query, k: ranking[query][:k], k=2)

    assert scores.cases == 3 and scores.k == 2
    assert scores.hit_at_1 == pytest.approx(1 / 3)
    assert scores.hit_at_k == pytest.approx(2 / 3)
    assert scores.mrr == pytest.approx((1 + 0.5 + 0) / 3)


def test_no_cases_scores_zero():
    scores = evaluate_retrieval([], lambda query, k: [], k=5)
    assert (scores.cases, scores.hit_at_1, scores.hit_at_k, scores.mrr) == (0, 0.0, 0.0, 0.0)
