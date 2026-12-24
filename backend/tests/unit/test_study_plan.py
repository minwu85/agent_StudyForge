"""The review boxes and the order of today's tasks (0.22.2). Pure functions, no database."""

from datetime import date, timedelta

import pytest

from app.models.question import Difficulty
from app.services.study_plan_service import (
    TopicHistory,
    TopicInfo,
    Unfinished,
    build_plan,
    review_history,
)

TODAY = date(2026, 6, 15)
ALL = frozenset(Difficulty)


def ago(days: int) -> date:
    return TODAY - timedelta(days=days)


def answers(topic: str, day: date, right: int, wrong: int):
    return [(topic, True, day)] * right + [(topic, False, day)] * wrong


def info(level=None, difficulties=ALL):
    return TopicInfo(level, difficulties)


def plan(history=None, topics=None, unfinished=None, mistakes=None, documents=1, has_level=False):
    history = history or {}
    topics = topics if topics is not None else {name: info() for name in history}
    return build_plan(history, topics, TODAY, unfinished, mistakes or {}, documents, has_level)


def done(topic, days_ago=1, box=1, correct=10, answered=10):
    return TopicHistory(topic, box, ago(days_ago), correct, answered)


def test_a_day_passes_at_seven_in_ten_and_not_below():
    assert review_history(answers("A", ago(1), 7, 3))["A"].box == 1
    assert review_history(answers("A", ago(1), 69, 31))["A"].box == 0


def test_the_box_counts_passed_days_in_a_row_back_from_the_latest():
    rows = answers("A", ago(9), 1, 0) + answers("A", ago(7), 0, 1) + answers("A", ago(5), 1, 0) + answers("A", ago(2), 4, 1)

    history = review_history(rows)["A"]

    assert (history.box, history.last_day, history.correct, history.answered) == (2, ago(2), 4, 5)


def test_answers_on_one_day_are_judged_together_and_topics_apart():
    history = review_history(answers("A", ago(1), 2, 0) + answers("B", ago(1), 0, 1) + answers("A", ago(1), 0, 2))

    assert (history["A"].box, history["A"].correct, history["A"].answered) == (0, 2, 4)
    assert (history["B"].box, history["B"].answered) == (0, 1)


@pytest.mark.parametrize("box, days", [(0, 1), (1, 2), (2, 4), (3, 7), (4, 14), (9, 14)])
def test_each_box_brings_a_topic_back_after_its_own_wait(box, days):
    assert TopicHistory("A", box, TODAY, 1, 1).due == TODAY + timedelta(days=days)


def test_a_topic_is_listed_on_the_day_it_is_due_and_not_the_day_before():
    due_today = plan({"A": done("A", days_ago=2, box=1)})
    not_yet = plan({"A": done("A", days_ago=1, box=1)})

    assert [t.kind for t in due_today.tasks] == ["review"] and due_today.upcoming == []
    assert not_yet.tasks == []
    assert [(u.topic, u.due_in_days, u.score_percentage) for u in not_yet.upcoming] == [("A", 1, 100.0)]


def test_due_topics_come_failed_first_then_lowest_score_then_most_overdue_then_by_name():
    history = {
        "Z passed long ago": done("Z passed long ago", days_ago=20, box=1),
        "A passed lately": done("A passed lately", days_ago=3, box=1),
        "Failed badly": done("Failed badly", box=0, correct=1, answered=10),
        "Failed narrowly": done("Failed narrowly", days_ago=30, box=0, correct=6, answered=10),
    }

    assert [t.topic for t in plan(history).tasks] == ["Failed badly", "Failed narrowly", "Z passed long ago", "A passed lately"]
    tied = {name: done(name, box=0, correct=0) for name in ("b", "a")}
    assert [t.topic for t in plan(tied).tasks] == ["a", "b"]


def test_the_unfinished_quiz_and_the_mistakes_come_before_any_topic():
    result = plan({"A": done("A", box=0, correct=0)}, unfinished=Unfinished(7, None, 5), mistakes={"A": 2, "B": 1})

    assert [t.kind for t in result.tasks] == ["resume", "mistakes", "review"]
    assert result.tasks[0].link == "/quiz/7" and "mixed topics" in result.tasks[0].reason
    assert result.tasks[1].link == "/mistakes" and result.tasks[1].reason == "3 questions you last got wrong."


def test_one_mistake_is_one_question():
    assert plan(mistakes={"A": 1}).tasks[0].reason == "1 question you last got wrong."


