"""Refuses request text that the database cannot hold (0.24.1).

Half of a surrogate pair has no UTF-8 form and PostgreSQL will not store a NUL, so either one used to surface as a 500
from whatever touched it first. It is checked here, once, for every route, instead of field by field.
"""

import re
from typing import Any

from fastapi import HTTPException, Request

MESSAGE = "The text has a character that can't be saved, such as half of an emoji. Remove it and try again."

UNSTORABLE = re.compile("[\x00\ud800-\udfff]")


def is_storable(value: Any) -> bool:
    """Every string in a parsed JSON value, keys included. A loop, not recursion, so depth cannot exhaust the stack."""
    pending = [value]
    while pending:
        item = pending.pop()
        if isinstance(item, str):
            if UNSTORABLE.search(item):
                return False
        elif isinstance(item, dict):
            pending.extend(item.keys())
            pending.extend(item.values())
        elif isinstance(item, list):
            pending.extend(item)
    return True


async def refuse_unstorable_text(request: Request) -> None:
    # A multipart body has already been read as a stream; its text is decoded from bytes, so it cannot hold half a pair.
    if request.headers.get("content-type", "").lower().startswith("multipart/"):
        return
    if not await request.body():
        return
    try:
        body = await request.json()  # FastAPI's own parse, kept on the request, when it has already made one
    except ValueError:
        return  # not JSON: the route's own validation answers for that
    if not is_storable(body):
        raise HTTPException(status_code=422, detail=MESSAGE)
