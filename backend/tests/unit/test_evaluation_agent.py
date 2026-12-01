from app.agents.evaluation_agent import evaluate_generated_question

OPTIONS = ["heap", "stack", "queue", "tree"]
QUESTION = "A priority queue is usually built on a _____ structure."


def test_valid_question_passes():
    result = evaluate_generated_question(QUESTION, OPTIONS, "heap")
    assert result.is_valid and result.reason is None


def test_too_short_is_rejected():
    assert evaluate_generated_question("_____ ok", OPTIONS, "heap").reason == "Question text is too short"


def test_missing_blank_is_rejected():
    result = evaluate_generated_question("A priority queue is usually built on a heap.", OPTIONS, "heap")
    assert result.reason == "Question text is missing a blank"


def test_wrong_option_count_is_rejected():
    assert evaluate_generated_question(QUESTION, OPTIONS[:3], "heap").reason == "Must have exactly four options"


def test_empty_option_is_rejected():
    assert evaluate_generated_question(QUESTION, ["heap", "  ", "queue", "tree"], "heap").reason == "One or more options is empty"


def test_duplicate_options_are_rejected_ignoring_case_and_spaces():
    result = evaluate_generated_question(QUESTION, ["heap", "Heap ", "queue", "tree"], "heap")
    assert result.reason == "Duplicate options"


def test_answer_must_be_one_of_the_options():
    assert evaluate_generated_question(QUESTION, OPTIONS, "graph").reason == "Correct answer is not among the options"
