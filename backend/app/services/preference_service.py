from sqlalchemy.orm import Session

from app.repositories import preference_repository
from app.schemas.preferences import (
    GOAL_DEFAULT,
    WIDGET_IDS,
    DailyGoal,
    DashboardPreferences,
    DashboardPreferencesUpdate,
    WidgetSetting,
)


def reconcile(stored: object) -> list[WidgetSetting]:
    """The saved layout made to fit the widgets that exist now: unknown and repeated entries are dropped, and widgets it
    does not mention are added at the end, shown. So adding or removing a widget needs no data migration."""
    chosen: dict[str, bool] = {}
    for entry in stored if isinstance(stored, list) else []:
        widget_id = entry.get("id") if isinstance(entry, dict) else None
        if isinstance(widget_id, str) and widget_id in WIDGET_IDS and widget_id not in chosen:
            chosen[widget_id] = entry.get("visible") is not False
    for widget_id in WIDGET_IDS:
        chosen.setdefault(widget_id, True)
    return [WidgetSetting(id=widget_id, visible=visible) for widget_id, visible in chosen.items()]


def get_dashboard(db: Session, user_id: int) -> DashboardPreferences:
    row = preference_repository.get(db, user_id)
    return DashboardPreferences(
        welcome_note=row.welcome_note if row else None,
        widgets=reconcile(row.dashboard_widgets if row else None),
    )


def save_dashboard(db: Session, user_id: int, request: DashboardPreferencesUpdate) -> DashboardPreferences:
    row = preference_repository.get_or_create(db, user_id)
    row.welcome_note = request.welcome_note
    row.dashboard_widgets = [widget.model_dump() for widget in reconcile([w.model_dump() for w in request.widgets])]
    db.commit()
    return get_dashboard(db, user_id)


def get_goal(db: Session, user_id: int) -> DailyGoal:
    row = preference_repository.get(db, user_id)
    return DailyGoal(daily_goal=row.daily_goal if row else None)


def daily_goal_for(db: Session, user_id: int) -> int:
    """The goal that counts: what they chose, or the standard one."""
    return get_goal(db, user_id).daily_goal or GOAL_DEFAULT


def save_goal(db: Session, user_id: int, goal: int) -> DailyGoal:
    preference_repository.get_or_create(db, user_id).daily_goal = goal
    db.commit()
    return get_goal(db, user_id)
