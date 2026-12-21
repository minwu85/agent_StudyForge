from types import SimpleNamespace

import pytest

from app.agents import tutor_agent
from app.models.question import AnswerOption, Difficulty
from app.services import tutor_service

E, M, H = Difficulty.EASY, Difficulty.MEDIUM, Difficulty.HARD


@pytest.mark.parametrize(
    "current, correct_streak, incorrect_streak, expected",
    [
        (M, 2, 0, H),  # two right in a row: step up
        (E, 2, 0, M),
        (H, 5, 0, H),  # already at the top: stay
        (M, 0, 2, E),  # two wrong in a row: step down
        (H, 0, 3, M),
        (E, 0, 4, E),  # already at the bottom: stay
        (M, 1, 0, M),  # below the threshold: no change
        (M, 0, 1, M),
    ],
)
def test_adapt_difficulty(current, correct_streak, incorrect_streak, expected):
    assert tutor_agent.adapt_difficulty(current, correct_streak, incorrect_streak) == expected


@pytest.mark.parametrize("answer, hint", [("heap", "h__p"), ("queue", "q___e"), ("ab", "a_"), ("a", "a")])
def test_build_hint_masks_the_middle(answer, hint):
    assert tutor_agent.build_hint(answer) == hint


def test_generate_turn_returns_unused_chunk_with_its_text_as_the_explanation(chunks, monkeypatch):
    monkeypatch.setattr(tutor_agent, "_select_chunks", lambda db, user_id, course_id, week_ids: list(chunks))

    turn = tutor_agent.generate_turn(None, 9, 1, None, exclude_chunk_ids=[1])

    assert turn is not None and turn.chunk_id != 1
    by_id = {c.id: c for c in chunks}
    assert turn.explanation == by_id[turn.chunk_id].content
    assert turn.document_filename == "notes.pdf"
    assert turn.correct_answer in turn.options and len(set(turn.options)) == 4


def test_generate_turn_returns_none_when_material_is_exhausted(chunks, monkeypatch):
    monkeypatch.setattr(tutor_agent, "_select_chunks", lambda db, user_id, course_id, week_ids: list(chunks))
    assert tutor_agent.generate_turn(None, 9, 1, None, exclude_chunk_ids=[1, 2, 3]) is None


def test_turn_from_generated_stores_the_correct_letter_and_difficulty():
    generated = tutor_agent.GeneratedTurn(
        explanation="passage",
        question_text="The _____ is used here.",
        options=["w", "x", "y", "z"],
        correct_answer="y",
        document_filename="notes.pdf",
        page_number=4,
        chunk_id=9,
    )
    session = SimpleNamespace(difficulty=H)

    turn = tutor_service._turn_from_generated(session, generated, turn_order=2)

    assert turn.correct_answer == AnswerOption.C and turn.option_c == "y"
    assert (turn.option_a, turn.option_b, turn.option_d) == ("w", "x", "z")
    assert turn.difficulty_at_time == H and turn.turn_order == 2 and turn.chunk_id == 9
