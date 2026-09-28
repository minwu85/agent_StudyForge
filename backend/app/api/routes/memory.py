from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.schemas.memory import MemoryProfileResponse
from app.services import memory_service

router = APIRouter(prefix="/api/memory", tags=["memory"])


@router.get("/profile", response_model=MemoryProfileResponse)
def get_profile(db: Session = Depends(get_db)):
    return memory_service.get_memory_profile(db)
