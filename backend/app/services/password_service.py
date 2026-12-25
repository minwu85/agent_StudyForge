"""Password hashing with scrypt from the standard library (no new dependency).

A hash is the string `scrypt$N$r$p$salt$key` (salt and key in unpadded url-safe base64), so the cost used is stored with
the hash: raising the settings later makes `needs_rehash` true for old hashes and they are replaced when their owner
next signs in. The comparison is constant-time."""

import base64
import hashlib
import hmac
import os
import re

from app.config import settings

SALT_BYTES = 16
KEY_BYTES = 32
MIN_LENGTH = 12  # NIST 800-63B-4 asks for 15 without a second factor; raise this to follow it
MAX_LENGTH = 128

# The long ones attackers try first; shorter favourites are already too short. Compared without case.
COMMON = frozenset(
    """password1234 password12345 password123456 passwordpassword password!234 p@ssw0rd1234 passw0rd1234 qwertyuiop12
    qwertyuiop123 qwerty123456 qwerty1234567 1q2w3e4r5t6y 1qaz2wsx3edc zaq12wsxcde3 iloveyou1234 iloveyou12345
    welcome12345 welcome123456 admin1234567 administrator letmein12345 letmeinplease changeme1234 trustno1trustno1
    abc123456789 123456789abc a1b2c3d4e5f6 monkey123456 dragon123456 sunshine1234 princess1234 football1234
    baseball1234 superman1234 starwars1234 computer1234 michael12345 jennifer1234 asdfghjkl123 asdfasdfasdf
    qazwsxedcrfv 123qweasdzxc q1w2e3r4t5y6 111222333444 112233445566 123123123123 123456123456 121212121212
    654321654321 789456123000 987654321000 correcthorsebatterystaple""".split()
)
APP_WORDS = ("studyforge",)
# Keys or characters in order, forwards or backwards: "123456789012", "qwertyuiopas", "abcdefghijkl".
RUNS = ("0123456789" * 3, "abcdefghijklmnopqrstuvwxyz" * 2, "qwertyuiopasdfghjklzxcvbnm" * 2)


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


def _stem(text: str) -> str:
    """Letters and digits only, without the digits on the end: what "Studyforge-2026!" really is."""
    return re.sub(r"\d+$", "", "".join(c for c in text.lower() if c.isalnum()))


def _too_simple(password: str) -> bool:
    if any(password == (password[:size] * len(password))[: len(password)] for size in range(1, 5)):
        return True  # one short piece repeated
    return any(password in run or password in run[::-1] for run in RUNS)


def check_new_password(password: str, email: str, name: str = "") -> None:
    """Raises PasswordRejected with a readable reason. Length, and not being one an attacker would try early: composition
    rules are skipped on purpose (they push people towards predictable passwords)."""
    if len(password) < MIN_LENGTH:
        raise PasswordRejected(f"Use at least {MIN_LENGTH} characters.")
    if len(password) > MAX_LENGTH:
        raise PasswordRejected(f"Use at most {MAX_LENGTH} characters.")
    lowered = password.strip().lower()
    email = email.strip().lower()
    personal = {_stem(value) for value in (email, email.split("@")[0], name, *APP_WORDS)} - {""}
    if lowered == email or _stem(lowered) in personal:
        raise PasswordRejected("Do not build the password from your email, your name or the app's name.")
    if lowered in COMMON:
        raise PasswordRejected("That password is one of the common ones. Choose another.")
    if _too_simple(lowered):
        raise PasswordRejected("That password is a simple pattern. Choose another.")
