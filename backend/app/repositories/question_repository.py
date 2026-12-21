from dataclasses import dataclass

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.orm import Session

from app.models.course import Week
from app.models.question import Difficulty, Question


def visible_to(user_id: int) -> ColumnElement[bool]:
    """Questions a user may see: the shared library (no owner) and the ones made from their own documents."""
    return or_(Question.user_id.is_(None), Question.user_id == user_id)


def placement_pool(db: Session, user_id: int) -> list[tuple[int, str, Difficulty]]:
    """(id, topic, difficulty) of every question the user may see: what the placement quiz chooses from."""
    rows = db.execute(select(Question.id, Question.topic, Question.difficulty).where(visible_to(user_id)).order_by(Question.id)).all()
    return [(row[0], row[1], row[2]) for row in rows]


def get_visible(db: Session, user_id: int, question_id: int) -> Question | None:
    return db.scalar(select(Question).where(Question.id == question_id, visible_to(user_id)))


def list_topics(db: Session, user_id: int) -> list[tuple[str, int, list[Difficulty]]]:
    rows = db.execute(
        select(Question.topic, Question.difficulty).where(visible_to(user_id)).order_by(Question.topic)
    ).all()

    topics: dict[str, dict] = {}
    for topic, difficulty in rows:
        entry = topics.setdefault(topic, {"count": 0, "difficulties": set()})
        entry["count"] += 1
        entry["difficulties"].add(difficulty)

    return [
        (topic, data["count"], sorted(data["difficulties"], key=lambda d: d.value))
        for topic, data in topics.items()
    ]


@dataclass
class TopicOverviewData:
    topic: str
    question_count: int
    by_difficulty: dict[str, int]
    weeks: list[Week]
    from_documents: int
    samples: list[str]


def topic_overview(db: Session, user_id: int, sample_size: int = 3) -> list[TopicOverviewData]:
    """One entry per topic, alphabetical. Samples are the lowest-numbered questions, so they do not change between calls."""
    rows = db.execute(
        select(Question, Week).join(Week, Question.week_id == Week.id).where(visible_to(user_id)).order_by(Question.topic, Question.id)
    ).all()

    topics: dict[str, TopicOverviewData] = {}
    for question, week in rows:
        entry = topics.setdefault(
            question.topic, TopicOverviewData(question.topic, 0, {d.value: 0 for d in Difficulty}, [], 0, [])
        )
        entry.question_count += 1
        entry.by_difficulty[question.difficulty.value] += 1
        if all(week.id != seen.id for seen in entry.weeks):
            entry.weeks.append(week)
        if question.source_document_id is not None:
            entry.from_documents += 1
        if len(entry.samples) < sample_size:
            entry.samples.append(question.question_text)

    for entry in topics.values():
        entry.weeks.sort(key=lambda week: week.week_number)
    return list(topics.values())


def random_questions(
    db: Session,
    user_id: int,
    count: int,
    topic: str | None = None,
    difficulty: Difficulty | None = None,
    week_ids: list[int] | None = None,
) -> list[Question]:
    query = select(Question).where(visible_to(user_id))
    if topic:
        query = query.where(Question.topic == topic)
    if difficulty:
        query = query.where(Question.difficulty == difficulty)
    if week_ids:
        query = query.where(Question.week_id.in_(week_ids))
    query = query.order_by(func.random()).limit(count)
    return db.execute(query).scalars().all()


def get_many(db: Session, user_id: int, ids: list[int]) -> list[Question]:
    if not ids:
        return []
    return list(db.execute(select(Question).where(Question.id.in_(ids), visible_to(user_id))).scalars().all())


def save_all(db: Session, questions: list[Question]) -> list[Question]:
    db.add_all(questions)
    db.commit()
    for question in questions:
        db.refresh(question)
    return questions
