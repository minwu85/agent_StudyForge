"""These tests start real child processes: they are the evidence for the claims in runner.py's docstring."""

import os
import subprocess
import textwrap
import time

import pytest

from app.sandbox.runner import run_python


def run(tmp_path, source, timeout=5.0, cap=10_000):
    script = tmp_path / "script.py"
    script.write_text(textwrap.dedent(source), encoding="utf-8")
    return run_python(script, tmp_path, timeout, cap)


def pid_alive(pid: int) -> bool:
    if os.name == "nt":
        output = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True).stdout
        return str(pid) in output
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def test_captures_stdout_and_exit_code(tmp_path):
    result = run(tmp_path, "print('hello')")
    assert (result.stdout.strip(), result.exit_code, result.timed_out, result.output_truncated) == ("hello", 0, False, False)


def test_captures_stderr_and_a_failing_exit_code(tmp_path):
    result = run(tmp_path, "raise ValueError('boom')")
    assert result.exit_code != 0 and "ValueError: boom" in result.stderr


def test_an_infinite_loop_is_killed_at_the_time_limit(tmp_path):
    started = time.monotonic()
    result = run(tmp_path, "while True:\n    pass\n", timeout=1.0)
    assert result.timed_out is True
    assert time.monotonic() - started < 6


def test_runaway_output_is_cut_off_and_the_process_killed(tmp_path):
    started = time.monotonic()
    result = run(tmp_path, "while True:\n    print('x' * 1000)\n", timeout=10.0, cap=2_000)
    assert result.output_truncated is True and len(result.stdout) <= 2_000
    assert result.timed_out is False  # stopped by the cap, long before the 10 s limit
    assert time.monotonic() - started < 8


def test_the_child_cannot_see_the_backends_environment(tmp_path, monkeypatch):
    monkeypatch.setenv("SANDBOX_TEST_SECRET", "hunter2")
    result = run(tmp_path, "import os\nprint(os.environ.get('SANDBOX_TEST_SECRET'))\n")
    assert result.stdout.strip() == "None"


def test_stdin_is_closed_so_input_cannot_hang(tmp_path):
    result = run(tmp_path, "input()", timeout=5.0)
    assert result.timed_out is False and "EOFError" in result.stderr


def test_runs_in_the_given_working_directory(tmp_path):
    result = run(tmp_path, "import os\nprint(os.getcwd())\n")
    assert os.path.samefile(result.stdout.strip(), tmp_path)


def test_a_timeout_kills_child_processes_the_script_started(tmp_path):
    source = """
        import subprocess, sys, time
        child = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(120)"])
        print(child.pid, flush=True)
        while True:
            time.sleep(0.1)
    """
    result = run(tmp_path, source, timeout=2.0)
    assert result.timed_out is True
    child_pid = int(result.stdout.split()[0])
    time.sleep(0.5)
    assert not pid_alive(child_pid), "the child process survived the timeout"


def test_windows_line_endings_are_normalised_in_captured_output(tmp_path):
    result = run(tmp_path, "print('a')\nprint('b')\nimport sys\nsys.stderr.write('e1\\ne2\\n')\n")
    assert result.stdout == "a\nb\n" and result.stderr == "e1\ne2\n"
