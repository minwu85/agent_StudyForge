from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, require_admin
from app.models.user import User
from app.schemas.admin import AdminUserList, AdminUserPublic, AdminUserUpdate
from app.security import events
from app.services import user_admin_service

router = APIRouter(prefix="/api/admin/users", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("", response_model=AdminUserList)
def list_users(limit: int = Query(default=50, ge=1, le=200), offset: int = Query(default=0, ge=0), db: Session = Depends(get_db)):
    return user_admin_service.list_users(db, limit, offset)


@router.patch("/{user_id}", response_model=AdminUserPublic)
def update_user(
    user_id: int, request: AdminUserUpdate, owner: User = Depends(require_admin), db: Session = Depends(get_db)
) -> User:
    changed = user_admin_service.update_user(db, user_id, request)
    events.record("account_changed", by=owner.id, user=changed.id, role=changed.role.value, active=changed.is_active)
    return changed
