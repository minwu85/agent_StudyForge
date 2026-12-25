from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.message import MessageList, MessageSettings, MessageSettingsUpdate, ReadAllRequest, UnreadCount
from app.services import message_service

router = APIRouter(prefix="/api/messages", tags=["messages"])


@router.get("", response_model=MessageList)
def list_messages(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return message_service.list_messages(db, user.id)


@router.get("/unread", response_model=UnreadCount)
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return message_service.unread_count(db, user.id)


@router.get("/settings", response_model=MessageSettings)
def get_message_settings(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return message_service.settings_for(db, user.id)


@router.patch("/settings", response_model=MessageSettings)
def change_message_settings(
    request: MessageSettingsUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return message_service.update_settings(db, user.id, request)


@router.post("/read-all", response_model=UnreadCount)
def mark_all_read(request: ReadAllRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return message_service.mark_all_read(db, user.id, request.up_to)


@router.post("/{message_id}/read", response_model=UnreadCount)
def mark_read(message_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return message_service.mark_read(db, user.id, message_id)
