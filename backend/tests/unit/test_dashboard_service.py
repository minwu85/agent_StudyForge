"""The decision-making parts of the dashboard are pure functions, so they are tested without a database."""

from collections import Counter
from datetime import date, datetime, timedelta

from app.models.quiz import QuizStatus
from app.schemas.dashboard import QuizHistoryItem
from app.services.dashboard_service import build_activity, choose_next_step, compute_streak

TODAY = date(2026, 12, 3)


def days_ago(*offsets):
    return {TODAY - timedelta(days=n) for n in offsets}


def unfinished(topic="Databases"):
    return QuizHistoryItem(
        id=7, title=None, display_title=topic or "Mixed quiz", archived=False, topic=topic, difficulty=None, week_ids=None, question_count=5, time_limit_minutes=None,
        status=QuizStatus.IN_PROGRESS, correct_count=None, score_percentage=None,
        started_at=datetime(2026, 12, 3), completed_at=None, time_taken_seconds=None,
    )


# --- streak ---------------------------------------------------------------------------------------------------

def test_no_quizzes_is_no_streak():
    assert compute_streak(set(), TODAY) == 0


def test_a_quiz_today_is_a_streak_of_one():
    assert compute_streak(days_ago(0), TODAY) == 1


def test_consecutive_days_count():
    assert compute_streak(days_ago(0, 1, 2, 3), TODAY) == 4


def test_a_streak_survives_a_day_with_no_quiz_yet():
    # Nothing done today, but yesterday and the day before: still alive, and today isn't counted.
    assert compute_streak(days_ago(1, 2), TODAY) == 2


def test_a_missed_whole_day_ends_the_streak():
    assert compute_streak(days_ago(2, 3, 4), TODAY) == 0


def test_a_gap_stops_the_count_at_the_gap():
    assert compute_streak(days_ago(0, 1, 3, 4, 5), TODAY) == 2


def test_the_streak_does_not_count_future_days():
    assert compute_streak({TODAY + timedelta(days=1)}, TODAY) == 0


# --- activity strip -------------------------------------------------------------------------------------------

def test_activity_has_one_entry_per_day_oldest_first_ending_today():
    activity = build_activity(Counter(), TODAY, length=14)
    assert len(activity) == 14
    assert activity[-1].date == TODAY
    assert activity[0].date == TODAY - timedelta(days=13)
    assert [a.date for a in activity] == sorted(a.date for a in activity)
    assert all(a.quizzes == 0 for a in activity)


def test_activity_counts_quizzes_on_the_right_day_and_ignores_older_ones():
    counts = Counter({TODAY: 2, TODAY - timedelta(days=3): 1, TODAY - timedelta(days=40): 9})
    by_day = {a.date: a.quizzes for a in build_activity(counts, TODAY, length=14)}
    assert by_day[TODAY] == 2
    assert by_day[TODAY - timedelta(days=3)] == 1
    assert sum(by_day.values()) == 3


# --- next step: the first matching rule wins ------------------------------------------------------------------

def test_an_unfinished_quiz_comes_first_even_with_no_documents():
    step = choose_next_step(unfinished(), documents_ready=0, total_quizzes=0, weak_topic="Databases", weak_difficulty="easy")
    assert step.kind == "resume" and step.link == "/quiz/7"
    assert "Databases" in step.description


def test_an_unfinished_quiz_with_no_topic_still_reads_naturally():
    step = choose_next_step(unfinished(topic=None), 1, 3, None, None)
    assert "mixed topics" in step.description and "None" not in step.description


def test_no_documents_suggests_an_upload():
    step = choose_next_step(None, documents_ready=0, total_quizzes=5, weak_topic="Databases", weak_difficulty="easy")
    assert step.kind == "upload" and step.link == "/documents"


def test_documents_but_no_quizzes_suggests_a_first_quiz():
    step = choose_next_step(None, documents_ready=2, total_quizzes=0, weak_topic=None, weak_difficulty=None)
    assert step.kind == "first_quiz" and step.link == "/quiz/setup"


def test_a_weak_topic_suggests_practising_it_with_the_recommended_difficulty():
    step = choose_next_step(None, 2, 4, weak_topic="Databases", weak_difficulty="easy")
    assert step.kind == "practice_weak"
    assert step.link == "/quiz/setup?topic=Databases&difficulty=easy"


def test_a_topic_with_spaces_is_url_encoded_in_the_link():
    step = choose_next_step(None, 2, 4, weak_topic="Python Basics", weak_difficulty="medium")
    assert step.link == "/quiz/setup?topic=Python%20Basics&difficulty=medium"


def test_nothing_to_fix_says_keep_going():
    step = choose_next_step(None, 2, 4, weak_topic=None, weak_difficulty=None)
    assert step.kind == "keep_going"
