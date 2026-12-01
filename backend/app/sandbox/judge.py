"""Judges a student's Python function against test cases using the (non-secure) runner.

Flow: syntax-check in this process, write the code, a fixed harness and the cases to a temp dir, run the
harness in a child process, read the results file it writes. Results go to a file, not stdout, so a student's
`print` calls can't corrupt them; the same file means a determined student could forge a pass, which only
cheats themselves (a single-user study tool, not an exam proctor). The harness saves after every case, so if
the code hangs the judge still knows which case it was stuck on.
"""

import json
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from app.sandbox.runner import run_python

HARNESS = r'''
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)  # -I removes the script directory from sys.path


def save(payload):
    temporary = os.path.join(HERE, "results.tmp")
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump(payload, handle)
    os.replace(temporary, os.path.join(HERE, "results.json"))


with open(os.path.join(HERE, "config.json"), encoding="utf-8") as handle:
    config = json.load(handle)

payload = {"load_error": None, "cases": []}
try:
    import solution

    if not hasattr(solution, config["function"]):
        raise NameError("no function named " + repr(config["function"]) + " was defined")
    function = getattr(solution, config["function"])
except BaseException as exc:
    payload["load_error"] = type(exc).__name__ + ": " + str(exc)
    save(payload)
    sys.exit(0)
save(payload)

for case in config["cases"]:
    entry = {"ok": False, "got": None, "error": None}
    try:
        got = function(*case["args"])
        try:
            normalised = json.loads(json.dumps(got))
            entry["got"] = normalised
            entry["ok"] = normalised == case["expected"]
        except (TypeError, ValueError):
            entry["got"] = repr(got)
            entry["error"] = "the result is not JSON-serialisable"
    except BaseException as exc:
        entry["error"] = type(exc).__name__ + ": " + str(exc)
    payload["cases"].append(entry)
    save(payload)
'''


@dataclass
class CaseResult:
    index: int
    args: list[Any]
    expected: Any
    got: Any
    ok: bool
    error: str | None
    ran: bool = True  # False when the case never executed (syntax error, crash, or stuck earlier)


@dataclass
class JudgeResult:
    status: str  # passed | failed | error | timeout
    passed: int
    total: int
    cases: list[CaseResult] = field(default_factory=list)
    error_kind: str | None = None  # syntax | load | crash | output
    message: str | None = None
    stdout: str = ""
    stderr: str = ""
    timed_out: bool = False
    output_truncated: bool = False
    duration_ms: int = 0
    timeout_s: float = 0.0
    stuck_on: int | None = None  # index of the case that was running when it timed out


def _last_line(text: str) -> str:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return lines[-1] if lines else ""


def _empty(cases: list[dict], status: str, kind: str, message: str, timeout_s: float) -> JudgeResult:
    results = [CaseResult(i, c["args"], c["expected"], None, False, None, ran=False) for i, c in enumerate(cases)]
    return JudgeResult(status, 0, len(cases), results, kind, message, timeout_s=timeout_s)


def judge(code: str, function_name: str, cases: list[dict], timeout_s: float, max_output_bytes: int) -> JudgeResult:
    try:
        compile(code, "solution.py", "exec")
    except SyntaxError as error:
        where = f"line {error.lineno}: " if error.lineno else ""
        return _empty(cases, "error", "syntax", f"{where}{error.msg}", timeout_s)

    with tempfile.TemporaryDirectory(prefix="studyforge-judge-") as directory:
        workdir = Path(directory)
        (workdir / "solution.py").write_text(code, encoding="utf-8")
        (workdir / "harness.py").write_text(HARNESS, encoding="utf-8")
        (workdir / "config.json").write_text(json.dumps({"function": function_name, "cases": cases}), encoding="utf-8")

        run = run_python(workdir / "harness.py", workdir, timeout_s, max_output_bytes)

        results_file = workdir / "results.json"
        payload = json.loads(results_file.read_text(encoding="utf-8")) if results_file.exists() else None

    done = (payload or {}).get("cases", [])
    results = [
        CaseResult(
            index=i,
            args=case["args"],
            expected=case["expected"],
            got=done[i]["got"] if i < len(done) else None,
            ok=bool(done[i]["ok"]) if i < len(done) else False,
            error=done[i]["error"] if i < len(done) else None,
            ran=i < len(done),
        )
        for i, case in enumerate(cases)
    ]
    passed = sum(1 for r in results if r.ok)

    base = dict(
        passed=passed, total=len(cases), cases=results, stdout=run.stdout, stderr=run.stderr,
        timed_out=run.timed_out, output_truncated=run.output_truncated, duration_ms=run.duration_ms, timeout_s=timeout_s,
    )

    if run.timed_out:
        return JudgeResult(status="timeout", stuck_on=len(done) if len(done) < len(cases) else None, **base)
    if run.output_truncated:
        return JudgeResult(status="error", error_kind="output", message="the program printed too much output", **base)
    if payload is None:
        message = _last_line(run.stderr) or f"the program stopped without running the tests (exit code {run.exit_code})"
        return JudgeResult(status="error", error_kind="crash", message=message, **base)
    if payload["load_error"]:
        return JudgeResult(status="error", error_kind="load", message=payload["load_error"], **base)
    return JudgeResult(status="passed" if passed == len(cases) else "failed", **base)
