from sqlalchemy import update
from sqlalchemy.orm import Session, joinedload

from app.models.question import AnswerOption
from app.models.tutor import TutorSession, TutorTurn


def save(db: Session, session: TutorSession) -> TutorSession:
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def get_by_id(db: Session, session_id: int, user_id: int) -> TutorSession | None:
    return (
        db.query(TutorSession)
        .options(joinedload(TutorSession.turns))
        .filter(TutorSession.id == session_id, TutorSession.user_id == user_id)
        .first()
    )


def claim_answer(db: Session, turn_id: int, answer: AnswerOption, is_correct: bool) -> bool:
    """Records the answer only if the turn has none yet, and says whether it did. Does not commit."""
    result = db.execute(
        update(TutorTurn)
        .where(TutorTurn.id == turn_id, TutorTurn.student_answer.is_(None))
        .values(student_answer=answer, is_correct=is_correct)
        .execution_options(synchronize_session="fetch")
    )
    return result.rowcount == 1


def save_turn(db: Session, turn: TutorTurn) -> TutorTurn:
    db.add(turn)
    db.commit()
    db.refresh(turn)
    return turn
