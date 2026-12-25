"""The security log: who was refused what (0.27.0). Never a password, a token, an email address or a request body."""

import logging

logger = logging.getLogger("studyforge.security")
logger.setLevel(logging.INFO)
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s security %(message)s"))
    logger.addHandler(handler)


def _clean(value: object) -> str:
    """One short word, so text a stranger sent cannot start a new line or pose as another field."""
    text = "".join(c for c in str(value) if c.isprintable() and not c.isspace() and c != "=")
    return text[:100] or "-"


def record(event: str, **fields: object) -> None:
    logger.info("event=%s", " ".join([event, *(f"{name}={_clean(value)}" for name, value in fields.items())]))
