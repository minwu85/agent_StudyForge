from datetime import date

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.models.llm import LlmUsage


def get_day(db: Session, user_id: int, day: date) -> LlmUsage | None:
    return db.scalar(select(LlmUsage).where(LlmUsage.user_id == user_id, LlmUsage.day == day))


def used(db: Session, user_id: int, day: date) -> int:
    row = get_day(db, user_id, day)
    return row.requests if row else 0


def reserve(db: Session, user_id: int, day: date, limit: int, total: int | None = None) -> bool:
    """Counts one request if the person is still under their limit, and everyone together under `total`.

    The checks and the increment are one UPDATE, so two requests at once cannot both take a person's last place. On
    PostgreSQL two different people arriving together can each take the server's last place, so `total` can be passed
    by the number of requests in flight.
    """
    if get_day(db, user_id, day) is None:
        try:
            with db.begin_nested():
                db.add(LlmUsage(user_id=user_id, day=day))
        except IntegrityError:
            pass  # another request made the row first; the UPDATE below counts against it
    conditions = [LlmUsage.user_id == user_id, LlmUsage.day == day, LlmUsage.requests < limit]
    if total is not None:
        everyone = aliased(LlmUsage)
        used_by_everyone = select(func.coalesce(func.sum(everyone.requests), 0)).where(everyone.day == day)
        conditions.append(used_by_everyone.scalar_subquery() < total)
    result = db.execute(
        update(LlmUsage)
        .where(*conditions)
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
