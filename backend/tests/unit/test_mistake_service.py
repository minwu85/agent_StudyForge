"""Which questions are "open mistakes" is pure logic over the graded attempts, so it is tested without a database."""

import random
from datetime import datetime, timedelta

from app.models.question import AnswerOption
from app.services.dashboard_service import choose_next_step
from app.services.mistake_service import Attempt, open_mistake_states

T0 = datetime(2026, 12, 1, 10, 0)


def attempt(question_id, correct, day, quiz_id=None, picked=AnswerOption.B):
    return Attempt(
        question_id=question_id,
        is_correct=correct,
        selected_answer=None if correct else picked,
        completed_at=T0 + timedelta(days=day),
        quiz_id=quiz_id if quiz_id is not None else day + 1,
    )


def test_no_attempts_means_no_mistakes():
    assert open_mistake_states([]) == {}


def test_a_question_only_ever_right_is_never_open():
    assert open_mistake_states([attempt(1, True, 0), attempt(1, True, 1)]) == {}


def test_a_wrong_answer_opens_a_mistake():
    states = open_mistake_states([attempt(1, False, 0)])
    assert set(states) == {1}
    assert states[1].times_wrong == 1


def test_answering_it_right_later_closes_it():
    assert open_mistake_states([attempt(1, False, 0), attempt(1, True, 1)]) == {}


def test_getting_it_wrong_again_reopens_it_and_counts_both_misses():
    states = open_mistake_states([attempt(1, False, 0), attempt(1, True, 1), attempt(1, False, 2)])
    assert set(states) == {1}
    assert states[1].times_wrong == 2


def test_right_then_wrong_is_open_with_one_miss():
    states = open_mistake_states([attempt(1, True, 0), attempt(1, False, 1)])
    assert states[1].times_wrong == 1


def test_questions_are_judged_independently():
    states = open_mistake_states([attempt(1, False, 0), attempt(2, False, 0), attempt(2, True, 1), attempt(3, True, 0)])
    assert set(states) == {1}


def test_the_order_the_attempts_arrive_in_does_not_matter():
    attempts = [attempt(1, False, 0), attempt(1, True, 1), attempt(1, False, 2), attempt(2, False, 0), attempt(2, True, 3)]
    expected = open_mistake_states(attempts)
    for seed in range(20):
        shuffled = attempts[:]
        random.Random(seed).shuffle(shuffled)
        assert open_mistake_states(shuffled) == expected


def test_it_reports_the_most_recent_wrong_answer_and_when():
    states = open_mistake_states([
        attempt(1, False, 0, picked=AnswerOption.B),
        attempt(1, False, 5, picked=AnswerOption.D),
    ])
    assert states[1].last_selected_answer == AnswerOption.D
    assert states[1].last_wrong_at == T0 + timedelta(days=5)


def test_after_a_later_right_answer_it_is_closed_even_if_an_earlier_wrong_is_the_latest_wrong():
    assert open_mistake_states([attempt(1, False, 3), attempt(1, True, 4)]) == {}


def test_a_skipped_question_counts_as_wrong_and_remembers_it_was_skipped():
    skipped = Attempt(question_id=1, is_correct=False, selected_answer=None, completed_at=T0, quiz_id=1)
    state = open_mistake_states([skipped])[1]
    assert state.times_wrong == 1 and state.last_selected_answer is None


def test_two_attempts_finished_at_the_same_moment_are_ordered_by_quiz_id():
    same_time = T0
    wrong_first = [
        Attempt(1, False, AnswerOption.B, same_time, quiz_id=1),
        Attempt(1, True, None, same_time, quiz_id=2),
    ]
    right_first = [
        Attempt(1, True, None, same_time, quiz_id=1),
        Attempt(1, False, AnswerOption.B, same_time, quiz_id=2),
    ]
    assert open_mistake_states(wrong_first) == {}
    assert set(open_mistake_states(right_first)) == {1}


def test_an_attempt_with_no_completion_time_is_treated_as_the_newest():
    undated = Attempt(1, False, AnswerOption.B, None, quiz_id=9)
    assert set(open_mistake_states([attempt(1, True, 0), undated])) == {1}


# --- the dashboard's next step uses the count ----------------------------------------------------------------

def test_open_mistakes_become_the_next_step_when_there_is_no_weak_topic():
    step = choose_next_step(None, 1, 4, None, None, open_mistakes=3)
    assert step.kind == "review_mistakes" and step.link == "/mistakes"
    assert "3 questions" in step.description


def test_one_open_mistake_reads_in_the_singular():
    assert "1 question " in choose_next_step(None, 1, 4, None, None, open_mistakes=1).description


def test_a_weak_topic_still_comes_before_the_notebook():
    assert choose_next_step(None, 1, 4, "Databases", "easy", open_mistakes=5).kind == "practice_weak"


def test_no_mistakes_and_no_weak_topic_is_keep_going():
    assert choose_next_step(None, 1, 4, None, None, open_mistakes=0).kind == "keep_going"
