"""Runs one Python script in a child process with a time limit, an output cap and a scrubbed environment.

THIS IS NOT A SECURITY BOUNDARY. The child runs as the same user, on the same machine, with the same
file and network access as the backend. What it does give is *containment of honest mistakes*: an infinite
loop is killed, runaway output is cut off, the script can't see the backend's environment variables (which
may hold credentials), stdin is closed so `input()` can't hang, and the whole process tree is killed on a
timeout. Memory is not limited. Real isolation (a locked-down container with no network) is the intended
production runner; see docs/backend.md.
"""

import os
import signal
import subprocess
import sys
import threading
import time
from dataclasses import dataclass
from pathlib import Path


@dataclass
class RunResult:
    stdout: str
    stderr: str
    exit_code: int | None
    timed_out: bool
    output_truncated: bool
    duration_ms: int


class _Capture:
    def __init__(self, limit: int):
        self.limit = limit
        self.data = bytearray()
        self.truncated = False


def _minimal_env() -> dict[str, str]:
    env = {"PYTHONDONTWRITEBYTECODE": "1"}
    if os.name == "nt":
        # Python on Windows needs these to start; nothing secret lives in them.
        for key in ("SYSTEMROOT", "SYSTEMDRIVE"):
            if key in os.environ:
                env[key] = os.environ[key]
    return env


def _kill_tree(process: subprocess.Popen) -> None:
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], capture_output=True, check=False)
        else:
            os.killpg(os.getpgid(process.pid), signal.SIGKILL)
    except (ProcessLookupError, PermissionError, OSError):
        pass
    try:
        process.kill()
    except OSError:
        pass


def _drain(stream, capture: _Capture, on_overflow) -> None:
    try:
        while True:
            chunk = stream.read1(8192)
            if not chunk:
                return
            room = capture.limit - len(capture.data)
            if room > 0:
                capture.data += chunk[:room]
            if len(chunk) > room and not capture.truncated:
                capture.truncated = True
                on_overflow()
    except (ValueError, OSError):
        return


def run_python(script: Path, cwd: Path, timeout_s: float, max_output_bytes: int) -> RunResult:
    options: dict = {"start_new_session": True} if os.name != "nt" else {}
    started = time.monotonic()
    process = subprocess.Popen(
        [sys.executable, "-I", "-X", "utf8", str(script)],
        cwd=str(cwd),
        env=_minimal_env(),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        **options,
    )

    out, err = _Capture(max_output_bytes), _Capture(max_output_bytes)
    readers = [
        threading.Thread(target=_drain, args=(process.stdout, out, lambda: _kill_tree(process)), daemon=True),
        threading.Thread(target=_drain, args=(process.stderr, err, lambda: _kill_tree(process)), daemon=True),
    ]
    for reader in readers:
        reader.start()

    timed_out = False
    try:
        process.wait(timeout=timeout_s)
    except subprocess.TimeoutExpired:
        timed_out = True
        _kill_tree(process)
        process.wait()

    for reader in readers:
        reader.join(timeout=2)

    return RunResult(
        stdout=out.data.decode("utf-8", errors="replace").replace("\r\n", "\n"),
        stderr=err.data.decode("utf-8", errors="replace").replace("\r\n", "\n"),
        exit_code=process.returncode,
        timed_out=timed_out,
        output_truncated=out.truncated or err.truncated,
        duration_ms=int((time.monotonic() - started) * 1000),
    )
