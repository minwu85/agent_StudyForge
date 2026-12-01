"""Small, dependency-free scoring helpers shared by the evaluators."""

from collections.abc import Sequence
from typing import TypeVar

T = TypeVar("T")


def rate(numerator: float, denominator: float) -> float:
    """numerator / denominator, or 0.0 when there is nothing to divide by."""
    return numerator / denominator if denominator else 0.0


def mean(values: Sequence[float]) -> float:
    return sum(values) / len(values) if values else 0.0


def hit_at_k(ranked: Sequence[T], expected: T, k: int) -> bool:
    """Is `expected` among the first k ranked results?"""
    return expected in ranked[:k]


def reciprocal_rank(ranked: Sequence[T], expected: T) -> float:
    """1 / (1-based position of `expected`), or 0.0 if it was not returned at all."""
    for position, item in enumerate(ranked, start=1):
        if item == expected:
            return 1.0 / position
    return 0.0
