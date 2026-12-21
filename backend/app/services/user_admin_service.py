"""The owner's view of accounts: list them, switch one off or on, change a role (0.20.5)."""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.user import User, UserRole
from app.repositories import user_repository
from app.schemas.admin import AdminUserList, AdminUserPublic, AdminUserUpdate

LAST_OWNER = "There must always be at least one active owner."


def list_users(db: Session, limit: int, offset: int) -> AdminUserList:
    return AdminUserList(
        total=user_repository.count_users(db),
        items=[AdminUserPublic.model_validate(u) for u in user_repository.list_users(db, limit, offset)],
    )


def update_user(db: Session, user_id: int, changes: AdminUserUpdate) -> User:
    target = user_repository.get_by_id(db, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Account not found.")

    role = target.role if changes.role is None else changes.role
    active = target.is_active if changes.is_active is None else changes.is_active

    was_active_owner = target.role == UserRole.ADMIN and target.is_active
    will_be_active_owner = role == UserRole.ADMIN and active
    # Nobody, the owner included, may switch off or demote the last active owner: nobody could manage accounts again.
    if was_active_owner and not will_be_active_owner and user_repository.count_active_owners(db) <= 1:
        raise HTTPException(status_code=409, detail=LAST_OWNER)

    target.role = role
    target.is_active = active
    if target.is_active is False:
        user_repository.delete_sessions_of(db, target.id)  # signed out everywhere, at once
    db.commit()
    return target
