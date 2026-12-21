from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.repositories import question_repository
from app.schemas.question import DifficultyCounts, TopicOverview, TopicSummary, WeekRef

router = APIRouter(prefix="/api/questions", tags=["questions"])


@router.get("/topics", response_model=list[TopicSummary])
def get_topics(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    topics = question_repository.list_topics(db, user.id)
    return [
        TopicSummary(topic=topic, question_count=count, difficulties=difficulties)
        for topic, count, difficulties in topics
    ]


@router.get("/topics/overview", response_model=list[TopicOverview])
def get_topic_overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return [
        TopicOverview(
            topic=entry.topic,
            question_count=entry.question_count,
            by_difficulty=DifficultyCounts(**entry.by_difficulty),
            weeks=[WeekRef(id=week.id, week_number=week.week_number, title=week.title) for week in entry.weeks],
            from_documents=entry.from_documents,
            samples=entry.samples,
        )
        for entry in question_repository.topic_overview(db, user.id)
    ]
