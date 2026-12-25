"""Asks the OSV database about every package installed in this environment (0.27.0, requirement SR-20).

    python scripts/check_dependencies.py

Only package names and versions are sent. It exits 1 when there is an advisory nobody has looked at. An advisory that
cannot reach this app is listed below with the reason, one by one, so a new one for the same package is still reported.
Front-end packages are checked with `npm audit`.
"""

import json
import sys
import urllib.request
from importlib import metadata

QUERY_URL = "https://api.osv.dev/v1/querybatch"

_NOT_USED = "the app only loads one fixed embedding model; this needs a feature of transformers it never calls"
_LOCAL_MODEL = "needs someone who can already write files on the server to plant a local model folder"
ACCEPTED = {
    **dict.fromkeys(
        """GHSA-29pf-2h5f-8g72 GHSA-69w3-r845-3855 GHSA-fgcw-684q-jj6r GHSA-p9cj-vqc4-6qf6 GHSA-x9r9-c232-4q39
        GHSA-xrqw-3rrv-vx5w PYSEC-2025-217 PYSEC-2026-2288 PYSEC-2026-2289 PYSEC-2026-2290 PYSEC-2026-3929
        PYSEC-2026-4174""".split(),
        _NOT_USED,
    ),
    "GHSA-jhr6-gm9c-rqjv": _LOCAL_MODEL,
    "PYSEC-2026-4164": _LOCAL_MODEL,
    "GHSA-rr9w-vmjp-9cg9": "Pillow's ImageMath, which nothing here calls; no fixed version when this was written",
    "GHSA-xmj3-9gf7-h52w": "setuptools only installs packages; the running app does not use it",
}


def installed() -> list[tuple[str, str]]:
    return sorted({(d.metadata["Name"].lower(), d.version.split("+")[0]) for d in metadata.distributions()})


def ask_osv(packages: list[tuple[str, str]]) -> list[list[str]]:
    """The advisory ids for each package, in the same order."""
    queries = [{"package": {"name": name, "ecosystem": "PyPI"}, "version": version} for name, version in packages]
    request = urllib.request.Request(
        QUERY_URL, data=json.dumps({"queries": queries}).encode(), headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        results = json.load(response)["results"]
    return [[vulnerability["id"] for vulnerability in result.get("vulns", [])] for result in results]


def report(packages: list[tuple[str, str]], advisories: list[list[str]]) -> tuple[list[str], int]:
    """The lines to print, and how many advisories are not accepted."""
    lines, new = [], 0
    accepted = 0
    for (name, version), ids in zip(packages, advisories, strict=True):
        unknown = [i for i in ids if i not in ACCEPTED]
        accepted += len(ids) - len(unknown)
        if unknown:
            new += len(unknown)
            lines.append(f"{name} {version}: {' '.join(unknown)}")
    lines.append(f"{len(packages)} packages checked; {new} advisories to look at, {accepted} accepted with a reason.")
    return lines, new


def main() -> int:
    packages = installed()
    try:
        advisories = ask_osv(packages)
    except OSError as problem:
        print(f"Could not reach the advisory database: {problem}")
        return 2
    lines, new = report(packages, advisories)
    print("\n".join(lines))
    return 1 if new else 0


if __name__ == "__main__":
    sys.exit(main())
