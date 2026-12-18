"""Summarize measured JMeter samples and fail on count, correctness or p95."""
import csv
import json
import math
import sys
from pathlib import Path

WORKLOADS = {
    "perf01": ("login",),
    "perf02": ("wallet", "trades"),
    "perf03": ("buy", "sell"),
}


def summarize(results, threads, loops, p95_limit):
    with (results / "samples.jtl").open(newline="", encoding="utf-8") as samples:
        rows = list(csv.DictReader(samples))
    summary = {}
    for scenario, operations in WORKLOADS.items():
        expected = {f"{scenario}-setup": threads}
        expected.update({f"{scenario}-{operation}": threads * loops for operation in operations})
        workload = [row for row in rows if row["label"] in expected]
        failures = [row for row in workload if row["success"].lower() != "true"]
        elapsed = sorted(int(row["elapsed"]) for row in workload if row["label"] != f"{scenario}-setup")
        p95 = elapsed[math.ceil(len(elapsed) * 0.95) - 1] if elapsed else None
        counts = {label: sum(row["label"] == label for row in workload) for label in expected}
        passed = counts == expected and not failures and p95 is not None and p95 <= p95_limit
        summary[scenario] = {
            "status": "PASS" if passed else "FAIL",
            "expected": expected,
            "observed": counts,
            "errors": len(failures),
            "p95Ms": p95,
            "p95LimitMs": p95_limit,
        }
    output = json.dumps(summary, indent=2)
    (results / "summary.json").write_text(output + "\n", encoding="utf-8")
    print(output)
    return all(result["status"] == "PASS" for result in summary.values())


if __name__ == "__main__":
    directory, threads, loops, limit = sys.argv[1:]
    sys.exit(0 if summarize(Path(directory), int(threads), int(loops), int(limit)) else 1)
