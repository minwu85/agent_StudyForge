from datetime import date

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.llm import LlmUsage


def get_day(db: Session, user_id: int, day: date) -> LlmUsage | None:
    return db.scalar(select(LlmUsage).where(LlmUsage.user_id == user_id, LlmUsage.day == day))


def used(db: Session, user_id: int, day: date) -> int:
    row = get_day(db, user_id, day)
    return row.requests if row else 0


def reserve(db: Session, user_id: int, day: date, limit: int) -> bool:
    """Counts one request if the person is still under the limit, and says whether it did.

    The check and the increment are one UPDATE, so two requests at once cannot both take the last place.
    """
    if get_day(db, user_id, day) is None:
        try:
            with db.begin_nested():
                db.add(LlmUsage(user_id=user_id, day=day))
        except IntegrityError:
            pass  # another request made the row first; the UPDATE below counts against it
    result = db.execute(
        update(LlmUsage)
        .where(LlmUsage.user_id == user_id, LlmUsage.day == day, LlmUsage.requests < limit)
        .values(requests=LlmUsage.requests + 1)
        .execution_options(synchronize_session="fetch")
    )
    return result.rowcount == 1


def add_tokens(db: Session, user_id: int, day: date, input_tokens: int, output_tokens: int) -> None:
    db.execute(
        update(LlmUsage)
        .where(LlmUsage.user_id == user_id, LlmUsage.day == day)
        .values(input_tokens=LlmUsage.input_tokens + input_tokens, output_tokens=LlmUsage.output_tokens + output_tokens)
        .execution_options(synchronize_session="fetch")
    )