def test_the_topic_of_the_unfinished_quiz_is_not_listed_a_second_time():
    result = plan(
        {"A": done("A", box=0, correct=0)}, {"A": info(), "B": info()}, unfinished=Unfinished(7, "A", 5),
    )

    assert [(t.kind, t.topic) for t in result.tasks] == [("resume", None), ("new", "B")]


def test_one_new_topic_is_offered_the_lowest_known_level_first_then_unrated_by_name():
    assert [t.topic for t in plan(topics={"b": info(), "a": info()}).tasks] == ["a"]
    assert [t.topic for t in plan(topics={"a": info(), "b": info(4), "c": info(2)}).tasks] == ["c"]


def test_nothing_is_listed_for_a_topic_that_has_no_questions_any_more():
    result = plan({"Gone": done("Gone", box=0, correct=0)}, topics={})

    assert result.tasks == [] and result.upcoming == []


def test_uploading_is_suggested_only_without_a_document():
    assert [t.kind for t in plan(documents=0).tasks] == ["upload"]
    assert plan(documents=1).tasks == []


def test_at_most_four_tasks_and_the_new_topic_keeps_its_place():
    history = {name: done(name, box=0, correct=0) for name in ("a", "b", "c", "d", "e")}
    topics = {**{name: info() for name in history}, "z": info()}

    result = plan(history, topics, mistakes={"a": 1}, documents=0)

    assert [(t.kind, t.topic) for t in result.tasks] == [("mistakes", None), ("review", "a"), ("review", "b"), ("new", "z")]
    assert [(u.topic, u.due_in_days) for u in result.upcoming] == [("c", 0), ("d", 0), ("e", 0)]


def test_without_a_new_topic_four_reviews_fit_and_the_rest_wait():
    history = {name: done(name, days_ago=5, box=0, correct=0) for name in ("a", "b", "c", "d", "e")}

    result = plan(history, documents=0)

    assert [t.topic for t in result.tasks] == ["a", "b", "c", "d"]
    assert [(u.topic, u.due_in_days) for u in result.upcoming] == [("e", 0)]  # overdue is "now", never negative


@pytest.mark.parametrize("level, difficulty", [(1, "easy"), (2, "medium"), (3, "hard"), (5, "hard")])
def test_the_link_asks_for_the_difficulty_of_the_level(level, difficulty):
    (task,) = plan(topics={"Heaps": info(level)}).tasks

    assert task.difficulty == difficulty and task.link == f"/quiz/setup?topic=Heaps&difficulty={difficulty}"


@pytest.mark.parametrize("topic_info", [info(), info(1, frozenset({Difficulty.HARD}))])
def test_no_difficulty_is_asked_for_without_a_level_or_without_such_questions(topic_info):
    (task,) = plan(topics={"Heaps": topic_info}).tasks

    assert task.difficulty is None and task.link == "/quiz/setup?topic=Heaps"


def test_a_topic_name_is_safe_in_the_link():
    (task,) = plan(topics={"C++ & I/O = fun?": info()}).tasks

    assert task.link == "/quiz/setup?topic=C%2B%2B%20%26%20I%2FO%20%3D%20fun%3F"


def test_each_reason_says_when_and_how_it_went():
    history = {"A": done("A", days_ago=1, box=0, correct=2, answered=5), "B": done("B", days_ago=4, box=2)}

    first, second = plan(history).tasks

    assert first.reason == "You got 2 of 5 right yesterday, so it comes back soon."
    assert second.reason == "Passed 2 days in a row, last 4 days ago. Time to check it stuck."


def test_exactly_seven_in_ten_reads_as_passed():
    (task,) = plan({"A": done("A", days_ago=2, box=1, correct=7, answered=10)}).tasks

    assert task.reason.startswith("Passed 1 day in a row")


def test_what_was_practised_today_is_reported_and_not_asked_for_again():
    history = {"B": done("B", days_ago=0, box=0, correct=0, answered=3), "A": done("A", days_ago=0), "C": done("C", days_ago=1)}

    result = plan(history)

    assert [(d.topic, d.correct, d.answered) for d in result.done_today] == [("A", 10, 10), ("B", 0, 3)]
    assert result.tasks == []
    assert [u.topic for u in result.upcoming] == ["B", "C", "A"]  # soonest first


def test_the_level_is_named_and_whether_one_is_known_is_passed_on():
    result = plan({"A": done("A", days_ago=1, box=1)}, {"A": info(4), "B": info()}, has_level=True)

    assert result.has_level is True and result.upcoming[0].level_name == "Advanced" and result.tasks[0].level_name is None
    assert plan().has_level is False
