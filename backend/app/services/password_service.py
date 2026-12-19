"""Password hashing with scrypt from the standard library (no new dependency).

A hash is the string `scrypt$N$r$p$salt$key` (salt and key in unpadded url-safe base64), so the cost used is stored with
the hash: raising the settings later makes `needs_rehash` true for old hashes and they are replaced when their owner
next signs in. The comparison is constant-time."""

import base64
import hashlib
import hmac
import os

from app.config import settings

SALT_BYTES = 16
KEY_BYTES = 32
MIN_LENGTH = 8
MAX_LENGTH = 128


class PasswordRejected(ValueError):
    """The new password breaks a rule; the message says which, in words fit to show the user."""


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    # scrypt needs about 128 * N * r bytes; the default limit (32 MiB) is below what N=2**17 needs.
    return hashlib.scrypt(password.encode("utf-8"), salt=salt, n=n, r=r, p=p, dklen=KEY_BYTES, maxmem=256 * n * r + 2**20)


def hash_password(password: str) -> str:
    n, r, p = settings.password_scrypt_n, settings.password_scrypt_r, settings.password_scrypt_p
    salt = os.urandom(SALT_BYTES)
    return f"scrypt${n}${r}${p}${_b64(salt)}${_b64(_scrypt(password, salt, n, r, p))}"


def _parse(stored: str) -> tuple[int, int, int, bytes, bytes] | None:
    parts = stored.split("$")
    if len(parts) != 6 or parts[0] != "scrypt":
        return None
    try:
        return int(parts[1]), int(parts[2]), int(parts[3]), _unb64(parts[4]), _unb64(parts[5])
    except ValueError:
        return None


def verify_password(password: str, stored: str) -> bool:
    """True only for the right password. A malformed or foreign hash is simply a wrong password."""
    parsed = _parse(stored)
    if parsed is None:
        return False
    n, r, p, salt, key = parsed
    try:
        candidate = _scrypt(password, salt, n, r, p)
    except ValueError:  # parameters the library refuses
        return False
    return hmac.compare_digest(candidate, key)


def needs_rehash(stored: str) -> bool:
    """True when the hash was made with a lower cost than the current settings (or cannot be read)."""
    parsed = _parse(stored)
    if parsed is None:
        return True
    n, r, p, _, _ = parsed
    return n < settings.password_scrypt_n or r < settings.password_scrypt_r or p < settings.password_scrypt_p


def check_new_password(password: str, email: str) -> None:
    """Raises PasswordRejected with a readable reason. Length only, plus not being the email: composition rules are
    skipped on purpose (they push people towards predictable passwords)."""
    if len(password) < MIN_LENGTH:
        raise PasswordRejected(f"Use at least {MIN_LENGTH} characters.")
    if len(password) > MAX_LENGTH:
        raise PasswordRejected(f"Use at most {MAX_LENGTH} characters.")
    if password.strip().lower() == email.strip().lower():
        raise PasswordRejected("The password cannot be the same as your email.")
