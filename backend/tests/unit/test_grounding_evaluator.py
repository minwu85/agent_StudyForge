from app.evaluation.grounding_evaluator import fill_blank, grounding_rate, is_grounded

SOURCE = "A binary heap stores elements in an array so the smallest element is always at the root."


def test_fill_blank_replaces_only_the_first_blank():
    assert fill_blank("a _____ and _____", "x") == "a x and _____"


def test_supported_question_is_grounded_ignoring_case_and_spacing():
    question = "A binary heap stores elements in an _____ so the smallest element is always at the root."
    assert is_grounded(question, "array", [SOURCE.upper().replace(" ", "  ")])


def test_wrong_answer_is_not_grounded():
    question = "A binary heap stores elements in an _____ so the smallest element is always at the root."
    assert not is_grounded(question, "queue", [SOURCE])


def test_question_without_a_blank_is_never_grounded():
    assert not is_grounded(SOURCE, "array", [SOURCE])


def test_grounding_rate_is_the_share_found_in_the_sources():
    items = [
        ("A binary heap stores elements in an _____ so the smallest element is always at the root.", "array"),
        ("A binary heap stores elements in an _____ so the smallest element is always at the root.", "tree"),
    ]
    assert grounding_rate(items, [SOURCE]) == 0.5
    assert grounding_rate([], [SOURCE]) == 0.0
