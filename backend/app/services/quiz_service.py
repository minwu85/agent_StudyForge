import random
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.agents import quiz_agent
from app.models.quiz import Quiz, QuizQuestion, QuizStatus
from app.repositories import question_repository, quiz_repository
from app.schemas.quiz import (
    BulkQuizRequest,
    BulkQuizResult,
    QuestionGenerationRequest,
    QuestionGenerationResponse,
    QuizCreateRequest,
    QuizSubmitRequest,
    QuizUpdateRequest,
)
from app.services import memory_service, message_service, skill_service
from app.services import skill_rating as rating


def create_quiz(db: Session, user_id: int, request: QuizCreateRequest) -> Quiz:
    questions = question_repository.random_questions(
        db,
        user_id=user_id,
        count=request.question_count,
        topic=request.topic,
        difficulty=request.difficulty,
        week_ids=request.week_ids,
    )
    if not questions:
        raise HTTPException(status_code=404, detail="No questions match the selected filters")

    quiz = Quiz(
        user_id=user_id,
        title=request.title,
        topic=request.topic,
        difficulty=request.difficulty.value if request.difficulty else None,
        week_ids=request.week_ids,
        question_count=len(questions),
        time_limit_minutes=request.time_limit_minutes,
        status=QuizStatus.IN_PROGRESS,
    )
    quiz.quiz_questions = [
        QuizQuestion(question_id=question.id, question_order=index)
        for index, question in enumerate(questions)
    ]
    return quiz_repository.save(db, quiz)


def generate_questions(db: Session, user_id: int, request: QuestionGenerationRequest) -> QuestionGenerationResponse:
    level = skill_service.level_for(db, user_id, request.topic)
    difficulty = request.difficulty or rating.difficulty_for(level)
    result = quiz_agent.generate_questions(
        db,
        user_id=user_id,
        course_id=request.course_id,
        week_ids=request.week_ids,
        topic=request.topic,
        difficulty=difficulty,
        question_count=request.question_count,
        level=level,
    )
    stored = question_repository.save_all(db, result.questions) if result.questions else []
    return QuestionGenerationResponse(
        requested=result.requested,
        accepted=stored,
        rejected=result.rejected,
        difficulty=difficulty,
        written_by=result.written_by,
        model_count=result.model_count,
        notice=result.notice,
    )


def get_quiz(db: Session, user_id: int, quiz_id: int) -> Quiz:
    quiz = quiz_repository.get_by_id(db, quiz_id, user_id)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    return quiz


def submit_quiz(db: Session, user_id: int, quiz_id: int, request: QuizSubmitRequest) -> Quiz:
    quiz = get_quiz(db, user_id, quiz_id)
    if quiz.status == QuizStatus.COMPLETED:
        raise HTTPException(status_code=400, detail="Quiz already submitted")

    answers_by_question = {answer.question_id: answer for answer in request.answers}
    correct_count = 0
    for quiz_question in quiz.quiz_questions:
        answer = answers_by_question.get(quiz_question.question_id)
        if answer is None:
            continue
        quiz_question.selected_answer = answer.selected_answer
        quiz_question.flagged = answer.flagged
        quiz_question.is_correct = (
            answer.selected_answer is not None
            and answer.selected_answer == quiz_question.question.correct_answer
        )
        if quiz_question.is_correct:
            correct_count += 1

    quiz.status = QuizStatus.COMPLETED
    quiz.score = correct_count
    quiz.completed_at = datetime.now(timezone.utc)
    memory_service.record_quiz_result(db, quiz)
    raised = skill_service.record_quiz(db, quiz)
    quiz = quiz_repository.save(db, quiz)
    message_service.after_quiz(db, quiz, raised)
    return quiz


def update_quiz(db: Session, user_id: int, quiz_id: int, request: QuizUpdateRequest) -> Quiz:
    """Rename and/or archive. A field left out of the request is left alone (`title: null` clears the title)."""
    quiz = get_quiz(db, user_id, quiz_id)
    if "title" in request.model_fields_set:
        quiz.title = request.title
    if request.archived is not None:
        quiz.archived_at = datetime.now(timezone.utc) if request.archived else None
    return quiz_repository.save(db, quiz)


def delete_quiz(db: Session, user_id: int, quiz_id: int) -> None:
    quiz = get_quiz(db, user_id, quiz_id)
    quiz_repository.delete_quizzes(db, [quiz])
    db.commit()


def retake_quiz(db: Session, user_id: int, quiz_id: int) -> Quiz:
    """A new, unfinished quiz with the same questions in a new random order and the same settings."""
    original = get_quiz(db, user_id, quiz_id)
    question_ids = [qq.question_id for qq in original.quiz_questions]
    random.shuffle(question_ids)
    quiz = Quiz(
        user_id=user_id,
        title=original.title,
        topic=original.topic,
        difficulty=original.difficulty,
        week_ids=original.week_ids,
        question_count=len(question_ids),
        time_limit_minutes=original.time_limit_minutes,
        status=QuizStatus.IN_PROGRESS,
    )
    quiz.quiz_questions = [QuizQuestion(question_id=qid, question_order=index) for index, qid in enumerate(question_ids)]
    return quiz_repository.save(db, quiz)


def bulk(db: Session, user_id: int, request: BulkQuizRequest) -> BulkQuizResult:
    """Archive, restore or delete several quizzes at once. Ids that are not the caller's count as skipped, nothing more."""
    wanted = list(dict.fromkeys(request.ids))
    mine = quiz_repository.get_owned(db, user_id, wanted)
    if request.action == "delete":
        quiz_repository.delete_quizzes(db, mine)
    else:
        now = datetime.now(timezone.utc)
        for quiz in mine:
            quiz.archived_at = now if request.action == "archive" else None
    db.commit()
    return BulkQuizResult(affected=len(mine), skipped=len(wanted) - len(mine))
