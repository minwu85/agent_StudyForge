"""Puts a rate limit on a route (0.27.0): `dependencies=[Depends(per_account(UPLOAD))]`."""

from fastapi import Depends, HTTPException, Request

from app.api.dependencies import get_current_user
from app.models.user import User
from app.security import events
from app.security.rate_limit import Rule, limiter, wait_message


def client_address(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _enforce(rule: Rule, key: str, **who: object) -> None:
    wait = limiter.hit(rule, key)
    if wait:
        events.record("rate_limited", reason=rule.name, **who)
        raise HTTPException(
            status_code=429, detail=f"Too many requests. {wait_message(wait)}", headers={"Retry-After": str(wait)}
        )


def per_address(rule: Rule):
    def check(request: Request) -> None:
        _enforce(rule, client_address(request), ip=client_address(request))

    return check


def per_account(rule: Rule):
    def check(user: User = Depends(get_current_user)) -> None:
        _enforce(rule, str(user.id), user=user.id)

    return check
