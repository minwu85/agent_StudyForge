from fastapi import APIRouter, Depends, Path
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.skill import (
    OverallSkill,
    PlacementAnswerRequest,
    PlacementState,
    PlacementStatus,
    SeenResponse,
    SetLevelRequest,
    SkillsResponse,
    TopicSkill,
)
from app.services import skill_service

router = APIRouter(prefix="/api/skills", tags=["skills"])


@router.get("", response_model=SkillsResponse)
def get_skills(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return skill_service.get_skills(db, user.id)


@router.put("/topics/{topic:path}", response_model=TopicSkill)
def set_topic_level(topic: str = Path(max_length=120), *, request: SetLevelRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return skill_service.set_topic_level(db, user.id, topic, request.level)


@router.put("/overall", response_model=OverallSkill)
def set_overall_level(request: SetLevelRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return skill_service.set_overall_level(db, user.id, request.level)


@router.post("/events/seen", response_model=SeenResponse)
def mark_events_seen(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return skill_service.mark_events_seen(db, user.id)


@router.post("/placement", response_model=PlacementState)
def start_placement(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return skill_service.start_placement(db, user.id)


@router.post("/placement/skip", response_model=PlacementStatus)
def skip_placement(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return skill_service.skip_placement(db, user.id)


@router.post("/placement/{run_id}/answer", response_model=PlacementState)
def answer_placement(run_id: int, request: PlacementAnswerRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return skill_service.answer_placement(db, user.id, run_id, request)
