import pytest

from app.evaluation.question_evaluator import QuestionItem, evaluate_question_batch


def _item(text, answer_index=0, options=None):
    options = options or ["alpha", "beta", "gamma", "delta"]
    return QuestionItem(text, options, options[answer_index])


def test_empty_batch_scores_zero_everywhere():
    scores = evaluate_question_batch([])
    assert (scores.total, scores.valid, scores.validity_rate, scores.unique_rate, scores.max_position_share) == (0, 0, 0.0, 0.0, 0.0)


def test_validity_uniqueness_and_failure_reasons():
    items = [
        _item("The first _____ question here.", 0),
        _item("The second _____ question here.", 1),
        _item("The  FIRST _____ question here.", 2),  # same as the first once case and spacing are ignored
        _item("The broken _____ question here.", options=["alpha", "alpha", "gamma", "delta"]),  # duplicate options
    ]

    scores = evaluate_question_batch(items)

    assert (scores.total, scores.valid) == (4, 3)
    assert scores.validity_rate == pytest.approx(0.75)
    assert scores.unique_rate == pytest.approx(0.75)  # 3 distinct of 4
    assert scores.failure_reasons == {"Duplicate options": 1}


def test_answer_position_share_exposes_a_generator_that_always_picks_the_same_slot():
    items = [_item(f"Question number {n} has a _____ here.", 0) for n in range(4)]
    assert evaluate_question_batch(items).max_position_share == 1.0


def test_answer_position_share_is_ideal_when_spread_evenly():
    items = [_item(f"Question number {n} has a _____ here.", n % 4) for n in range(8)]
    assert evaluate_question_batch(items).max_position_share == pytest.approx(0.25)
