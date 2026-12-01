"""The seed problems are only useful if their test cases are right, so each one is run with a reference
solution through the real judge (harness, subprocess and all)."""

import re

import pytest

from app.sandbox.judge import judge
from app.sandbox.samples import SAMPLE_CODING_QUESTIONS, VISIBLE_CASE_COUNT

REFERENCE = {
    "sum_even": "def sum_even(numbers):\n    return sum(n for n in numbers if n % 2 == 0)\n",
    "is_palindrome": (
        "def is_palindrome(text):\n"
        "    cleaned = [c.lower() for c in text if c.isalnum()]\n"
        "    return cleaned == cleaned[::-1]\n"
    ),
    "fizzbuzz": (
        "def fizzbuzz(n):\n"
        "    out = []\n"
        "    for i in range(1, n + 1):\n"
        "        out.append('FizzBuzz' if i % 15 == 0 else 'Fizz' if i % 3 == 0 else 'Buzz' if i % 5 == 0 else str(i))\n"
        "    return out\n"
    ),
    "reverse_words": "def reverse_words(sentence):\n    return ' '.join(reversed(sentence.split()))\n",
}


def test_there_is_a_reference_solution_for_every_sample_and_no_extras():
    assert {q["function_name"] for q in SAMPLE_CODING_QUESTIONS} == set(REFERENCE)


@pytest.mark.parametrize("question", SAMPLE_CODING_QUESTIONS, ids=lambda q: q["function_name"])
def test_the_reference_solution_passes_every_case(question):
    result = judge(REFERENCE[question["function_name"]], question["function_name"], question["test_cases"], 5.0, 10_000)
    assert result.status == "passed", [(c.index, c.got, c.expected, c.error) for c in result.cases if not c.ok]


@pytest.mark.parametrize("question", SAMPLE_CODING_QUESTIONS, ids=lambda q: q["function_name"])
def test_the_starter_code_fails_so_a_student_has_to_write_something(question):
    result = judge(question["starter_code"], question["function_name"], question["test_cases"], 5.0, 10_000)
    assert result.status == "failed" and result.passed < result.total


@pytest.mark.parametrize("question", SAMPLE_CODING_QUESTIONS, ids=lambda q: q["function_name"])
def test_the_data_is_well_formed(question):
    assert re.fullmatch(r"[a-z_][a-z0-9_]*", question["function_name"])
    assert f"def {question['function_name']}(" in question["starter_code"]
    assert question["function_name"] in question["prompt"]
    assert len(question["test_cases"]) > VISIBLE_CASE_COUNT, "need at least one hidden case"
    assert all(set(case) == {"args", "expected"} and isinstance(case["args"], list) for case in question["test_cases"])
