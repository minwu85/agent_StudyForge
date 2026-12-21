from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.coding import CodeSubmission, CodingQuestion


def list_questions(db: Session) -> list[CodingQuestion]:
    return db.execute(select(CodingQuestion).order_by(CodingQuestion.id)).scalars().all()


def get_question(db: Session, question_id: int) -> CodingQuestion | None:
    return db.get(CodingQuestion, question_id)


def save_submission(db: Session, submission: CodeSubmission) -> CodeSubmission:
    db.add(submission)
    db.commit()
    db.refresh(submission)
    return submission


def list_submissions(db: Session, user_id: int, question_id: int, limit: int = 10) -> list[CodeSubmission]:
    return (
        db.execute(
            select(CodeSubmission)
            .where(CodeSubmission.user_id == user_id, CodeSubmission.coding_question_id == question_id)
            .order_by(CodeSubmission.created_at.desc(), CodeSubmission.id.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
