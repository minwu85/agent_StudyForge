from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.agents import tutor_agent
from app.models.question import AnswerOption, Difficulty
from app.models.tutor import TutorSession, TutorSessionStatus, TutorTurn
from app.repositories import tutor_repository
from app.schemas.tutor import TutorAnswerRequest, TutorAnswerResponse, TutorSessionCreateRequest
from app.services import skill_service
from app.services import skill_rating as rating


def _turn_from_generated(session: TutorSession, generated: tutor_agent.GeneratedTurn, turn_order: int) -> TutorTurn:
    correct_index = generated.options.index(generated.correct_answer)
    letters = list(AnswerOption)
    return TutorTurn(
        turn_order=turn_order,
        explanation=generated.explanation,
        question_text=generated.question_text,
        option_a=generated.options[0],
        option_b=generated.options[1],
        option_c=generated.options[2],
        option_d=generated.options[3],
        correct_answer=letters[correct_index],
        difficulty_at_time=session.difficulty,
        document_filename=generated.document_filename,
        page_number=generated.page_number,
        chunk_id=generated.chunk_id,
        hint=generated.hint,
        source_passage=generated.source_passage,
    )


def create_session(db: Session, user_id: int, request: TutorSessionCreateRequest) -> TutorSession:
    # Column defaults only apply at flush, but the first turn reads session.difficulty immediately, so the
    # starting state is spelled out here rather than left to the defaults.
    level = skill_service.level_for(db, user_id, request.topic)
    session = TutorSession(
        user_id=user_id,
        course_id=request.course_id,
        week_ids=request.week_ids,
        topic=request.topic,
        difficulty=rating.difficulty_for(level),
        correct_streak=0,
        incorrect_streak=0,
        questions_asked=0,
        questions_correct=0,
        used_chunk_ids=[],
        status=TutorSessionStatus.ACTIVE,
    )

    generated = tutor_agent.generate_turn(
        db, user_id, request.course_id, request.week_ids, exclude_chunk_ids=[], difficulty=session.difficulty, level=level
    )
    if generated is None:
        raise HTTPException(status_code=404, detail="No processed documents found for the selected weeks")

    session.used_chunk_ids = [generated.chunk_id]
    session.turns = [_turn_from_generated(session, generated, turn_order=0)]
    session = tutor_repository.save(db, session)
    session.notice = generated.notice  # about this turn only, so it is not stored
    return session


def get_session(db: Session, user_id: int, session_id: int) -> TutorSession:
    session = tutor_repository.get_by_id(db, session_id, user_id)
    if not session:
        raise HTTPException(status_code=404, detail="Tutor session not found")
    return session


def submit_answer(db: Session, user_id: int, session_id: int, request: TutorAnswerRequest) -> TutorAnswerResponse:
    session = get_session(db, user_id, session_id)
    if session.status != TutorSessionStatus.ACTIVE:
        raise HTTPException(status_code=400, detail="This tutor session has already ended")

    current_turn = session.turns[-1]
    if current_turn.student_answer is not None:
        raise HTTPException(status_code=400, detail="This question has already been answered")

    turn_id, correct_answer = current_turn.id, current_turn.correct_answer
    is_correct = request.selected_answer == correct_answer
    correct_streak = session.correct_streak + 1 if is_correct else 0
    incorrect_streak = 0 if is_correct else session.incorrect_streak + 1

    previous_difficulty = session.difficulty
    new_difficulty = tutor_agent.adapt_difficulty(previous_difficulty, correct_streak, incorrect_streak)
    difficulty_changed = new_difficulty != previous_difficulty
    if difficulty_changed:
        correct_streak = incorrect_streak = 0

    # The next turn is made before anything about this answer is saved: a model call takes seconds and commits its usage
    # count, and if it went wrong half-way the session must not be left answered with nothing to follow.
    generated = tutor_agent.generate_turn(
        db,
        user_id,
        session.course_id,
        session.week_ids,
        exclude_chunk_ids=session.used_chunk_ids,
        difficulty=new_difficulty,
        level=skill_service.level_for(db, user_id, session.topic),
    )
    # Claimed with one conditional update, so of two submits made while the next turn was being written only one counts.
    if not tutor_repository.claim_answer(db, turn_id, request.selected_answer, is_correct):
        db.rollback()
        raise HTTPException(status_code=400, detail="This question has already been answered")

    session.questions_asked += 1
    if is_correct:
        session.questions_correct += 1
    session.correct_streak = correct_streak
    session.incorrect_streak = incorrect_streak
    session.difficulty = new_difficulty

    if generated is None:
        session.status = TutorSessionStatus.ENDED
    else:
        session.used_chunk_ids = [*session.used_chunk_ids, generated.chunk_id]
        session.turns.append(_turn_from_generated(session, generated, turn_order=len(session.turns)))

    session = tutor_repository.save(db, session)
    session.notice = generated.notice if generated else None

    return TutorAnswerResponse(
        is_correct=is_correct,
        correct_answer=correct_answer,
        previous_difficulty=previous_difficulty,
        new_difficulty=new_difficulty,
        difficulty_changed=difficulty_changed,
        session=session,
    )


def get_hint(db: Session, user_id: int, session_id: int) -> str:
    session = get_session(db, user_id, session_id)
    if session.status != TutorSessionStatus.ACTIVE:
        raise HTTPException(status_code=400, detail="This tutor session has already ended")

    current_turn = session.turns[-1]
    if current_turn.student_answer is not None:
        raise HTTPException(status_code=400, detail="This question has already been answered")

    options = [current_turn.option_a, current_turn.option_b, current_turn.option_c, current_turn.option_d]
    letters = list(AnswerOption)
    answer = options[letters.index(current_turn.correct_answer)]

    hint = current_turn.hint
    if hint is None:
        # Masking works for one missing word; a model's options can be whole sentences, where it would say nothing.
        written = current_turn.source_passage is not None
        hint = "Look back at the original passage: the answer is in it." if written else tutor_agent.build_hint(answer)

    current_turn.hint_used = True
    tutor_repository.save_turn(db, current_turn)
    return hint
