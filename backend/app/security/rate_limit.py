"""Counts in memory how often something happened lately (0.27.0).

A sliding window: a rule allows `limit` events in any `seconds`. The counts belong to one server process and are gone
after a restart, which is enough for one machine; several processes would need a shared store (docs/security.md).
"""

import math
import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class Rule:
    name: str
    limit: int
    seconds: int


# per network address
REQUESTS = Rule("requests", 600, 60)
REGISTER = Rule("register", 10, 3600)
SIGN_IN = Rule("sign-in", 30, 300)
SIGN_IN_FAILED = Rule("sign-in-failed", 5, 900)  # per address and email
# per account
PASSWORD_FAILED = Rule("password-failed", 5, 900)
UPLOAD = Rule("upload", 20, 600)
ASK = Rule("ask", 60, 60)  # search, study, tutor, assistant
GENERATE = Rule("generate", 10, 600)  # question generation and evaluation
RUN_CODE = Rule("run-code", 20, 60)


class RateLimiter:
    MAX_KEYS = 10_000

    def __init__(self, clock: Callable[[], float] = time.monotonic):
        self._hits: dict[tuple[Rule, str], deque[float]] = {}
        self._lock = threading.Lock()  # routes run on several threads
        self._clock = clock

    def __len__(self) -> int:
        return len(self._hits)

    def _recent(self, rule: Rule, key: str, now: float) -> deque[float]:
        hits = self._hits.get((rule, key))
        if hits is None:
            self._make_room(now)
            hits = self._hits[(rule, key)] = deque()
        while hits and hits[0] <= now - rule.seconds:
            hits.popleft()
        return hits

    def _make_room(self, now: float) -> None:
        if len(self._hits) < self.MAX_KEYS:
            return
        for entry in [e for e, hits in self._hits.items() if not hits or hits[-1] <= now - e[0].seconds]:
            del self._hits[entry]
        while len(self._hits) >= self.MAX_KEYS:  # still full of live keys: drop the oldest first
            del self._hits[next(iter(self._hits))]

    def _wait(self, rule: Rule, hits: deque[float], now: float) -> int:
        if len(hits) < rule.limit:
            return 0
        return max(1, math.ceil(hits[-rule.limit] + rule.seconds - now))

    def wait(self, rule: Rule, key: str) -> int:
        """Seconds until one more would be allowed (0: allowed now). Counts nothing."""
        with self._lock:
            now = self._clock()
            return self._wait(rule, self._recent(rule, key, now), now)

    def add(self, rule: Rule, key: str) -> None:
        """Counts one, allowed or not (a failed password, say)."""
        with self._lock:
            now = self._clock()
            self._recent(rule, key, now).append(now)

    def hit(self, rule: Rule, key: str) -> int:
        """Counts one if it is allowed and returns 0; otherwise returns the seconds to wait."""
        with self._lock:
            now = self._clock()
            hits = self._recent(rule, key, now)
            wait = self._wait(rule, hits, now)
            if not wait:
                hits.append(now)
            return wait

    def forget(self, rule: Rule, key: str) -> None:
        with self._lock:
            self._hits.pop((rule, key), None)

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()


def wait_message(seconds: int) -> str:
    if seconds < 90:
        return f"Try again in {seconds} second{'' if seconds == 1 else 's'}."
    return f"Try again in {math.ceil(seconds / 60)} minutes."
