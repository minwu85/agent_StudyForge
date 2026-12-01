import pytest

from app.evaluation.metrics import hit_at_k, mean, rate, reciprocal_rank


def test_rate_and_mean_handle_empty_input_without_dividing_by_zero():
    assert rate(3, 0) == 0.0 and mean([]) == 0.0


def test_rate_and_mean_basic():
    assert rate(1, 4) == 0.25 and mean([1, 2, 3]) == 2


@pytest.mark.parametrize("k, expected", [(1, False), (2, True), (5, True)])
def test_hit_at_k(k, expected):
    assert hit_at_k(["a", "b", "c"], "b", k) is expected


def test_hit_at_k_when_absent():
    assert hit_at_k(["a", "b"], "z", 5) is False


@pytest.mark.parametrize("ranked, expected", [(["a", "b", "c"], 1.0), (["x", "a"], 0.5), (["x", "y", "a"], 1 / 3), (["x", "y"], 0.0), ([], 0.0)])
def test_reciprocal_rank(ranked, expected):
    assert reciprocal_rank(ranked, "a") == pytest.approx(expected)
