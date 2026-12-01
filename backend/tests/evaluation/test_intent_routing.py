"""Routing evaluation (roadmap section 25, tests/evaluation): the orchestrator is held to a labelled set of
phrasings. Any new rule or phrasing change must keep every row correct, and a phrasing it gets wrong in real
use should be added here first (as a failing row), then fixed.

Rule-based routing is only as good as this table; phrasings outside it may route to UNKNOWN or to a neighbour.
"""

from collections import Counter

import pytest

from app.agents.orchestrator import Intent, classify_intent

S, Q, T, P, U = Intent.STUDY, Intent.QUIZ, Intent.TUTOR, Intent.PROGRESS, Intent.UNKNOWN

LABELLED = [
    # study: questions and requests to explain
    ("Explain polymorphism from Week 6.", S),
    ("Explain how a binary heap works", S),
    ("What is a mutex?", S),
    ("what does ACID stand for", S),
    ("Why does a hash table need a good hash function?", S),
    ("How does the TCP handshake work", S),
    ("Define normalisation", S),
    ("Describe the difference between a stack and a queue", S),
    ("Summarise the lecture on deadlocks", S),
    ("Compare mergesort and quicksort", S),
    ("Tell me about virtual memory", S),
    ("Is a queue first in first out?", S),
    ("What is a quiz?", S),  # mentions "quiz" but is a question, not a request for one
    # quiz: requests for questions
    ("Quiz me on databases", Q),
    ("quiz me with 5 hard questions", Q),
    ("Test me on week 3", Q),
    ("Generate 10 questions", Q),
    ("Create some practice questions", Q),
    ("Give me 3 easy questions", Q),
    ("Make me a quiz", Q),
    ("write a mock exam", Q),
    ("I want practice questions on sorting", Q),
    ("Quiz me on my weak topics", Q),  # asks for a quiz even though it mentions weakness
    # tutor: guided teaching
    ("Teach me about hash tables", T),
    ("Tutor me on recursion", T),
    ("Start a tutoring session", T),
    ("Walk me through binary search trees", T),
    ("Guide me through normalisation", T),
    ("Coach me on SQL joins", T),
    # progress: how am I doing
    ("What are my weakest topics?", P),
    ("How am I doing?", P),
    ("Show my progress", P),
    ("What should I practice?", P),
    ("what should i study next", P),
    ("What was my score on the last quiz?", P),
    ("List my strong topics", P),
    ("Show me my mistakes", P),
    ("How is my performance this week?", P),
    # unknown: nothing to route
    ("hello", U),
    ("thanks!", U),
    ("asdfgh", U),
    ("", U),
    ("   ", U),
]


@pytest.mark.parametrize("message, expected", LABELLED)
def test_each_labelled_phrasing_routes_correctly(message, expected):
    assert classify_intent(message) is expected, f"{message!r} routed to {classify_intent(message).value}"


def test_routing_accuracy_is_perfect_and_every_intent_is_covered():
    wrong = [(m, e.value, classify_intent(m).value) for m, e in LABELLED if classify_intent(m) is not e]
    accuracy = 1 - len(wrong) / len(LABELLED)

    assert accuracy == 1.0, f"{len(wrong)} misrouted: {wrong}"
    counts = Counter(expected for _, expected in LABELLED)
    assert all(counts[intent] >= 5 for intent in Intent), dict(counts)


def test_classification_ignores_case_and_extra_whitespace():
    assert classify_intent("  QUIZ    ME  ON   heaps ") is Q


# Phrasings the keyword rules get WRONG today: (message, what it routes to now, what it should be).
# This pins the limitation so it can't be forgotten. If one starts failing because routing improved,
# move that phrasing into LABELLED above and remove it here (and from docs/backend.md).
KNOWN_LIMITATIONS = [
    ("Explain how to make questions harder", Q, S),  # "make ... questions" reads as a quiz request
    ("I need to understand heaps", U, S),  # a statement, not a question or an "explain" request
]


@pytest.mark.parametrize("message, routed_now, ideal", KNOWN_LIMITATIONS)
def test_known_misroutes_are_still_misroutes(message, routed_now, ideal):
    assert classify_intent(message) is routed_now, "routing changed: promote this phrasing into LABELLED"
    assert routed_now is not ideal
