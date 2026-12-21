from sqlalchemy.orm import Session

from app.models.memory import Mistake
from app.models.question import Difficulty
from app.models.quiz import Quiz
from app.repositories import memory_repository
from app.schemas.memory import MemoryProfileResponse, MistakePublic, TopicMemory

WEAK_THRESHOLD = 0.7
RECOMMENDED_PRACTICE_COUNT = 10


def _difficulty_for_accuracy(accuracy: float) -> Difficulty:
    if accuracy < 0.6:
        return Difficulty.EASY
    if accuracy < WEAK_THRESHOLD:
        return Difficulty.MEDIUM
    return Difficulty.HARD


def record_quiz_result(db: Session, quiz: Quiz) -> None:
    """Updates each answered question's topic profile, and logs a Mistake for wrong answers.
    Called from quiz_service.submit_quiz using the same session, so it commits atomically with
    the quiz save that follows it."""
    for quiz_question in quiz.quiz_questions:
        if quiz_question.is_correct is None:
            continue

        topic = quiz_question.question.topic
        profile = memory_repository.get_or_create_profile(db, quiz.user_id, topic)
        profile.attempts += 1
        if quiz_question.is_correct:
            profile.correct += 1
        else:
            memory_repository.add_mistake(
                db,
                Mistake(
                    user_id=quiz.user_id,
                    question_id=quiz_question.question_id,
                    quiz_id=quiz.id,
                    topic=topic,
                    selected_answer=quiz_question.selected_answer,
                ),
            )
        profile.recommended_difficulty = _difficulty_for_accuracy(profile.correct / profile.attempts)


def get_memory_profile(db: Session, user_id: int) -> MemoryProfileResponse:
    topics = [
        TopicMemory(
            topic=profile.topic,
            attempts=profile.attempts,
            accuracy_percentage=round(100 * profile.correct / profile.attempts, 1),
            recommended_difficulty=profile.recommended_difficulty,
        )
        for profile in memory_repository.list_profiles(db, user_id)
    ]

    weak_topics = sorted((t for t in topics if t.accuracy_percentage < WEAK_THRESHOLD * 100), key=lambda t: t.accuracy_percentage)
    strong_topics = sorted(
        (t for t in topics if t.accuracy_percentage >= WEAK_THRESHOLD * 100), key=lambda t: -t.accuracy_percentage
    )

    recommendation = None
    if weak_topics:
        weakest = weak_topics[0]
        recommendation = (
            f"Focus on {weakest.topic} first. Complete {RECOMMENDED_PRACTICE_COUNT} "
            f"{weakest.recommended_difficulty.value}-difficulty questions."
        )

    mistakes = [
        MistakePublic(
            question_id=mistake.question_id,
            question_text=mistake.question.question_text,
            topic=mistake.topic,
            quiz_id=mistake.quiz_id,
            selected_answer=mistake.selected_answer,
            correct_answer=mistake.question.correct_answer,
            created_at=mistake.created_at,
        )
        for mistake in memory_repository.list_recent_mistakes(db, user_id)
    ]

    return MemoryProfileResponse(
        weak_topics=weak_topics,
        strong_topics=strong_topics,
        recommendation=recommendation,
        recent_mistakes=mistakes,
    )
