from datetime import datetime, timezone
from types import SimpleNamespace

import pytest

from app.models.question import AnswerOption, Difficulty
from app.services import memory_service

E, M, H = Difficulty.EASY, Difficulty.MEDIUM, Difficulty.HARD


@pytest.mark.parametrize(
    "accuracy, expected",
    [(0.0, E), (0.59, E), (0.6, M), (0.69, M), (0.7, H), (1.0, H)],
)
def test_difficulty_thresholds(accuracy, expected):
    assert memory_service._difficulty_for_accuracy(accuracy) == expected


def _profile(topic, attempts, correct, difficulty=M):
    return SimpleNamespace(topic=topic, attempts=attempts, correct=correct, recommended_difficulty=difficulty)


def test_profile_splits_weak_and_strong_and_recommends_the_weakest(monkeypatch):
    profiles = [
        _profile("Databases", 10, 9, H),
        _profile("Generics", 10, 5, E),
        _profile("Exceptions", 10, 6, E),
        _profile("Inheritance", 10, 7, H),
    ]
    monkeypatch.setattr(memory_service.memory_repository, "list_profiles", lambda db, user_id: profiles)
    monkeypatch.setattr(memory_service.memory_repository, "list_recent_mistakes", lambda db, user_id: [])

    result = memory_service.get_memory_profile(None, 1)

    assert [t.topic for t in result.weak_topics] == ["Generics", "Exceptions"]  # weakest first
    assert [t.topic for t in result.strong_topics] == ["Databases", "Inheritance"]  # strongest first
    assert result.recommendation == "Focus on Generics first. Complete 10 easy-difficulty questions."


def test_seventy_percent_is_strong_not_weak(monkeypatch):
    monkeypatch.setattr(memory_service.memory_repository, "list_profiles", lambda db, user_id: [_profile("Edge", 10, 7, H)])
    monkeypatch.setattr(memory_service.memory_repository, "list_recent_mistakes", lambda db, user_id: [])

    result = memory_service.get_memory_profile(None, 1)

    assert result.weak_topics == [] and [t.topic for t in result.strong_topics] == ["Edge"]
    assert result.recommendation is None


def test_empty_profile_has_no_recommendation(monkeypatch):
    monkeypatch.setattr(memory_service.memory_repository, "list_profiles", lambda db, user_id: [])
    monkeypatch.setattr(memory_service.memory_repository, "list_recent_mistakes", lambda db, user_id: [])

    result = memory_service.get_memory_profile(None, 1)

    assert (result.weak_topics, result.strong_topics, result.recommendation, result.recent_mistakes) == ([], [], None, [])


def test_recent_mistakes_carry_the_question_and_correct_answer(monkeypatch):
    mistake = SimpleNamespace(
        question_id=4,
        question=SimpleNamespace(question_text="What is _____?", correct_answer=AnswerOption.C),
        topic="Databases",
        quiz_id=2,
        selected_answer=AnswerOption.A,
        created_at=datetime.now(timezone.utc),
    )
    monkeypatch.setattr(memory_service.memory_repository, "list_profiles", lambda db, user_id: [])
    monkeypatch.setattr(memory_service.memory_repository, "list_recent_mistakes", lambda db, user_id: [mistake])

    (item,) = memory_service.get_memory_profile(None, 1).recent_mistakes

    assert (item.question_id, item.topic, item.selected_answer, item.correct_answer) == (4, "Databases", AnswerOption.A, AnswerOption.C)


def test_record_quiz_result_updates_profiles_and_logs_only_wrong_answers(monkeypatch):
    profiles: dict[str, SimpleNamespace] = {}
    mistakes: list = []

    owners: list = []

    def get_or_create(db, user_id, topic):
        owners.append(user_id)
        return profiles.setdefault(topic, _profile(topic, 0, 0))

    monkeypatch.setattr(memory_service.memory_repository, "get_or_create_profile", get_or_create)
    monkeypatch.setattr(memory_service.memory_repository, "add_mistake", lambda db, mistake: mistakes.append(mistake))

    def answered(topic, correct, question_id, selected=AnswerOption.B):
        return SimpleNamespace(is_correct=correct, question=SimpleNamespace(topic=topic), question_id=question_id, selected_answer=selected)

    quiz = SimpleNamespace(
        id=5,
        user_id=3,
        quiz_questions=[
            answered("Databases", True, 1),
            answered("Databases", False, 2, AnswerOption.D),
            answered("Networks", None, 3, None),  # unanswered: must not create a profile
        ],
    )

    memory_service.record_quiz_result(None, quiz)

    assert set(profiles) == {"Databases"}
    assert set(owners) == {3}  # the profile is the quiz owner's, not anybody's
    assert [m.user_id for m in mistakes] == [3]  # and so is the logged mistake
    assert (profiles["Databases"].attempts, profiles["Databases"].correct) == (2, 1)
    assert profiles["Databases"].recommended_difficulty == E  # 50% accuracy
    assert len(mistakes) == 1
    assert (mistakes[0].question_id, mistakes[0].quiz_id, mistakes[0].topic, mistakes[0].selected_answer) == (2, 5, "Databases", AnswerOption.D)
